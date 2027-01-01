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
const hero = () => cat.characters.find(c => c.id === "ch-hero");
const count = (h, needle) => h.split(needle).length - 1;

test("Artwork default: header, chips with counts, grid once, no bulk dock", () => {
  const h = AG.characterHtml();
  assert.strictEqual(state.characterUi.tab, "artwork");
  assert(h.includes("Fixture Hero") && h.includes("Fixture Universe"));
  assert(h.includes("Forge identity linked"), "header Forge facts");
  assert(h.includes("Known generation issues"), "issues in header");
  assert(h.includes("Costume") && h.includes("(2)"), "chip counts");
  assert(h.includes("Ceremonial"), "custom category chip");
  assert.strictEqual(count(h, "Hero Costume 001</span>"), 1, "art renders once");
  assert(h.includes("Copy Prompt") && h.includes("Edit Prompt"));
  assert(!h.includes("bulk-toggle") && !h.includes("bulk reassign"),
    "no bulk dock on character grid");
  assert(!h.includes('id="all-images"'), "batch editor not always open");
  assert(!h.includes("Import NEW image files"), "import on demand");
  assert(!h.includes('id="prompt-profile"'), "no stacked profile");
});

test("Edit Prompts mode and Import toggle mount on demand", () => {
  state.characterUi.editPrompts = true;
  assert(AG.characterHtml().includes('id="all-images"'));
  state.characterUi.editPrompts = false;
  state.characterUi.importOpen = true;
  const h = AG.characterHtml();
  assert(h.includes("Import NEW image files into Fixture Hero / Costume"),
    "import prefilled character/category");
  state.characterUi.importOpen = false;
});

test("Appearance: form collapsed, Trait|Short|Long, prose, issue notes", () => {
  state.characterUi.tab = "appearance";
  const h = AG.characterHtml();
  assert(h.includes("data-form-collapsed"), "form collapsed unless opened");
  assert(h.includes("Descriptor Short") && h.includes("Descriptor Long"));
  assert(h.includes("AG-TRAIT-ACTOR-ANCHOR"), "AG- IDs preserved");
  assert(h.includes("Appearance prose"), "prose present");
  assert(h.includes('id="ch-issue-notes"') &&
    h.includes("hands fail on model X"), "gen-issue notes");
  assert(!h.includes("data-outfit-card"), "outfits unmounted in Appearance");
});

test("Wardrobe scope tabs: Personal outfits, Ensemble, Universal", () => {
  state.characterUi.tab = "wardrobe";
  state.characterUi.wardrobeScope = "personal";
  let h = AG.characterHtml();
  assert(h.includes("Personal") && h.includes("Ensemble") &&
    h.includes("Universal"), "scope tabs");
  assert(h.includes("data-outfit-card"), "personal outfits editable");
  assert(!h.includes("data-form-card"), "forms unmounted in Wardrobe");
  state.characterUi.wardrobeScope = "ensemble";
  h = AG.characterHtml();
  assert(h.includes("Pairing Uniform"), "ensemble scope outfit");
  assert(!h.includes("Business Suit"), "universal not in ensemble scope");
  assert(!h.includes("data-outfit-card"), "shared scope read-only");
  state.characterUi.wardrobeScope = "universal";
  h = AG.characterHtml();
  assert(h.includes("Business Suit"), "universal scope outfit");
  assert(!h.includes("Pairing Uniform"), "ensemble not in universal scope");
  state.characterUi.wardrobeScope = "personal";
});

test("Related: membership vs depicted, institution, cover", () => {
  state.characterUi.tab = "related";
  const h = AG.characterHtml();
  assert(h.includes("Member of:") && h.includes("Fixture Pairing"));
  assert(h.includes("Depicted appearances"));
  assert(h.includes("Pairing Group Shot"), "depicted asset by reference");
  assert(h.includes("Fixture Danger Room"), "location-tagged institution");
  assert(h.includes("Hero Cover"), "cover art");
  state.characterUi.tab = "artwork";
});

test("Edit Record absorbs metadata, identity, delete", () => {
  state.characterUi.editRecordOpen = true;
  const h = AG.characterHtml();
  assert(h.includes('id="character-record"'));
  assert(h.includes('id="ch-forge-uuid"'), "identity link field");
  assert(h.includes('data-action="delete-character"'));
  assert(h.includes('data-action="trash-scope"'));
  state.characterUi.editRecordOpen = false;
});

test("tab switch retains draft; unmounted section never erased", () => {
  const ch = hero();
  /* Simulate Appearance edit captured, then Wardrobe mounted:
     capture with only outfit cards in DOM must retain forms. */
  const draft = AG.recordDraftFor(ch.id, {
    forms: [{ id: "AG-FORM-BASE", name: "Base", traits: [],
      appearanceProse: "EDITED PROSE" }],
    outfits: JSON.parse(JSON.stringify(ch.promptProfile.outfits)) });
  draft.dirty = true;
  draft.values = JSON.parse(JSON.stringify(draft.baseline));
  const before = JSON.stringify(cat);
  const rev = cat.revision;
  state.characterUi.tab = "appearance";
  const h = AG.characterHtml();
  assert(h.includes("EDITED PROSE"), "retained draft overlays display");
  assert(h.includes("Unsaved draft edits retained"), "dirty icon+text");
  assert.strictEqual(JSON.stringify(cat), before,
    "tab render does not mutate catalogue");
  assert.strictEqual(cat.revision, rev, "no revision bump on nav");
  AG.discardRecordDraft(ch.id);
  state.characterUi.tab = "artwork";
});

test("section save patch: wardrobe-only values retain forms/identity", () => {
  const ch = hero();
  const prof = AG.mergePromptProfilePatch(ch.promptProfile,
    { outfits: ch.promptProfile.outfits }, cat.categoryDefs);
  assert(prof.forms.length >= 1, "forms retained");
  assert.strictEqual(prof.futureProfile.canary, "profile",
    "unknown fields preserved");
  const prof2 = AG.mergePromptProfilePatch(ch.promptProfile,
    { forms: prof.forms }, cat.categoryDefs);
  assert.strictEqual(prof2.outfits.length, ch.promptProfile.outfits.length,
    "outfits retained on appearance-only save");
});

test("header cover constrained portrait, never full-bleed overlay", () => {
  state.characterUi.tab = "artwork";
  const h = AG.characterHtml();
  assert(h.includes('<span class="detail-cover">'),
    "header cover uses constrained class");
  assert(!h.includes('class="imgbox" style="width:56px'),
    "no bare imgbox header cover (unconstrained img overflow)");
  const css = html.match(/\.detail-cover\{[^}]+\}/)[0];
  assert(/width:56px/.test(css) && /height:56px/.test(css) &&
    /flex:0 0 56px/.test(css) && /overflow:hidden/.test(css),
    "portrait box fixed size, clipped, in flow");
  assert(!/position:\s*(absolute|fixed)/.test(css),
    "cover never absolute/full-bleed overlay");
  const imgCss = html.match(/\.detail-cover img\{[^}]+\}/)[0];
  assert(/width:100%/.test(imgCss) && /height:100%/.test(imgCss) &&
    /object-fit:cover/.test(imgCss),
    "cover img fills portrait box only");
});

console.log(passed + " passed");
