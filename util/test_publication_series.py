#!/usr/bin/env python3
"""Check stable source collection membership and source-derived series labels."""

import json
import tempfile
from pathlib import Path

from build_publication_map import build_catalog


def main() -> None:
    with tempfile.TemporaryDirectory() as temporary_directory:
        root = Path(temporary_directory)
        articles = []
        for number, title, date, collection_id in (
            (1, "First article", "2025-12-01", 42),
            (2, "Second article", "2026-01-01", 42),
            (3, "Independent article", "2026-02-01", None),
        ):
            snapshot = root / f"{number}.json"
            snapshot.write_text(json.dumps({
                "body_markdown": "PostgreSQL version 18.6. Cost 17.47 is not a version.",
                "collection_id": collection_id,
            }), encoding="utf-8")
            articles.append({
                "source": "dev.to", "source_id": str(number), "title": title,
                "published_at": date, "canonical_url": f"https://dev.to/example/{number}",
                "archive_path": snapshot.name, "tags": [],
            })
        (root / "archive-manifest.json").write_text(
            json.dumps({"schema_version": 1, "articles": list(reversed(articles))}), encoding="utf-8"
        )
        catalog = build_catalog(root)
        assert catalog["series"] == [{"id": "dev.to:42", "title": "First article", "count": 2}]
        indexed = {article["id"]: article for article in catalog["publications"]}
        assert indexed["dev.to:1"]["series_id"] == indexed["dev.to:2"]["series_id"] == "dev.to:42"
        assert indexed["dev.to:3"]["series_id"] == ""
        assert indexed["dev.to:1"]["versions"] == ["PostgreSQL 18.6"]
        assert indexed["dev.to:2"]["read_url"] == "https://dev.to/example/2"
        snapshot = root / "1.json"
        snapshot.write_text('{"collection_id": "42"}', encoding="utf-8")
        try:
            build_catalog(root)
        except ValueError as error:
            assert "collection ID" in str(error)
        else:
            raise AssertionError("Malformed source collection must fail explicitly")


if __name__ == "__main__":
    main()
