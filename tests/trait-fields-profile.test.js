"use strict";
/* Trait-fields profile rebuild tests (Bradley Dec 28, 2026).
   Forms, Trait | Short | Long boxes, generated prose, audit evidence,
   deterministic migration proposal, builder form selection.
   Run: node tests/trait-fields-profile.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

class FakeFile extends Blob {
  constructor(parts, name) { super(parts); this.name = name; }
}
class FileHandle {
  constructor(parent, name, blob) {
    this.kind = "file"; this.parent = parent; this.name = name; this.blob = blob;
  }
  async getFile() { return this.blob; }
  async createWritable() {
    let pending = null;
    return { write: async d => { pending = new FakeFile([d], this.name); },
      close: async () => { this.blob = pending; } };
  }
}
class DirHandle {
  constructor(name) { this.kind = "directory"; this.name = name; this.children = new Map(); }
  async getDirectoryHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) {
      if (!opts || !opts.create) { const e = new Error(name); e.name = "NotFoundError"; throw e; }
      h = new DirHandle(name); this.children.set(name, h);
    }
    return h;
  }
  async getFileHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) {
      if (!opts || !opts.create) { const e = new Error(name); e.name = "NotFoundError"; throw e; }
      h = new FileHandle(this, name, new FakeFile([], name)); this.children.set(name, h);
    }
    return h;
  }
  async removeEntry(name) { if (!this.children.delete(name)) throw new Error(name); }
  values() {
    const e = Array.from(this.children.values()); let i = 0;
    return { next: async () => i < e.length ? { done: false, value: e[i++] } : { done: true } };
  }
  async queryPermission() { return "granted"; }
  async requestPermission() { return "granted"; }
}
async function writePath(root, rel, content) {
  const parts = rel.split("/"); let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
  const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
  const w = await fh.createWritable(); await w.write(content); await w.close();
}

function makeEl(id) {
  return { id: id || "", innerHTML: "", textContent: "", value: "", checked: false,
    hidden: false, disabled: false, offsetHeight: 0, scrollTop: 0, isConnected: true,
    style: { setProperty() {} },
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); },
      toggle(c, force) { if (force) this._s.add(c); else this._s.delete(c); } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getAttribute() { return null; }, appendChild() {}, remove() {}, click() {},
    focus() {}, select() {}, scrollIntoView() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    contains() { return false; } };
}
const elements = new Map();
const documentStub = {
  activeElement: null, body: makeEl("body"), documentElement: makeEl("html"),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  },
  querySelector() { return null; }, querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; }, addEventListener() {}
};
documentStub.activeElement = documentStub.body;
const store = new Map();
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox = { console, document: documentStub, navigator: {},
  setTimeout, clearTimeout, URL, Blob, crypto: globalThis.crypto,
  isSecureContext: true, scrollTo() {}, addEventListener() {},
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)) } };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const state = AG.state;
const plain = x => JSON.parse(JSON.stringify(x));

function trait(id, name, short, long) {
  return { id, trait: name, short: short || "", long: long || "" };
}
function completeTraits(prefix) {
  return [
    trait("trait-age", "Age", prefix + " adult, mid-30s",
      prefix + " adult in her mid-30s with mature facial structure"),
    trait("trait-skin", "Skin", "deep brown skin", "deep brown skin with warm undertones"),
    trait("trait-face", "Face", "strong jaw, high cheekbones",
      "strong jaw, high cheekbones, thick brows"),
    trait("trait-eyes", "Eyes", "amber eyes", "amber eyes with dark lashes"),
    trait("trait-hair", "Hair", "long black braids", "long black braided hair"),
    trait("trait-build", "Build", "tall athletic build",
      "tall athletic build with broad shoulders"),
    trait("trait-signature", "Signature", "gold star earring",
      "small gold star earring"),
    trait("trait-palette", "Palette", "red, gold, black",
      "red, gold, and black color palette")];
}
function char(id, name, profile) {
  const c = { id, universeId: "u1", name, alias: "", baseDescription: "",
    priority: "Normal", coverAssetId: null, sortOrder: 0 };
  if (profile) c.promptProfile = profile;
  return c;
}
function catalogue(chars) {
  return { schemaVersion: 1, revision: 2155,
    createdAt: "2026-12-28T00:00:00Z", updatedAt: "2026-12-28T00:00:00Z",
    universes: [{ id: "u1", name: "DC", sortOrder: 0 }],
    categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
      folderName: "Costume", sortOrder: 0, isDefault: true }],
    characters: chars, characterCategories: [],
    recipes: [{ id: "r1", name: "Recipe",
      promptTemplate: { opening: "Comic illustration", composition: "Bold ink" } }],
    assets: [], placements: [], assetCharacters: [], ensembles: [], projects: [],
    ensembleMembers: [], projectMembers: [], recentCharacterIds: [],
    recentEnsembleIds: [], recentProjectIds: [], trashedAssets: [],
    nearDupIgnore: [], dupNameIgnore: [], deletedRecords: [], deletedProjects: [],
    lastUndo: null, wardrobe: [],
    promptPresets: { poses: [], settings: [], interactions: [], compositions: [] },
    plannedGenerations: [], buildLists: [] };
}
function resetBuilder() {
  state.builder = { mode: "single", characterId: "", formId: "", search: "",
    recipeId: "", outfitKey: "__none__", customOutfit: "", categoryId: "",
    pose: "", setting: "", posePresetId: "", settingPresetId: "",
    posePresetName: "", settingPresetName: "", feedback: "",
    composition: "", compositionPresetId: "", compositionPresetName: "",
    interaction: "", interactionPresetId: "", interactionPresetName: "",
    presetUniverseId: "", ensembleId: "", ensembleMembers: [], addCharacterId: "",
    ensembleBulkOutfit: "", propProjectId: "", propSubject: "", propDetails: "",
    propText: "", propSetting: "", polishBrief: "", polishStatus: "",
    polishProposal: null, polishBusy: false };
  elements.clear();
}
async function gatedSetup(chars) {
  const root = new DirHandle("lib");
  state.cat = catalogue(chars); AG.normalizeCatalogue(state.cat); resetBuilder();
  state.root = root; state.loadedRevision = state.cat.revision;
  await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
  return root;
}
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
const tick = () => new Promise(r => setTimeout(r, 20));
async function waitFor(fn, what) {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await tick(); }
  throw new Error("timed out waiting for " + what);
}

(async () => {
  await test("legacy Damian profile synthesizes Base form without destroying legacy", () => {
    const legacy = {
      appearance: "An 18-year-old adult male vigilante of mixed Middle Eastern and European ancestry with a compact, lean martial artist's physique, narrow waist, athletic shoulders and defined but understated musculature. Warm olive complexion, vivid emerald-green eyes, thick straight black eyebrows, youthful angular facial features, high cheekbones and short neatly styled jet-black hair.",
      signature: "golden R emblem", palette: "crimson, green, gold",
      outfits: [{ id: "robin", name: "Robin costume",
        description: "crimson armored tunic", categoryId: "cat-costume",
        grooming: "", tags: [], source: "migrated" }], source: "migrated" };
    const prof = AG.normalizePromptProfile(legacy, []);
    assert.strictEqual(prof.appearance, legacy.appearance);
    assert.strictEqual(prof.signature, legacy.signature);
    assert.strictEqual(prof.palette, legacy.palette);
    assert.strictEqual(prof.forms.length, 1);
    assert.strictEqual(prof.forms[0].id, "AG-FORM-BASE");
    assert.strictEqual(prof.forms[0].name, "Base");
    assert.deepStrictEqual(plain(prof.forms[0].traits.map(r => r.trait)),
      ["Age", "Skin", "Face", "Eyes", "Hair", "Build", "Signature", "Palette", "Actor anchor"]);
    assert.strictEqual(AG.traitRowForKey(prof.forms[0], "signature").short,
      "golden R emblem");
    assert.strictEqual(AG.traitRowForKey(prof.forms[0], "palette").long,
      "crimson, green, gold");
    assert.deepStrictEqual(plain(AG.normalizePromptProfile(prof, [])), plain(prof),
      "normalization is a fixed point");
  });

  await test("forms normalize custom traits, reorder, blank and named-form rules", () => {
    assert.strictEqual(AG.normalizePromptProfile(
      { appearance: " ", signature: "", palette: "", outfits: [] }), null);
    const named = AG.normalizePromptProfile({ forms: [
      { id: "form-base", name: "Base", traits: [], appearanceProse: "" },
      { id: "form-shazam", name: "Shazam", traits: [], appearanceProse: "" }],
      outfits: [] });
    assert.strictEqual(named.forms.length, 2, "named added form persists");
    const prof = AG.normalizePromptProfile({ forms: [{
      id: "form-base", name: "Base", appearanceProse: "",
      traits: [trait("horns", "Horns", "curved horns", "curved black horns"),
        trait("trait-eyes", "Eyes", "brown eyes", "almond-shaped brown eyes"),
        trait("dup", "Eyes", "blue eyes", "blue eyes")] }], outfits: [] });
    const rows = prof.forms[0].traits;
    assert.strictEqual(rows.filter(r => r.trait === "Eyes").length, 1,
      "duplicate standard trait dropped");
    assert(rows.some(r => r.trait === "Horns"), "custom trait kept");
    assert(rows.findIndex(r => r.trait === "Horns") <
      rows.findIndex(r => r.trait === "Eyes"),
      "existing row order preserved after missing standards are supplied");
    assert(prof.forms[0].appearanceProse.includes("curved black horns"));
  });

  await test("generated prose, modified flag, and vague-term hints", () => {
    const form = { id: "form-base", name: "Base", traits: completeTraits(""),
      appearanceProse: "" };
    const generated = AG.generatedAppearanceProse(form);
    assert(generated.includes("adult in her mid-30s"));
    assert(generated.includes("deep brown skin"));
    assert(!generated.includes("gold star earring"),
      "signature stays separate from appearance prose");
    assert(!generated.includes("color palette"),
      "palette stays separate from appearance prose");
    const prof = AG.normalizePromptProfile({ forms: [Object.assign({}, form,
      { appearanceProse: "Hand-polished identity prose." })], outfits: [] });
    assert.strictEqual(prof.forms[0].appearanceModifiedFromTraits, true);
    assert(AG.vagueTraitHints(trait("trait-age", "Age", "young", ""))
      .some(h => h.message.includes("adult age anchor")));
    assert(AG.vagueTraitHints(trait("trait-build", "Build", "short", ""))
      .some(h => h.message.includes("reference")));
    assert.strictEqual(AG.vagueTraitHints(
      trait("trait-hair", "Hair", "short neatly styled jet-black hair", "")).length, 0,
      "short hair with style/color is not vague build language");
  });

  await test("deterministic proposal mines Damian and Bruce, fills blank boxes only", () => {
    const damian = AG.normalizePromptProfile({
      appearance: "An 18-year-old adult male vigilante with a compact, lean martial artist's physique, narrow waist, athletic shoulders. Warm olive complexion, vivid emerald-green eyes, thick straight black eyebrows, youthful angular facial features, high cheekbones and short neatly styled jet-black hair.",
      signature: "", palette: "", outfits: [] });
    const proposal = AG.traitMigrationProposal(damian);
    const byTrait = Object.fromEntries(proposal.map(r => [r.trait, r]));
    assert(byTrait.Age.short.includes("18-year-old adult male"));
    assert(byTrait.Skin.short.includes("Warm olive complexion"));
    assert(byTrait.Eyes.short.includes("emerald-green eyes"));
    assert(byTrait.Hair.short.includes("jet-black hair"));
    assert(byTrait.Face.long.includes("high cheekbones"));
    assert(byTrait.Build.long.includes("athletic shoulders"));
    const form = plain(damian.forms[0]);
    AG.traitRowForKey(form, "eyes").short = "human-chosen eyes";
    const filled = AG.applyTraitMigrationProposalToForm(form, proposal);
    assert(filled > 0);
    assert.strictEqual(AG.traitRowForKey(form, "eyes").short, "human-chosen eyes",
      "proposal never overwrites a filled box");
    assert(form.appearanceProse.includes("18-year-old adult male"));

    const bruce = AG.normalizePromptProfile({
      appearance: "A towering, powerfully muscular male vigilante in his early forties with exceptionally broad shoulders, a thick neck, a strong square jaw, and a stern, weathered lower face.",
      signature: "", palette: "", outfits: [] });
    const bruceProposal = AG.traitMigrationProposal(bruce);
    assert(bruceProposal.some(r => r.trait === "Age" &&
      r.short.includes("early forties")));
    assert(bruceProposal.some(r => r.trait === "Face" &&
      r.long.includes("square jaw")));
    assert(bruceProposal.some(r => r.trait === "Build" &&
      r.long.includes("broad shoulders")));
  });

  await test("audit checks trait rows first and labels legacy fallback", () => {
    const ready = char("c-ready", "Ready Rita", { forms: [{
      id: "form-base", name: "Base", traits: completeTraits(""),
      appearanceProse: "" }], outfits: [] });
    const row = AG.auditCharacterProfile(ready, catalogue([]));
    assert.strictEqual(row.status, "ready");
    assert(row.checks.every(c => c.evidence.includes("trait row")),
      "every pass names its trait row");
    const vague = char("c-vague", "Vague Vera", { forms: [{
      id: "form-base", name: "Base", appearanceProse: "",
      traits: [trait("trait-age", "Age", "young", ""),
        trait("trait-build", "Build", "short", "")] }], outfits: [] });
    const vagueRow = AG.auditCharacterProfile(vague, catalogue([]));
    assert.strictEqual(vagueRow.checks.find(c => c.key === "age").status, "missing");
    assert.strictEqual(vagueRow.checks.find(c => c.key === "build").status, "weak");
    assert(vagueRow.checks.find(c => c.key === "build").evidence.includes("Build trait row"));
    const legacy = char("c-legacy", "Legacy Lou", {
      appearance: "adult man, mature jaw, warm brown skin, black hair, brown eyes, athletic build",
      signature: "red scarf", palette: "red and black", outfits: [] });
    const legacyRow = AG.auditCharacterProfile(legacy, catalogue([]));
    assert.strictEqual(legacyRow.status, "ready");
    assert(legacyRow.checks.find(c => c.key === "age").evidence
      .includes("legacy appearance fallback"));
  });

  await test("editor renders forms/table/proposal and collect reads form cards", () => {
    const billy = char("c-billy", "Billy Batson", { forms: [
      { id: "form-base", name: "Base", traits: completeTraits("Base"),
        appearanceProse: "" },
      { id: "form-shazam", name: "Shazam", traits: completeTraits("Shazam"),
        appearanceProse: "" }],
      appearance: "", signature: "", palette: "", outfits: [] });
    state.cat = catalogue([billy]); AG.normalizeCatalogue(state.cat);
    state.profileFormByCharacter = {}; state.traitProposalDismissed = {};
    const h = AG.promptProfileHtml(state.cat.characters[0]);
    assert(h.includes("Trait |") || h.includes("<th>Trait</th>"));
    assert(h.includes("Descriptor Short") && h.includes("Descriptor Long"));
    assert(h.includes("+ Add form") && h.includes("Shazam"));
    assert(h.includes("+ Add custom trait"));
    assert(h.includes("Generated appearance prose"));
    assert(h.includes("Use generated prose"));
    assert(h.includes("Traits describe the person/base") ||
      h.includes("Trait boxes describe the person/base"));

    function fakeTraitRow(row) {
      const fields = { trait: row.trait, short: row.short, long: row.long };
      return { getAttribute: k => k === "data-trait-id" ? row.id : null,
        querySelector(sel) {
          const m = /data-trait-field="(\w+)"/.exec(sel);
          return m ? { value: fields[m[1]] } : null;
        } };
    }
    function fakeFormCard(form) {
      const fields = { name: form.name, appearanceProse: form.appearanceProse };
      return { getAttribute: k => k === "data-form-id" ? form.id : null,
        querySelector(sel) {
          const m = /data-form-field="(\w+)"/.exec(sel);
          return m ? { value: fields[m[1]] } : null;
        },
        querySelectorAll(sel) {
          return sel.includes("data-trait-row") ? form.traits.map(fakeTraitRow) : [];
        } };
    }
    const prof = AG.promptProfileOf(state.cat.characters[0]);
    const root = { getElementById: () => ({ value: "" }),
      querySelectorAll(sel) {
        if (sel.includes("data-form-card")) return prof.forms.map(fakeFormCard);
        return [];
      } };
    const values = AG.collectPromptProfileValues(root);
    assert.strictEqual(values.forms.length, 2);
    assert.strictEqual(values.forms[1].name, "Shazam");
    assert(values.appearance.includes("Base adult"));
  });

  await test("builder single uses Long, ensemble uses Short, form picker shows", () => {
    const billy = char("c-billy", "Billy Batson", { forms: [
      { id: "form-base", name: "Base", traits: completeTraits("Base"),
        appearanceProse: "" },
      { id: "form-shazam", name: "Shazam", traits: completeTraits("Shazam"),
        appearanceProse: "" }],
      outfits: [{ id: "o1", name: "Costume", description: "crimson uniform",
        categoryId: "cat-costume", grooming: "", tags: [], source: "manual",
        default: true }] });
    state.cat = catalogue([billy]); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.openPromptBuilder("c-billy", null, "single", null);
    state.builder.formId = "form-shazam";
    state.builder.pose = "Standing"; state.builder.setting = "Stone chamber";
    let prompt = AG.builderAssembledPrompt();
    assert(prompt.includes("Shazam adult in her mid-30s"), prompt);
    assert(prompt.includes("small gold star earring"), prompt);
    assert(AG.promptBuilderHtml().includes('id="builder-form"'));
    assert(AG.promptBuilderHtml().includes("🧬 Shazam"));
    state.builder.mode = "ensemble";
    state.builder.ensembleMembers = [{ characterId: "c-billy",
      formId: "form-shazam", outfitKey: "character:o1", pose: "Standing",
      position: "center", depth: "foreground" }];
    state.builder.interaction = "Facing camera"; state.builder.setting = "Chamber";
    prompt = AG.builderAssembledPrompt();
    assert(prompt.includes("Shazam adult, mid-30s"), prompt);
    assert(!prompt.includes("mature facial structure"), prompt);
    assert(prompt.includes("gold star earring"), prompt);
    assert(AG.promptBuilderHtml().includes('id="builder-member-form-0"'));
  });

  await test("planned records store form metadata single and ensemble", async () => {
    const billy = char("c-billy", "Billy Batson", { forms: [
      { id: "form-base", name: "Base", traits: completeTraits("Base"),
        appearanceProse: "" },
      { id: "form-shazam", name: "Shazam", traits: completeTraits("Shazam"),
        appearanceProse: "" }],
      outfits: [{ id: "o1", name: "Costume", description: "crimson uniform",
        categoryId: "cat-costume", grooming: "", tags: [], source: "manual",
        default: true }] });
    await gatedSetup([billy]);
    AG.openPromptBuilder("c-billy", null, "single", null);
    documentStub.getElementById("builder-character").value = "c-billy";
    documentStub.getElementById("builder-form").value = "form-shazam";
    documentStub.getElementById("builder-recipe").value = "r1";
    documentStub.getElementById("builder-outfit").value = "character:o1";
    documentStub.getElementById("builder-pose").value = "Standing";
    documentStub.getElementById("builder-setting").value = "Chamber";
    const rec = await AG.savePlannedGeneration();
    assert.strictEqual(rec.formId, "form-shazam");
    assert.strictEqual(rec.formName, "Shazam");
    assert.strictEqual(AG.normalizePlannedGenerations([rec])[0].formName, "Shazam");

    state.builder.mode = "ensemble";
    state.builder.ensembleMembers = [{ characterId: "c-billy",
      formId: "form-shazam", outfitKey: "character:o1", pose: "Standing",
      position: "center", depth: "foreground" }];
    documentStub.getElementById("builder-recipe").value = "r1";
    documentStub.getElementById("builder-ensemble").value = "";
    documentStub.getElementById("builder-setting").value = "Chamber";
    documentStub.getElementById("builder-interaction").value = "Facing camera";
    const erec = await AG.savePlannedGeneration();
    assert.strictEqual(erec.cast[0].formId, "form-shazam");
    assert.strictEqual(erec.cast[0].formName, "Shazam");
    assert.strictEqual(AG.normalizePlannedGenerations([erec])[0].cast[0].formId,
      "form-shazam");
  });

  await test("add form and add custom trait actions save through gated profile", async () => {
    const bruce = char("c-bruce", "Bruce Wayne", {
      appearance: "adult man in his early forties, strong square jaw, warm light skin, black hair, blue eyes, broad muscular build",
      signature: "", palette: "", outfits: [] });
    await gatedSetup([bruce]);
    documentStub.querySelectorAll = () => [];
    documentStub.getElementById("pp-appearance").value = bruce.promptProfile.appearance;
    documentStub.getElementById("pp-signature").value = "";
    documentStub.getElementById("pp-palette").value = "";
    const fakeEl = attrs => ({ getAttribute: k => attrs[k] || null });
    AG.actions["profile-form-add"](fakeEl({ "data-id": "c-bruce" }));
    await waitFor(() => state.cat.characters[0].promptProfile.forms.length === 2,
      "add form gated save");
    assert.strictEqual(state.cat.characters[0].promptProfile.forms[1].name, "New form");
    AG.actions["trait-add"](fakeEl({ "data-id": "c-bruce",
      "data-form-id": state.cat.characters[0].promptProfile.forms[1].id }));
    await waitFor(() => state.cat.characters[0].promptProfile.forms[1].traits
      .some(r => r.trait === "Custom trait"), "add custom trait gated save");
  });

  console.log("\n" + passed + " trait-fields profile tests passed");
})().catch(e => { console.error(e); process.exit(1); });
