"use strict";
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
  setTimeout, clearTimeout, URL, Blob, Response, CompressionStream, DecompressionStream, crypto: globalThis.crypto,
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
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0 }],
    categoryDefs: [
      { id: "cat-costume", key: "costume", label: "Costume", folderName: "Costume", sortOrder: 0, isDefault: true },
      { id: "cat-casual", key: "casual", label: "Casual", folderName: "Casual", sortOrder: 2, isDefault: true }
    ],
    characters: [{ id: "ch1", universeId: "u1", name: "Dinah Lance", alias: "",
      baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 0 }],
    characterCategories: [{ characterId: "ch1", categoryId: "cat-costume", sortOrder: 0 }],
    recipes: [{ id: "r1", name: "Recipe" }],
    assets: [
      { id: "a-inbox", title: "inbox-one", originalFilename: "inbox-one.png",
        localRelativePath: "_Inbox/inbox-one.png", hostedUrl: "", prompt: "",
        recipeId: null, tags: [], notes: "", contentHash: "hash-inbox",
        format: "png", width: 10, height: 10, fileSize: 9, favorite: false,
        reviewState: "unreviewed", importedAt: "2026-12-25T00:00:00Z",
        updatedAt: "2026-12-25T00:00:00Z", fileTrashed: false, trashRelativePath: "" },
      { id: "a-filed", title: "Dinah — Costume 001", originalFilename: "filed.png",
        localRelativePath: "Marvel/Dinah Lance/Costume/Dinah-Lance_Costume_001.png",
        hostedUrl: "", prompt: "", recipeId: null, tags: [], notes: "",
        contentHash: "hash-filed", format: "png", width: 10, height: 10,
        fileSize: 9, favorite: false, reviewState: "unreviewed",
        importedAt: "2026-12-25T00:00:00Z", updatedAt: "2026-12-25T00:00:00Z",
        fileTrashed: false, trashRelativePath: "" }
    ],
    placements: [
      { id: "p-inbox", assetId: "a-inbox", collectionType: "inbox", collectionId: "inbox", categoryId: null, isPrimary: true },
      { id: "p-filed", assetId: "a-filed", collectionType: "character", collectionId: "ch1", categoryId: "cat-costume", isPrimary: true }
    ],
    assetCharacters: [{ assetId: "a-filed", characterId: "ch1" }],
    ensembles: [], projects: [], ensembleMembers: [],
    recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
    trashedAssets: [], nearDupIgnore: []
  };
}

let passed = 0;
async function test(name, fn) {
  await fn(); passed++; console.log("ok - " + name);
}
const tick = () => new Promise(r => setTimeout(r, 10));

(async () => {
  const root = new DirHandle(null, "Library");
  await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(baseCatalogue(), null, 2));
  await writePath(root, ".anansigallery/catalogue.bak1.json",
    JSON.stringify(Object.assign(baseCatalogue(), { revision: 536 }), null, 2));
  await writePath(root, ".anansigallery/generation-ledger.json",
    JSON.stringify({schemaVersion:1,revision:1,generationJobs:[],generationTakes:[],generationBatches:[]}));
  await writePath(root, "_Inbox/inbox-one.png", "inboxdata");
  await writePath(root, "Marvel/Dinah Lance/Costume/Dinah-Lance_Costume_001.png", "fileddata");
  // 12 pre-existing backup generations to exercise pruning.
  for (let i = 1; i <= 12; i++) {
    const name = "catalogue-20261220-1000" + String(i).padStart(2, "0") +
      "-000-r" + (500 + i) + "-seed" + i + ".json";
    await writePath(root, ".anansigallery/backups/" + name,
      JSON.stringify(Object.assign(baseCatalogue(), { revision: 500 + i })));
  }
  state.root = root;

  await test("loads pre-slice catalogue, additive fields default", async () => {
    await AG.loadCatalogueFromRoot();
    assert.strictEqual(state.cat.revision, 537);
    assert.strictEqual(state.cat.deletedRecords.length, 0);
    assert.strictEqual(state.cat.lastUndo, null);
    assert.strictEqual(state.corruptManifest, null);
  });

  await test("concurrent saves serialize; backups rotate + prune to 10", async () => {
    await Promise.all([AG.saveCatalogue(), AG.saveCatalogue(), AG.saveCatalogue()]);
    assert.strictEqual(state.cat.revision, 540);
    const manifest = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(manifest.revision, 540);
    const bak1 = JSON.parse(await readPath(root, ".anansigallery/catalogue.bak1.json"));
    assert.strictEqual(bak1.revision, 539, "bak1 holds prior revision");
    const gens = (await listDir(root, ".anansigallery/backups"))
      .filter(n => n.startsWith("catalogue-"));
    assert.strictEqual(gens.length, 10, "pruned to newest 10, got " + gens.length);
    const backupFiles = await listDir(root, ".anansigallery/backups");
    assert(backupFiles.some(n => n.endsWith(".json.gz")), "gzip generation written: " + backupFiles);
    assert(backupFiles.some(n => n.startsWith("generation-ledger-")), "ledger in backup scope");
    const manifestName = backupFiles.find(n => n.endsWith(".manifest.json"));
    assert(manifestName, "backup manifest written");
    const backupManifest = JSON.parse(await readPath(root, ".anansigallery/backups/" + manifestName));
    assert.strictEqual(backupManifest.ledgerIncluded, true);
    assert(backupManifest.files.every(f => f.sha256 && f.bytes > 0));
  });

  await test("file-op gate runs operations one at a time in order", async () => {
    const order = [];
    const slow = AG.withFileOp("slow", () => new Promise(res =>
      setTimeout(() => { order.push("slow"); res(); }, 30)));
    const fast = AG.withFileOp("fast", () => { order.push("fast"); });
    assert(state.fileOpQueued >= 1 || state.fileOpLabel, "busy state visible");
    await Promise.all([slow, fast]);
    assert.strictEqual(order.join(","), "slow,fast");
    assert.strictEqual(state.fileOpLabel, "");
  });

  await test("verified copy move; destination-exists refusal keeps source", async () => {
    await writePath(root, "src/a.png", "aaa");
    await AG.moveLibraryFile(["src", "a.png"], ["dst", "a.png"], { hash: true });
    assert.strictEqual(await readPath(root, "dst/a.png"), "aaa");
    assert.strictEqual(await existsPath(root, "src/a.png"), false);
    await writePath(root, "src/b.png", "bbb");
    await assert.rejects(
      AG.moveLibraryFile(["src", "b.png"], ["dst", "a.png"], {}),
      /already exists/);
    assert.strictEqual(await readPath(root, "src/b.png"), "bbb", "source intact");
    assert.strictEqual(await readPath(root, "dst/a.png"), "aaa", "destination untouched");
  });

  await test("handle.move() path moves and verifies", async () => {
    root.enableMove = true;
    await writePath(root, "src/c.png", "ccc");
    await AG.moveLibraryFile(["src", "c.png"], ["dst2", "c.png"], { hash: true });
    assert.strictEqual(await readPath(root, "dst2/c.png"), "ccc");
    assert.strictEqual(await existsPath(root, "src/c.png"), false);
    root.enableMove = false;
  });

  await test("delete-record keeps restore entry + persisted undo; restore works", async () => {
    const entry = await AG.deleteAssetRecord("a-filed");
    assert.strictEqual(state.cat.assets.some(a => a.id === "a-filed"), false);
    assert.strictEqual(state.cat.deletedRecords.length, 1);
    assert.strictEqual(state.cat.lastUndo.kind, "delete-record");
    assert.strictEqual(await existsPath(root,
      "Marvel/Dinah Lance/Costume/Dinah-Lance_Costume_001.png"), true, "file untouched");
    const manifest = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(manifest.deletedRecords.length, 1, "persisted in manifest");
    assert.strictEqual(manifest.lastUndo.entryId, entry.id);
    // Reload: entry + undo survive.
    await AG.loadCatalogueFromRoot();
    assert.strictEqual(state.cat.deletedRecords.length, 1);
    const r = await AG.restoreDeletedRecord(entry.id);
    assert.strictEqual(r.asset.id, "a-filed");
    assert.strictEqual(state.cat.deletedRecords.length, 0);
    assert.strictEqual(state.cat.lastUndo, null);
    assert(state.cat.placements.some(p => p.assetId === "a-filed" && p.isPrimary));
    assert(state.cat.assetCharacters.some(x => x.assetId === "a-filed"));
  });

  await test("assign persists undo; reload hydrates; undo returns to Inbox", async () => {
    documentStub.getElementById("assign-character").value = "ch1";
    documentStub.getElementById("assign-recipe").value = "";
    documentStub.getElementById("assign-prompt").value = "";
    state.inbox.assign.destType = "character";
    state.inbox.assign.characterId = "ch1";
    state.inbox.assign.categoryId = "cat-costume";
    state.inbox.mode = "grid";
    state.inbox.selected = { "a-inbox": true };
    await AG.doAssign();
    const asset = state.cat.assets.find(a => a.id === "a-inbox");
    assert(asset.localRelativePath.startsWith("Marvel/Dinah Lance/Costume/"),
      "filed at " + asset.localRelativePath);
    assert.strictEqual(await existsPath(root, asset.localRelativePath), true);
    assert.strictEqual(state.cat.lastUndo.kind, "assign");
    await AG.loadCatalogueFromRoot();
    assert(state.inbox.undo && state.inbox.undo.items.length === 1,
      "undo hydrated after reload");
    await AG.undoAssign();
    const back = state.cat.assets.find(a => a.id === "a-inbox");
    assert(back.localRelativePath.startsWith("_Inbox/"), "back in Inbox: " + back.localRelativePath);
    assert.strictEqual(await existsPath(root, back.localRelativePath), true);
    assert.strictEqual(state.cat.lastUndo, null);
  });

  await test("import rolls back written files when save fails (stale tab)", async () => {
    state.view = "character"; state.characterId = "ch1"; state.categoryId = "cat-costume";
    const diskRev = state.cat.revision;
    state.loadedRevision = diskRev + 100; // simulate stale tab
    const before = state.cat.assets.length;
    const file = new FakeFile(["brand-new-image"], "new.png", "image/png");
    await AG.importFiles([file]);
    assert.strictEqual(state.cat.assets.length, before, "no asset recorded");
    const results = state.importResults;
    assert.strictEqual(results.imported.length, 0);
    assert(results.failed.length >= 1 && /rolled back/.test(results.failed[0].reason),
      "honest rollback report: " + JSON.stringify(results.failed));
    const costumeFiles = await listDir(root, "Marvel/Dinah Lance/Costume");
    assert(!costumeFiles.some(n => n.includes("_002")), "written copy removed: " + costumeFiles);
    state.loadedRevision = diskRev; state.stale = false;
  });

  await test("corrupt image decode is flagged at import", async () => {
    sandbox.createImageBitmap = () => Promise.reject(new Error("bad image data"));
    try {
      const file = new FakeFile(["not-really-a-png"], "corrupt.png", "image/png");
      await AG.importFiles([file]);
      const asset = state.cat.assets.find(a => a.originalFilename === "corrupt.png");
      assert(asset, "asset imported");
      assert.strictEqual(asset.decodeError, true);
      assert(state.importResults.notes.some(n => /Corrupt or undecodable/.test(n)));
    } finally { delete sandbox.createImageBitmap; }
  });

  await test("empty trash deletes only the listed set", async () => {
    await writePath(root, ".anansigallery/trash/one.png", "1");
    await writePath(root, ".anansigallery/trash/two.png", "22");
    const listed = [{ name: "one.png", parts: [".anansigallery", "trash", "one.png"],
      rel: ".anansigallery/trash/one.png", size: 1 }];
    const results = await AG.emptyTrash(listed, []);
    assert.strictEqual(results.deleted.join(","), ".anansigallery/trash/one.png");
    assert.strictEqual(await existsPath(root, ".anansigallery/trash/one.png"), false);
    assert.strictEqual(await existsPath(root, ".anansigallery/trash/two.png"), true,
      "unlisted trash file untouched");
  });

  await test("permission loss gives reconnect direction, not raw error", async () => {
    root.denyMeta = true;
    await assert.rejects(AG.saveCatalogue(), /Reconnect/);
    assert.strictEqual(state.permissionLost, true);
    root.denyMeta = false;
    AG.actions.reconnect();
    await tick(); await tick();
    assert.strictEqual(state.permissionLost, false);
    assert(state.cat, "catalogue reloaded after reconnect");
  });

  await test("confirm dialog focuses Cancel and restores opener focus", async () => {
    const opener = makeEl("opener");
    documentStub.activeElement = opener;
    cancelEl.focused = false; opener.focused = false;
    const promise = AG.confirmDialog("Delete?", "<p>Really?</p>", "Delete", true);
    assert.strictEqual(cancelEl.focused, true, "Cancel focused, not destructive button");
    AG.actions["confirm-yes"]();
    assert.strictEqual(await promise, true);
    assert.strictEqual(opener.focused, true, "opener focus restored");
  });

  await test("corrupt manifest recovers from latest valid backup", async () => {
    await AG.saveCatalogue(); // ensure a fresh generation exists
    const goodRev = state.cat.revision;
    await writePath(root, ".anansigallery/catalogue.json", "{corrupt!!!");
    await AG.loadCatalogueFromRoot();
    assert.strictEqual(state.cat, null);
    assert(state.corruptManifest, "corrupt state recorded");
    const found = await AG.findLatestValidBackup();
    assert(found.candidate, "valid backup found");
    const recovery = AG.recoverLatestBackup();
    await tick(); await tick();
    AG.actions["confirm-yes"]();
    await recovery;
    assert(state.cat, "catalogue restored");
    assert(state.cat.revision >= goodRev, "revision monotonic");
    assert.strictEqual(state.corruptManifest, null);
    const manifest = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(manifest.revision, state.cat.revision);
    const metaFiles = await listDir(root, ".anansigallery");
    assert(metaFiles.some(n => n.startsWith("catalogue.corrupt-")),
      "corrupt file snapshotted aside: " + metaFiles.join(","));
  });

  console.log("\n" + passed + " simulated-fs tests passed.");
})().catch(err => {
  console.error("FAIL:", err && err.stack || err);
  process.exit(1);
});
