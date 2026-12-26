/* Project-shells importer + multi-project delete integration tests
   against a simulated File System Access directory + minimal DOM.
   Exercises the real index.html script: Story/Launch Pad shells,
   Release-iteration duplicate filtering, cast linking, idempotent
   re-import, project multi-select, typed-DELETE batch delete with
   restore entry, and undo/restore. Run: node tests/project-shells.test.js */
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
    assert.strictEqual(session.shells.find(s => s.kind === "release").baseName,
      "Daedalus Story");
    assert.strictEqual(AG.forgeReleaseBaseName("X — Release 2"), "X");
    assert.strictEqual(AG.forgeReleaseBaseName("Release the Kraken"), null);
    assert.strictEqual(session.options.includeReleaseShells, false);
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
    // "Daedalus Story (Release #1)" duplicates the Story: filtered, cast merged.
    assert.strictEqual(preview.newShells.length, 2);
    assert.strictEqual(preview.existingShells.length, 1);
    assert.strictEqual(preview.filteredReleaseShells.length, 1);
    assert.strictEqual(preview.filteredReleaseShells[0].entry.name,
      "Daedalus Story (Release #1)");
    assert.strictEqual(preview.filteredReleaseShells[0].matchedName, "Daedalus Story");
    assert.strictEqual(preview.shellDescFills, 1);
    // Dinah(existing shell) + Dinah + New Hero(planned) + Sam(same-universe)
    assert.strictEqual(preview.shellCastLinks, 4);
    assert(preview.shellCastUnmatched.some(x => x.includes("Ghost Nobody")));
    assert(preview.shellCastAmbiguous.some(x => x.includes("Sam Wilson")));
    assert.strictEqual(preview.nothingToApply, false);
    const html = AG.forgePreviewHtml(preview);
    assert(html.includes("Project shells"), "preview section renders");
    assert(html.includes("no artwork is imported"), "shells-only copy renders");
    assert(html.includes("Filtered Release duplicates"), "filtered list renders");
    assert(html.includes("Daedalus Story (Release #1)"), "filtered name listed");
    assert(html.includes('id="forge-opt-release-shells"'), "override checkbox renders");
    assert(!html.includes('id="forge-opt-release-shells" checked'),
      "override defaults off");
  });

  await test("apply creates empty shells + cast links, zero assets/placements", async () => {
    const results = await AG.applyForgeImport();
    assert(results, "apply returned results");
    assert.strictEqual(results.shellsCreated, 2);
    assert.strictEqual(results.shellsFilteredRelease, 1);
    assert.strictEqual(results.shellCastLinks, 4);
    assert.strictEqual(state.cat.projects.length, 3);
    assert(!state.cat.projects.some(p => p.name.includes("(Release")),
      "no Release duplicate shell created");
    assert.strictEqual(state.cat.assets.length, 0);
    assert.strictEqual(state.cat.placements.length, 0);
    const story = state.cat.projects.find(p => p.name === "Daedalus Story");
    assert(story && story.coverAssetId === null);
    // Dinah + New Hero from the Story, Sam merged in from the filtered Release.
    assert.strictEqual(AG.projectMembersOf(story.id).length, 3);
    assert.strictEqual(state.cat.projects.find(p => p.name === "Existing Bot")
      .description, "Filled description.");
    const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(saved.projects.length, 3);
    assert.strictEqual(saved.projectMembers.length, 4);
  });

  await test("re-import is idempotent: nothing to apply", () => {
    state.forge = AG.parseForgeBackup(forgeBackup(), "backup.json", 123);
    state.forge.mapping[AG.forgeNormKey("Elsewhere")] = "skip";
    const p2 = AG.computeForgePreview();
    assert.strictEqual(p2.newShells.length, 0);
    assert.strictEqual(p2.shellCastLinks, 0);
    assert.strictEqual(p2.filteredReleaseShells.length, 1);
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

  await test("include-releases override imports Release as separate shell", () => {
    state.forge = AG.parseForgeBackup(forgeBackup(), "backup.json", 123);
    state.forge.options.includeReleaseShells = true;
    const p = AG.computeForgePreview();
    assert.strictEqual(p.filteredReleaseShells.length, 0);
    assert(p.newShells.some(x => x.entry.name === "Daedalus Story (Release #1)"),
      "release shell present under override");
  });

  await test("unmatched Release imports under base name; repeats filtered", () => {
    const b = JSON.parse(forgeBackup());
    b.trackerRecords = [
      { id: "r1", assetType: "release", name: "Solo Tale (Release #1)",
        universe: "Marvel", notes: "", linkedVaultIds: ["fc1"] },
      { id: "r2", assetType: "release", name: "Solo Tale (Release #2)",
        universe: "Marvel", notes: "", linkedVaultIds: ["fc2"] }
    ];
    state.forge = AG.parseForgeBackup(JSON.stringify(b), "solo.json", 1);
    const p = AG.computeForgePreview();
    assert.strictEqual(p.newShells.length, 1);
    assert.strictEqual(p.newShells[0].entry.name, "Solo Tale");
    assert.strictEqual(p.newShells[0].entry.kind, "release");
    assert.strictEqual(p.filteredReleaseShells.length, 1);
    assert.strictEqual(p.filteredReleaseShells[0].entry.name, "Solo Tale (Release #2)");
    // Cast from both releases merged into the one shell.
    assert.strictEqual(p.newShells[0].cast.length, 2);
  });

  await test("Release matching only an existing Project is filtered, cast merged", () => {
    const b = JSON.parse(forgeBackup());
    b.trackerRecords = [
      { id: "r9", assetType: "release", name: "Existing Bot (Release #1)",
        universe: "Marvel", notes: "", linkedVaultIds: ["fc3"] }
    ];
    state.forge = AG.parseForgeBackup(JSON.stringify(b), "rel.json", 1);
    const p = AG.computeForgePreview();
    assert.strictEqual(p.newShells.length, 0);
    assert.strictEqual(p.filteredReleaseShells.length, 1);
    assert.strictEqual(p.filteredReleaseShells[0].matchedKind, "existing Project");
    assert.strictEqual(p.existingShells.length, 1);
    assert.strictEqual(p.shellCastLinks, 1, "Sam cast link merges into Existing Bot");
  });

  await test("existing duplicate Project groups surfaced, never auto-deleted", () => {
    state.cat.projects.push({ id: "dup1", name: "Daedalus Story (Release #1)",
      universeId: "u1", description: "", coverAssetId: null, sortOrder: 99 });
    state.forge = AG.parseForgeBackup(forgeBackup(), "backup.json", 123);
    const p = AG.computeForgePreview();
    assert.strictEqual(p.existingDuplicateProjects.length, 1);
    assert(p.existingDuplicateProjects[0].includes("Daedalus Story"));
    assert(AG.forgePreviewHtml(p).includes("duplicate Project name group"));
    state.cat.projects = state.cat.projects.filter(x => x.id !== "dup1");
  });

  /* ---------- multi-project select + delete ---------- */
  // Seed: two empty shells + one project with primary/reference assets.
  state.cat.projects.push(
    { id: "shell1", name: "Empty Shell A", universeId: "u1", description: "",
      coverAssetId: null, sortOrder: 10 },
    { id: "shell2", name: "Empty Shell B", universeId: "u1", description: "",
      coverAssetId: null, sortOrder: 11 },
    { id: "full1", name: "Full Project", universeId: "u1", description: "",
      coverAssetId: "a1", sortOrder: 12 });
  state.cat.assets.push(
    { id: "a1", title: "Cover One", originalFilename: "cover-one.png",
      localRelativePath: "Marvel/Full Project/cover-one.png", hostedUrl: "",
      prompt: "", recipeId: "r1", tags: [], notes: "", contentHash: "h1",
      format: "png", width: 10, height: 10, fileSize: 3, favorite: false,
      reviewState: "unreviewed", importedAt: "2026-12-25T00:00:00Z",
      updatedAt: "2026-12-25T00:00:00Z", fileTrashed: false,
      trashRelativePath: "" },
    { id: "a2", title: "Ref Two", originalFilename: "ref-two.png",
      localRelativePath: "Marvel/Dinah Lance/Costume/ref-two.png", hostedUrl: "",
      prompt: "", recipeId: "r1", tags: [], notes: "", contentHash: "h2",
      format: "png", width: 10, height: 10, fileSize: 3, favorite: false,
      reviewState: "unreviewed", importedAt: "2026-12-25T00:00:00Z",
      updatedAt: "2026-12-25T00:00:00Z", fileTrashed: false,
      trashRelativePath: "" });
  state.cat.placements.push(
    { id: "pl1", assetId: "a1", collectionType: "project",
      collectionId: "full1", categoryId: null, isPrimary: true },
    { id: "pl2", assetId: "a2", collectionType: "project",
      collectionId: "full1", categoryId: null, isPrimary: false },
    { id: "pl3", assetId: "a2", collectionType: "character",
      collectionId: "ch1", categoryId: "cat-costume", isPrimary: true });
  state.cat.projectMembers.push({ projectId: "full1", characterId: "ch1",
    sortOrder: 0 });
  await writePath(root, "Marvel/Full Project/cover-one.png", "PNG");
  await writePath(root, "Marvel/Dinah Lance/Costume/ref-two.png", "PNG");
  state.view = "projects"; state.universeFilter = "all"; state.collSearch = "";

  await test("project list: select bar, checkboxes, shift-range, select-all", () => {
    const html = AG.collectionListHtml("project");
    assert(html.includes("Select projects"), "selection bar renders");
    assert(html.includes("Select all visible"), "select-all renders");
    assert(html.includes('data-action="project-toggle"'), "checkboxes render");
    assert(html.includes("Delete selected (0)"), "delete starts disabled-count");
    const ids = state.projectSelection.visibleIds;
    assert(ids.length >= 3, "visible ids tracked");
    const iShell = ids.indexOf("shell1"), iFull = ids.indexOf("full1");
    AG.toggleProjectSelection(ids[Math.min(iShell, iFull)], false);
    AG.toggleProjectSelection(ids[Math.max(iShell, iFull)], true);
    const lo = Math.min(iShell, iFull), hi = Math.max(iShell, iFull);
    assert.strictEqual(AG.selectedProjectIds().length, hi - lo + 1,
      "shift-click selects the whole range");
    AG.actions["project-clear-selection"]();
    assert.strictEqual(AG.selectedProjectIds().length, 0);
    AG.actions["project-select-all"]();
    assert.strictEqual(AG.selectedProjectIds().length, ids.length);
    AG.actions["project-clear-selection"]();
  });

  let deleteEntryId;
  await test("delete summary + typed-DELETE dialog exact counts", () => {
    const summary = AG.projectDeleteSummary(["shell1", "shell2", "full1"]);
    assert.strictEqual(summary.projects.length, 3);
    assert.strictEqual(summary.emptyShells.length, 2);
    assert.strictEqual(summary.withAssets.length, 1);
    assert.strictEqual(summary.primaryAssets.length, 1);
    assert.strictEqual(summary.referencePlacements, 1);
    assert.strictEqual(summary.castLinks, 1);
    const html = AG.projectDeleteDialogHtml(summary);
    assert(html.includes("2 empty shell(s)"), "empty shells distinguished");
    assert(html.includes("1 project(s) with assets"), "full projects distinguished");
    assert(html.includes("Type <code>DELETE</code>"), "typed confirmation");
    assert(html.includes('id="project-delete-btn"'), "confirm button");
    assert(/id="project-delete-btn"[^>]*disabled/.test(html),
      "confirm disabled until DELETE typed");
    assert(html.includes("No asset records or files are deleted"));
  });

  await test("batch delete: inbox return, restore entry, persisted undo", async () => {
    const results = await AG.deleteProjects(["shell1", "shell2", "full1"]);
    deleteEntryId = results.entryId;
    assert.strictEqual(results.deleted, 3);
    assert.strictEqual(results.returned.length, 1);
    assert(!state.cat.projects.some(p => ["shell1", "shell2", "full1"].includes(p.id)));
    const a1 = state.cat.assets.find(a => a.id === "a1");
    assert(a1.localRelativePath.startsWith("_Inbox/"), "primary file returned to Inbox");
    assert(await existsPath(root, a1.localRelativePath), "file exists in Inbox");
    assert(!(await existsPath(root, "Marvel/Full Project/cover-one.png")),
      "file moved, not copied");
    const prim = AG.primaryPlacement("a1");
    assert.strictEqual(prim.collectionType, "inbox");
    assert(!state.cat.placements.some(p => p.collectionType === "project" &&
      p.collectionId === "full1"), "project placements removed");
    assert.strictEqual(AG.primaryPlacement("a2").collectionType, "character",
      "reference asset keeps its primary home");
    assert(!state.cat.projectMembers.some(m => m.projectId === "full1"),
      "cast links removed");
    assert.strictEqual(state.cat.deletedProjects.length, 1);
    assert.strictEqual(state.cat.lastUndo.kind, "delete-projects");
    assert.strictEqual(state.cat.lastUndo.entryId, deleteEntryId);
    const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(saved.deletedProjects.length, 1, "restore entry persisted");
    assert.strictEqual(saved.lastUndo.kind, "delete-projects");
    assert(AG.maintenanceHtml().includes("Deleted projects"),
      "maintenance lists restore entry");
  });

  await test("undo/restore brings projects, placements, cast, file back", async () => {
    const r = await AG.restoreDeletedProjects(deleteEntryId);
    assert.strictEqual(r.restored, 3);
    assert(state.cat.projects.some(p => p.id === "full1"));
    assert(state.cat.projects.some(p => p.id === "shell1"));
    const a1 = state.cat.assets.find(a => a.id === "a1");
    assert.strictEqual(a1.localRelativePath, "Marvel/Full Project/cover-one.png");
    assert(await existsPath(root, a1.localRelativePath), "file moved back");
    assert.strictEqual(AG.primaryPlacement("a1").collectionId, "full1");
    assert(state.cat.placements.some(p => p.id === "pl2"),
      "reference placement restored");
    assert.strictEqual(AG.projectMembersOf("full1").length, 1);
    assert.strictEqual(state.cat.deletedProjects.length, 0);
    assert.strictEqual(state.cat.lastUndo, null);
  });

  console.log("\n" + passed + " passed");
})().catch(e => { console.error(e); process.exit(1); });
