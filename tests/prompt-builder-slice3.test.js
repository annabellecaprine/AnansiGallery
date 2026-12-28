"use strict";
/* Prompt Builder slice 3 (Bradley Dec 27, 2026): manual single-character
   builder. Run: node tests/prompt-builder-slice3.test.js */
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

function catalogue(extra) {
  return Object.assign({
    schemaVersion: 1, revision: 1735,
    createdAt: "2026-12-27T00:00:00Z", updatedAt: "2026-12-27T00:00:00Z",
    universes: [{ id: "u1", name: "DC", sortOrder: 0 }],
    categoryDefs: [
      { id: "cat-costume", key: "costume", label: "Costume", folderName: "Costume", sortOrder: 0, isDefault: true },
      { id: "cat-dinner", key: "dinner", label: "Dinner", folderName: "Dinner", sortOrder: 3, isDefault: true }],
    characters: [{ id: "ch-dick", universeId: "u1", name: "Dick Grayson", alias: "Nightwing",
      baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 0,
      promptProfile: { appearance: "A lean acrobatic man with jet-black hair and blue eyes",
        signature: "Electric-blue bird emblem", palette: "black and electric blue",
        outfits: [
          { id: "o-nightwing", name: "Nightwing (blue)", categoryId: "cat-costume",
            description: "a black tactical bodysuit with a blue bird emblem",
            grooming: "Hair tousled", tags: ["classic"], source: "manual", default: true },
          { id: "o-training", name: "Training uniform", categoryId: "cat-costume",
            description: "his own reinforced training uniform", grooming: "", tags: [], source: "manual" }] } }],
    characterCategories: [],
    recipes: [{ id: "r1", name: "Tensor comic",
      promptTemplate: { opening: "American superhero comic illustration",
        composition: "Bold ink lines, intricate crosshatching",
        avoid: "blurry faces" } }],
    assets: [], placements: [], assetCharacters: [],
    ensembles: [{ id: "e1", name: "Titans", universeId: "u1", description: "",
      coverAssetId: null, sortOrder: 0 }],
    projects: [],
    ensembleMembers: [{ ensembleId: "e1", characterId: "ch-dick", sortOrder: 0 }],
    projectMembers: [], recentCharacterIds: [], recentEnsembleIds: [],
    recentProjectIds: [], trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
    deletedRecords: [], deletedProjects: [], lastUndo: null,
    wardrobe: [
      { id: "w-training", name: "Training uniform", scope: "team",
        description: "team training uniform", categoryId: "cat-costume",
        grooming: "", tags: [], source: "manual", ensembleIds: ["e1"], universeIds: [] },
      { id: "w-tux", name: "Tuxedo", scope: "universal",
        description: "a classic black tuxedo", categoryId: "cat-dinner",
        grooming: "", tags: ["formal"], source: "manual", ensembleIds: [], universeIds: [] },
      { id: "w-training-u", name: "Training uniform", scope: "universal",
        description: "generic training uniform", categoryId: null,
        grooming: "", tags: [], source: "manual", ensembleIds: [], universeIds: [] }],
    promptPresets: { poses: [{ id: "pose1", name: "Rooftop perch",
        text: "Perched on a rooftop parapet, grinning" }],
      settings: [], interactions: [] }
  }, extra || {});
}
function resetBuilder() {
  state.builder = { characterId: "", search: "", recipeId: "", outfitKey: "",
    categoryId: "", pose: "", setting: "", posePresetId: "", settingPresetId: "",
    posePresetName: "", settingPresetName: "", feedback: "" };
  state.view = "roster";
}
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
const tick = () => new Promise(r => setTimeout(r, 15));
async function waitFor(fn, what) {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await tick(); }
  throw new Error("timed out waiting for " + what);
}

(async () => {
  await test("assembly golden string: order, Wearing, palette/avoid labels, sentences", () => {
    const out = AG.assemblePromptParts({
      opening: "American superhero comic illustration",
      appearance: "A lean man with black hair", signature: "Blue emblem",
      palette: "black and blue", attire: "a black bodysuit",
      grooming: "Hair tousled", pose: "Perched on a parapet",
      setting: "Rooftop at night", composition: "Bold ink lines",
      avoid: "blurry faces" });
    assert.strictEqual(out,
      "American superhero comic illustration. A lean man with black hair. " +
      "Blue emblem. Color palette: black and blue. Wearing a black bodysuit. " +
      "Hair tousled. Perched on a parapet. Rooftop at night. Bold ink lines. " +
      "Avoid: blurry faces.");
  });
  await test("assembly: custom order first, omitted fields appended, empties skipped", () => {
    const out = AG.assemblePromptParts(
      { opening: "Opening", pose: "Pose here", attire: "Wearing a cape already." },
      ["pose", "opening"]);
    assert.strictEqual(out, "Pose here. Opening. Wearing a cape already.");
    assert.strictEqual(AG.assemblePromptParts({}), "");
    assert.strictEqual(AG.assemblePromptParts({ palette: "Color palette: red" }),
      "Color palette: red.");
  });
  await test("builder defaults: character, recipe, default outfit; assembled prompt", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    const sel = AG.builderSelection();
    assert.strictEqual(sel.character.id, "ch-dick");
    assert.strictEqual(sel.recipe.id, "r1");
    assert.strictEqual(sel.outfit.id, "o-nightwing");
    assert.strictEqual(sel.entry.scope, "character");
    state.builder.pose = "Perched on a parapet";
    state.builder.setting = "Rooftop at night";
    const prompt = AG.builderAssembledPrompt();
    assert(prompt.startsWith("American superhero comic illustration. A lean acrobatic man"), prompt);
    assert(prompt.includes("Wearing a black tactical bodysuit"), prompt);
    assert(prompt.endsWith("Avoid: blurry faces."), prompt);
    assert.deepStrictEqual(plain(AG.builderMissingFields(sel)), []);
  });
  await test("explicit no outfit clears attire from live prompt", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.openPromptBuilder("ch-dick", "cat-dinner");
    assert(AG.builderAssembledPrompt().includes("classic black tuxedo"));
    state.builder.outfitKey = "__none__";
    const sel = AG.builderSelection();
    assert.strictEqual(sel.outfit, null);
    assert.strictEqual(sel.entry, null);
    assert(!AG.builderAssembledPrompt().includes("tuxedo"), AG.builderAssembledPrompt());
    assert(!AG.builderMissingFields(sel).includes("Outfit description"));
    assert(AG.builderOutfitOptionsHtml(state.cat.characters[0])
      .includes('value="__none__" selected'));
  });
  await test("outfit picker: grouped scopes, shadowed flagged and disabled", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.builderSelection();
    const html = AG.builderOutfitOptionsHtml(state.cat.characters[0]);
    assert(html.includes("👤 Character-specific"), html);
    assert(html.includes("👥 Team / Organization"), html);
    assert(html.includes("🌐 Universal"), html);
    assert(html.includes("★ Nightwing (blue) — Costume"), html);
    assert(html.includes("⚠ Shadowed by 👤 Character-specific"), html);
    assert(/value="team:w-training"[^>]*disabled/.test(html), html);
    assert(/value="universal:w-training-u"[^>]*disabled/.test(html), html);
    assert(!/value="universal:w-tux"[^>]*disabled/.test(html), html);
    const resolved = AG.resolveOutfitForCharacter(state.cat.characters[0],
      "Training uniform", state.cat);
    assert.strictEqual(resolved.scope, "character");
    assert.strictEqual(resolved.outfit.id, "o-training");
  });
  await test("coverage entry preselects category outfit; character entry opens builder", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.openPromptBuilder("ch-dick", "cat-dinner");
    assert.strictEqual(state.view, "builder");
    assert.strictEqual(AG.builderSelection().outfit.id, "w-tux");
    assert.strictEqual(AG.builderSelection().entry.scope, "universal");
    const cov = AG.coverageHtml();
    assert(cov.includes('data-action="open-builder"'), "coverage build entry");
    assert(cov.includes("🧩 Build"), cov.slice(0, 400));
    state.characterId = "ch-dick"; state.categoryId = null;
    const chHtml = AG.characterHtml();
    assert(chHtml.includes("🧩 Build prompt"), "character sticky entry");
    assert(AG.sidebarHtml().includes("🧩 Prompt Builder"), "sidebar entry");
  });
  await test("builder view: search, presets, live preview, count, missing fields", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    AG.openPromptBuilder("ch-dick", null);
    const html = AG.promptBuilderHtml();
    assert(html.includes("🧩 Prompt Builder"));
    assert(html.includes('id="builder-search"'));
    assert(html.includes("Rooftop perch"), "pose preset listed");
    assert(html.includes('id="builder-preview"'));
    assert(html.includes("characters</strong>"), "character count");
    assert(html.includes("⚠ <strong>Missing:</strong> Pose, Setting"), html);
    assert(html.includes('data-action="builder-copy"'));
    assert(html.includes('data-action="builder-plan"'));
  });
  await test("preset save via gated mutate; duplicate detected; old catalogue loads", async () => {
    const root = new DirHandle("lib");
    state.cat = catalogue(); delete state.cat.plannedGenerations;
    AG.normalizeCatalogue(state.cat); resetBuilder();
    assert.deepStrictEqual(plain(state.cat.plannedGenerations), []);
    state.root = root; state.loadedRevision = state.cat.revision;
    await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
    AG.openPromptBuilder("ch-dick", null);
    sandbox.document.getElementById("builder-character").value = "ch-dick";
    sandbox.document.getElementById("builder-recipe").value = "r1";
    sandbox.document.getElementById("builder-outfit").value = "character:o-nightwing";
    sandbox.document.getElementById("builder-pose").value = "Balancing on a gargoyle";
    sandbox.document.getElementById("builder-pose-preset-name").value = "Gargoyle balance";
    await AG.saveBuilderPreset("poses");
    await waitFor(async () =>
      (await readPath(root, ".anansigallery/catalogue.json")).includes("Gargoyle balance"),
      "preset gated save");
    assert(state.cat.promptPresets.poses.some(p => p.name === "Gargoyle balance"));
    const before = state.cat.promptPresets.poses.length;
    await AG.saveBuilderPreset("poses");
    assert.strictEqual(state.cat.promptPresets.poses.length, before, "no duplicate");
    assert(state.builder.feedback.includes("already saved"), state.builder.feedback);
  });
  await test("planned generation stub + copy payload", async () => {
    const root = new DirHandle("lib");
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder();
    state.root = root; state.loadedRevision = state.cat.revision;
    await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
    AG.openPromptBuilder("ch-dick", "cat-dinner");
    sandbox.document.getElementById("builder-character").value = "ch-dick";
    sandbox.document.getElementById("builder-recipe").value = "r1";
    sandbox.document.getElementById("builder-outfit").value = "universal:w-tux";
    sandbox.document.getElementById("builder-pose").value = "Adjusting his bow tie";
    sandbox.document.getElementById("builder-setting").value = "Gala ballroom";
    AG.syncBuilderFromDom();
    const expected = AG.builderAssembledPrompt();
    assert(expected.includes("Wearing a classic black tuxedo"), expected);
    /* copy payload: capture clipboard write */
    let copied = null;
    sandbox.navigator = { clipboard: { writeText: async t => { copied = t; } } };
    AG.actions["builder-copy"]({ getAttribute: () => null, textContent: "Copy",
      setAttribute() {} });
    await tick();
    assert.strictEqual(copied, expected);
    const rec = await AG.savePlannedGeneration();
    assert(rec && rec.status === "planned");
    assert.strictEqual(rec.prompt, expected);
    assert.strictEqual(rec.outfitScope, "universal");
    assert.strictEqual(rec.categoryId, "cat-dinner");
    await waitFor(async () =>
      (await readPath(root, ".anansigallery/catalogue.json")).includes('"planned"'),
      "planned gated save");
    const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(saved.plannedGenerations.length, 1);
    assert.strictEqual(saved.plannedGenerations[0].prompt, expected);
    /* malformed planned entries dropped on load */
    assert.deepStrictEqual(plain(AG.normalizePlannedGenerations(
      [{ id: "x" }, null, { id: "y", prompt: "P", status: "bogus" }])),
      [{ id: "y", prompt: "P", status: "planned", sortOrder: 0, mode: "single",
         pose: "", setting: "", interaction: "", composition: "", text: "", subject: "",
         details: "", notes: "", createdAt: "" }]);
  });
  console.log("\n" + passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
