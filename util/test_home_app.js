"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class Element {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.style = {};
    this.value = "";
    this.className = "";
    this.classList = {
      add: (...names) => { this.className += ` ${names.join(" ")}`; },
      toggle: (name, enabled) => { if (enabled) this.className += ` ${name}`; },
    };
  }

  set textContent(value) { this.text = String(value); this.children = []; }
  get textContent() { return (this.text || "") + this.children.map((child) => child.textContent).join(""); }
  append(...children) { this.children.push(...children); }
  prepend(...children) { this.children.unshift(...children); }
  replaceChildren(...children) { this.children = []; this.text = ""; this.append(...children); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
  fire(name) { for (const callback of this.listeners[name] || []) callback({ preventDefault() {} }); }
  scrollIntoView() { this.scrolled = true; }
  focus() { this.focused = true; }
}

function publication(id, overrides) {
  return {
    id, title: id, date: "2026-01-01", year: 2026,
    read_url: `https://example.com/${id}`, snapshot_url: "", summary: "",
    databases: ["PostgreSQL"], versions: ["PostgreSQL 18"],
    categories: ["Indexing"], source_key: "dev.to", source: "Dev.to",
    employment_period: "a", search_text: "foo", series_id: "",
    ...overrides,
  };
}

const publications = [
  publication("first", { series_id: "dev.to:42" }),
  publication("second", { series_id: "dev.to:42", versions: ["PostgreSQL 17"] }),
  publication("oracle", { year: 2025, date: "2025-01-01", databases: ["Oracle Database"], versions: ["Oracle 19c"], source_key: "linkedin", source: "LinkedIn" }),
  publication("medium", { search_text: "bar", categories: ["Performance"], source_key: "medium", source: "Medium" }),
  publication("sqlite", { search_text: "bar", databases: ["SQLite"], versions: [] }),
];

function app(search = "") {
  const ids = [
    "filters", "search", "database", "version", "category", "source", "employment", "series", "sort",
    "results", "result-count", "timeline", "active-filters", "empty-state", "load-more", "clear-year",
    "reset-filters", "header-count", "header-years", "timeline-legend", "search-shortcut", "year-recap",
  ];
  const elements = Object.fromEntries(ids.map((id) => [id, new Element()]));
  const location = { pathname: "/", search };
  const context = {
    window: { PUBLICATION_CATALOG: {
      publications, publication_count: publications.length, year_min: 2025, year_max: 2026,
      database_colors: { PostgreSQL: "#369", "Oracle Database": "#c00", SQLite: "#357" },
      employment_periods: [{ key: "a", company: "Example", range: "2025–2026" }],
      series: [{ id: "dev.to:42", title: "First article", count: 2 }],
    } },
    document: { querySelector: (selector) => elements[selector.slice(1)], createElement: (tag) => new Element(tag) },
    location, URLSearchParams,
    history: { replaceState: (_state, _title, value) => { location.search = new URL(value, "https://example.com").search; } },
    requestAnimationFrame: (callback) => { callback(); return 1; },
    cancelAnimationFrame() {},
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "home", "app.js"), "utf8"), context);
  return { elements, location };
}

function descendants(element) {
  return element.children.flatMap((child) => [child, ...descendants(child)]);
}

function choose(elements, id, value) {
  elements[id].value = value;
  elements[id].fire("change");
}

const { elements, location } = app();
assert.equal(elements["result-count"].textContent, "5");
elements["search-shortcut"].fire("click");
assert.equal(elements.filters.scrolled, true);
assert.equal(elements.search.focused, true);
const badges = () => descendants(elements.results).filter((element) => element.className.startsWith("badge "));
assert.ok(badges().every((badge) => badge.tagName === "BUTTON" && badge.type === "button"));
badges().find((badge) => badge.className === "badge badge--source" && badge.textContent.includes("Dev.to")).fire("click");
assert.equal(elements["result-count"].textContent, "3");
assert.equal(elements.source.value, "dev.to");
assert.ok(!elements.database.children.some((option) => option.value === "Oracle Database"));
badges().find((badge) => badge.className === "badge badge--database" && badge.textContent.includes("PostgreSQL")).fire("click");
assert.equal(elements["result-count"].textContent, "2");
assert.ok(elements.source.children.some((option) => option.value === "medium" && option.textContent.endsWith("· 1")));
choose(elements, "version", "PostgreSQL 18");
assert.equal(elements["result-count"].textContent, "1");
assert.ok(elements.version.children.some((option) => option.value === "PostgreSQL 17" && option.textContent.endsWith("· 1")));
assert.ok(badges().find((badge) => badge.className === "badge badge--version").title.includes("not verified"));
elements.search.value = "does-not-match";
elements.search.fire("input");
assert.equal(elements["result-count"].textContent, "0");
assert.equal(elements["empty-state"].hidden, false);
assert.ok(elements.version.children.some((option) => option.value === "PostgreSQL 18" && option.textContent.endsWith("· 0")));
assert.equal(elements.version.value, "PostgreSQL 18");
elements["reset-filters"].fire("click");
assert.equal(elements["result-count"].textContent, "5");
assert.equal(location.search, "");
const series = descendants(elements.results).find((element) => element.className === "series-link");
series.fire("click");
assert.equal(elements["result-count"].textContent, "2");
assert.equal(elements.series.value, "dev.to:42");
assert.equal(new URLSearchParams(location.search).get("series"), "dev.to:42");
elements["active-filters"].children.find((chip) => chip.textContent.startsWith("Series:")).fire("click");
assert.equal(elements["result-count"].textContent, "5");
assert.equal(elements.series.value, "");
const linked = app("?series=dev.to%3A42&version=PostgreSQL+17");
assert.equal(linked.elements["result-count"].textContent, "1");
assert.equal(linked.elements.series.value, "dev.to:42");
assert.equal(linked.elements.version.value, "PostgreSQL 17");
assert.equal(linked.elements["year-recap"].href, "recap/2026/");
const previousYear = app("?from=2025&to=2025");
assert.equal(previousYear.elements["year-recap"].href, "recap/2025/");
assert.equal(previousYear.elements["year-recap"].textContent, "2025 recap");
previousYear.elements["clear-year"].fire("click");
assert.equal(previousYear.elements["year-recap"].href, "recap/2026/");
assert.equal(app("?from=2099&to=2099").elements["year-recap"].href, "recap/2026/");
elements["timeline-legend"].children.find((button) => button.attributes["aria-label"] === "Filter by SQLite").fire("click");
assert.equal(elements["result-count"].textContent, "1");
assert.equal(elements.database.value, "SQLite");
console.log("PASS: badge and series filters, disjunctive contextual counts, empty selections, reset, URL state and search focus");
