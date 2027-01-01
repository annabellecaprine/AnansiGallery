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
assert.strictEqual(typeof AG.mergePromptProfilePatch, "function");
assert.strictEqual(typeof AG.mergeWardrobePatch, "function");
const plain = x => JSON.parse(JSON.stringify(x));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }

function heroProfile() {
  const c = disposableCatalogue();
  AG.normalizeCatalogue(c);
  return { cat: c, profile: plain(c.characters[0].promptProfile),
    cats: c.categoryDefs };
}

test("fixture validates, normalizes, canaries survive round-trip", () => {
  const c = disposableCatalogue();
  assert.strictEqual(AG.validateCatalogue(c), null);
  AG.normalizeCatalogue(c);
  const reloaded = plain(c);
  AG.normalizeCatalogue(reloaded);
  assert.deepStrictEqual(reloaded.futureTopLevel, { canary: "top" });
  assert.strictEqual(reloaded.characters[0].futureCharacter, "ch");
  assert.deepStrictEqual(
    reloaded.characters[0].promptProfile.futureProfile, { canary: "profile" });
  assert.strictEqual(reloaded.assets.find(a => a.id === "a-pairing").locationId,
    "inst-danger-room", "reserved locationId carried verbatim");
  assert.strictEqual(reloaded.institutions[0].futureInstitution, "inst");
  assert.strictEqual(reloaded.artStubs[0].futureStub, "stub");
  assert.strictEqual(reloaded.wardrobe.length, 3);
  assert.strictEqual(reloaded.ensembles[0].name, "Fixture Pairing");
});

test("Appearance-only save (outfits unmounted) retains outfits", () => {
  const { profile, cats } = heroProfile();
  const edited = plain(profile.forms);
  edited[0].traits.find(r => r.id === "AG-TRAIT-HAIR").long = "long auburn hair";
  const out = AG.mergePromptProfilePatch(profile,
    { forms: edited, appearance: "edited prose" }, cats);
  assert.strictEqual(out.outfits.length, 2, "outfits not erased");
  assert.strictEqual(out.outfits[0].futureOutfit, "o1");
  assert.strictEqual(out.forms.length, 2);
  assert.deepStrictEqual(out.futureProfile, { canary: "profile" });
});

test("Wardrobe-only save (forms unmounted) retains forms/traits", () => {
  const { profile, cats } = heroProfile();
  const edited = plain(profile.outfits);
  edited[0].description = "edited costume description";
  const out = AG.mergePromptProfilePatch(profile, { outfits: edited }, cats);
  assert.strictEqual(out.forms.length, 2, "forms not erased");
  assert.strictEqual(out.forms[0].traits.length, 10);
  assert.strictEqual(out.outfits[0].description, "edited costume description");
  assert.ok(out.appearance.length > 0, "appearance not blanked");
});

test("filtered subset save retains hidden outfits and forms", () => {
  const { profile, cats } = heroProfile();
  const out = AG.mergePromptProfilePatch(profile,
    { outfits: [plain(profile.outfits[0])],
      forms: [plain(profile.forms[0])] }, cats);
  assert.deepStrictEqual(plain(out.outfits.map(o => o.id)),
    ["o-hero-costume", "o-hero-civilian"]);
  assert.deepStrictEqual(plain(out.forms.map(f => f.id)),
    ["AG-FORM-BASE", "form-transformed"]);
});

test("explicit delete IDs remove exactly the named records", () => {
  const { profile, cats } = heroProfile();
  const out = AG.mergePromptProfilePatch(profile,
    { outfits: plain(profile.outfits), forms: plain(profile.forms),
      deleteOutfitIds: ["o-hero-civilian"],
      deleteFormIds: ["form-transformed"],
      deleteTraitIds: ["trait-custom-1"] }, cats);
  assert.deepStrictEqual(plain(out.outfits.map(o => o.id)), ["o-hero-costume"]);
  assert.deepStrictEqual(plain(out.forms.map(f => f.id)), ["AG-FORM-BASE"]);
  assert.ok(!out.forms[0].traits.some(r => r.id === "trait-custom-1"));
  assert.strictEqual(out.forms[0].traits.length, 9);
});

test("empty patch preserves whole profile incl. canaries", () => {
  const { profile, cats } = heroProfile();
  const out = AG.mergePromptProfilePatch(profile, {}, cats);
  assert.strictEqual(out.outfits.length, 2);
  assert.strictEqual(out.forms.length, 2);
  assert.deepStrictEqual(out.futureProfile, { canary: "profile" });
  assert.strictEqual(out.forms[0].futureForm, "base");
});

test("legacy attire/grooming maps migrate, not vanish, on patch save", () => {
  const { cats } = heroProfile();
  const legacy = { appearance: "adult woman",
    attireByCategory: { costume: "legacy cape outfit" },
    groomingByCategory: { costume: "slicked hair" } };
  const out = AG.mergePromptProfilePatch(legacy,
    { appearance: "edited" }, cats);
  assert.ok(out.outfits.some(o => /legacy cape/.test(o.description)),
    "attire map became an outfit: " + JSON.stringify(out.outfits));
});

test("wardrobe scope-tab save retains other scopes; delete exact", () => {
  const c = disposableCatalogue();
  AG.normalizeCatalogue(c);
  const prior = plain(c.wardrobe);
  const universalOnly = prior.filter(o => o.scope === "universal");
  universalOnly[0].description = "edited suit";
  const out = AG.mergeWardrobePatch(prior, universalOnly, []);
  assert.strictEqual(out.length, 3, "team outfit not erased");
  assert.strictEqual(out.find(o => o.id === "w-team-1").futureWardrobe, "w3");
  const afterDelete = AG.mergeWardrobePatch(prior, universalOnly,
    ["w-team-1"]);
  assert.deepStrictEqual(plain(afterDelete.map(o => o.id)),
    ["w-universal-1", "w-universal-2"]);
});

console.log(passed + " tests passed");
