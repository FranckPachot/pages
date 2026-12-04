#!/usr/bin/env python3
"""Regression checks for publication archive discovery."""

import json
import tempfile
import urllib.error
from pathlib import Path
from unittest.mock import patch

import archive_articles


def main() -> None:
    calls = []
    summary = {
        "id": 42,
        "path": "/example/article-slug",
    }

    def fake_api_get(path: str):
        calls.append(path)
        if path == "/articles/42":
            raise urllib.error.HTTPError(path, 404, "Not Found", {}, None)
        return {"id": 42, "title": "Article"}

    original_api_get = archive_articles.api_get
    archive_articles.api_get = fake_api_get
    try:
        assert archive_articles.get_devto_article_detail(summary)["id"] == 42
    finally:
        archive_articles.api_get = original_api_get

    assert calls == ["/articles/42", "/articles/example/article-slug"]

    def article(article_id: int) -> dict:
        return {"id": article_id, "user": {"username": "franckpachot"}}

    with patch.object(
        archive_articles,
        "api_get",
        side_effect=[[article(3), article(2)], [article(2), article(1)], []],
    ) as request:
        assert [item["id"] for item in archive_articles.list_devto_articles("franckpachot")] == [3, 2, 1]
        assert [call.args[0] for call in request.call_args_list] == [
            f"/articles/latest?username=franckpachot&per_page=100&page={page}"
            for page in (1, 2, 3)
        ]

    for batches, message in (
        ([[article(1)], [article(1)]], "no progress"),
        ([[{"id": 1, "user": {"username": "another-author"}}]], "author"),
    ):
        with patch.object(archive_articles, "api_get", side_effect=batches):
            try:
                archive_articles.list_devto_articles("franckpachot")
            except ValueError as error:
                assert message in str(error)
            else:
                raise AssertionError("Invalid DEV pagination must be rejected")

    with tempfile.TemporaryDirectory() as temporary_directory:
        root = Path(temporary_directory)
        directory = root / "devto" / "articles"
        directory.mkdir(parents=True)
        snapshots = [
            {
                **article(number),
                "title": f"Article {number}",
                "edited_at": "2026-12-01T10:00:00Z",
                "body_markdown": "Original body",
            }
            for number in (1, 2, 3)
        ]
        for snapshot in snapshots:
            (directory / f"{snapshot['id']}.json").write_text(
                json.dumps(snapshot), encoding="utf-8"
            )
        summaries = [dict(snapshot) for snapshot in snapshots]
        summaries[0]["edited_at"] = "2026-12-02T10:00:00Z"
        summaries[2]["title"] = "Updated title"
        refreshed = [
            {**summaries[0], "body_markdown": "Revised body"},
            summaries[2],
        ]
        with (
            patch.object(archive_articles, "list_devto_articles", return_value=summaries),
            patch.object(archive_articles, "get_devto_article_detail", side_effect=refreshed) as fetch,
        ):
            archive_articles.archive_devto(root, "franckpachot", False, None)
        assert [call.args[0]["id"] for call in fetch.call_args_list] == [1, 3]
        assert json.loads((directory / "1.json").read_text(encoding="utf-8"))["body_markdown"] == "Revised body"
        assert json.loads((directory / "2.json").read_text(encoding="utf-8")) == snapshots[1]
        assert json.loads((directory / "3.json").read_text(encoding="utf-8"))["title"] == "Updated title"


if __name__ == "__main__":
    main()
