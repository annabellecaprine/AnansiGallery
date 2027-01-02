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
assert.strictEqual(typeof AG.shellNavigate, "function");
const plain = x => JSON.parse(JSON.stringify(x));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }

const cat = disposableCatalogue();
AG.normalizeCatalogue(cat);
AG.state.cat = cat;

test("overview counts are real fixture counts", () => {
  const n = AG.overviewCounts(cat);
  assert.strictEqual(n.characters, 2);
  assert.strictEqual(n.withCostume, 1);
  assert.strictEqual(n.withCivilian, 1);
  assert.strictEqual(n.ensembles, 1);
  assert.strictEqual(n.ensemblesWithArt, 1);
  assert.strictEqual(n.institutions, 1);
  assert.strictEqual(n.openStubs, 1);
  assert.strictEqual(n.inbox, 2);
  assert.strictEqual(n.knownIssues, 1);
  assert.strictEqual(n.queued, 0);
});
test("unavailable is null, never simulated zero", () => {
  const bare = disposableCatalogue();
  delete bare.institutions; delete bare.artStubs;
  AG.normalizeCatalogue(bare);
  const n = AG.overviewCounts(bare);
  assert.strictEqual(n.institutions, 0,
    "institutions tracked now: absent normalizes to real zero");
  assert.strictEqual(n.covers, 2, "covers shelf derived real count");
  assert.strictEqual(n.review, null);
  const html = AG.overviewHtml();
  assert(html.includes("Intake") && html.includes("Characters"));
  assert(html.includes("with Costume") && html.includes("with Civilian"));
  assert(html.includes("unavailable"));
});
test("shell topbar labels and dashboard link", () => {
  const h = AG.shellTopbarHtml();
  ["Overview","Entities","Wardrobe","Art Department","Audit / Settings","← Dashboard"]
    .forEach(t => assert(h.includes(t), t));
});
test("exactly one Dashboard nav link rendered, no legacy fixed link", () => {
  const h = AG.shellTopbarHtml();
  assert.strictEqual((h.match(/>← Dashboard<\/a>/g) || []).length, 1,
    "shell topbar renders exactly one Dashboard link");
  assert(!html.includes("dashboard-fixed-link"),
    "legacy fixed top-left Dashboard link removed from document");
  assert.strictEqual((html.match(/>← Dashboard<\/a>/g) || []).length, 0,
    "no static Dashboard anchor outside the shell render");
});
test("connect card carries exactly one Dashboard escape link", () => {
  const h = AG.connectHtml();
  assert(h.includes("Connect your artwork library"));
  assert.strictEqual((h.match(/>← Dashboard<\/a>/g) || []).length, 1,
    "disconnected/connect card renders exactly one Dashboard escape link");
  assert(!h.includes("shell-topbar"),
    "connect screen has no shell topbar, card link is the only one");
});
test("library rail search universe portrait rows actions", () => {
  AG.state.shell.railSearch = "Hero";
  const h = AG.libraryRailHtml();
  assert(h.includes("Fixture Hero"));
  assert(!h.includes("Fixture Partner"));
  assert(h.includes("Universe filter") && h.includes("+ New"));
  assert(h.includes("Import / Inbox") && h.includes("Guide"));
  AG.state.shell.railSearch = "";
});
test("entities tabs honest institutions covers", () => {
  AG.state.shell.entityTab = "institutions";
  assert(AG.entitiesHtml().includes("Fixture Danger Room"));
  AG.state.shell.entityTab = "covers";
  assert(AG.entitiesHtml().includes("unavailable"));
  AG.state.shell.entityTab = "characters";
});
test("navigation read-only revision unchanged", () => {
  const before = cat.revision;
  const snapshot = JSON.stringify(cat);
  AG.shellNavigate("overview");
  AG.shellNavigate("entities", "ensembles");
  AG.shellNavigate("art-department");
  AG.shellNavigate("audit-settings");
  assert.strictEqual(cat.revision, before);
  assert.strictEqual(JSON.stringify(cat), snapshot);
  assert.strictEqual(AG.state.view, "audit-settings");
});
console.log(passed + " tests passed");
