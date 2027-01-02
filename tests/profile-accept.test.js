"use strict";
/* Accept into Gallery canaries (Bradley Jan 1, 2027: NSFW v1 wombat
   pending review, Accept not working). The wombat queue item is an
   Open canvas item (mode:"open", no character/ensemble/project), so
   accept must file the take into the Inbox (unassigned) with profile
   provenance intact — for profile takes and default-lane takes alike.
   Default single-character accept stays byte-for-byte the old path.
   Run: node tests/profile-accept.test.js */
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
    characterCategories: [], recipes: [],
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

(async () => {
  await test("profile open-canvas take accepts into Inbox with provenance", async () => {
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
    assert(asset && asset.id, "asset returned");
    assert.strictEqual(state.cat.assets.length, 1);
    assert(asset.localRelativePath.startsWith("_Inbox/"),
      "filed in _Inbox, got " + asset.localRelativePath);
    assert(await existsPath(root, asset.localRelativePath), "file written");
    const placement = state.cat.placements.filter(p => p.assetId === asset.id)[0];
    assert(placement && placement.collectionType === "inbox" && placement.isPrimary,
      "primary inbox placement");
    assert.strictEqual(asset.title, "Wombat", "open-canvas title kept");
    assert.strictEqual(asset.prompt, "A wombat");
    assert.strictEqual(asset.generationProvenance.engineProfileId, "ACS-PROFILE-APPLE");
    assert.strictEqual(asset.generationProvenance.engineProfileName, "NSFW");
    assert.strictEqual(asset.generationProvenance.engineProfileVersion, 1);
    assert(asset.generationProvenance.acceptedAt, "acceptedAt stamped");
    assert.strictEqual(AG.queueItemById("q-wombat").status, "done");
    assert.strictEqual(AG.queueItemById("q-wombat").matchedAssetId, asset.id);
    assert.strictEqual(AG.generationTakeById(take.id).state, "accepted");
    const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(saved.assets[0].generationProvenance.engineProfileName, "NSFW",
      "profile provenance survives catalogue save");
    assert.strictEqual(saved.placements[0].collectionType, "inbox");
  });

  await test("default-lane open-canvas take accepts into Inbox too", async () => {
    const root = await setup();
    const take = await stageTake(root, {
      id: "take-apple", jobId: "job-apple", queueItemId: "q-open-default",
      state: "pending-review", mimeType: "image/png",
      stagedRelativePath: "_Generation/Staging/job-apple/take-apple.png",
      _bytes: "fake-png-apple-default",
      provenance: { provider: "local", engine: "comfyui", model: "krea-2-turbo",
        registryEntryId: "krea2-turbo-local-comfyui-gallery-krea-v1", seed: 7 } });
    const asset = await AG.acceptGenerationTake(take.id);
    assert(asset && asset.id);
    assert(asset.localRelativePath.startsWith("_Inbox/"));
    assert.strictEqual(asset.title, "Apple");
    assert.strictEqual(asset.generationProvenance.model, "krea-2-turbo");
    assert.strictEqual(AG.queueItemById("q-open-default").status, "done");
    assert.strictEqual(AG.generationTakeById(take.id).state, "accepted");
  });

  await test("default single-character accept unchanged", async () => {
    const root = await setup();
    const take = await stageTake(root, {
      id: "take-dick", jobId: "job-dick", queueItemId: "q-single",
      state: "pending-review", mimeType: "image/png",
      stagedRelativePath: "_Generation/Staging/job-dick/take-dick.png",
      _bytes: "fake-png-dick-default",
      provenance: { provider: "local", engine: "comfyui", model: "krea-2-turbo",
        seed: 999 } });
    const asset = await AG.acceptGenerationTake(take.id);
    assert(asset && asset.id);
    assert(asset.localRelativePath.startsWith("DC/Dick Grayson/Costume/"),
      "character folder filing unchanged, got " + asset.localRelativePath);
    const placement = state.cat.placements.filter(p => p.assetId === asset.id)[0];
    assert.strictEqual(placement.collectionType, "character");
    assert.strictEqual(placement.collectionId, "ch-dick");
    assert(state.cat.assetCharacters.some(x =>
      x.assetId === asset.id && x.characterId === "ch-dick"));
    assert.strictEqual(AG.queueItemById("q-single").status, "done");
  });

  await test("accept failure is visible feedback, never a silent no-op", async () => {
    const root = await setup();
    const take = await stageTake(root, {
      id: "take-orphan", jobId: "job-orphan", queueItemId: "q-orphan",
      state: "pending-review", mimeType: "image/png",
      stagedRelativePath: "_Generation/Staging/job-orphan/take-orphan.png",
      _bytes: "fake-png-orphan",
      provenance: { provider: "local", engine: "comfyui", model: "krea-2-turbo" } });
    await assert.rejects(() => AG.acceptGenerationTake(take.id),
      /No unambiguous Gallery destination/);
    assert(/✕ Accept failed/.test(state.generation.feedback),
      "generation feedback set: " + state.generation.feedback);
    assert(/✕ Accept failed/.test(state.queue.feedback),
      "queue feedback set (visible on Build Queue): " + state.queue.feedback);
    assert.strictEqual(AG.generationTakeById(take.id).state, "pending-review",
      "take remains pending review");
    assert.strictEqual(state.cat.assets.length, 0, "nothing imported");
  });

  console.log(passed + " passed");
})().catch(err => { console.error(err); process.exit(1); });
