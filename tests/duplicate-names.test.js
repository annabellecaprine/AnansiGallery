"use strict";
/* Duplicate-name flagging tests (Bradley Dec 26, 2026).
   Exact / likely (normalized) / similar tiers across characters and
   projects, grouped review, Duplicates filter + Duplicates-first sort,
   persisted "not duplicates" ignore pairs. Detection only — nothing
   auto-merges or deletes. Run: node tests/duplicate-names.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

function makeEl(id) {
  return {
    id: id || "", innerHTML: "", textContent: "", value: "", checked: false,
    hidden: false, disabled: false, offsetHeight: 0, scrollTop: 0,
    isConnected: true, style: { setProperty() {} },
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; },
    appendChild() {}, remove() {}, click() {}, focus() {}, select() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    contains() { return false; }
  };
}
const elements = new Map();
const documentStub = {
  activeElement: null, body: makeEl("body"),
  documentElement: makeEl("html"),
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
state.cat = {
  schemaVersion: 1, revision: 906,
  createdAt: "2026-12-26T00:00:00Z", updatedAt: "2026-12-26T00:00:00Z",
  universes: [{ id: "u1", name: "Marvel", sortOrder: 0 },
              { id: "u2", name: "DC", sortOrder: 1 }],
  categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
    folderName: "Costume", sortOrder: 0, isDefault: true }],
  characters: [
    char("c1", "Gwen Stacy", "u1"), char("c2", "Gwen Stacy", "u1"),
    char("c3", "jean grey", "u1"), char("c4", "Jean Grey (Earth-616)", "u1"),
    char("c5", "Miguel O'Hara", "u1"), char("c6", "Miguel OHara", "u1"),
    char("c7", "Felicia Hardy", "u1"), char("c8", "Felicia Hardyy", "u1"),
    char("c9", "Daredevil", "u1"), char("c10", "Unique Person", "u2")],
  characterCategories: [], recipes: [], assets: [], placements: [],
  assetCharacters: [],
  ensembles: [coll("e1", "Gwen Stacy", "u1")],
  projects: [coll("p1", "Daredevil", "u1"), coll("p2", "Daredevil (Release #1)", "u1"),
             coll("p3", "Solo Project", "u2")],
  ensembleMembers: [], projectMembers: [],
  recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
  trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
  deletedRecords: [], deletedProjects: [], lastUndo: null
};
state.connected = true;
state.universeFilter = "all";

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }

test("normalization: case, punctuation, parentheticals, accents", () => {
  assert.strictEqual(AG.dupNormName("  Jean Grey (Earth-616) ", true), "jean grey");
  assert.strictEqual(AG.dupNormName("Miguel O'Hara", false), "miguel ohara");
  assert.strictEqual(AG.dupNormName("The Batman!", false), "batman");
  assert.strictEqual(AG.dupNormName("Oliver & Dinah", false), "oliver and dinah");
});

test("tiers: exact / likely / similar / none, conservative", () => {
  assert.strictEqual(AG.dupNameTier("Gwen Stacy", "Gwen Stacy"), "exact");
  assert.strictEqual(AG.dupNameTier("jean grey", "Jean Grey (Earth-616)"), "likely");
  assert.strictEqual(AG.dupNameTier("Miguel O'Hara", "Miguel OHara"), "likely");
  assert.strictEqual(AG.dupNameTier("Felicia Hardy", "Felicia Hardyy"), "similar");
  assert.strictEqual(AG.dupNameTier("Jean Grey", "Jean M Grey"), "similar");
  assert.strictEqual(AG.dupNameTier("Gwen Stacy", "Peter Parker"), null);
  assert.strictEqual(AG.dupNameTier("May", "Max"), null, "short names not similar");
  assert.strictEqual(AG.dupNameTier("", ""), null);
});

test("grouping: characters, projects, cross-kind; ensembles excluded", () => {
  const groups = AG.duplicateNameGroups();
  const byName = {};
  groups.forEach(g => { byName[g.members[0].name] = g; });
  assert(byName["Gwen Stacy"] && byName["Gwen Stacy"].tier === "exact");
  assert.strictEqual(byName["Gwen Stacy"].members.length, 2,
    "ensemble named Gwen Stacy not grouped");
  assert(byName["Daredevil"].crossKind, "character+projects cross-kind flagged");
  assert.strictEqual(byName["Daredevil"].members.length, 3);
  const counts = AG.duplicateNameData().counts;
  assert.strictEqual(counts.characters, 9);
  assert.strictEqual(counts.projects, 2);
  assert.strictEqual(AG.dupFlagFor("character", "c10"), null);
  assert.strictEqual(AG.dupFlagFor("project", "p3"), null);
});

test("ignore pairs suppress groups and persist by kind:id key", () => {
  assert.strictEqual(AG.dupPairKey("character", "c2", "character", "c1"),
    "character:c1|character:c2");
  state.cat.dupNameIgnore.push(AG.dupPairKey("character", "c1", "character", "c2"));
  state.cat.revision++;
  assert.strictEqual(AG.dupFlagFor("character", "c1"), null);
  assert.strictEqual(AG.duplicateNameData().counts.characters, 7);
  state.cat.dupNameIgnore = []; state.cat.revision++;
  assert(AG.dupFlagFor("character", "c1"), "flag returns when ignore cleared");
});

test("roster: Duplicates filter + Duplicates-first sort + badges", () => {
  state.roster = { priority: "all", issuesOnly: false, missingCategoryId: "", dupOnly: true };
  state.sort = "duplicates"; state.search = "";
  const list = AG.visibleCharacters();
  assert.strictEqual(list.length, 9);
  assert.strictEqual(AG.dupFlagFor("character", list[0].id).tier, "exact", "exact tier first");
  assert(list.findIndex(c => c.name === "Felicia Hardy") >
    list.findIndex(c => c.name === "Gwen Stacy"), "similar after exact");
  const h = AG.rosterHtml();
  assert(h.includes("⧉ Duplicate names only (9)"), "filter toggle with count");
  assert(h.includes("Sort: ⧉ Duplicates first"), "sort option");
  assert(h.includes("⧉ Exact duplicate name ×2"), "card badge text, not color-only");
  state.roster.dupOnly = false; state.sort = "name";
});

test("projects: Duplicates filter + sort + badge; ensembles untouched", () => {
  state.collDupOnly = true; state.collSort = "duplicates"; state.collSearch = "";
  const h = AG.collectionListHtml("project");
  assert(h.includes("⧉ Duplicate names only (2)"), "project toggle count");
  assert(h.includes("Sort: ⧉ Duplicates first"), "project sort option");
  assert(h.includes("⧉ Exact duplicate name ×3"), "cross-kind badge count");
  assert(h.includes("⇄"), "cross-kind marker");
  assert(!h.includes("Solo Project"), "unflagged project filtered out");
  const e = AG.collectionListHtml("ensemble");
  assert(!e.includes("Duplicate names only"), "no dup controls on ensembles");
  state.collDupOnly = false; state.collSort = "name";
});

test("review view: grouped side-by-side, open actions, merge hint, ignore", () => {
  const h = AG.duplicatesHtml();
  assert(h.includes("⧉ Duplicate names"), "heading");
  assert(h.includes("Exact name group") && h.includes("Likely name group"));
  assert(h.includes("spans characters and projects"), "cross-kind explained");
  assert(h.includes('data-action="open-character"'), "open character");
  assert(h.includes('data-action="open-project"'), "open project");
  assert(h.includes("Merge hint"), "merge hint, no auto-merge");
  assert(h.includes('data-action="dup-not-duplicates"'), "not-duplicates action");
  assert(h.includes("Marvel") && h.includes("asset(s)"), "universe + art count");
  assert(!html.includes("dup-auto-merge"), "no auto-merge path");
});

test("sidebar badge counts groups", () => {
  state.view = "roster";
  const h = AG.sidebarHtml();
  assert(h.includes("⧉ Duplicate names"), "nav item");
  assert(h.includes("group(s)"), "badge count");
});

console.log("\n" + passed + " duplicate-names tests passed.");
