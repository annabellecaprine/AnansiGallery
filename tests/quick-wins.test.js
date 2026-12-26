"use strict";
/* Quick-wins ergonomics pass tests (heuristic review 1.1-1.8, 2.1, 3.1,
   3.3, 6.1, 6.6). Exercises the real index.html script against a minimal
   DOM: coverage sorts, coverage-cell no-mutate navigation, grid sorts,
   card compression, placement-picker search, universe-filter sync, and
   CSS pins for the layout/gold-hierarchy changes.
   Run: node tests/quick-wins.test.js */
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

const DEFS = ["costume", "action", "casual", "dinner", "beach-pool"].map((k, i) => ({
  id: "cat-" + k, key: k, label: k[0].toUpperCase() + k.slice(1),
  folderName: k, sortOrder: i, isDefault: true
}));
DEFS.push({ id: "cat-custom", key: "custom", label: "Custom",
  folderName: "Custom", sortOrder: 5, isDefault: false });

function char(id, name, priority) {
  return { id, universeId: "u1", name, alias: "", baseDescription: "",
    priority: priority || "Normal", coverAssetId: null, sortOrder: 0,
    knownGenerationIssues: false, generationIssueNotes: "" };
}
function placement(id, charId, catId) {
  return { id, assetId: "a-" + id, collectionType: "character",
    collectionId: charId, categoryId: catId, isPrimary: true };
}
function asset(id) {
  return { id: "a-" + id, title: id, originalFilename: id + ".png",
    localRelativePath: "x/" + id + ".png", hostedUrl: "", prompt: "",
    recipeId: null, tags: [], notes: "", contentHash: "h-" + id,
    format: "png", width: 10, height: 10, fileSize: 9, favorite: false,
    reviewState: "unreviewed", importedAt: "2026-12-25T00:00:00Z",
    updatedAt: "2026-12-25T00:00:00Z", fileTrashed: false, trashRelativePath: "" };
}
/* A: 4 defaults (missing 1) · B: 3 defaults High (missing 2) ·
   C: 0 (missing 5) · D: 4 defaults + custom (missing 1, coveredAll 5) */
const placements = [];
[["A", ["costume", "action", "casual", "dinner"]],
 ["B", ["costume", "action", "casual"]],
 ["D", ["costume", "action", "casual", "dinner", "custom"]]].forEach(([who, cats]) => {
  cats.forEach(c => placements.push(placement(who + "-" + c, "ch" + who, "cat-" + c)));
});
state.cat = {
  schemaVersion: 1, revision: 539,
  createdAt: "2026-12-25T00:00:00Z", updatedAt: "2026-12-25T00:00:00Z",
  universes: [{ id: "u1", name: "Marvel", sortOrder: 0 },
              { id: "u2", name: "DC Comics", sortOrder: 1 }],
  categoryDefs: DEFS,
  characters: [char("chA", "Alpha"), char("chB", "Bravo", "High"),
               char("chC", "Charlie"), char("chD", "Delta")],
  characterCategories: placements.map((p, i) => ({
    characterId: p.collectionId, categoryId: p.categoryId, sortOrder: i })),
  recipes: [], assets: placements.map(p => asset(p.id)),
  placements, assetCharacters: [],
  ensembles: [], projects: [], ensembleMembers: [], projectMembers: [],
  recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
  trashedAssets: [], nearDupIgnore: [], deletedRecords: [], lastUndo: null
};
state.connected = true;

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }
function names(rows) { return rows.map(r => r.character.name).join(","); }

test("coverage Closest to complete: fewest missing, covered tiebreak, priority", () => {
  state.coverage = { universe: "all", priority: "all", issuesOnly: false, sort: "closest" };
  assert.strictEqual(names(AG.coverageRows().rows), "Delta,Alpha,Bravo,Charlie");
});
test("coverage Most categories covered", () => {
  state.coverage.sort = "covered";
  assert.strictEqual(names(AG.coverageRows().rows), "Delta,Alpha,Bravo,Charlie");
  const d = AG.coverageRows().rows[0];
  assert.strictEqual(d.coveredAll, 5);
  assert.strictEqual(d.coveredDefaults, 4);
});
test("coverage Most missing unchanged", () => {
  state.coverage.sort = "missing";
  assert.strictEqual(names(AG.coverageRows().rows), "Charlie,Bravo,Alpha,Delta");
});
test("coverage cell click navigates without mutating the catalogue", () => {
  const beforeCats = state.cat.characterCategories.length;
  const beforeRev = state.cat.revision;
  const el = { getAttribute: k => (k === "data-char" ? "chC" : "cat-dinner") };
  AG.actions["coverage-cell"](el);
  assert.strictEqual(state.view, "character");
  assert.strictEqual(state.characterId, "chC");
  assert.strictEqual(state.categoryId, "cat-dinner");
  assert.strictEqual(state.cat.characterCategories.length, beforeCats,
    "unassigned category NOT assigned by navigation");
  assert.strictEqual(state.cat.revision, beforeRev, "no save/mutation");
});
test("character page shows unassigned active category as provisional tab", () => {
  const h = AG.characterHtml();
  assert(h.includes("not assigned yet"), "provisional tab labelled");
  assert(h.includes('id="category-section"'), "scroll target present");
  assert(h.includes("first import or placement assigns it"), "assign-on-placement explained");
});
test("grid sort defaults to numeric title; filename/size honored per grid", () => {
  const list = [
    { title: "Young Justice — 043", originalFilename: "b.png", fileSize: 5, importedAt: "2026-01-03" },
    { title: "Young Justice — 002", originalFilename: "a.png", fileSize: 50, importedAt: "2026-01-01" },
    { title: "Young Justice — 010", originalFilename: "c.png", fileSize: 15, importedAt: "2026-01-02" }
  ];
  assert.deepStrictEqual(AG.sortGridAssets(list, "project:p1").map(a => a.title),
    ["Young Justice — 002", "Young Justice — 010", "Young Justice — 043"]);
  state.gridSorts["project:p1"] = "filename";
  assert.deepStrictEqual(AG.sortGridAssets(list, "project:p1").map(a => a.originalFilename),
    ["a.png", "b.png", "c.png"]);
  state.gridSorts["project:p1"] = "size";
  assert.deepStrictEqual(AG.sortGridAssets(list, "project:p1").map(a => a.fileSize),
    [50, 15, 5]);
  assert.strictEqual(AG.gridSortFor("project:other"), "title", "per-grid isolation");
});
test("character card: Normal badge suppressed, one-line categories, total merged", () => {
  const h = AG.characterCardHtml(state.cat.characters[0]);
  assert(!h.includes("Normal priority"), "no Normal badge");
  assert(h.includes("Marvel · 🖼 4 total"), "total merged into universe line");
  assert(h.includes("Costume 1"), "filled category in line: " + h);
  assert(!h.includes("Beach-pool: 0") && !h.includes('class="chip empty"'),
    "no dashed zero chips");
  const high = AG.characterCardHtml(state.cat.characters[1]);
  assert(high.includes("▲ High priority"), "High badge kept with glyph");
});
test("placement picker search filters and keeps current selection", () => {
  const filtered = AG.placementCharOptionsHtml("brav", null);
  assert(filtered.includes("Bravo") && !filtered.includes("Alpha"));
  const kept = AG.placementCharOptionsHtml("brav", "chA");
  assert(kept.includes("Alpha") && kept.includes("Bravo"), "selection never filtered out");
});
test("universe filter from detail stays put and syncs Search + Coverage", () => {
  state.view = "project"; state.projectId = "p-none";
  const el = { getAttribute: () => "u2" };
  AG.actions["filter-universe"](el);
  assert.strictEqual(state.view, "project", "not ejected to roster");
  assert.strictEqual(state.universeFilter, "u2");
  assert.strictEqual(state.retrieval.universe, "u2");
  assert.strictEqual(state.coverage.universe, "u2");
});
test("CSS pins: layout cap, sidebar, coverage table, gold hierarchy", () => {
  assert(html.includes("max-width:min(1760px,97vw)"), "1.1 cap raised");
  assert(html.includes("grid-template-columns:220px 1fr"), "1.1 sidebar 220");
  assert(html.includes("table-layout:fixed"), "1.8 fixed coverage table");
  assert(html.includes("button:disabled{background:var(--panel2)"), "1.6 flat disabled");
  assert(!html.includes(".tab.active{background:var(--gold)"), "1.6 selected tab not gold-filled");
  assert(!html.includes(".toggle-on{background:var(--gold)"), "1.6 toggle not gold-filled");
  assert(html.includes("aspect-ratio:1/1"), "1.3 square covers");
  assert(html.includes(".uni-row:hover .uni-edit"), "1.4 hover pencils");
});

console.log("\n" + passed + " quick-wins tests passed.");
