# Franck Pachot's article archive

This repository preserves articles published across several platforms:

- [DBI Services](https://www.dbi-services.com/blog/) WordPress API snapshots filtered by the exact `By Franck Pachot` article heading; the older HTML exports remain under `2013-2018/`
- [Medium](https://franckpachot.github.io/pages/2018-medium/posts) account export
- [Dev.to](https://dev.to/franckpachot) API snapshots, including source Markdown and rendered HTML when supplied by the API
- [Yugabyte](https://www.yugabyte.com/blog/author/fpachot/) WordPress API snapshots, including rendered article content
- [JAVAPRO](https://javapro.io/author/franckpachot/) WordPress API snapshots, including rendered article content
- [Microsoft Tech Community](https://techcommunity.microsoft.com/users/franckpachot/3595257) HTML snapshots verified against the article's structured author metadata
- [Databases at CERN](https://db-blog.web.cern.ch/users/franck-pachot) Drupal JSON:API snapshots, including rendered article content
- [LinkedIn Articles](https://www.linkedin.com/in/franckpachot/recent-activity/articles/) sanitized JSON snapshots captured from article pages in an authenticated browser; no account or session data is stored

`archive-manifest.json` is the unified, machine-readable inventory. Each entry records its source, stable source ID, title, publication date, canonical URL, local archive path, and tags when available. Source article text is preserved; generated reading pages and navigation notices do not replace it.

Version-sensitive follow-up notes live in [reviews](reviews/README.md). They link
back to the published articles without modifying archived or published content.

## Refresh the archive

Python 3 is the only prerequisite. From the repository root, run:

```shell
python util/archive_articles.py
```

The command discovers current DBI Services, Dev.to, Yugabyte, JAVAPRO, Microsoft Tech Community, and CERN articles; rescans the local Medium export; downloads only snapshots that are not already present; and regenerates the manifest.

For DEV, an existing snapshot is also refreshed when the public listing reports a newer edit or a changed title, so corrections to published articles reach the index during daily updates.

DEV discovery and public-impact collection share the chronological
`/api/articles/latest` listing, verify the requested author, and deduplicate
article IDs across pages. This avoids counting overlapping feed pages as new
publications; a repeated page with no new IDs is reported as an error.

LinkedIn blocks anonymous article discovery and its activity feed omits older articles. Its snapshots are therefore captured separately through `util/capture_linkedin.py`, a localhost-only receiver for article metadata and body HTML extracted in an authenticated browser. The regular archive command inventories those local snapshots, including in `--offline` mode.

Use `--refresh-dbi`, `--refresh-devto`, `--refresh-yugabyte`, `--refresh-javapro`, `--refresh-techcommunity`, or `--refresh-cern` to replace existing snapshots from one source. The corresponding `--skip-*` options avoid contacting that source, while `--offline` rebuilds the manifest entirely from local snapshots.

## Browse the publication index

The searchable index at the [site root](index.html) groups all publications by year, source, database, version, category, and tag. It also provides full-text search across titles, summaries, tags, and archived article text. The generated root page includes crawlable recent article links and structured data; `rss.xml`, `sitemap.xml`, and `robots.txt` support subscription and search-engine discovery.

For Azure-tagged articles without an identified Azure database product, the catalog
also checks the full article for an explicit Azure Database for PostgreSQL mention.
Azure Blob references alone do not add that database badge, and this fallback does
not relabel HorizonDB articles based on later comparisons.

Version filters now use explicit product/version mentions in article text, including linked version names. They do not treat nearby costs, row counts, dates, or hardware specifications as versions, and a mention does not establish tested compatibility or availability of a feature.

Use **Search articles** near the headline to jump directly to the search field. Article source, database, category, and version badges apply filters; the database icons below the timeline also filter results. Dropdown counts reflect all other active filters, leaving an active zero-match choice visible so it can be removed. DEV series can be filtered across years; their labels use the first archived article's title rather than inventing an official collection name. The existing minibook banner remains in its original position.

The [yearly recaps](recap/) cover every publication year in the archive, with source/topic breakdowns, selected source-grounded themes, and the full year's article list. A year selected in the timeline links to its recap; the latest-year recap is the default. Recaps are regenerated by `python util/build_publication_map.py` (or independently with `python util/build_year_recaps.py`) and included in the sitemaps. Available view observations are lifetime counters with their own dates, not views earned during the recap year; missing metrics are not counted as zero.

The publication regression scripts under `util/test_*.py` include frontend behavior checks using Node.js. Those checks cover filter counts, clickable badges, series and URL state; archiving and page generation still require only Python.

Regenerate its browser catalog after refreshing the archive:

```shell
python util/build_publication_map.py
```

The build also renders the CERN JSON snapshots as readable local pages under
`cern/rendered/`, preserving SQL indentation and execution-plan alignment and caching CERN
images under `cern/assets/`. The first build needs access to any uncached images.
Medium exports that reference an archived CERN article gain a full-article link,
without replacing the original Medium text. Medium entries in the publication
index open their original Medium URLs and offer the local Medium export as an
archived copy. CERN entries open the restored CERN archive; a Medium entry is
never redirected to CERN, even when the titles match.

This also rebuilds `rss.xml` with the 50 newest deduplicated publications and `impact.html` from the latest dated observation for each publication under `impact/<source>/`. Platform metrics remain separate: article views are not inferred from impressions, reactions, or public counters.

Authenticated DEV metrics can be refreshed without putting an API key in the repository or command history. Set `BLOG_ARCHIVE_DEVTO_API_KEY` directly in the process environment, then run:

```shell
python util/collect_publication_impact.py --all-devto
```

Without authentication, refresh the public DEV reaction and comment counters for every
article with:

```shell
python util/collect_publication_impact.py --all-devto-public
```

The impact builder merges observations metric by metric, so newer public counters do not
replace older authenticated page-view totals. Newer reaction and comment observations
replace older totals, including authenticated ones.

LinkedIn metrics require an authenticated author browser session and are stored as dated snapshots under `impact/linkedin/`. The unattended daily workflow rebuilds the impact page from available observations but does not access authenticated analytics.

Then open `index.html` or `impact.html` directly, or serve the repository with any static HTTP server.

## Daily publication discovery

The local Copilot automation `Daily publication archive refresh` runs every day at 09:00 local time. It is configured in VS Code's Automations, not stored as a repository schedule. This computer and the local agent host must be running for scheduled execution. Each run uses an isolated worktree based on `master`, checks the supported public sources, adds source-grounded descriptions for new articles, rebuilds generated pages, and runs the regression checks before committing and pushing updates directly to `master`. It never posts, replies, reacts, follows, or changes anything on a social platform.

Local pushes use the computer's existing GitHub authentication and trigger the normal GitHub Pages deployment. Missing credentials, unavailable publication sources, failed validation, or push conflicts are reported rather than treated as successful refreshes.

The automation discovers publications from DBI Services, Dev.to, Yugabyte, JAVAPRO, and Microsoft Tech Community. The historical CERN and Developpez archives are inventoried from their local snapshots because their former public discovery endpoints are no longer available or reliable enough for unattended refreshes. Medium and LinkedIn remain local or authenticated imports, so they are inventoried but cannot be discovered by the unattended job. Curated summaries live under `util/publication_descriptions/`.

The GitHub Actions `Manual publication refresh` workflow is disabled and has no daily schedule, preventing duplicate refreshes. Microsoft Tech Community returned HTTP 403 from a GitHub-hosted runner during verification, so the local automation is the daily execution path. If the manual workflow is enabled and run separately, it requests a Pages build explicitly because pushes made with `GITHUB_TOKEN` do not trigger one automatically.

## Build the agent knowledge base

Recent minibooks include [PostgreSQL Bottleneck Forensics](minibook/postgresql-bottleneck-forensics/), [PostgreSQL to OneLake Pipelines](minibook/postgresql-onelake-pipelines/), [Binding and Prepared Calls](minibook/parameter-binding-and-prepared-calls/), and [JSONB and TOAST Storage](minibook/jsonb-and-toast-storage/). Each adds version-bounded source evidence and a field manual; SQL examples require the stated disposable database, client, extension, and access prerequisites.

`db-skills.md` combines the curated database field manuals with an exhaustive, deduplicated registry of archived publications. The workspace skill at `.github/skills/database-experience/SKILL.md` tells agents when and how to consult it.

Regenerate it after refreshing publications or changing a minibook:

```shell
python3.13 util/build_minibooks.py
python3.13 util/generate_db_skills.py
```

The daily automation performs both steps after publication discovery. It also
collects public DEV counters before rebuilding the publication index so
`impact.html` includes the newest observation in the same run.

The companion [database lab guide](how-to-build-a-db-lab.md) turns the publication method into reproducible PostgreSQL, Oracle Database, YugabyteDB, and MongoDB experiments with shared fixtures and source links.
