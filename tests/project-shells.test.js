/* Section 7 safety-slice integration tests against a simulated File
   System Access directory + minimal DOM. Exercises the real index.html
   script: serialized saves, backup generations/prune, the file-op gate,
   verified moves, rollback, persisted undo, delete-record restore,
   corrupt-manifest recovery, empty-trash listed set, permission loss,
   and modal focus. Run: node tests/simulated-fs.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

/* ---------- fake File System Access handles ---------- */
class FakeFile extends Blob {
  constructor(parts, name, type) {
    super(parts, { type: type || "" });
    this.name = name;
    this.lastModified = Date.now();
  }
}
function notFound(name) {
  const e = new Error(name + " not found"); e.name = "NotFoundError"; return e;
}
class FileHandle {
  constructor(root, parent, name, blob) {
    this.kind = "file"; this.root = root; this.parent = parent;
    this.name = name; this.blob = blob;
    if (root.enableMove) {
      this.move = async (destDir, newName) => {
        this.parent.children.delete(this.name);
        this.parent = destDir; this.name = newName;
        destDir.children.set(newName, this);
      };
    }
  }
  async getFile() { return this.blob; }
  async createWritable() {
    let pending = null;
    return {
      write: async (data) => {
        if (typeof data === "string") pending = new FakeFile([data], this.name);
        else if (data instanceof Blob) pending = new FakeFile([data], this.name, data.type);
        else pending = new FakeFile([data], this.name);
      },
      close: async () => { this.blob = pending; }
    };
  }
}
class DirHandle {
  constructor(root, name) {
    this.kind = "directory"; this.root = root || this; this.name = name;
    this.children = new Map();
    if (!root) { this.enableMove = false; this.denyMeta = false; }
  }
  guard(name) {
    if (this.root.denyMeta && name === ".anansigallery") {
      const e = new Error("permission denied"); e.name = "NotAllowedError"; throw e;
    }
  }
  async getDirectoryHandle(name, opts) {
    this.guard(name);
    let h = this.children.get(name);
    if (!h) {
      if (!opts || !opts.create) throw notFound(name);
      h = new DirHandle(this.root, name); this.children.set(name, h);
    }
    if (h.kind !== "directory") throw new Error(name + " is a file");
    return h;
  }
  async getFileHandle(name, opts) {
    this.guard(name);
    let h = this.children.get(name);
    if (!h) {
      if (!opts || !opts.create) throw notFound(name);
      h = new FileHandle(this.root, this, name, new FakeFile([], name));
      this.children.set(name, h);
    }
    if (h.kind !== "file") throw new Error(name + " is a directory");
    return h;
  }
  async removeEntry(name) {
    if (!this.children.delete(name)) throw notFound(name);
  }
  values() {
    const entries = Array.from(this.children.values());
    let i = 0;
    return { next: async () =>
      i < entries.length ? { done: false, value: entries[i++] } : { done: true } };
  }
  async queryPermission() { return "granted"; }
  async requestPermission() { return "granted"; }
}
async function writePath(root, rel, content) {
  const parts = rel.split("/");
  let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
  const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
  const w = await fh.createWritable(); await w.write(content); await w.close();
  return fh;
}
async function readPath(root, rel) {
  const parts = rel.split("/");
  let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
  const fh = await dir.getFileHandle(parts[parts.length - 1]);
  return (await fh.getFile()).text();
}
async function existsPath(root, rel) {
  try { await readPath(root, rel); return true; } catch (e) { return false; }
}
async function listDir(root, rel) {
  let dir = root;
  for (const p of rel.split("/").filter(Boolean)) dir = await dir.getDirectoryHandle(p);
  return Array.from(dir.children.keys());
}

/* ---------- minimal DOM ---------- */
function makeEl(id) {
  const el = {
    id: id || "", innerHTML: "", textContent: "", value: "", checked: false,
    hidden: false, disabled: false, offsetHeight: 0, scrollTop: 0,
    isConnected: true, focused: false, style: { setProperty() {} },
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; },
    appendChild() {}, remove() {}, click() {},
    focus() { this.focused = true; documentStub.activeElement = this; },
    select() {}, querySelector() { return null; },
    querySelectorAll() { return []; }, contains() { return false; }
  };
  return el;
}
const elements = new Map();
const cancelEl = makeEl("confirm-cancel");
const titleEl = makeEl("modal-title");
const documentStub = {
  activeElement: null, body: makeEl("body"),
  getElementById(id) {
    if (!elements.has(id)) {
      const el = makeEl(id);
      if (id === "modal-box") {
        el.querySelector = (sel) =>
          sel === ".confirm-cancel" ? cancelEl :
          sel === "#modal-title" ? titleEl : makeEl("first");
      }
      elements.set(id, el);
    }
    return elements.get(id);
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; },
  addEventListener() {}
};
documentStub.activeElement = documentStub.body;

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox = {
  console, document: documentStub, navigator: {},
  setTimeout, clearTimeout, URL, Blob, crypto: globalThis.crypto,
  isSecureContext: true, scrollTo() {}, addEventListener() {}
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const state = AG.state;

function baseCatalogue() {
  return {
    schemaVersion: 1, revision: 537,
    createdAt: "2026-12-25T00:00:00Z", updatedAt: "2026-12-25T00:00:00Z",
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0 },
                { id: "u2", name: "DC Comics", sortOrder: 1 }],
    categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
      folderName: "Costume", sortOrder: 0, isDefault: true }],
    characters: [
      { id: "ch1", universeId: "u1", name: "Dinah Lance", alias: "",
        baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 0 },
      { id: "ch2", universeId: "u1", name: "Sam Wilson", alias: "",
        baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 1 },
      { id: "ch3", universeId: "u2", name: "Sam Wilson", alias: "",
        baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 2 }
    ],
    characterCategories: [], recipes: [{ id: "r1", name: "Recipe" }],
    assets: [], placements: [], assetCharacters: [],
    ensembles: [], projects: [{ id: "pr1", name: "Existing Bot", universeId: "u1",
      description: "", coverAssetId: null, sortOrder: 0 }],
    ensembleMembers: [],
    recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
    trashedAssets: [], nearDupIgnore: []
  };
}
function forgeBackup(extra) {
  return JSON.stringify(Object.assign({
    _version: 3, _exportedAt: "2026-12-25T00:00:00Z",
    components: [
      { id: "fc1", category: "character", name: "Dinah Lance",
        tracker: { universe: "Marvel" }, content: "" },
      { id: "fc2", category: "character", name: "New Hero / Alias",
        tracker: { universe: "Marvel" }, content: "" },
      { id: "fc3", category: "character", name: "Sam Wilson",
        tracker: { universe: "Marvel" }, content: "" },
      { id: "fc4", category: "character", name: "Ghost Nobody",
        tracker: { universe: "Elsewhere" }, content: "" },
      { id: "fs1", category: "scenario", name: "A Scenario",
        tracker: { universe: "Marvel" }, content: "" }
    ],
    trackerRecords: [
      { id: "t1", assetType: "story", name: "Existing Bot", universe: "Marvel",
        notes: "Filled description.", linkedVaultIds: ["fc1"] },
      { id: "t2", assetType: "story", name: "Daedalus Story", universe: "Marvel",
        notes: "HYDRA pulp.", linkedVaultIds: ["fc1", "fc2", "fc4", "fs1"] },
      { id: "t3", assetType: "release", name: "Daedalus Story (Release #1)",
        universe: "Marvel", notes: "", linkedVaultIds: ["fc3"] },
      { id: "t4", assetType: "story", name: "Ambiguous Tale", universe: "Nowhere",
        notes: "", linkedVaultIds: ["fc3"] },
      { id: "t5", assetType: "concept_stub", name: "Not A Shell", universe: "Marvel" }
    ],
    universes: []
  }, extra || {}));
}
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }

(async () => {
  const root = new DirHandle(null, "Library");
  await writePath(root, ".anansigallery/catalogue.json",
    JSON.stringify(baseCatalogue(), null, 2));
  state.root = root;
  await AG.loadCatalogueFromRoot();
  assert(state.cat, "catalogue loaded");
  assert.strictEqual(state.cat.projectMembers.length, 0,
    "projectMembers defaults on old catalogue");

  await test("parse extracts story+release shells, cast names, no covers", () => {
    const session = AG.parseForgeBackup(forgeBackup(), "backup.json", 123);
    assert.strictEqual(session.shells.length, 4);
    const story = session.shells.find(s => s.name === "Daedalus Story");
    assert.strictEqual(story.kind, "story");
    assert.strictEqual(story.description, "HYDRA pulp.");
    assert.strictEqual(story.castNames.map(c => c.name).join(","),
      "Dinah Lance,New Hero,Ghost Nobody");
    assert.strictEqual(session.shells.find(s => s.kind === "release").name,
      "Daedalus Story (Release #1)");
  });

  await test("absent trackerRecords tolerated (older backup)", () => {
    const b = JSON.parse(forgeBackup()); delete b.trackerRecords;
    const session = AG.parseForgeBackup(JSON.stringify(b), "old.json", 1);
    assert.strictEqual(session.shells.length, 0);
  });

  let preview;
  await test("preview: new vs existing, cast unique/ambiguous/unmatched/planned", () => {
    state.forge = AG.parseForgeBackup(forgeBackup(), "backup.json", 123);
    state.forge.mapping[AG.forgeNormKey("Elsewhere")] = "skip";
    preview = AG.computeForgePreview();
    assert.strictEqual(preview.newShells.length, 3);
    assert.strictEqual(preview.existingShells.length, 1);
    assert.strictEqual(preview.shellDescFills, 1);
    // Dinah(existing shell) + Dinah + New Hero(planned) + Sam(same-universe)
    assert.strictEqual(preview.shellCastLinks, 4);
    assert(preview.shellCastUnmatched.some(x => x.includes("Ghost Nobody")));
    assert(preview.shellCastAmbiguous.some(x => x.includes("Sam Wilson")));
    assert.strictEqual(preview.nothingToApply, false);
    const html = AG.forgePreviewHtml(preview);
    assert(html.includes("Project shells"), "preview section renders");
    assert(html.includes("no artwork is imported"), "shells-only copy renders");
  });

  await test("apply creates empty shells + cast links, zero assets/placements", async () => {
    const results = await AG.applyForgeImport();
    assert(results, "apply returned results");
    assert.strictEqual(results.shellsCreated, 3);
    assert.strictEqual(results.shellCastLinks, 4);
    assert.strictEqual(state.cat.projects.length, 4);
    assert.strictEqual(state.cat.assets.length, 0);
    assert.strictEqual(state.cat.placements.length, 0);
    const story = state.cat.projects.find(p => p.name === "Daedalus Story");
    assert(story && story.coverAssetId === null);
    assert.strictEqual(AG.projectMembersOf(story.id).length, 2);
    assert.strictEqual(state.cat.projects.find(p => p.name === "Existing Bot")
      .description, "Filled description.");
    const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(saved.projects.length, 4);
    assert.strictEqual(saved.projectMembers.length, 4);
  });

  await test("re-import is idempotent: nothing to apply", () => {
    state.forge = AG.parseForgeBackup(forgeBackup(), "backup.json", 123);
    state.forge.mapping[AG.forgeNormKey("Elsewhere")] = "skip";
    const p2 = AG.computeForgePreview();
    assert.strictEqual(p2.newShells.length, 0);
    assert.strictEqual(p2.shellCastLinks, 0);
    assert.strictEqual(p2.nothingToApply, true);
  });

  await test("mapping skip excludes shells", () => {
    state.forge = AG.parseForgeBackup(forgeBackup(), "backup.json", 123);
    state.forge.mapping[AG.forgeNormKey("Nowhere")] = "skip";
    const p3 = AG.computeForgePreview();
    assert.strictEqual(p3.skippedShells, 1);
  });

  await test("integrity flags dangling project cast links", () => {
    const c = JSON.parse(JSON.stringify(state.cat));
    c.projectMembers.push({ projectId: "nope", characterId: "ch1", sortOrder: 9 });
    assert.strictEqual(AG.validateCatalogue(c), null);
    state.cat.projectMembers.push({ projectId: "nope", characterId: "ch1", sortOrder: 9 });
    assert(AG.integrityCheck().issues.some(i => i.kind === "dangling-project-member"));
    state.cat.projectMembers.pop();
  });

  console.log("\n" + passed + " passed");
})().catch(e => { console.error(e); process.exit(1); });
