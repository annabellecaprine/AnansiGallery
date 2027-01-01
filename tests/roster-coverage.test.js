"use strict";
/* G3 roster coverage canaries (Jan 1, 2027):
   frozen order+ membership while editing, real counts,
   row-open, user-initiated search/filter/sort recompute.
   
   Run: node tests/roster-coverage.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const { disposableCatalogue } = require("./fixtures/disposable-catalogue");

function makeEl(id) {
  return { id: id || "", innerHTML: "", textContent: "", value: "",
    checked: false, hidden: false, disabled: false, offsetHeight: 0,
    scrollTop: 0, isConnected: true, style: { setProperty() {} },
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getAttribute() { return null; }, appendChild() {}, remove() {},
    click() {}, focus() {}, select() {}, scrollIntoView() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    contains() { return false; } };
}
const elements = new Map();
const documentStub = {
  activeElement: null, body: makeEl("body"), documentElement: makeEl("html"),
  getElementById(id) { if (!elements.has(id)) elements.set(id, makeEl(id)); return elements.get(id); },
  querySelector() { return null; }, querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; }, addEventListener() {}
};
documentStub.activeElement = documentStub.body;
const store = new Map();
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox = { console, document: documentStub, navigator: {}, setTimeout,
  clearTimeout, URL, Blob, crypto: globalThis.crypto, isSecureContext: true,
  TextDecoder, TextEncoder, Response,
  DecompressionStream: globalThis.DecompressionStream,
  CompressionStream: globalThis.CompressionStream,
  scrollTo() {}, addEventListener() {},
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null,
                  setItem: (k, v) => store.set(k, String(v)) } };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
assert.strictEqual(typeof AG.overviewCounts, "function");
assert.strictEqual(typeof AG.shellNavigate, "function");
const plain = x => JSON.parse(JSON.stringify(x));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }

const cat = disposableCatalogue();
AG.normalizeCatalogue(cat);
AG.state.cat = cat;
const state = AG.state;
const hero = () => cat.characters.find(c => c.id === "ch-hero");
const partner = () => cat.characters.find(c => c.id === "ch-partner");
const rowOrder = h => [...h.matchAll(/data-roster-row="([^"]+)"/g)].map(m => m[1]);

function resetRoster() {
  state.view = "entities"; state.shell.entityTab = "characters";
  state.universeFilter = "all"; state.search = ""; state.sort = "name";
  state.roster = { priority: "all", issuesOnly: false, missingCategoryId: "",
    dupOnly: false, promptOnly: false };
  state.collSearch = "";
  state.rosterCoverage = { mode: { characters: "cards", ensembles: "cards",
      institutions: "cards" }, frozen: {},
    sort: { ensembles: "name", institutions: "name" },
    filter: { ensembles: "all", institutions: "all" }, institutionSearch: "" };
}

test("cards remain default; coverage toggle present on all three tabs", () => {
  resetRoster();
  let h = AG.entitiesHtml();
  assert(h.includes('data-action="roster-mode" data-kind="characters"'));
  assert(h.includes("✓ ▦ Cards"), "cards default, icon+text");
  assert(!h.includes("data-roster-row"), "no table in cards mode");
  state.shell.entityTab = "ensembles"; h = AG.entitiesHtml();
  assert(h.includes('data-kind="ensembles"'));
  state.shell.entityTab = "institutions"; h = AG.entitiesHtml();
  assert(h.includes('data-kind="institutions"'));
  assert(h.includes("New Institution"), "create form preserved");
});

test("character coverage counts match catalogue, icon+text status", () => {
  resetRoster();
  const rows = AG.characterCoverageRows(cat.characters);
  const hRow = rows.find(r => r.id === "ch-hero");
  const pRow = rows.find(r => r.id === "ch-partner");
  assert.strictEqual(hRow.costume, 2);
  assert.strictEqual(hRow.civilian, 1);
  assert.strictEqual(hRow.total, 4, "distinct placed assets");
  assert.strictEqual(hRow.universe, "Fixture Universe");
  assert.strictEqual(hRow.issues, true);
  assert.strictEqual(hRow.promptStatus, "done");
  assert.strictEqual(pRow.costume, 0);
  assert.strictEqual(pRow.civilian, 0);
  assert.strictEqual(pRow.total, 0);
  assert.strictEqual(pRow.profileStatus, "missing");
  assert.strictEqual(pRow.promptStatus, "noart");
  assert.strictEqual(pRow.issues, false);
  state.rosterCoverage.mode.characters = "coverage";
  const h = AG.rosterHtml();
  assert(h.includes("✓ 2") && h.includes("Costume"));
  assert(h.includes("○ 0 Civilian"), "empty is honest, icon+text");
  assert(h.includes("⚠ Known issues"));
  assert(h.includes("✓ None flagged"));
  assert(h.includes("Profile") && h.includes("Prompt"));
  assert(h.includes("❄ Order frozen while editing"));
  assert(h.includes('data-action="roster-refresh"'));
});

test("frozen order: priority edit updates row in place, never re-sorts", () => {
  resetRoster();
  hero().priority = "High"; partner().priority = "Normal";
  state.sort = "priority";
  state.rosterCoverage.mode.characters = "coverage";
  let h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-hero", "ch-partner"]);
  /* Inline edit under Bradley: High -> Low would re-sort to last. */
  hero().priority = "Low";
  h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-hero", "ch-partner"],
    "row must not move mid-edit");
  assert(h.includes('<option value="Low" selected>▼ Low</option>'),
    "edited value shows in place");
  /* Explicit refresh re-orders. */
  AG.clearRosterFrozen("characters");
  h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-partner", "ch-hero"],
    "refresh applies the sort");
});

test("frozen membership: filter mismatch after edit keeps row until refresh", () => {
  resetRoster();
  hero().priority = "High"; partner().priority = "Normal";
  state.roster.priority = "High";
  state.rosterCoverage.mode.characters = "coverage";
  let h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-hero"]);
  hero().priority = "Low";
  h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-hero"],
    "row must not vanish mid-edit");
  AG.clearRosterFrozen("characters");
  h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), [], "refresh applies the filter");
  assert(h.includes("No characters match"));
});

test("user-initiated search/sort change recomputes; render is read-only", () => {
  resetRoster();
  hero().priority = "High"; partner().priority = "Normal";
  state.rosterCoverage.mode.characters = "coverage";
  const before = JSON.stringify(cat), rev = cat.revision;
  let h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-hero", "ch-partner"], "name sort");
  state.sort = "priority"; /* user changes sort control */
  hero().priority = "Low";
  h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-partner", "ch-hero"],
    "sort change is user-initiated: recompute");
  state.search = "Partner";
  h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-partner"], "search recomputes");
  assert.strictEqual(cat.revision, rev, "render never bumps revision");
  hero().priority = "High";
  assert.strictEqual(JSON.stringify(cat), before,
    "rendering coverage mutates no catalogue records");
});

test("ensemble coverage: members/art/depicted counts, filter+sort controls", () => {
  resetRoster();
  const rows = AG.ensembleCoverageRows(cat.ensembles);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].members, 2);
  assert.strictEqual(rows[0].art, 2, "primary + reference group art");
  assert.strictEqual(rows[0].depicted, 2);
  assert.strictEqual(rows[0].forgeLinked, false);
  state.shell.entityTab = "ensembles";
  state.rosterCoverage.mode.ensembles = "coverage";
  let h = AG.entitiesHtml();
  assert.deepStrictEqual(rowOrder(h), ["e-pairing"]);
  assert(h.includes("○ No Forge link (optional)"));
  assert(h.includes('id="ensemble-coverage-filter"'));
  assert(h.includes('id="ensemble-coverage-sort"'));
  state.rosterCoverage.filter.ensembles = "no-art";
  h = AG.entitiesHtml();
  assert.deepStrictEqual(rowOrder(h), [], "user filter recomputes");
  assert(h.includes('id="ensemble-coverage-filter"'),
    "filter control stays reachable when filtered empty");
});

test("institution coverage: tagged/props/identity counts, search recomputes", () => {
  resetRoster();
  const rows = AG.institutionCoverageRows(cat.institutions);
  assert.strictEqual(rows[0].tagged, 1);
  assert.strictEqual(rows[0].props, 1);
  assert.strictEqual(rows[0].identityFilled, 0);
  assert.strictEqual(rows[0].identityTotal, 5);
  state.shell.entityTab = "institutions";
  state.rosterCoverage.mode.institutions = "coverage";
  let h = AG.entitiesHtml();
  assert.deepStrictEqual(rowOrder(h), ["inst-danger-room"]);
  assert(h.includes("✓ 1") && h.includes("tagged"));
  assert(h.includes("○ Identity 0/5"));
  assert(h.includes('id="institution-coverage-search"'));
  state.rosterCoverage.institutionSearch = "no such place";
  h = AG.entitiesHtml();
  assert.deepStrictEqual(rowOrder(h), [], "user search recomputes");
  assert(h.includes("No institutions match"));
  assert(h.includes('id="institution-coverage-search"'),
    "search control stays reachable when filtered empty");
});

test("row click opens workspace; inline controls never open the row", () => {
  resetRoster();
  state.rosterCoverage.mode.characters = "coverage";
  let h = AG.rosterHtml();
  assert(h.includes('<tr data-roster-row="ch-hero" data-action="open-character"'),
    "character row opens workspace");
  assert(h.includes('data-action="roster-row-control" data-roster-priority="ch-hero"'),
    "priority select guarded from row click");
  assert.strictEqual(typeof AG.actions["roster-row-control"], "function");
  assert.strictEqual(typeof AG.actions["roster-mode"], "function");
  assert.strictEqual(typeof AG.actions["roster-refresh"], "function");
  state.shell.entityTab = "ensembles";
  state.rosterCoverage.mode.ensembles = "coverage";
  h = AG.entitiesHtml();
  assert(h.includes('<tr data-roster-row="e-pairing" data-action="open-ensemble"'));
  state.shell.entityTab = "institutions";
  state.rosterCoverage.mode.institutions = "coverage";
  h = AG.entitiesHtml();
  assert(h.includes('<tr data-roster-row="inst-danger-room" data-action="open-institution"'));
});

test("leaving and re-entering refreshes the frozen snapshot", () => {
  resetRoster();
  hero().priority = "High"; partner().priority = "Normal";
  state.sort = "priority";
  state.rosterCoverage.mode.characters = "coverage";
  let h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-hero", "ch-partner"]);
  hero().priority = "Low";
  AG.shellNavigate("overview");
  AG.shellNavigate("entities", "characters");
  h = AG.rosterHtml();
  assert.deepStrictEqual(rowOrder(h), ["ch-partner", "ch-hero"],
    "re-enter recomputes order");
});

console.log(passed + " roster-coverage tests passed");
