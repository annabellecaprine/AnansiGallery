"use strict";
/* Asset Recipe/provenance canaries (Bradley Jan 1, 2027: accepted NSFW
   wombat in Inbox, Recipe dropdown showed None, profile nowhere visible).
   Cause: provenance was saved on the asset but the inspector dropdown
   listed only old catalogue recipes and no provenance section rendered.
   Fix: accept stamps the profile on the asset record, the dropdown
   includes Engine Profiles, legacy provenance-only assets display their
   profile without migration, save preserves, provenance section shows it.
   Run: node tests/asset-recipe-profile.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

class FakeFile extends Blob {
  constructor(parts, name) { super(parts); this.name = name; }
}
function notFound(name) { const e = new Error(name); e.name = "NotFoundError"; return e; }
class FileHandle {
  constructor(parent, name, blob) { this.kind = "file"; this.parent = parent; this.name = name; this.blob = blob; }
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
      if (!opts || !opts.create) throw notFound(name);
      h = new DirHandle(name); this.children.set(name, h);
    }
    return h;
  }
  async getFileHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) {
      if (!opts || !opts.create) throw notFound(name);
      h = new FileHandle(this, name, new FakeFile([], name)); this.children.set(name, h);
    }
    return h;
  }
  async removeEntry(name) { if (!this.children.delete(name)) throw notFound(name); }
  values() {
    const entries = Array.from(this.children.values()); let i = 0;
    return { next: async () => i < entries.length
      ? { done: false, value: entries[i++] } : { done: true } };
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
async function readPath(root, rel) {
  const parts = rel.split("/"); let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
  return (await (await dir.getFileHandle(parts[parts.length - 1])).getFile()).text();
}
async function existsPath(root, rel) {
  try { await readPath(root, rel); return true; } catch (e) { return false; }
}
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
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }

function catalogue() {
  return {
    schemaVersion: 1, revision: 7,
    createdAt: "2027-01-01T00:00:00Z", updatedAt: "2027-01-01T00:00:00Z",
    universes: [{ id: "u1", name: "DC", sortOrder: 0 }],
    categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
      folderName: "Costume", sortOrder: 0, isDefault: true }],
    characters: [{ id: "ch-dick", universeId: "u1", name: "Dick Grayson",
      alias: "", baseDescription: "", priority: "Normal", coverAssetId: null,
      sortOrder: 0 }],
    characterCategories: [],
    recipes: [{ id: "recipe-old", name: "Tensor comic — Krea-2" }],
    assets: [], placements: [], assetCharacters: [],
    ensembles: [], projects: [], ensembleMembers: [], projectMembers: [],
    recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
    trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
    deletedRecords: [], deletedProjects: [], lastUndo: null, wardrobe: [],
    promptPresets: { poses: [], settings: [], interactions: [] },
    plannedGenerations: [
      { id: "q-wombat", mode: "open", title: "Wombat", prompt: "A wombat",
        notes: "For all images of Wombats", status: "planned", sortOrder: 0,
        engineProfileId: "ACS-PROFILE-APPLE", engineProfileName: "NSFW",
        engineProfileVersion: 1, createdAt: "2027-01-01T21:45:00Z" },
      { id: "q-open-default", mode: "open", title: "Apple", prompt: "An apple",
        status: "planned", sortOrder: 1, createdAt: "2027-01-01T21:46:00Z" },
      { id: "q-single", mode: "single", characterId: "ch-dick",
        categoryId: "cat-costume", prompt: "Dick prompt one",
        status: "planned", sortOrder: 2, createdAt: "2027-01-01T21:47:00Z" },
      { id: "q-orphan", mode: "ensemble", ensembleId: "ens-deleted",
        prompt: "Orphan ensemble", status: "planned", sortOrder: 3,
        createdAt: "2027-01-01T21:48:00Z" }],
    buildLists: [] };
}
async function setup() {
  const root = new DirHandle("lib");
  state.cat = catalogue(); AG.normalizeCatalogue(state.cat);
  state.root = root; state.loadedRevision = state.cat.revision;
  state.queue = { selected: {}, filter: "all", buildListId: "all",
    feedback: "", editId: "", matchListId: "" };
  state.generation = { ledger: null, loadedRevision: null, feedback: "",
    health: "", busy: {}, thumbUrls: {}, config: null, reviewSelected: {},
    fetchImpl: globalThis.fetch };
  await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
  await AG.loadGenerationLedger();
  return root;
}
async function stageTake(root, take) {
  await writePath(root, take.stagedRelativePath, take._bytes);
  delete take._bytes;
  state.generation.ledger.generationTakes.push(take);
  await AG.saveGenerationLedger();
  return take;
}


function seedRegistry() {
  store.set("anansi-machine-id", "machine-test");
  store.set("anansi-engine-profiles", JSON.stringify([
    { id: "ACS-PROFILE-APPLE", name: "NSFW", version: 1, capability: "image",
      graph: { "1": { class_type: "KSampler", inputs: {} } }, slots: [],
      confirmedOn: { "machine-test": "2027-01-01T21:38:00Z" } }]));
}
(async () => {
  await test("accept stamps profile visibly; dropdown + provenance show NSFW v1", async () => {
    seedRegistry();
    const root = await setup();
    const take = await stageTake(root, {
      id: "take-wombat", jobId: "job-wombat", queueItemId: "q-wombat",
      state: "pending-review", mimeType: "image/png",
      stagedRelativePath: "_Generation/Staging/job-wombat/take-wombat.png",
      _bytes: "fake-png-wombat-profile",
      provenance: { provider: "local", engine: "comfyui",
        engineProfileId: "ACS-PROFILE-APPLE", engineProfileName: "NSFW",
        engineProfileVersion: 1, engineProfileCapability: "image",
        seed: 42, durationMs: 17000 } });
    const asset = await AG.acceptGenerationTake(take.id);
    assert.strictEqual(asset.engineProfileId, "ACS-PROFILE-APPLE",
      "profile stamped on asset record, not only provenance");
    assert.strictEqual(asset.engineProfileName, "NSFW");
    assert.strictEqual(asset.engineProfileVersion, 1);
    assert.strictEqual(asset.recipeId, null);
    assert.strictEqual(AG.assetRecipeValue(asset), "profile:ACS-PROFILE-APPLE");
    const opts = AG.assetRecipeOptionsHtml(asset);
    assert(/<optgroup label="🧪 Engine Profiles">/.test(opts), "profile optgroup: " + opts);
    assert(/value="profile:ACS-PROFILE-APPLE" selected>🖼 NSFW v1 · ✓ Confirmed working</.test(opts),
      "selected emoji+confirmed option: " + opts);
    assert(/<optgroup label="Recipes">/.test(opts) && /Tensor comic/.test(opts),
      "old recipes still listed");
    const prov = AG.assetProvenanceHtml(asset);
    assert(/Generation provenance/.test(prov) && /🖼 NSFW v1/.test(prov),
      "provenance section shows profile: " + prov);
    const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(saved.assets[0].engineProfileName, "NSFW",
      "stamp survives catalogue save");
    assert.strictEqual(saved.assets[0].generationProvenance.engineProfileName, "NSFW");
    // Reload: normalize a fresh parse, display unchanged.
    const reloaded = JSON.parse(JSON.stringify(saved));
    AG.normalizeCatalogue(reloaded);
    assert.strictEqual(AG.assetRecipeValue(reloaded.assets[0]),
      "profile:ACS-PROFILE-APPLE", "reload preserves recipe display");
  });

  await test("legacy provenance-only asset displays NSFW v1, no migration loss", async () => {
    store.delete("anansi-engine-profiles"); // registry empty on this machine
    await setup();
    const legacy = { id: "a-wombat", title: "Wombat", recipeId: null,
      generationProvenance: { provider: "local", engine: "comfyui",
        engineProfileId: "ACS-PROFILE-APPLE", engineProfileName: "NSFW",
        engineProfileVersion: 1, engineProfileCapability: "image",
        acceptedAt: "2027-01-01T21:55:47Z" } };
    assert(!("engineProfileId" in legacy), "pre-stamp shape");
    assert.strictEqual(AG.assetRecipeValue(legacy), "profile:ACS-PROFILE-APPLE",
      "derives from provenance");
    const opts = AG.assetRecipeOptionsHtml(legacy);
    assert(/value="profile:ACS-PROFILE-APPLE" selected>🖼 NSFW v1 · from provenance</.test(opts),
      "shows NSFW v1 even without registry entry: " + opts);
    assert(/🖼 NSFW v1/.test(AG.assetProvenanceHtml(legacy)));
    // Saving unchanged stamps top-level, provenance untouched.
    AG.applyAssetRecipeValue(legacy, AG.assetRecipeValue(legacy));
    assert.strictEqual(legacy.engineProfileName, "NSFW");
    assert.strictEqual(legacy.generationProvenance.acceptedAt, "2027-01-01T21:55:47Z");
    const round = JSON.parse(JSON.stringify({ assets: [legacy] }));
    assert.strictEqual(round.assets[0].engineProfileId, "ACS-PROFILE-APPLE");
    // Choosing None sticks (explicit null beats provenance fallback),
    // while provenance history remains visible.
    AG.applyAssetRecipeValue(legacy, "");
    assert.strictEqual(AG.assetRecipeValue(legacy), "", "None stays None after save");
    assert(/🖼 NSFW v1/.test(AG.assetProvenanceHtml(legacy)),
      "generation history still shown");
  });

  await test("default Krea lane accept stamps lane; dropdown selects it, not None", async () => {
    seedRegistry();
    const root = await setup();
    const take = await stageTake(root, {
      id: "take-apple", jobId: "job-apple", queueItemId: "q-open-default",
      state: "pending-review", mimeType: "image/png",
      stagedRelativePath: "_Generation/Staging/job-apple/take-apple.png",
      _bytes: "fake-png-apple-default",
      provenance: { provider: "local", engine: "comfyui", model: "krea-2-turbo",
        registryEntryId: "krea2-turbo-local-comfyui-gallery-krea-v1", seed: 7 } });
    const asset = await AG.acceptGenerationTake(take.id);
    assert(!asset.engineProfileId, "no profile stamped on default lane");
    assert.strictEqual(asset.generationLaneId,
      "krea2-turbo-local-comfyui-gallery-krea-v1",
      "default lane stamped on asset record, not only provenance");
    assert.strictEqual(asset.generationLaneName, "Krea 2 Turbo — Local ComfyUI");
    assert.strictEqual(asset.recipeId, null);
    assert.strictEqual(AG.assetRecipeValue(asset),
      "lane:krea2-turbo-local-comfyui-gallery-krea-v1");
    const opts = AG.assetRecipeOptionsHtml(asset);
    assert(/value="lane:krea2-turbo-local-comfyui-gallery-krea-v1" selected>🎨 Krea 2 Turbo — Local ComfyUI \(default lane\)</.test(opts),
      "default lane option selected: " + opts);
    assert(!/<option value="" selected>None</.test(opts), "None not selected");
    assert(!/profile:ACS-PROFILE-APPLE" selected/.test(opts));
    assert(/🎨 Krea 2 Turbo/.test(AG.assetProvenanceHtml(asset)),
      "provenance names the default lane");
    const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(saved.assets[0].generationLaneName,
      "Krea 2 Turbo — Local ComfyUI", "lane stamp survives catalogue save");
    const reloaded = JSON.parse(JSON.stringify(saved));
    AG.normalizeCatalogue(reloaded);
    assert.strictEqual(AG.assetRecipeValue(reloaded.assets[0]),
      "lane:krea2-turbo-local-comfyui-gallery-krea-v1",
      "reload preserves lane display");
    // Saving unchanged (inspector Save with the derived value) preserves.
    AG.applyAssetRecipeValue(reloaded.assets[0],
      AG.assetRecipeValue(reloaded.assets[0]));
    assert.strictEqual(reloaded.assets[0].generationLaneId,
      "krea2-turbo-local-comfyui-gallery-krea-v1");
    assert.strictEqual(AG.assetRecipeValue(reloaded.assets[0]),
      "lane:krea2-turbo-local-comfyui-gallery-krea-v1");
  });

  await test("legacy Krea provenance-only asset (Two wombats) displays default lane", async () => {
    seedRegistry();
    await setup();
    const legacy = { id: "a-two-wombats", title: "Two wombats", recipeId: null,
      generationProvenance: { provider: "local", engine: "comfyui",
        model: "krea-2-turbo",
        registryEntryId: "krea2-turbo-local-comfyui-gallery-krea-v1",
        workflowId: "gallery-krea-v1", durationMs: 18000,
        acceptedAt: "2027-01-01T22:11:15Z" } };
    assert(!("generationLaneId" in legacy) && !("engineProfileId" in legacy),
      "pre-stamp shape");
    assert.strictEqual(AG.assetRecipeValue(legacy),
      "lane:krea2-turbo-local-comfyui-gallery-krea-v1",
      "derives lane from provenance, no migration");
    const opts = AG.assetRecipeOptionsHtml(legacy);
    assert(/value="lane:krea2-turbo-local-comfyui-gallery-krea-v1" selected>🎨 Krea 2 Turbo — Local ComfyUI \(default lane\)</.test(opts),
      "lane selected for legacy asset: " + opts);
    assert(/🎨 Krea 2 Turbo/.test(AG.assetProvenanceHtml(legacy)));
    // Saving unchanged stamps top-level, provenance untouched.
    AG.applyAssetRecipeValue(legacy, AG.assetRecipeValue(legacy));
    assert.strictEqual(legacy.generationLaneName, "Krea 2 Turbo — Local ComfyUI");
    assert.strictEqual(legacy.generationProvenance.acceptedAt,
      "2027-01-01T22:11:15Z");
    // Manual None sticks over provenance; history remains visible.
    AG.applyAssetRecipeValue(legacy, "");
    assert.strictEqual(AG.assetRecipeValue(legacy), "",
      "manual None stays None after save");
    assert(/<option value="" selected>None</.test(AG.assetRecipeOptionsHtml(legacy)));
    assert(/🎨 Krea 2 Turbo/.test(AG.assetProvenanceHtml(legacy)),
      "generation history still shown");
    // Explicit-null shape saved by the pre-lane build also stays None.
    const savedNone = { id: "a-none", title: "X", recipeId: null,
      engineProfileId: null, engineProfileName: null,
      generationProvenance: { model: "krea-2-turbo" } };
    assert.strictEqual(AG.assetRecipeValue(savedNone), "",
      "explicit manual None from older build wins over provenance");
  });

  await test("truly none/manual asset stays None; lane option still offered", async () => {
    seedRegistry();
    await setup();
    const manual = { id: "a-manual", title: "Imported", recipeId: null };
    assert.strictEqual(AG.assetRecipeValue(manual), "");
    const opts = AG.assetRecipeOptionsHtml(manual);
    assert(/<option value="" selected>None</.test(opts), "None selected: " + opts);
    assert(/value="lane:krea2-turbo-local-comfyui-gallery-krea-v1">🎨 Krea 2 Turbo — Local ComfyUI \(default lane\)</.test(opts),
      "lane represented unselected: " + opts);
    const unknown = { id: "a-unknown", title: "Y", recipeId: null,
      generationProvenance: { provider: "local", engine: "comfyui",
        model: "some-other-model" } };
    assert.strictEqual(AG.assetRecipeValue(unknown), "",
      "unknown-model provenance does not invent the Krea lane");
  });

  await test("old recipe selection round-trips and clears profile stamp", async () => {
    seedRegistry();
    await setup();
    const a = { id: "a1", title: "X", recipeId: null,
      engineProfileId: "ACS-PROFILE-APPLE", engineProfileName: "NSFW",
      engineProfileVersion: 1, engineProfileCapability: "image" };
    AG.applyAssetRecipeValue(a, "recipe-old");
    assert.strictEqual(a.recipeId, "recipe-old");
    assert.strictEqual(a.engineProfileId, null);
    assert.strictEqual(AG.assetRecipeValue(a), "recipe-old");
    assert(/value="recipe-old" selected>Tensor comic/.test(AG.assetRecipeOptionsHtml(a)));
    AG.applyAssetRecipeValue(a, "profile:ACS-PROFILE-APPLE");
    assert.strictEqual(a.recipeId, null);
    assert.strictEqual(a.engineProfileName, "NSFW");
    assert.strictEqual(a.generationLaneId, null, "profile clears lane stamp");
    assert.strictEqual(AG.assetRecipeValue(a), "profile:ACS-PROFILE-APPLE");
    // Lane round-trips against profile and old recipe without residue.
    AG.applyAssetRecipeValue(a,
      "lane:krea2-turbo-local-comfyui-gallery-krea-v1");
    assert.strictEqual(a.recipeId, null);
    assert.strictEqual(a.engineProfileId, null, "lane clears profile stamp");
    assert.strictEqual(a.generationLaneName, "Krea 2 Turbo — Local ComfyUI");
    assert.strictEqual(AG.assetRecipeValue(a),
      "lane:krea2-turbo-local-comfyui-gallery-krea-v1");
    assert(/value="lane:krea2-turbo-local-comfyui-gallery-krea-v1" selected>🎨 Krea 2 Turbo/.test(
      AG.assetRecipeOptionsHtml(a)));
    AG.applyAssetRecipeValue(a, "recipe-old");
    assert.strictEqual(a.generationLaneId, null, "old recipe clears lane stamp");
    assert.strictEqual(AG.assetRecipeValue(a), "recipe-old");
  });

  await test("inspector wires dropdown + provenance section", async () => {
    assert(/Recipe \/ Engine Profile/.test(html), "inspector label");
    assert(/assetRecipeOptionsHtml\(a,v\("recipeId",assetRecipeValue\(a\)\)\)/.test(html),
      "inspector dropdown source");
    assert(/assetProvenanceHtml\(a\)/.test(html), "inspector provenance section");
    assert(/applyAssetRecipeValue\(a,\$\("as-recipe"\)\.value\)/.test(html),
      "save handler applies unified value");
  });

  console.log(passed + " passed");
})().catch(err => { console.error(err); process.exit(1); });
