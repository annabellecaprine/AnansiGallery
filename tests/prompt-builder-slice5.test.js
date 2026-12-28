"use strict";
/* Prompt Builder slice 5 (Bradley Dec 27, 2026): queue management + named build lists
   builder. Run: node tests/prompt-builder-slice5.test.js */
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

function seedQueue() {
  state.cat.plannedGenerations = [
    { id: "q1", mode: "single", characterId: "ch-dick", categoryId: "cat-costume",
      recipeId: "r1", prompt: "Dick prompt one", pose: "Perched", setting: "Rooftop",
      status: "planned", sortOrder: 0, createdAt: "2026-12-27T01:00:00Z" },
    { id: "q2", mode: "single", characterId: "ch-kori", categoryId: "cat-costume",
      recipeId: "r1", prompt: "Kori prompt two", pose: "Hovering", setting: "Sky",
      status: "planned", sortOrder: 1, createdAt: "2026-12-27T02:00:00Z" },
    { id: "q3", mode: "prop", subject: "Brass astrolabe", text: "TITANS",
      prompt: "Prop prompt three", status: "generated", sortOrder: 2,
      createdAt: "2026-12-27T03:00:00Z" }];
  state.cat.buildLists = [];
  state.queue = { selected: {}, filter: "all", buildListId: "all",
    feedback: "", editId: "", matchListId: "" };
}

(async () => {
  await test("legacy statuses normalize, malformed build lists dropped", () => {
    state.cat = catalogue(); AG.normalizeCatalogue(state.cat); resetBuilder(); seedQueue();
    state.cat.buildLists = [{ id: "bl1", name: " Carebear Build List " },
      { id: "bl1", name: "dup" }, { name: "no id" }, "junk", { id: "bl2", name: "  " }];
    AG.normalizeCatalogue(state.cat);
    assert.deepStrictEqual(plain(state.cat.buildLists.map(l => l.name)),
      ["Carebear Build List"]);
    assert.strictEqual(AG.queueItemById("q3").status, "done", "generated -> done");
    assert.strictEqual(AG.queuePlannedCount(), 2);
    assert(AG.queueLabel(AG.queueItemById("q1")).includes("Dick Grayson / Costume"));
    const html = AG.queueHtml();
    assert(html.includes("📋 Build queue") && html.includes("● Planned"));
    assert(html.includes("Carebear Build List"));
    assert(AG.sidebarHtml().includes("📋 Build queue"));
  });
  await test("status, reorder, edit persist through gated save", async () => {
    const root = await gatedSetup(); seedQueue();
    await AG.moveQueueItem("q2", -1);
    assert.deepStrictEqual(plain(AG.queueItems().map(r => r.id)), ["q2", "q1", "q3"]);
    await AG.setQueueStatus(["q2"], "skipped");
    assert.strictEqual(AG.queueItemById("q2").status, "skipped");
    await AG.editQueueItem("q1", { prompt: "Dick prompt edited", pose: "Diving",
      setting: "Alley", notes: "redo hands" });
    assert.strictEqual(AG.queueItemById("q1").prompt, "Dick prompt edited");
    assert.strictEqual(AG.queueItemById("q1").notes, "redo hands");
    await AG.editQueueItem("q1", { prompt: "   " });
    assert.strictEqual(AG.queueItemById("q1").prompt, "Dick prompt edited",
      "empty prompt edit refused");
    await waitFor(async () =>
      (await readPath(root, ".anansigallery/catalogue.json")).includes("Dick prompt edited"),
      "queue gated save");
  });
  await test("build list create from selection, export clean, delete unassigns", async () => {
    await gatedSetup(); seedQueue();
    const list = await AG.createBuildList("Carebear Build List", ["q1", "q2"]);
    assert(list && list.name === "Carebear Build List");
    assert.strictEqual(AG.queueItemById("q1").buildListId, list.id);
    const text = AG.exportBuildListText(list.id);
    assert(text.startsWith("Carebear Build List — 2 prompt(s)"), text);
    assert(text.includes("1. [Dick Grayson / Costume]\nDick prompt one"), text);
    assert(text.includes("2. [Koriand'r / Costume]\nKori prompt two"), text);
    await AG.setQueueStatus(["q2"], "done");
    assert(AG.exportBuildListText(list.id).includes("1 prompt(s)"),
      "export defaults to planned only");
    await AG.assignQueueToBuildList(["q3"], list.id);
    assert.strictEqual(AG.queueItemById("q3").buildListId, list.id);
    await AG.deleteBuildList(list.id);
    assert.strictEqual(state.cat.buildLists.length, 0);
    assert(!AG.queueItemById("q1").buildListId, "items unassigned, not deleted");
    assert.strictEqual(AG.queueItems().length, 3);
  });
  await test("bulk delete requires typed DELETE", async () => {
    await gatedSetup(); seedQueue();
    await AG.deleteQueueItems(["q1", "q2"], "delete");
    assert.strictEqual(AG.queueItems().length, 3, "wrong typed text refused");
    assert(state.queue.feedback.includes("typed DELETE"));
    await AG.deleteQueueItems(["q1", "q2"], "DELETE");
    assert.deepStrictEqual(plain(AG.queueItems().map(r => r.id)), ["q3"]);
  });
  await test("match auto-fills prompt/parts/cast, marks done", async () => {
    await gatedSetup(); seedQueue();
    state.cat.assets.push({ id: "a-new", title: "Imported Dick", prompt: "",
      recipeId: null, importedAt: "2026-12-27T04:00:00Z" });
    const summary = AG.queueMatchSummary(AG.queueItemById("q1"), state.cat.assets[0]);
    assert(summary.includes("Auto-fill: prompt"), summary);
    await AG.applyQueueMatch("q1", "a-new");
    const a = state.cat.assets[0];
    assert.strictEqual(a.prompt, "Dick prompt one");
    assert.strictEqual(a.recipeId, "r1");
    assert.strictEqual(a.promptParts.pose, "Perched");
    assert.strictEqual(a.promptParts.setting, "Rooftop");
    assert.strictEqual(a.promptParts.assembledFrom.characterId, "ch-dick");
    assert(state.cat.assetCharacters.some(x =>
      x.assetId === "a-new" && x.characterId === "ch-dick"));
    assert.strictEqual(AG.queueItemById("q1").status, "done");
    assert.strictEqual(AG.queueItemById("q1").matchedAssetId, "a-new");
    /* re-match does not duplicate cast link */
    await AG.applyQueueMatch("q1", "a-new");
    assert.strictEqual(state.cat.assetCharacters.filter(x => x.assetId === "a-new").length, 1);
  });
  console.log("\n" + passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
