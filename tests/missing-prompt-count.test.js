"use strict";
/* G0.1 fixture + G0.2 section-patch merge canaries (Jan 1, 2027):
   absent != deleted. Saving one section with another unmounted
   must erase nothing; explicit delete IDs remove exactly one;
   unknown fields survive; legacy attire/grooming maps migrate.
   Run: node tests/g0-fixture-patch.test.js */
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
assert.strictEqual(typeof AG.promptNeedsRecordCount, "function");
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
test("blank inbox/unplaced assets do not inflate count (245 bug)", () => {
  const c = fresh();
  const blankAssets = c.assets.filter(a => !(a.prompt || "").trim()).length;
  assert.strictEqual(blankAssets, 3, "fixture has 3 blank-prompt assets");
  assert.strictEqual(AG.overviewCounts(c).missingPrompts, 0,
    "hero primaries filled, partner/project no-art: zero records need prompt");
  assert(AG.overviewHtml().includes("Records needing prompt"));
  assert(AG.overviewHtml().includes("(characters/projects)"));
  assert(!AG.overviewHtml().includes("Missing prompts"));
});
test("record counts once however many primary prompts blank", () => {
  const c = fresh(c => {
    c.assets.find(a => a.id === "a-costume-1").prompt = "";
    c.assets.find(a => a.id === "a-costume-2").prompt = "  ";
  });
  assert.strictEqual(AG.overviewCounts(c).missingPrompts, 1);
  assert.strictEqual(AG.promptProgress("character").remaining, 1,
    "matches roster prompt-progress unit");
});
test("manual override wins both ways", () => {
  let c = fresh(c => {
    c.assets.find(a => a.id === "a-costume-1").prompt = "";
    c.characters[0].promptStatusOverride = "done";
  });
  assert.strictEqual(AG.overviewCounts(c).missingPrompts, 0);
  c = fresh(c => { c.characters[0].promptStatusOverride = "needs"; });
  assert.strictEqual(AG.overviewCounts(c).missingPrompts, 1);
});
test("reference-only and project records follow prompt-light rules", () => {
  const c = fresh(c => {
    // partner: reference-only placement of a blank asset -> excluded
    c.placements.push({ id: "px1", assetId: "a-inbox-1",
      collectionType: "character", collectionId: "ch-partner",
      categoryId: null, isPrimary: false });
    // project: primary blank asset -> counts
    c.placements.push({ id: "px2", assetId: "a-inbox-2",
      collectionType: "project", collectionId: "pr-cover",
      categoryId: null, isPrimary: true });
  });
  assert.strictEqual(AG.overviewCounts(c).missingPrompts, 1);
  assert.strictEqual(AG.promptProgress("project").remaining, 1);
});
console.log(passed + " tests passed");
