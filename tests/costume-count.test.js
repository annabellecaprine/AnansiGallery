"use strict";
/* Costume/Civilian count canaries (Jan 1, 2027): unit is distinct
   existing characters with at least one existing asset in the
   category. Orphan placements (deleted/merged character, deleted
   asset) inflated Overview to with-Costume 350 > Total 332.
   Run: node tests/costume-count.test.js */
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
assert.strictEqual(typeof AG.metricsSummary, "function");
const plain = x => JSON.parse(JSON.stringify(x));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }


function fresh(mut) {
  const c = disposableCatalogue();
  if (mut) mut(c);
  AG.normalizeCatalogue(c);
  AG.state.cat = c;
  return c;
}
test("character with 2 costume assets counts once (distinct characters)", () => {
  const c = fresh();
  const costumeAssets = c.placements.filter(p =>
    p.collectionType === "character" && p.collectionId === "ch-hero" &&
    p.categoryId === "c-costume").length;
  assert.strictEqual(costumeAssets, 2, "fixture hero has 2 costume assets");
  const n = AG.overviewCounts(c);
  assert.strictEqual(n.characters, 2);
  assert.strictEqual(n.withCostume, 1, "2 costume assets, 1 character");
  assert.strictEqual(n.withCivilian, 1);
  assert(n.characters >= n.withCostume && n.characters >= n.withCivilian,
    "invariant: Total >= with-count");
  const html = AG.overviewHtml();
  assert(html.includes("Characters with Costume art"), "unit labeled");
  assert(html.includes("Characters with Civilian art"), "unit labeled");
});
test("orphan placements cannot push with-count past Total (350 > 332 bug)", () => {
  const c = fresh(c => {
    // placements for deleted/merged characters + a deleted asset:
    // distinct collectionIds, none of them a current character with art
    for (let i = 0; i < 20; i++) c.placements.push({
      id: "orphan-" + i, assetId: "a-costume-1",
      collectionType: "character", collectionId: "ch-deleted-" + i,
      categoryId: "c-costume", isPrimary: false });
    c.placements.push({ id: "orphan-casual", assetId: "a-casual-1",
      collectionType: "character", collectionId: "ch-deleted-casual",
      categoryId: "c-casual", isPrimary: false });
    c.placements.push({ id: "orphan-asset", assetId: "a-deleted",
      collectionType: "character", collectionId: "ch-partner",
      categoryId: "c-costume", isPrimary: false });
    c.placements.push({ id: "orphan-ens", assetId: "a-pairing",
      collectionType: "ensemble", collectionId: "e-deleted",
      categoryId: null, isPrimary: false });
  });
  const n = AG.overviewCounts(c);
  assert.strictEqual(n.withCostume, 1, "orphans excluded, partner's only costume placement is a deleted asset");
  assert.strictEqual(n.withCivilian, 1);
  assert(n.characters >= n.withCostume && n.characters >= n.withCivilian);
  assert.strictEqual(n.ensemblesWithArt, 1, "same invariant for ensembles");
  assert(n.ensembles >= n.ensemblesWithArt);
});
test("metrics envelope uses the same distinct-character definition", () => {
  const c = fresh(c => {
    c.placements.push({ id: "orphan-m", assetId: "a-costume-1",
      collectionType: "character", collectionId: "ch-deleted-m",
      categoryId: "c-costume", isPrimary: false });
  });
  const m = AG.metricsSummary(c);
  assert.strictEqual(m.counts.charactersWithCostume, 1);
  assert.strictEqual(m.counts.charactersWithCivilian, 1);
  assert(m.counts.characters >= m.counts.charactersWithCostume);
});
test("roster + coverage count distinct existing assets per character", () => {
  const c = fresh(c => {
    // duplicate placement row + dangling-asset placement must not inflate
    c.placements.push({ id: "dup-row", assetId: "a-costume-1",
      collectionType: "character", collectionId: "ch-hero",
      categoryId: "c-costume", isPrimary: false });
    c.placements.push({ id: "dangling-row", assetId: "a-deleted",
      collectionType: "character", collectionId: "ch-partner",
      categoryId: "c-casual", isPrimary: false });
  });
  const rows = AG.characterCoverageRows(c.characters);
  const hero = rows.find(r => r.id === "ch-hero");
  const partner = rows.find(r => r.id === "ch-partner");
  assert.strictEqual(hero.costume, 2, "2 distinct costume assets");
  assert.strictEqual(partner.civilian, 0, "deleted asset is not civilian art");
  assert.strictEqual(AG.coverageCounts()["ch-hero|c-costume"], 2);
  assert.strictEqual(AG.coverageCounts()["ch-partner|c-casual"] || 0, 0);
  const gaps = AG.coverageGapRows(c);
  assert(gaps.some(r => r.id === "ch-partner" &&
    r.missing.includes("Casual")), "dangling placement does not close the gap");
});
console.log(passed + " tests passed");
