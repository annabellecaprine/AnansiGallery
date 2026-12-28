"use strict";
/* Prompt Builder slice 4 (Bradley Dec 27, 2026): ensemble + prop modes, presets depth
   builder. Run: node tests/prompt-builder-slice4.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

/* ---------- fake File System Access (for gated-save tests) ---------- */
class FakeFile extends Blob {
  constructor(parts, name) { super(parts); this.name = name; }
}
function notFound(name) { const e = new Error(name); e.name = "NotFoundError"; return e; }
class FileHandle {
  constructor(parent, name, blob) { this.kind = "file"; this.parent = parent; this.name = name; this.blob = blob; }
  async getFile() { return this.blob; }
  async createWritable() {
    let pending = null;
    return { write: async (d) => { pending = new FakeFile([d], this.name); },
             close: async () => { this.blob = pending; } };
  }
}
class DirHandle {
  constructor(name) { this.kind = "directory"; this.name = name; this.children = new Map(); }
  async getDirectoryHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) { if (!opts || !opts.create) throw notFound(name);
      h = new DirHandle(name); this.children.set(name, h); }
    return h;
  }
  async getFileHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) { if (!opts || !opts.create) throw notFound(name);
      h = new FileHandle(this, name, new FakeFile([], name)); this.children.set(name, h); }
    return h;
  }
  async removeEntry(name) { if (!this.children.delete(name)) throw notFound(name); }
  values() { const e = Array.from(this.children.values()); let i = 0;
    return { next: async () => i < e.length ? { done: false, value: e[i++] } : { done: true } }; }
  async queryPermission() { return "granted"; }
  async requestPermission() { return "granted"; }
}
async function writePath(root, rel, content) {
  const parts = rel.split("/"); let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
  const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
  const w = await fh.createWritable(); await w.write(content); await w.close();
}
async function readPath(root, rel) {
  const parts = rel.split("/"); let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
  return (await (await dir.getFileHandle(parts[parts.length - 1])).getFile()).text();
}

/* ---------- minimal DOM ---------- */
function makeEl(id) {
  return { id: id || "", innerHTML: "", textContent: "", value: "", checked: false,
    hidden: false, disabled: false, offsetHeight: 0, scrollTop: 0, isConnected: true,
    style: { setProperty() {} },
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); },
      toggle(c, force) { if (force === undefined) force = !this._s.has(c);
        if (force) this._s.add(c); else this._s.delete(c); return force; } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getAttribute() { return null; }, appendChild() {}, remove() {}, click() {},
    focus() {}, select() {}, scrollIntoView() {},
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
  scrollTo() {}, addEventListener() {},
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null,
                  setItem: (k, v) => store.set(k, String(v)) } };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const state = AG.state;
const plain = x => JSON.parse(JSON.stringify(x));

function catalogue() {
  const chars = [
    ["ch-dick", "Dick Grayson", "lean acrobatic man, black hair", "blue bird emblem"],
    ["ch-kori", "Koriand'r", "tall woman, orange skin, green eyes", "star-shaped earring"],
    ["ch-raven", "Raven", "pale young woman, violet hair", "red forehead gem"],
    ["ch-gar", "Gar Logan", "green-skinned young man", "fang grin"],
    ["ch-vic", "Victor Stone", "broad man, cybernetic limbs", "red chest light"]];
  return {
    schemaVersion: 1, revision: 2093,
    createdAt: "2026-12-27T00:00:00Z", updatedAt: "2026-12-27T00:00:00Z",
    universes: [{ id: "u1", name: "DC", sortOrder: 0 }],
    categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
      folderName: "Costume", sortOrder: 0, isDefault: true }],
    characters: chars.map(([id, name, app, sig], i) => ({
      id, universeId: "u1", name, alias: "", baseDescription: "",
      priority: "Normal", coverAssetId: null, sortOrder: i,
      promptProfile: { appearance: app, signature: sig, palette: "",
        outfits: [{ id: "o-" + id, name: name + " costume",
          categoryId: "cat-costume", description: "a " + name + " costume",
          grooming: "", tags: [], source: "manual", default: true }] } })),
    characterCategories: [],
    recipes: [{ id: "r1", name: "Tensor comic",
      promptTemplate: { opening: "American superhero comic illustration",
        composition: "Bold ink lines", avoid: "blurry faces" } }],
    assets: [], placements: [], assetCharacters: [],
    ensembles: [{ id: "e1", name: "Titans", universeId: "u1", description: "",
      coverAssetId: null, sortOrder: 0 }],
    projects: [{ id: "p1", name: "Titans: Costa Rica", universeId: "u1",
      description: "", coverAssetId: null, sortOrder: 0 }],
    ensembleMembers: chars.slice(0, 2).map(([id], i) =>
      ({ ensembleId: "e1", characterId: id, sortOrder: i })),
    projectMembers: [], recentCharacterIds: [], recentEnsembleIds: [],
    recentProjectIds: [], trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
    deletedRecords: [], deletedProjects: [], lastUndo: null, wardrobe: [],
    promptPresets: { poses: [], settings: [], interactions: [] } };
}
function resetBuilder() {
  state.builder = { mode: "single", characterId: "", search: "", recipeId: "",
    outfitKey: "", categoryId: "", pose: "", setting: "", posePresetId: "",
    settingPresetId: "", posePresetName: "", settingPresetName: "", feedback: "",
    composition: "", compositionPresetId: "", compositionPresetName: "",
    interaction: "", interactionPresetId: "", interactionPresetName: "",
    presetUniverseId: "", ensembleId: "", ensembleMembers: [], addCharacterId: "",
    propProjectId: "", propSubject: "", propDetails: "", propText: "", propSetting: "" };
  state.view = "roster";
  elements.clear();
}
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
const tick = () => new Promise(r => setTimeout(r, 15));
async function waitFor(fn, what) {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await tick(); }
  throw new Error("timed out waiting for " + what);
}
async function gatedSetup() {
  const root = new DirHandle("lib");
  state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
  state.root = root; state.loadedRevision = state.cat.revision;
  await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
  return root;
}

(async () => {
  await test("ensemble assembly golden: members, shared setting/composition", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.openPromptBuilder(null, null, "ensemble", "e1");
    assert.strictEqual(state.builder.mode, "ensemble");
    assert.strictEqual(state.builder.ensembleMembers.length, 2);
    state.builder.ensembleMembers[0].pose = "Perched on a parapet";
    state.builder.ensembleMembers[0].placement = "left";
    state.builder.ensembleMembers[0].foreground = true;
    state.builder.ensembleMembers[1].pose = "Hovering, hair aflame";
    state.builder.interaction = "Back-to-back, watching opposite streets";
    state.builder.setting = "Rooftop at night";
    const prompt = AG.builderAssembledPrompt();
    assert(prompt.startsWith("American superhero comic illustration. Ensemble scene, left to right: 1. Dick Grayson, 2. Koriand'r."), prompt);
    assert(prompt.includes("1. Dick Grayson (left, foreground): lean acrobatic man"), prompt);
    assert(prompt.includes("Wearing a Dick Grayson costume"), prompt);
    assert(prompt.includes("Hovering, hair aflame"), prompt);
    assert(prompt.includes("Back-to-back"), prompt);
    assert(prompt.endsWith("Bold ink lines. Avoid: blurry faces."), prompt);
    assert.deepStrictEqual(plain(AG.builderMissingFields(AG.builderSelection())), []);
    const html = AG.promptBuilderHtml();
    assert(html.includes("👥 Ensemble"), html.slice(0, 600));
    assert(html.includes('data-action="builder-add-member"'));
    assert(html.includes("⭐ Foreground"));
  });
  await test("cast warning past 4, missing member fields flagged", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.openPromptBuilder(null, null, "ensemble", null);
    state.cat.characters.forEach(ch => state.builder.ensembleMembers.push(
      { characterId: ch.id, outfitKey: "", pose: "", placement: "", foreground: false }));
    assert(AG.ensembleCastWarning(5).includes("⚠ Cast of 5"));
    assert.strictEqual(AG.ensembleCastWarning(4), "");
    assert(AG.builderWarnings()[0].includes("identity fidelity"));
    const missing = AG.builderMissingFields(AG.builderSelection());
    assert(missing.includes("Dick Grayson pose"), missing.join());
    assert(missing.includes("Interaction") && missing.includes("Setting"));
    assert(AG.promptBuilderHtml().includes("⚠ Cast of 5"));
  });
  await test("prop assembly: subject, exact text, surface, text warning", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.openPromptBuilder(null, null, "prop", "p1");
    assert.strictEqual(state.builder.propProjectId, "p1");
    state.builder.propSubject = "A brass astrolabe";
    state.builder.propDetails = "Engraved rings, worn leather strap";
    state.builder.propText = "TITANS — Heroes Save City";
    state.builder.propSetting = "on a scarred oak table";
    const prompt = AG.builderAssembledPrompt();
    assert(prompt.includes('Visible text reads "TITANS — Heroes Save City".'), prompt);
    assert(prompt.includes("Setting / surface: on a scarred oak table."), prompt);
    assert.strictEqual(AG.propTextWarning("one two three"), "");
    assert(AG.propTextWarning("one two three four five six seven eight nine ten eleven")
      .includes("⚠ Visible text is 11 words"));
    const html = AG.promptBuilderHtml();
    assert(html.includes("🧱 Prop / scenery"));
    assert(html.includes("short-text rule"));
    assert(AG.collectionDetailHtml("project", state.cat.projects[0])
      .includes('data-action="open-builder-prop"'));
    assert(AG.collectionDetailHtml("ensemble", state.cat.ensembles[0])
      .includes('data-action="open-builder-ensemble"'));
  });
  await test("presets depth: composition/interaction save, universe tag, delete", async () => {
    const root = await gatedSetup();
    AG.openPromptBuilder(null, null, "ensemble", "e1");
    sandbox.document.getElementById("builder-recipe").value = "r1";
    sandbox.document.getElementById("builder-preset-universe").value = "u1";
    sandbox.document.getElementById("builder-interaction").value = "Facing off across a table";
    sandbox.document.getElementById("builder-interaction-preset-name").value = "Table face-off";
    sandbox.document.getElementById("builder-composition").value = "Low angle, dramatic foreshortening";
    sandbox.document.getElementById("builder-composition-preset-name").value = "Low angle";
    await AG.saveBuilderPreset("interactions");
    await AG.saveBuilderPreset("compositions");
    await waitFor(async () =>
      (await readPath(root, ".anansigallery/catalogue.json")).includes("Table face-off"),
      "preset gated save");
    const presets = state.cat.promptPresets;
    assert.strictEqual(presets.interactions[0].universeIds[0], "u1");
    assert.strictEqual(presets.compositions[0].name, "Low angle");
    assert(AG.builderPresetOptionsHtml("interactions", "")
      .includes("🌐 DC"), "universe tag shown");
    /* composition override replaces recipe composition */
    const prompt = AG.builderAssembledPrompt();
    assert(prompt.includes("Low angle, dramatic foreshortening"), prompt);
    assert(!prompt.includes("Bold ink lines"), prompt);
    /* duplicate save tags existing instead of duplicating */
    state.builder.presetUniverseId = "";
    sandbox.document.getElementById("builder-preset-universe").value = "";
    await AG.saveBuilderPreset("interactions");
    assert.strictEqual(state.cat.promptPresets.interactions.length, 1);
    assert(state.builder.feedback.includes("already saved"), state.builder.feedback);
    /* delete selected */
    await AG.deleteBuilderPreset("compositions");
    assert.strictEqual(state.cat.promptPresets.compositions.length, 0);
    assert(state.builder.feedback.includes("deleted"), state.builder.feedback);
    /* old catalogue without compositions loads */
    const old = AG.normalizePromptPresets({ poses: [], settings: [], interactions: [] });
    assert.deepStrictEqual(plain(old.compositions), []);
  });
  await test("planned records per mode + canonical prompt untouched", async () => {
    const root = await gatedSetup();
    state.cat.assets.push({ id: "a1", prompt: "CANONICAL", promptParts: null });
    AG.openPromptBuilder(null, null, "ensemble", "e1");
    sandbox.document.getElementById("builder-recipe").value = "r1";
    sandbox.document.getElementById("builder-ensemble").value = "e1";
    sandbox.document.getElementById("builder-setting").value = "Rooftop";
    sandbox.document.getElementById("builder-interaction").value = "Back-to-back";
    const rec = await AG.savePlannedGeneration();
    assert.strictEqual(rec.mode, "ensemble");
    assert.strictEqual(rec.ensembleId, "e1");
    assert.strictEqual(rec.cast.length, 2);
    assert.strictEqual(rec.cast[0].outfitScope, "character");
    AG.openPromptBuilder(null, null, "prop", "p1");
    sandbox.document.getElementById("builder-recipe").value = "r1";
    sandbox.document.getElementById("builder-prop-project").value = "p1";
    sandbox.document.getElementById("builder-prop-subject").value = "A brass key";
    sandbox.document.getElementById("builder-setting").value = "on velvet";
    const prec = await AG.savePlannedGeneration();
    assert.strictEqual(prec.mode, "prop");
    assert.strictEqual(prec.projectId, "p1");
    assert.strictEqual(prec.subject, "A brass key");
    assert.strictEqual(prec.setting, "on velvet");
    await waitFor(async () => {
      const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
      return saved.plannedGenerations.length === 2;
    }, "planned gated save");
    const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(saved.assets[0].prompt, "CANONICAL");
    /* malformed cast dropped, mode defaults */
    const norm = AG.normalizePlannedGenerations(
      [{ id: "x", prompt: "P", mode: "bogus", cast: [{ nope: 1 }] }]);
    assert.strictEqual(norm[0].mode, "single");
    assert(!("cast" in norm[0]));
  });

  await test("ensemble orchestration: reorder, spread, summary, bulk helpers", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.openPromptBuilder(null, null, "ensemble", null);
    state.cat.characters.forEach(ch => state.builder.ensembleMembers.push(
      { characterId: ch.id, outfitKey: "", pose: "Standing", placement: "", foreground: false }));
    AG.builderEnsureSelection();
    assert.strictEqual(AG.moveBuilderEnsembleMember(4, -1), true);
    assert.strictEqual(state.builder.ensembleMembers[3].characterId, "ch-vic");
    assert.deepStrictEqual(plain(AG.spreadBuilderEnsemblePositions()),
      ["far left", "left", "center", "right", "far right"]);
    state.builder.ensembleMembers[0].depth = "foreground";
    state.builder.ensembleMembers[4].depth = "background";
    const prompt = AG.builderAssembledPrompt();
    assert(prompt.includes("left to right: 1. Dick Grayson"), prompt);
    assert(prompt.includes("(far left, foreground)"), prompt);
    assert(prompt.includes("(far right, background)"), prompt);
    const summary = AG.ensembleSummary(AG.builderEnsembleMembers());
    assert.strictEqual(summary.count, 5);
    assert.strictEqual(summary.pose, 5);
    assert.strictEqual(summary.placement, 5);
    assert(summary.warning.includes("Cast of 5"));
    assert(AG.ensembleCastWarning(7).includes("Cast of 7"));
    const bulk = AG.applyBuilderEnsembleOutfitName("Costume");
    assert.strictEqual(bulk.applied, 5);
    assert.strictEqual(AG.clearBuilderEnsembleField("pose"), 5);
    assert.strictEqual(AG.clearBuilderEnsembleField("placement"), 5);
    const html = AG.promptBuilderHtml();
    assert(html.includes("Cast orchestration"));
    assert(html.includes("Move left") && html.includes("Spread left-to-right"));
    assert(html.includes("builder-member-pose-preset-0"));
  });
  await test("duplicate guard summary + planned cast metadata retention", async () => {
    const root = await gatedSetup();
    AG.openPromptBuilder(null, null, "ensemble", "e1");
    state.builder.ensembleMembers.push({ characterId: "ch-dick", outfitKey: "__none__",
      customOutfit: "a borrowed tuxedo", pose: "Smiling", position: "center",
      depth: "foreground", foreground: true });
    const summary = AG.ensembleSummary(AG.builderEnsembleMembers());
    assert(summary.duplicates.includes("Dick Grayson"));
    state.builder.ensembleMembers.pop();
    state.builder.ensembleMembers[0].position = "far left";
    state.builder.ensembleMembers[0].depth = "foreground";
    state.builder.ensembleMembers[0].pose = "Perched";
    sandbox.document.getElementById("builder-recipe").value = "r1";
    sandbox.document.getElementById("builder-ensemble").value = "e1";
    sandbox.document.getElementById("builder-setting").value = "Rooftop";
    sandbox.document.getElementById("builder-interaction").value = "Back-to-back";
    const rec = await AG.savePlannedGeneration();
    assert.strictEqual(rec.cast[0].order, 0);
    assert.strictEqual(rec.cast[0].position, "far left");
    assert.strictEqual(rec.cast[0].depth, "foreground");
    const norm = AG.normalizePlannedGenerations([rec]);
    assert.strictEqual(norm[0].cast[0].position, "far left");
    assert.strictEqual(norm[0].cast[0].depth, "foreground");
  });
  await test("No Outfit custom text: single blank/custom + ensemble custom", async () => {
    await gatedSetup();
    AG.openPromptBuilder("ch-dick", null, "single", null);
    state.builder.outfitKey = "__none__"; state.builder.customOutfit = "";
    state.builder.pose = "Standing"; state.builder.setting = "Rooftop";
    let prompt = AG.builderAssembledPrompt();
    assert(!prompt.includes("Dick Grayson costume"), prompt);
    assert(!AG.builderMissingFields(AG.builderSelection()).includes("Outfit description"));
    assert(AG.promptBuilderHtml().includes("builder-custom-outfit"));
    state.builder.customOutfit = "a borrowed tuxedo with a blue pocket square";
    prompt = AG.builderAssembledPrompt();
    assert(prompt.includes("borrowed tuxedo"), prompt);
    sandbox.document.getElementById("builder-recipe").value = "r1";
    sandbox.document.getElementById("builder-character").value = "ch-dick";
    sandbox.document.getElementById("builder-outfit").value = "__none__";
    sandbox.document.getElementById("builder-custom-outfit").value = state.builder.customOutfit;
    sandbox.document.getElementById("builder-pose").value = "Standing";
    sandbox.document.getElementById("builder-setting").value = "Rooftop";
    const rec = await AG.savePlannedGeneration();
    assert.strictEqual(rec.outfitKey, "__none__");
    assert.strictEqual(rec.customOutfit, "a borrowed tuxedo with a blue pocket square");
    assert.strictEqual(AG.normalizePlannedGenerations([rec])[0].customOutfit, rec.customOutfit);
    AG.openPromptBuilder(null, null, "ensemble", "e1");
    state.builder.ensembleMembers[0].outfitKey = "__none__";
    state.builder.ensembleMembers[0].customOutfit = "a little black dress";
    state.builder.ensembleMembers[0].pose = "Laughing";
    state.builder.ensembleMembers[1].pose = "Hovering";
    state.builder.setting = "Rooftop"; state.builder.interaction = "Arm in arm";
    prompt = AG.builderAssembledPrompt();
    assert(prompt.includes("Wearing a little black dress"), prompt);
    assert(AG.promptBuilderHtml().includes("builder-member-custom-outfit-0"));
    sandbox.document.getElementById("builder-recipe").value = "r1";
    sandbox.document.getElementById("builder-ensemble").value = "e1";
    sandbox.document.getElementById("builder-setting").value = "Rooftop";
    sandbox.document.getElementById("builder-interaction").value = "Arm in arm";
    const erec = await AG.savePlannedGeneration();
    assert.strictEqual(erec.cast[0].outfitKey, "__none__");
    assert.strictEqual(erec.cast[0].customOutfit, "a little black dress");
    assert.strictEqual(AG.normalizePlannedGenerations([erec])[0].cast[0].customOutfit,
      "a little black dress");
  });
  console.log("\n" + passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
