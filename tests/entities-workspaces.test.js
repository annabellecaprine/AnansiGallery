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
const state = AG.state;
state.characterId = "ch-hero"; state.categoryId = "c-costume";
state.view = "character";
const ens = () => cat.ensembles.find(e => e.id === "e-pairing");
const inst = () => cat.institutions.find(i => i.id === "inst-danger-room");
const count = (h, needle) => h.split(needle).length - 1;

test("Ensemble Artwork default: detail-cover, group shot, no bulk dock, Forge optional", () => {
  state.ensembleId = "e-pairing"; state.ensembleUi = null;
  const h = AG.ensembleHtml(ens());
  assert.strictEqual(state.ensembleUi.tab, "artwork");
  assert(h.includes('class="detail-cover"'), "constrained header cover");
  assert(h.includes("No Forge ensemble"), "Forge link optional");
  assert(h.includes("Pairing Group Shot"), "group-shot art");
  assert(h.includes("Copy Prompt") && h.includes("Edit Prompt"));
  assert(h.includes("Fixture Danger Room"), "WHERE shown on card");
  assert(!h.includes("bulk-toggle") && !h.includes("bulk reassign"),
    "no bulk dock outside Inbox");
  assert(!h.includes("Import NEW image files"), "import on demand");
  assert.strictEqual(AG.collectionDetailHtml("ensemble", ens()), h,
    "collection detail delegates to workspace");
});

test("Ensemble Identity/Members/Wardrobe/Related tabs", () => {
  state.ensembleUi.tab = "identity";
  let h = AG.ensembleHtml(ens());
  assert(h.includes("green and charcoal"), "palette from record");
  assert(h.includes('id="ens-identity-visual"'));
  state.ensembleUi.tab = "members";
  h = AG.ensembleHtml(ens());
  assert(h.includes("Membership ≠ depicted cast"), "explicit distinction");
  assert(h.includes("data-member-role"), "role inputs");
  assert(h.includes("Depicted cast on artwork"));
  assert(h.includes("Fixture Hero") && h.includes("Fixture Partner"));
  state.ensembleUi.tab = "wardrobe";
  h = AG.ensembleHtml(ens());
  assert(h.includes("Pairing Uniform"), "ensemble scope outfit");
  assert(h.includes("Business Suit"), "universal read-only");
  assert(h.includes("character &gt; ensemble &gt; universal"),
    "resolution + shadowing rule visible");
  state.ensembleUi.tab = "related";
  h = AG.ensembleHtml(ens());
  assert(h.includes("Institutions (WHERE)") && h.includes("Fixture Danger Room"));
});

test("Ensemble identity patch preserves unknown fields; roles patch exact", () => {
  AG.patchRecordFields(ens(), { identityPalette: "teal" });
  assert.strictEqual(ens().identityPalette, "teal");
  assert.strictEqual(ens().futureEnsemble, "e", "unknown field kept");
  const before = JSON.stringify(cat.assetCharacters);
  cat.ensembleMembers[0].role = "leader";
  assert.strictEqual(JSON.stringify(cat.assetCharacters), before,
    "roster role never rewrites depicted cast");
  assert.strictEqual(cat.ensembleMembers[0].futureEM, "em");
});

test("Institution list + workspace tabs, location-tagged same asset", () => {
  state.shell.entityTab = "institutions";
  let h = AG.entitiesHtml();
  assert(h.includes("Fixture Danger Room") && h.includes("open-institution"));
  assert(h.includes("New Institution"));
  state.institutionId = "inst-danger-room"; state.institutionUi = null;
  h = AG.institutionHtml(inst());
  assert.strictEqual(state.institutionUi.tab, "artwork");
  assert(h.includes('class="detail-cover"'));
  assert(h.includes("Pairing Group Shot"), "location-tagged appearance");
  assert.strictEqual(count(h, "Pairing Group Shot</span>"), 1, "same asset once");
  assert(h.includes("Copy Prompt") && !h.includes("bulk reassign"));
  assert.deepStrictEqual(AG.locatedAssets("inst-danger-room").map(a => a.id),
    ["a-pairing"]);
  state.institutionUi.tab = "identity";
  h = AG.institutionHtml(inst());
  assert(h.includes('id="inst-identity-architecture"'));
  assert(h.includes('id="inst-identity-atmosphere"'));
  state.institutionUi.tab = "props";
  h = AG.institutionHtml(inst());
  assert(h.includes("Control console") && h.includes("data-prop-card"));
  assert(h.includes("Add prop"));
  state.institutionUi.tab = "related";
  h = AG.institutionHtml(inst());
  assert(h.includes("Fixture Hero") && h.includes("Fixture Pairing"),
    "associated cast + ensemble");
});

test("Institution identity/props patch: AG- IDs, absent retained, unknown kept", () => {
  const rec = AG.createInstitutionRecord("Fixture Hall");
  assert(/^AG-/.test(rec.id), "AG- institution ID from birth");
  AG.patchRecordFields(inst(), { identity: { architecture: "steel" } });
  assert.strictEqual(inst().futureInstitution, "inst");
  AG.patchProps(inst(), [{ name: "Holo table", description: "d", prompt: "p" }], []);
  const added = inst().props.find(p => p.name === "Holo table");
  assert(/^AG-/.test(added.id), "AG- prop ID");
  assert(inst().props.some(p => p.id === "prop-console"),
    "absent prop retained on patch");
  AG.patchProps(inst(), [{ id: "prop-console", name: "Console v2" }], []);
  const console_ = inst().props.find(p => p.id === "prop-console");
  assert.strictEqual(console_.name, "Console v2");
  assert.strictEqual(console_.futureProp, "prop", "unknown prop field kept");
  AG.patchProps(inst(), [], [added.id]);
  assert(!inst().props.some(p => p.id === added.id), "explicit delete exact");
  assert(inst().props.some(p => p.id === "prop-console"));
});

test("Covers shelf: filters, refs, hosted URL, honest deploy", () => {
  const items = AG.coverShelfItems(cat);
  const cover = items.find(x => x.asset.id === "a-cover");
  const element = items.find(x => x.asset.id === "a-element");
  assert(cover && cover.type === "cover");
  assert(cover.refs.some(r => r.includes("Fixture Hero")), "referenced-where");
  assert(element && element.type === "element");
  state.coversUi.filter = "all";
  let h = AG.coversHtml();
  assert(h.includes("Hero Cover") && h.includes("Generic Plate"));
  assert(h.includes("Copy Prompt") && h.includes("Edit Prompt"));
  assert(h.includes("example.invalid/hero-cover.png"), "deployed URL shown");
  assert(h.includes("Deploy — unavailable"), "honest deploy, never faked");
  assert(h.includes("Referenced:"));
  state.coversUi.filter = "element";
  h = AG.coversHtml();
  assert(h.includes("Generic Plate") && !h.includes("Hero Cover"),
    "type filter exact");
  state.coversUi.filter = "emblem";
  h = AG.coversHtml();
  assert(h.includes("No emblem items yet"), "honest empty state");
  state.coversUi.filter = "all";
});

test("Overview counts real; navigation mutates nothing", () => {
  const n = AG.overviewCounts(cat);
  assert.strictEqual(n.institutions, 1);
  assert.strictEqual(n.covers, AG.coverShelfItems(cat).length);
  const before = JSON.stringify(cat);
  const rev = cat.revision;
  state.ensembleUi.tab = "artwork"; AG.ensembleHtml(ens());
  state.institutionUi.tab = "artwork"; AG.institutionHtml(inst());
  AG.coversHtml(); AG.entitiesHtml();
  assert.strictEqual(JSON.stringify(cat), before, "render read-only");
  assert.strictEqual(cat.revision, rev, "no revision bump on navigation");
});

test("Normalize: old catalogue without institutions becomes empty, unknown kept", () => {
  const old = disposableCatalogue();
  delete old.institutions;
  AG.normalizeCatalogue(old);
  assert.strictEqual(old.institutions.length, 0);
  assert.strictEqual(old.futureTopLevel.canary, "top");
});

console.log(passed + " entities-workspaces tests passed");
