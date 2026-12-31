(() => {
  "use strict";

  const catalog = window.PUBLICATION_CATALOG;
  const pageSize = 80;
  const state = {
    query: [],
    database: "",
    version: "",
    category: "",
    source: "",
    employment: "",
    series: "",
    yearFrom: catalog.year_min,
    yearTo: catalog.year_max,
    sort: "newest",
    visible: pageSize,
  };
  let searchDraft = "";

  const elements = {
    filters: document.querySelector("#filters"),
    search: document.querySelector("#search"),
    database: document.querySelector("#database"),
    version: document.querySelector("#version"),
    category: document.querySelector("#category"),
    source: document.querySelector("#source"),
    employment: document.querySelector("#employment"),
    series: document.querySelector("#series"),
    sort: document.querySelector("#sort"),
    results: document.querySelector("#results"),
    resultCount: document.querySelector("#result-count"),
    timeline: document.querySelector("#timeline"),
    activeFilters: document.querySelector("#active-filters"),
    emptyState: document.querySelector("#empty-state"),
    loadMore: document.querySelector("#load-more"),
    clearYear: document.querySelector("#clear-year"),
    reset: document.querySelector("#reset-filters"),
    recap: document.querySelector("#year-recap"),
  };

  const sourceNames = Object.fromEntries(
    catalog.publications.map((publication) => [publication.source_key, publication.source]),
  );
  const databaseLogoFiles = {
    "Amazon Aurora": "aurora.svg",
    "Amazon DynamoDB": "dynamodb.svg",
    "Azure Database for PostgreSQL": "azure-database-for-postgresql.png",
    "Azure HorizonDB": "azure-horizondb.png",
    Cassandra: "cassandra.svg",
    CockroachDB: "cockroachdb.svg",
    "Database agnostic": "generic-database.svg",
    Db2: "db2.png",
    DocumentDB: "documentdb.png",
    DuckDB: "duckdb.png",
    "Microsoft SQL Server": "sql-server.svg",
    MongoDB: "mongodb.svg",
    MySQL: "mysql.svg",
    "Oracle Database": "oracle-o.svg",
    PostgreSQL: "postgresql.svg",
    SQLite: "sqlite.svg",
    YugabyteDB: "yugabytedb.svg",
  };
  const databaseColors = catalog.database_colors;
  const seriesById = Object.fromEntries((catalog.series || []).map((series) => [series.id, series]));
  const facetFields = {
    database: "databases",
    version: "versions",
    category: "categories",
    source: "source_key",
    employment: "employment_period",
    series: "series_id",
  };
  const facetDefaults = {
    database: "All databases",
    version: "All version mentions",
    category: "All categories",
    source: "All sources",
    employment: "All companies and dates",
    series: "All series",
  };

  function option(select, value, label) {
    const element = document.createElement("option");
    element.value = value;
    element.textContent = label;
    select.append(element);
  }

  function facetLabel(key, value) {
    if (key === "source") return sourceNames[value] || value;
    if (key === "employment") {
      const period = catalog.employment_periods.find((candidate) => candidate.key === value);
      return period ? `${period.company} · ${period.range}` : value;
    }
    if (key === "series") return seriesById[value]?.title || value;
    return value;
  }

  function updateFacetOptions() {
    Object.entries(facetFields).forEach(([key, field]) => {
      const counts = new Map();
      catalog.publications.filter((publication) => matches(publication, key)).forEach((publication) => {
        const values = Array.isArray(publication[field]) ? publication[field] : [publication[field]];
        values.filter(Boolean).forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
      });
      if (state[key] && !counts.has(state[key])) counts.set(state[key], 0);
      const select = elements[key];
      select.replaceChildren();
      option(select, "", facetDefaults[key]);
      [...counts].sort((left, right) => right[1] - left[1]
        || facetLabel(key, left[0]).localeCompare(facetLabel(key, right[0])))
        .forEach(([value, count]) => option(select, value, `${facetLabel(key, value)} · ${count}`));
      select.value = state[key];
    });
  }

  function databaseLogo(value) {
    const logo = document.createElement("span");
    const key = value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    logo.className = `database-logo database-logo--${key}`;
    logo.setAttribute("aria-hidden", "true");
    const logoFile = databaseLogoFiles[value];
    if (logoFile) {
      const image = document.createElement("img");
      image.src = `home/database-logos/${logoFile}`;
      image.alt = "";
      image.width = 16;
      image.height = 16;
      image.decoding = "async";
      logo.append(image);
    } else {
      logo.classList.add("database-logo--fallback");
    }
    return logo;
  }

  function renderSummary() {
    document.querySelector("#header-count").textContent = catalog.publication_count.toLocaleString();
    document.querySelector("#header-years").textContent = `${catalog.year_min}–${catalog.year_max}`;
  }

  function yearCounts(publications = catalog.publications) {
    return publications.reduce((counts, publication) => {
      counts[publication.year] = (counts[publication.year] || 0) + 1;
      return counts;
    }, {});
  }

  function yearDatabaseCounts(publications = catalog.publications) {
    return publications.reduce((counts, publication) => {
      counts[publication.year] ||= {};
      publication.databases.forEach((database) => {
        counts[publication.year][database] = (counts[publication.year][database] || 0) + 1;
      });
      return counts;
    }, {});
  }

  function renderTimeline(publications = catalog.publications) {
    const counts = yearCounts(publications);
    const databaseCounts = yearDatabaseCounts(publications);
    const maximum = Math.max(...Object.values(counts), 1);
    elements.timeline.replaceChildren();
    for (let year = catalog.year_min; year <= catalog.year_max; year += 1) {
      const count = counts[year] || 0;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "year-bar";
      button.classList.toggle("is-active", state.yearFrom === year && state.yearTo === year);
      button.setAttribute("role", "listitem");
      button.setAttribute("aria-label", `${year}: ${count} publications`);
      const countLabel = document.createElement("span");
      countLabel.className = "year-bar__count";
      countLabel.textContent = count;
      const column = document.createElement("span");
      column.className = "year-bar__column";
      column.style.height = `${Math.max(4, (count / maximum) * 100)}%`;
      Object.entries(databaseCounts[year] || {})
        .sort(([left], [right]) => Object.keys(databaseColors).indexOf(left) - Object.keys(databaseColors).indexOf(right))
        .forEach(([database, mentions]) => {
          const segment = document.createElement("span");
          segment.className = "year-bar__segment";
          segment.style.backgroundColor = databaseColors[database] || databaseColors["Database agnostic"];
          segment.style.flexGrow = mentions;
          segment.title = `${database}: ${mentions} ${mentions === 1 ? "mention" : "mentions"}`;
          column.append(segment);
        });
      const yearLabel = document.createElement("span");
      yearLabel.textContent = year;
      button.append(countLabel, column, yearLabel);
      button.addEventListener("click", () => {
        state.yearFrom = year;
        state.yearTo = year;
        syncControls();
        update();
      });
      elements.timeline.append(button);
    }
    const visibleDatabases = new Set(publications.flatMap((publication) => publication.databases));
    document.querySelector("#timeline-legend").replaceChildren(
      ...Object.entries(databaseColors)
        .filter(([database]) => visibleDatabases.has(database))
        .map(([database, color]) => {
          const item = document.createElement("button");
          item.type = "button";
          item.className = "timeline-legend__item";
          item.style.borderColor = color;
          item.setAttribute("aria-label", `Filter by ${database}`);
          item.setAttribute("aria-pressed", String(state.database === database));
          item.title = database;
          item.addEventListener("click", () => applyFilter("database", database));
          item.append(databaseLogo(database));
          return item;
        }),
    );
  }

  function parseQuery(value) {
    const terms = [];
    const pattern = /"((?:\\.|[^"])*)"|(\S+)/g;
    let match;
    while ((match = pattern.exec(value)) !== null) {
      terms.push((match[1] ?? match[2]).replace(/\\([\\"])/g, "$1"));
    }
    return terms;
  }

  function serializeQuery(terms) {
    return terms.map((term) => (
      /\s/.test(term) ? `"${term.replace(/([\\"])/g, "\\$1")}"` : term
    )).join(" ");
  }

  function effectiveQueryTerms() {
    const draft = searchDraft.trim().replace(/\s+/g, " ");
    return draft ? [...state.query, draft] : state.query;
  }

  function matches(publication, ignoredFacet = "") {
    const terms = effectiveQueryTerms().map((term) => term.toLocaleLowerCase());
    return terms.every((term) => publication.search_text.includes(term))
      && Object.entries(facetFields).every(([key, field]) => {
        if (key === ignoredFacet || !state[key]) return true;
        return Array.isArray(publication[field])
          ? publication[field].includes(state[key]) : publication[field] === state[key];
      })
      && publication.year >= state.yearFrom
      && publication.year <= state.yearTo;
  }

  function filteredPublications() {
    const publications = catalog.publications.filter(matches);
    if (state.sort === "oldest") publications.sort((left, right) => left.date.localeCompare(right.date));
    if (state.sort === "title") publications.sort((left, right) => left.title.localeCompare(right.title));
    if (state.sort === "newest") publications.sort((left, right) => right.date.localeCompare(left.date));
    return publications;
  }

  function applyFilter(key, value) {
    state[key] = value;
    state.visible = pageSize;
    update();
    syncControls();
  }

  function badge(value, modifier, filterKey = modifier, filterValue = value) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = `badge badge--${modifier}`;
    element.textContent = value;
    element.setAttribute("aria-label", `Filter by ${facetLabel(filterKey, filterValue)}`);
    element.setAttribute("aria-pressed", String(state[filterKey] === filterValue));
    element.addEventListener("click", () => applyFilter(filterKey, filterValue));
    return element;
  }

  function sourceBadge(publication) {
    const element = badge(publication.source, "source", "source", publication.source_key);
    const logo = document.createElement("span");
    logo.className = `source-logo source-logo--${publication.source_key}`;
    logo.setAttribute("aria-hidden", "true");
    element.prepend(logo);
    return element;
  }

  function databaseBadge(value) {
    const element = badge(value, "database");
    element.prepend(databaseLogo(value));
    return element;
  }

  function publicationRow(publication) {
    const article = document.createElement("article");
    article.className = "publication";

    const date = document.createElement("time");
    date.className = "publication__date";
    date.dateTime = publication.date;
    date.textContent = publication.date;

    const body = document.createElement("div");
    const title = document.createElement("a");
    title.className = "publication__title";
    title.href = publication.read_url;
    title.textContent = publication.title;
    if (publication.read_url.startsWith("http")) {
      title.target = "_blank";
      title.rel = "noopener";
    }
    body.append(title);
    if (publication.summary) {
      const summary = document.createElement("p");
      summary.className = "publication__summary";
      summary.textContent = publication.summary;
      body.append(summary);
    }
    if (publication.series_id && seriesById[publication.series_id]) {
      const series = seriesById[publication.series_id];
      const link = document.createElement("button");
      link.type = "button";
      link.className = "series-link";
      link.textContent = `Series starting with: ${series.title} · ${series.count} articles`;
      link.setAttribute("aria-label", `Filter series starting with ${series.title}`);
      link.addEventListener("click", () => applyFilter("series", series.id));
      body.append(link);
    }

    const metadata = document.createElement("div");
    metadata.className = "publication__meta";
    metadata.append(sourceBadge(publication));
    publication.databases.slice(0, 3).forEach((value) => metadata.append(databaseBadge(value)));
    publication.versions.slice(0, 2).forEach((value) => {
      const version = badge(value, "version");
      version.title = "Explicit version mention in the article, not verified compatibility or a tested environment.";
      metadata.append(version);
    });
    publication.categories.slice(0, 2).forEach((value) => metadata.append(badge(value, "category")));
    if (publication.snapshot_url) {
      const snapshot = document.createElement("a");
      snapshot.className = "snapshot-link";
      snapshot.href = publication.snapshot_url;
      snapshot.textContent = "Archived copy ↗";
      metadata.append(snapshot);
    }

    article.append(date, body, metadata);
    return article;
  }

  function activeFilterEntries() {
    const entries = [];
    state.query.forEach((term, index) => entries.push([`query:${index}`, `“${term}”`]));
    if (state.database) entries.push(["database", state.database]);
    if (state.version) entries.push(["version", state.version]);
    if (state.category) entries.push(["category", state.category]);
    if (state.source) entries.push(["source", sourceNames[state.source]]);
    if (state.employment) {
      entries.push(["employment", facetLabel("employment", state.employment)]);
    }
    if (state.series) entries.push(["series", `Series: ${facetLabel("series", state.series)}`]);
    if (state.yearFrom !== catalog.year_min || state.yearTo !== catalog.year_max) entries.push(["years", `${state.yearFrom}–${state.yearTo}`]);
    return entries;
  }

  function renderActiveFilters() {
    elements.activeFilters.replaceChildren();
    activeFilterEntries().forEach(([key, label]) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "filter-chip";
      chip.textContent = `${label} ×`;
      chip.addEventListener("click", () => clearFilter(key));
      elements.activeFilters.append(chip);
    });
  }

  function clearFilter(key) {
    if (key.startsWith("query:")) {
      state.query.splice(Number(key.slice("query:".length)), 1);
    }
    if (Object.hasOwn(facetFields, key)) state[key] = "";
    if (key === "years") {
      state.yearFrom = catalog.year_min;
      state.yearTo = catalog.year_max;
    }
    syncControls();
    update();
  }

  function syncControls() {
    elements.search.value = searchDraft;
    elements.database.value = state.database;
    elements.version.value = state.version;
    elements.category.value = state.category;
    elements.source.value = state.source;
    elements.employment.value = state.employment;
    elements.series.value = state.series;
    elements.sort.value = state.sort;
    elements.clearYear.hidden = state.yearFrom === catalog.year_min && state.yearTo === catalog.year_max;
  }

  function updateUrl() {
    const parameters = new URLSearchParams();
    const query = serializeQuery(effectiveQueryTerms());
    if (query) parameters.set("q", query);
    Object.keys(facetFields).forEach((key) => state[key] && parameters.set(key, state[key]));
    if (state.yearFrom !== catalog.year_min) parameters.set("from", state.yearFrom);
    if (state.yearTo !== catalog.year_max) parameters.set("to", state.yearTo);
    if (state.sort !== "newest") parameters.set("sort", state.sort);
    history.replaceState(null, "", `${location.pathname}${parameters.size ? `?${parameters}` : ""}`);
  }

  function update() {
    state.visible = Math.max(pageSize, state.visible);
    const publications = filteredPublications();
    updateFacetOptions();
    elements.resultCount.textContent = publications.length.toLocaleString();
    elements.results.replaceChildren(...publications.slice(0, state.visible).map(publicationRow));
    elements.emptyState.hidden = publications.length !== 0;
    elements.loadMore.hidden = publications.length <= state.visible;
    elements.loadMore.textContent = `Show ${Math.min(pageSize, Math.max(0, publications.length - state.visible))} more`;
    renderActiveFilters();
    renderTimeline(publications);
    const recapYear = state.yearFrom === state.yearTo
      && catalog.publications.some((publication) => publication.year === state.yearFrom)
      ? state.yearFrom : catalog.year_max;
    elements.recap.href = `recap/${recapYear}/`;
    elements.recap.textContent = `${recapYear} recap`;
    updateUrl();
  }

  function readUrlState() {
    const parameters = new URLSearchParams(location.search);
    state.query = parseQuery(parameters.get("q") || "");
    Object.keys(facetFields).forEach((key) => state[key] = parameters.get(key) || "");
    state.yearFrom = Number(parameters.get("from")) || catalog.year_min;
    state.yearTo = Number(parameters.get("to")) || catalog.year_max;
    state.sort = parameters.get("sort") || "newest";
  }

  function bindControls() {
    let searchFrame;
    elements.search.addEventListener("input", () => {
      cancelAnimationFrame(searchFrame);
      searchFrame = requestAnimationFrame(() => {
        searchDraft = elements.search.value;
        state.visible = pageSize;
        update();
      });
    });
    elements.filters.addEventListener("submit", (event) => {
      event.preventDefault();
      cancelAnimationFrame(searchFrame);
      const phrase = elements.search.value.trim().replace(/\s+/g, " ");
      const terms = phrase ? [...state.query, phrase] : state.query;
      state.query = terms.filter((term, index) => (
        terms.findIndex((candidate) => candidate.toLocaleLowerCase() === term.toLocaleLowerCase()) === index
      ));
      searchDraft = "";
      elements.search.value = "";
      state.visible = pageSize;
      update();
    });
    [...Object.keys(facetFields), "sort"].forEach((key) => {
      elements[key].addEventListener("change", () => {
        state[key] = elements[key].value;
        state.visible = pageSize;
        update();
      });
    });
    elements.clearYear.addEventListener("click", () => clearFilter("years"));
    elements.reset.addEventListener("click", () => {
      Object.assign(state, { query: [], database: "", version: "", category: "", source: "", employment: "", series: "", yearFrom: catalog.year_min, yearTo: catalog.year_max, sort: "newest", visible: pageSize });
      searchDraft = "";
      syncControls();
      update();
    });
    elements.loadMore.addEventListener("click", () => {
      state.visible += pageSize;
      update();
    });
    document.querySelector("#search-shortcut").addEventListener("click", (event) => {
      event.preventDefault();
      elements.filters.scrollIntoView({ block: "start" });
      elements.search.focus({ preventScroll: true });
    });
  }

  renderSummary();
  readUrlState();
  syncControls();
  bindControls();
  update();
})();