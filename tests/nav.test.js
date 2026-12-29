"use strict";
/* Nav restructure tests (Bradley Dec 25, 2026; heuristic review 6.2).
   Collections + Coverage at the top of the sidebar; clicking a universe
   lands on an explicit Characters | Ensembles | Projects tab view with
   counts, remembering the last-used tab. Exercises the real index.html
   script against a minimal DOM.
   Run: node tests/nav.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

function makeEl(id) {
  return {
    id: id || "", innerHTML: "", textContent: "", value: "", checked: false,
    hidden: false, disabled: false, offsetHeight: 0, scrollTop: 0,
    isConnected: true, focused: false, style: { setProperty() {} },
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; },
    appendChild() {}, remove() {}, click() {},
    focus() { this.focused = true; documentStub.activeElement = this; },
    select() {}, querySelector() { return null; },
    querySelectorAll() { return []; }, contains() { return false; }
  };
}
const elements = new Map();
const documentStub = {
  activeElement: null, body: makeEl("body"),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; },
  addEventListener() {}
};
documentStub.activeElement = documentStub.body;
const store = new Map();
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox = {
  console, document: documentStub, navigator: {},
  setTimeout, clearTimeout, URL, Blob, crypto: globalThis.crypto,
  isSecureContext: true, scrollTo() {}, addEventListener() {},
  localStorage: {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const state = AG.state;

function char(id, name, universeId) {
  return { id, universeId, name, alias: "", baseDescription: "",
    priority: "Normal", coverAssetId: null, sortOrder: 0,
    knownGenerationIssues: false, generationIssueNotes: "" };
}
function coll(id, name, universeId) {
  return { id, name, universeId, description: "", coverAssetId: null, sortOrder: 0 };
}
/* JLA: 2 characters, 1 ensemble, 3 projects. DC: 1 character, 0/1.
   Unassigned: 1 character, 1 ensemble, 0 projects. */
state.cat = {
  schemaVersion: 1, revision: 539,
  createdAt: "2026-12-25T00:00:00Z", updatedAt: "2026-12-25T00:00:00Z",
  universes: [{ id: "u-jla", name: "JLA", sortOrder: 0 },
              { id: "u-dc", name: "DC Comics", sortOrder: 1 }],
  categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
    folderName: "Costume", sortOrder: 0, isDefault: true }],
  characters: [char("c1", "Alpha", "u-jla"), char("c2", "Bravo", "u-jla"),
               char("c3", "Charlie", "u-dc"), char("c4", "Delta", null)],
  characterCategories: [], recipes: [], assets: [], placements: [],
  assetCharacters: [],
  ensembles: [coll("e1", "League", "u-jla"), coll("e2", "Orphans", null)],
  projects: [coll("p1", "Watchtower", "u-jla"), coll("p2", "Gala", "u-jla"),
             coll("p3", "Crisis", "u-jla"), coll("p4", "Gotham", "u-dc")],
  ensembleMembers: [], projectMembers: [],
  recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
  trashedAssets: [], nearDupIgnore: [], deletedRecords: [], lastUndo: null
};
state.connected = true;

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }
function el(id) { return { getAttribute: () => id }; }
function orderOf(haystack, needles) {
  const idx = needles.map(n => haystack.indexOf(n));
  idx.forEach((v, i) => assert(v >= 0, "missing: " + needles[i]));
  for (let i = 1; i < idx.length; i++)
    assert(idx[i] > idx[i - 1],
      "order: " + needles[i - 1] + " before " + needles[i]);
}

test("sidebar groups Library, Create, Audit, then universe filter", () => {
  state.view = "roster"; state.universeFilter = "all";
  const h = AG.sidebarHtml();
  orderOf(h, ["📚 Library / Collections", "👤 Characters",
    "👥 Ensembles", "🗂 Projects", "👔 Wardrobe", "🔎 Search", "📥 Inbox",
    "✨ Create", "🧩 Prompt Builder", "📋 Build queue",
    "🩺 Audit", "▦ Coverage", "🩺 Profile readiness",
    "🔀 Prompt migration", "⚠ Known issues", "⧉ Duplicate names",
    "🛠 Maintenance", "🌐 Universe filter", "All characters",
    "DC Comics", "JLA", "Unassigned"]);
  assert(!h.includes("Library health"), "maintenance lives under Audit");
});

test("universe filters sort A-Z case-insensitively, All first", () => {
  const original = state.cat.universes;
  state.cat.universes = [
    { id: "u-zeta", name: "zeta", sortOrder: 0 },
    { id: "u-alpha", name: "Alpha", sortOrder: 99 },
    { id: "u-beta", name: "beta", sortOrder: 1 },
    { id: "u-dc", name: "DC Comics", sortOrder: 50 }
  ];
  try {
    assert.deepStrictEqual(
      AG.sortedUniverses().map(u => u.name),
      ["Alpha", "beta", "DC Comics", "zeta"]);
    state.view = "roster"; state.universeFilter = "all";
    orderOf(AG.sidebarHtml(),
      ["All characters", "Alpha", "beta", "DC Comics", "zeta", "Unassigned"]);
    orderOf(AG.searchHtml(),
      ["All universes", "Alpha", "beta", "DC Comics", "zeta",
       "Inbox / unassigned universe"]);
    orderOf(AG.coverageHtml(),
      ["All universes", "Alpha", "beta", "DC Comics", "zeta", "Unassigned"]);
  } finally {
    state.cat.universes = original;
  }
});

test("Create and Audit active states stay on their own nav items", () => {
  for (const [view, action] of [
    ["builder", "nav-builder"],
    ["queue", "nav-queue"],
    ["profile-audit", "nav-profile-audit"],
    ["coverage", "nav-coverage"],
    ["migration", "nav-migration"],
    ["issues", "nav-issues"],
    ["duplicates", "nav-duplicates"],
    ["maintenance", "nav-maintenance"]
  ]) {
    state.view = view;
    const h = AG.sidebarHtml();
    const active = h.match(new RegExp(
      'class="uni-item active" data-action="' + action +
      '" aria-pressed="true"'));
    assert(active, view + " marks " + action + " active");
    assert.strictEqual(
      (h.match(/class="uni-item active" data-action="(?:nav-|open-inbox)/g) || []).length,
      1, view + " has exactly one active nav item");
  }
  state.view = "roster";
});

test("universe tab counts are per-universe and accurate", () => {
  state.universeFilter = "u-jla";
  assert.strictEqual(JSON.stringify(AG.universeTabCounts()),
    JSON.stringify({ characters: 2, ensembles: 1, projects: 3 }));
  state.universeFilter = "unassigned";
  assert.strictEqual(JSON.stringify(AG.universeTabCounts()),
    JSON.stringify({ characters: 1, ensembles: 1, projects: 0 }));
  const tabs = AG.universeTabsHtml("projects");
  assert(tabs.includes("👤 Characters") && tabs.includes("(1)"), "char count");
  assert(tabs.includes("✓ 🗂 Projects") && tabs.includes("(0)"),
    "active tab checkmarked with count");
  assert(tabs.includes('aria-pressed="true"'), "active tab pressed");
  state.universeFilter = "all";
  assert.strictEqual(AG.universeTabsHtml("characters"), "",
    "no tabs when unscoped");
});

test("headings name universe and kind: JLA — Projects", () => {
  state.universeFilter = "u-jla";
  assert.strictEqual(AG.rosterTitle(), "JLA — Characters");
  assert.strictEqual(AG.collectionListTitle("ensemble"), "JLA — Ensembles");
  assert.strictEqual(AG.collectionListTitle("project"), "JLA — Projects");
  const h = AG.collectionListHtml("project");
  assert(h.includes("JLA — Projects"), "heading in list html");
  assert(h.includes("universe-tabs"), "tabs rendered above list");
  state.universeFilter = "all";
  assert.strictEqual(AG.rosterTitle(), "All characters");
  assert.strictEqual(AG.collectionListTitle("project"), "Projects");
});

test("clicking a universe lands on last-used tab and remembers switches", () => {
  state.view = "search"; state.universeTab = "characters";
  AG.actions["filter-universe"](el("u-jla"));
  assert.strictEqual(state.view, "roster", "default tab = characters");
  assert.strictEqual(state.universeFilter, "u-jla");
  assert.strictEqual(state.retrieval.universe, "u-jla", "search sync kept");
  assert.strictEqual(state.coverage.universe, "u-jla", "coverage sync kept");
  AG.actions["universe-tab"](el("projects"));
  assert.strictEqual(state.view, "projects");
  assert.strictEqual(state.universeTab, "projects");
  assert.strictEqual(store.get("anansigallery.universeTab"), "projects",
    "last tab persisted");
  /* Wander off to Coverage, click another universe: projects again. */
  state.view = "coverage";
  AG.actions["filter-universe"](el("u-dc"));
  assert.strictEqual(state.view, "projects", "remembered tab reopens");
  assert.strictEqual(state.universeFilter, "u-dc");
  AG.actions["universe-tab"](el("ensembles"));
  assert.strictEqual(state.view, "ensembles");
  assert.strictEqual(store.get("anansigallery.universeTab"), "ensembles");
});

test("universe click from a detail page filters in place (no eject, 6.1)", () => {
  state.view = "project"; state.projectId = "p1";
  AG.actions["filter-universe"](el("u-jla"));
  assert.strictEqual(state.view, "project", "stays on detail");
  assert.strictEqual(state.universeFilter, "u-jla");
  assert.strictEqual(state.retrieval.universe, "u-jla");
  assert.strictEqual(state.coverage.universe, "u-jla");
});

test("All characters and nav-characters reset scope to full roster", () => {
  state.view = "projects"; state.universeFilter = "u-jla";
  AG.actions["filter-universe"](el("all"));
  assert.strictEqual(state.view, "roster");
  assert.strictEqual(state.universeFilter, "all");
  assert.strictEqual(state.universeTab, "characters");
  state.view = "ensembles"; state.universeFilter = "u-dc";
  AG.actions["nav-characters"]();
  assert.strictEqual(state.view, "roster");
  assert.strictEqual(state.universeFilter, "all");
  assert.strictEqual(state.coverage.universe, "all");
});

test("clear-universe-filter stays on same kind, unscoped", () => {
  state.view = "projects"; state.universeFilter = "u-jla";
  AG.actions["clear-universe-filter"]();
  assert.strictEqual(state.view, "projects");
  assert.strictEqual(state.universeFilter, "all");
});

test("empty universe kind offers next action, not a dead end", () => {
  state.universeFilter = "unassigned"; state.collSearch = "";
  const h = AG.collectionListHtml("project");
  assert(h.includes("No projects match"), "empty state shown");
  assert(h.includes('data-action="add-collection"'), "create offered");
  assert(h.includes('data-action="clear-universe-filter"'), "show-all offered");
  assert(h.includes("Unassigned — Projects"), "heading explicit");
});

test("nav entry points update remembered tab", () => {
  AG.actions["nav-ensembles"]();
  assert.strictEqual(state.view, "ensembles");
  assert.strictEqual(state.universeTab, "ensembles");
  AG.actions["nav-projects"]();
  assert.strictEqual(state.view, "projects");
  assert.strictEqual(state.universeTab, "projects");
});

test("CSS pins: segmented tabs, active not gold-filled", () => {
  assert(html.includes(".universe-tabs{"), "tabs container");
  assert(html.includes(".universe-tab.active{background:var(--panel3)"),
    "active tab panel fill + border, not gold fill (1.6 hierarchy)");
  assert(!html.includes(".universe-tab.active{background:var(--gold)"),
    "no gold-filled tab");
});

console.log("\n" + passed + " nav tests passed.");
