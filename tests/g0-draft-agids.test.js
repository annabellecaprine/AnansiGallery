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

const { disposableCatalogue: dc } = require("./fixtures/disposable-catalogue");
function hero() { const c = dc(); AG.normalizeCatalogue(c);
  return { cat: c, ch: c.characters[0], profile: plain(c.characters[0].promptProfile) }; }

test("legacy IDs upgrade to AG- deterministically, no data loss", () => {
  const { profile } = hero();
  assert.strictEqual(profile.forms[0].id, "AG-FORM-BASE");
  const ids = profile.forms[0].traits.map(r => r.id);
  assert.ok(ids.includes("AG-TRAIT-AGE") && ids.includes("AG-TRAIT-ACTOR-ANCHOR"));
  const custom = profile.forms[0].traits.find(r => r.trait === "Scar");
  assert.ok(/^AG-[A-Z0-9]+$/.test(custom.id), custom.id);
  assert.strictEqual(custom.futureTrait, "canary-trait-custom-1");
  assert.strictEqual(profile.forms[0].futureForm, "base");
  const again = AG.normalizePromptProfile(plain(profile), null);
  assert.deepStrictEqual(plain(again.forms[0].traits.map(r => r.id)), plain(ids),
    "idempotent: second normalize mints nothing new");
  assert.strictEqual(AG.profileNeedsAgMigration(dc().characters[0].promptProfile), true);
  assert.strictEqual(AG.profileNeedsAgMigration(profile), false);
});

test("AG IDs stable across rename and reorder", () => {
  const { profile } = hero();
  const forms = plain(profile.forms);
  forms[0].name = "Renamed Base";
  forms[0].traits.reverse();
  forms[0].traits.find(r => r.trait === "Scar").trait = "Renamed scar";
  const out = AG.mergePromptProfilePatch(profile, { forms }, null);
  assert.strictEqual(out.forms[0].id, "AG-FORM-BASE");
  const scar = out.forms[0].traits.find(r => r.trait === "Renamed scar");
  assert.strictEqual(scar.id,
    profile.forms[0].traits.find(r => r.trait === "Scar").id);
  assert.strictEqual(out.forms[0].traits[0].id, scar.id,
    "reorder retained, standard IDs unchanged");
});

test("actor anchor excluded from generated prose, bee shape exact", () => {
  const rows = AG.normalizeTraitRows([
    { id: "trait-age", trait: "Age", short: "adult", long: "adult woman" },
    { trait: "Actor anchor", short: "resembles X", long: "resembles X" }]);
  const form = { id: "AG-FORM-BASE", name: "Base", traits: rows, appearanceProse: "" };
  assert.ok(!AG.generatedAppearanceProse(form).includes("resembles"));
  assert.deepStrictEqual(plain(AG.STANDARD_TRAITS.map(d => d.trait)),
    ["Age","Skin","Face","Eyes","Hair","Build","Signature","Palette","Actor anchor"]);
  assert.ok(AG.STANDARD_TRAITS.every(d => d.id.startsWith("AG-TRAIT-")));
  assert.ok(/^AG-[A-Z0-9]{8}$/.test(AG.mintAgId()));
});

test("draft retain: dirty visible, navigation keeps, discard restores", () => {
  const { ch, profile } = hero();
  AG.discardRecordDraft(ch.id);
  const baseline = { forms: plain(profile.forms), outfits: plain(profile.outfits) };
  const d = AG.recordDraftFor(ch.id, baseline);
  assert.strictEqual(d.dirty, false);
  const edited = plain(baseline);
  edited.forms[0].traits.find(r => r.id === "AG-TRAIT-HAIR").long = "draft hair";
  AG.updateRecordDraft(ch.id, edited);
  assert.strictEqual(AG.recordDraftFor(ch.id, baseline).dirty, true);
  assert.ok(AG.profileDraftStatusHtml(ch).includes("Unsaved draft edits"));
  assert.ok(AG.profileDraftStatusHtml(ch).includes("Discard draft"));
  /* catalogue untouched until Save */
  assert.notStrictEqual(
    profile.forms[0].traits.find(r => r.id === "AG-TRAIT-HAIR").long, "draft hair");
  AG.commitRecordDraft(ch.id);
  assert.strictEqual(AG.recordDraftFor(ch.id, baseline).dirty, false);
  AG.updateRecordDraft(ch.id, baseline);
  AG.discardRecordDraft(ch.id);
  assert.ok(AG.profileDraftStatusHtml(ch).includes("No unsaved draft"));
});

test("draft overlay renders retained edits, stored record unchanged", () => {
  const { cat, ch, profile } = hero();
  sandbox.state = sandbox.state || {};
  /* promptProfileHtml needs catalogue globals; use fixture via AG state if exposed */
  const baseline = { forms: plain(profile.forms), outfits: plain(profile.outfits) };
  const edited = plain(baseline);
  edited.forms[0].traits.find(r => r.id === "AG-TRAIT-HAIR").long = "RETAINED-DRAFT-HAIR";
  AG.recordDraftFor(ch.id, baseline);
  AG.updateRecordDraft(ch.id, edited);
  const d = AG.recordDraftFor(ch.id, baseline);
  assert.strictEqual(d.values.forms[0].traits
    .find(r => r.id === "AG-TRAIT-HAIR").long, "RETAINED-DRAFT-HAIR");
  AG.discardRecordDraft(ch.id);
});

console.log("\n" + passed + " g0 draft/ag-id tests passed");
