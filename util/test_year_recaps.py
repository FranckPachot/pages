#!/usr/bin/env python3
"""Focused regression checks for the static annual recaps."""

import html
import json
import re
import shutil
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from uuid import uuid4

from build_year_recaps import CURATED_2026, lifetime_observations, write_year_recaps


def publication(identifier: str, year: int = 2026, **overrides) -> dict:
    return {
        "id": identifier,
        "title": f"Article {identifier}",
        "date": f"{year}-06-15",
        "year": year,
        "source_key": "dev.to",
        "source": "Dev.to",
        "read_url": f"https://dev.to/example/{identifier}",
        "canonical_url": f"https://dev.to/example/{identifier}",
        "summary": f"Archived summary for {identifier}.",
        "databases": ["PostgreSQL"],
        "categories": ["Indexing"],
        "versions": [],
        **overrides,
    }


class Links(HTMLParser):
    def __init__(self, document: str):
        super().__init__()
        self.urls = []
        self.feed(document)

    def handle_starttag(self, tag: str, attrs: list):
        if tag in {"a", "link"}:
            self.urls.extend(value for key, value in attrs if key == "href")


class YearRecapTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(__file__).resolve().parent.parent / f".year-recap-tests-{uuid4().hex}"
        self.root.mkdir()

    def tearDown(self):
        shutil.rmtree(self.root)

    def build(self, publications: list[dict]) -> list[int]:
        return write_year_recaps(self.root, {"publications": publications})

    def page(self, year: int | None = None) -> str:
        directory = self.root / "recap"
        if year is not None:
            directory /= str(year)
        return (directory / "index.html").read_text(encoding="utf-8")

    def snapshot(self, source: str, name: str, records: list[dict], **metadata):
        directory = self.root / "impact" / source
        directory.mkdir(parents=True, exist_ok=True)
        (directory / f"{name}.json").write_text(
            json.dumps({"publications": records, **metadata}), encoding="utf-8"
        )

    def test_every_represented_year_counts_deduplicated_records_and_navigation(self):
        newest = publication("new")
        self.assertEqual(
            self.build([publication("old", 2012), newest, publication("middle", 2024), newest]),
            [2026, 2024, 2012],
        )
        landing = self.page()
        self.assertEqual(re.findall(r'data-year="(\d+)"', landing), ["2026", "2024", "2012"])
        self.assertIn("<dt>Publications</dt><dd>3</dd>", landing)
        self.assertIn('data-total="publications">1</dd>', self.page(2026))
        self.assertIn('rel="prev" href="../2024/index.html"', self.page(2026))
        self.assertNotIn('rel="next"', self.page(2026))
        self.assertIn('rel="prev" href="../2012/index.html"', self.page(2024))
        self.assertIn('rel="next" href="../2026/index.html"', self.page(2024))
        self.assertNotIn('rel="prev"', self.page(2012))
        self.assertNotIn("../2025/index.html", self.page(2026))
        self.assertIn("../../index.html?from=2026&amp;to=2026", self.page(2026))
        self.assertIn('href="../../index.html"', self.page(2026))

    def test_exact_sources_databases_and_overlapping_topic_counts(self):
        self.build([
            publication("a", databases=["PostgreSQL", "MongoDB", "MongoDB"],
                        categories=["Indexing", "Transactions & Consistency", "Indexing"]),
            publication("b", source_key="linkedin", source="LinkedIn",
                        databases=["MongoDB"], categories=["Transactions & Consistency"]),
            publication("c", categories=["Indexing"]),
        ])
        document = self.page(2026)
        for label, count in [
            ("dev.to", 2), ("linkedin", 1), ("PostgreSQL", 2), ("MongoDB", 2),
            ("Indexing", 2), ("Transactions &amp; Consistency", 2),
        ]:
            self.assertIn(f'data-label="{label}" data-count="{count}"', document)
        self.assertIn('data-total="publications">3</dd>', document)
        self.assertIn("multi-label", document)
        self.assertIn("counts overlap", document)
        self.assertIn("2 of 3 archived publications", document)

    def test_local_publication_links_resolve_and_external_primary_stays_original(self):
        local = "SOUG/2026 June.pdf"
        destination = self.root / "SOUG" / "2026 June.pdf"
        destination.parent.mkdir()
        destination.write_text("Fixture", encoding="utf-8")
        percent_path = "dbi-services/rendered/cloud-%e2%98%81/index.html"
        percent_destination = self.root / "dbi-services" / "rendered" / "cloud-%e2%98%81" / "index.html"
        percent_destination.parent.mkdir(parents=True)
        percent_destination.write_text("Fixture", encoding="utf-8")
        self.build([
            publication("local", read_url=local),
            publication("percent", read_url=percent_path),
            publication("external", read_url="https://example.org/original?a=1&b=2",
                        canonical_url="https://example.org/canonical"),
        ])
        page = self.root / "recap" / "2026" / "index.html"
        links = Links(self.page(2026)).urls
        self.assertIn("../../SOUG/2026%20June.pdf", links)
        local_url = next(url for url in links if url.endswith(".pdf"))
        self.assertEqual((page.parent / unquote(urlsplit(local_url).path)).resolve(), destination)
        percent_url = "../../dbi-services/rendered/cloud-%25e2%2598%2581/index.html"
        self.assertIn(percent_url, links)
        self.assertEqual(
            (page.parent / unquote(urlsplit(percent_url).path)).resolve(), percent_destination
        )
        self.assertIn("https://example.org/original?a=1&b=2", links)
        self.assertNotIn("https://example.org/canonical", links)
        self.assertIn("../style.css", links)
        self.assertIn("style.css", Links(self.page()).urls)
        self.assertIn('@import url("../style.css")', (self.root / "recap" / "style.css").read_text())

    def test_full_monthly_list_and_approximate_magazine_dates(self):
        self.build([
            publication("january", date="2026-01-01", source_key="soug", source="SOUG"),
            publication("march", date="2026-03-31"),
            publication("march-2", date="2026-03-01"),
        ])
        document = self.page(2026)
        full_list = document.split('id="articles"', 1)[1]
        self.assertEqual(len(re.findall(r"<li data-publication-id=", full_list)), 3)
        self.assertLess(full_list.index('id="month-03"'), full_list.index('id="month-01"'))
        self.assertIn('datetime="2026-01">January 2026</time>', full_list)
        self.assertNotIn("2026-01-01", full_list)
        self.assertIn("magazine and PDF publication dates may be approximate", document)

    def test_no_readership_claims_from_missing_zero_or_lifetime_metrics(self):
        self.build([
            publication("missing"),
            publication("zero", metrics={"page_views": 0}),
            publication("lifetime", metrics={"page_views": 1234567, "feed_post_impressions": 7654321},
                        collected_at="2026-12-31T10:00:00Z",
                        views_collected_at="2025-01-01T10:00:00Z"),
        ])
        document = self.page(2026)
        self.assertIn('data-total="publications">3</dd>', document)
        self.assertNotIn('id="observations"', document)
        self.assertNotRegex(document.lower(), r"annual views|impressions|unavailable.*0")
        self.assertNotIn("1234567", document)
        self.assertNotIn("7654321", document)
        self.assertNotIn("2026-12-31", document)

    def test_view_date_does_not_follow_fresh_public_counter_or_missing_value(self):
        self.snapshot("devto", "old", [{
            "publication_id": "dev.to:stale", "source": "dev.to",
            "collected_at": "2026-08-31T12:00:00Z", "metrics": {"page_views": 29},
        }])
        self.snapshot("devto-public", "fresh", [{
            "publication_id": "dev.to:stale", "source": "dev.to",
            "collected_at": "2026-12-30T12:00:00Z", "metrics": {"page_views": None},
            "public_counters": {"reactions": 9000, "comments": 2},
        }])
        self.build([publication("dev.to:stale")])
        document = self.page(2026)
        self.assertIn('data-views="29"', document)
        self.assertIn('data-views-observed-at="2026-08-31T12:00:00Z"', document)
        self.assertNotIn("2026-12-30", document)
        self.assertNotIn("9000", document)
        self.assertIn("Lifetime views as observed, not visits earned in 2026", document)
        self.assertIn("does not update an older view observation", document)

    def test_zero_unavailable_and_id_based_year_coverage(self):
        self.snapshot("devto", "observed", [
            {"publication_id": "dev.to:zero", "source": "dev.to",
             "published_at": "2025-01-01", "metrics": {"page_views": 0}},
            {"publication_id": "dev.to:old-year", "source": "dev.to",
             "published_at": "2026-01-01", "metrics": {"page_views": 18}},
            {"publication_id": "dev.to:outside-catalog", "source": "dev.to",
             "metrics": {"page_views": 9999}},
            {"publication_id": "dev.to:missing", "source": "dev.to", "metrics": {},
             "public_counters": {"reactions": 10}},
        ], collected_at="2026-08-31T12:00:00Z")
        self.build([
            publication("dev.to:zero"), publication("dev.to:missing"),
            publication("dev.to:no-snapshot"), publication("dev.to:old-year", 2025),
        ])
        document = self.page(2026)
        self.assertIn('data-view-coverage="1" data-snapshot-coverage="2" '
                      'data-coverage-denominator="3"', document)
        self.assertIn('data-views-available="true" data-views="0"', document)
        self.assertIn('<td>0</td>', document)
        self.assertIn('data-views-available="false"', document)
        self.assertIn('class="unavailable">Unavailable</span>', document)
        self.assertIn("Unavailable does not mean zero", document)
        self.assertNotIn('data-views="9999"', document)
        self.assertNotIn('data-views="18"', document)
        self.assertIn('data-views="18"', self.page(2025))
        self.assertIn("not visits earned in 2025", self.page(2025))

    def test_latest_dated_views_only_and_no_impressions_in_values(self):
        self.snapshot("devto", "first", [{
            "publication_id": "dev.to:a", "source": "dev.to",
            "collected_at": "2026-01-01T00:00:00Z", "metrics": {"page_views": 100},
        }])
        self.snapshot("devto", "second", [{
            "publication_id": "dev.to:a", "source": "dev.to",
            "collected_at": "2026-02-01T00:00:00Z", "metrics": {"page_views": 50},
        }])
        self.snapshot("linkedin", "observed", [{
            "publication_id": "linkedin:b", "source": "linkedin",
            "collected_at": "2026-03-01T00:00:00Z",
            "metrics": {"article_views": 0, "page_views": 777, "feed_post_impressions": 8888},
        }])
        self.build([
            publication("dev.to:a"),
            publication("linkedin:b", source_key="linkedin", source="LinkedIn"),
        ])
        document = self.page(2026)
        self.assertIn('data-views="50"', document)
        self.assertNotIn('data-views="100"', document)
        self.assertIn('data-views-observed-at="2026-02-01T00:00:00Z"', document)
        self.assertIn('data-views="0"', document)
        self.assertNotIn("777", document)
        self.assertNotIn("8888", document)
        self.assertIn('data-observation-source="dev.to"', document)
        self.assertIn('data-observation-source="linkedin"', document)
        self.assertIn("not summed across platforms", document)

    def test_undated_invalid_values_do_not_become_measured_zeros(self):
        self.snapshot("devto", "invalid", [
            {"publication_id": "dev.to:undated", "metrics": {"page_views": 10}},
            {"publication_id": "dev.to:boolean", "metrics": {"page_views": False},
             "collected_at": "2026-08-31"},
            {"publication_id": "dev.to:negative", "metrics": {"page_views": -1},
             "collected_at": "2026-08-31"},
            {"publication_id": "dev.to:bad-date", "metrics": {"page_views": 10},
             "collected_at": '2026-08-31"><script>'},
        ])
        self.build([publication(f"dev.to:{key}")
                    for key in ("undated", "boolean", "negative", "bad-date")])
        document = self.page(2026)
        self.assertIn('data-view-coverage="0"', document)
        self.assertNotIn('data-views="0"', document)
        self.assertNotIn("<script>", document)
        self.assertTrue(all(value["views"] is None
                            for value in lifetime_observations(self.root).values()))

    def test_observed_selections_are_ranked_and_limited_within_each_source(self):
        self.snapshot("devto", "ranked", [{
            "publication_id": f"dev.to:{number}", "source": "dev.to",
            "collected_at": "2026-08-31", "metrics": {"page_views": number},
        } for number in range(1, 8)])
        self.snapshot("linkedin", "ranked", [{
            "publication_id": "linkedin:small", "source": "linkedin",
            "collected_at": "2026-09-14", "metrics": {"article_views": 1},
        }])
        self.build([
            *[publication(f"dev.to:{number}") for number in range(1, 8)],
            publication("linkedin:small", source_key="linkedin", source="LinkedIn"),
        ])
        section = self.page(2026).split('id="observations"', 1)[1].split('id="articles"', 1)[0]
        self.assertEqual(re.findall(r'data-views="(\d+)"', section), ["7", "6", "5", "4", "3", "1"])
        self.assertIn('data-view-coverage="8"', section)
        self.assertIn('data-coverage-denominator="8"', section)
        self.assertIn("7 / 7 archived publication IDs", section)

    def test_escaping_and_safe_link_fallback(self):
        self.snapshot("devto", "escaped", [{
            "publication_id": 'id"><script>', "source": "dev.to",
            "collected_at": "2026-08-31", "metrics": {"page_views": 31},
        }])
        self.build([publication(
            'id"><script>',
            title='A <script>alert("x")</script> & B',
            summary='Summary </p><img src=x onerror="bad">',
            source='Source "quoted" & <unsafe>',
            categories=['Topic <tag> & "quote"'],
            read_url="javascript:alert(1)",
            canonical_url="https://example.org/safe?x=1&y=2",
        )])
        document = self.page(2026)
        self.assertIn(html.escape('A <script>alert("x")</script> & B', quote=True), document)
        self.assertIn(html.escape('Summary </p><img src=x onerror="bad">', quote=True), document)
        self.assertNotIn("<script>", document)
        self.assertNotIn("<img", document)
        self.assertNotIn('href="javascript:', document)
        self.assertIn("https://example.org/safe?x=1&amp;y=2", document)

    def test_curated_2026_narratives_require_all_anchor_articles(self):
        first_title, _, ids = CURATED_2026[0]
        self.build([publication(ids[0])])
        self.assertNotIn(first_title, self.page(2026))
        self.build([publication(identifier) for _, _, identifiers in CURATED_2026
                    for identifier in identifiers])
        document = self.page(2026)
        for title, _, identifiers in CURATED_2026:
            self.assertIn(html.escape(title, quote=True), document)
            for identifier in identifiers:
                self.assertIn(f'data-publication-id="{identifier}"', document)
                self.assertIn(f"Archived summary for {identifier}.", document)
        self.assertIn("not a popularity ranking", document)

    def test_empty_catalog_and_repeatable_build(self):
        self.assertEqual(self.build([]), [])
        self.assertIn("No publication years are available", self.page())
        articles = [publication("a", 2025), publication("b")]
        self.build(articles)
        before = {path.relative_to(self.root): path.read_bytes()
                  for path in (self.root / "recap").rglob("*") if path.is_file()}
        self.build(list(reversed(articles)))
        after = {path.relative_to(self.root): path.read_bytes()
                 for path in (self.root / "recap").rglob("*") if path.is_file()}
        self.assertEqual(before, after)


if __name__ == "__main__":
    unittest.main()
