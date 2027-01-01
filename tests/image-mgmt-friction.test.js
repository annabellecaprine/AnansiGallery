"use strict";
/* Image-management friction tests (Bradley Dec 27, 2026, after 300+ images).
   Derived from primary-asset prompt text, manual override wins,
   Needs-prompt filter + Prompt-needed-first sort + progress counts,
   character and project cards. Run: node tests/prompt-light.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

function makeEl(id) {
  return {
    id: id || "", innerHTML: "", textContent: "", value: "", checked: false,
    hidden: false, disabled: false, offsetHeight: 0, scrollTop: 0,
    isConnected: true, style: { setProperty() {} },
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; },
    appendChild() {}, remove() {}, click() {}, focus() {}, select() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    contains() { return false; }
  };
}
const elements = new Map();
const documentStub = {
  activeElement: null, body: makeEl("body"),
  documentElement: makeEl("html"),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; },
  addEventListener() {}
};
documentStub.activeElement = documentStub.body;
const store = new Map();
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox = {
  console, document: documentStub, navigator: {},
  setTimeout, clearTimeout, URL, Blob, crypto: globalThis.crypto,
  isSecureContext: true, scrollTo() {}, addEventListener() {},
  localStorage: {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const state = AG.state;

function asset(id, prompt, extra) {
  return Object.assign({ id, title: id, prompt: prompt || "", recipeId: null, tags: [], notes: "",
    hostedUrl: "", localRelativePath: "Marvel/Dana/Costume/" + id + ".png",
    originalFilename: id + ".png", contentHash: id, format: "png", width: 10, height: 10,
    fileSize: 1, favorite: false, reviewState: "unreviewed",
    importedAt: "2026-12-27T00:00:00Z", updatedAt: "2026-12-27T00:00:00Z",
    fileTrashed: false }, extra || {});
}
state.cat = {
  schemaVersion: 1, revision: 1735,
  createdAt: "2026-12-27T00:00:00Z", updatedAt: "2026-12-27T00:00:00Z",
  universes: [{ id: "u1", name: "Marvel", sortOrder: 0 }],
  categoryDefs: [
    { id: "cat-costume", key: "costume", label: "Costume", folderName: "Costume", sortOrder: 0, isDefault: true },
    { id: "cat-casual", key: "casual", label: "Casual", folderName: "Casual", sortOrder: 1, isDefault: true }],
  characters: [{ id: "c1", universeId: "u1", name: "Dana", alias: "", baseDescription: "",
    priority: "Normal", coverAssetId: null, sortOrder: 0,
    knownGenerationIssues: false, generationIssueNotes: "" }],
  characterCategories: [
    { characterId: "c1", categoryId: "cat-costume", sortOrder: 0 },
    { characterId: "c1", categoryId: "cat-casual", sortOrder: 1 }],
  recipes: [],
  assets: [asset("a-costume", "costume prompt"), asset("a-casual", ""),
           asset("a-trashed", "p", { fileTrashed: true, trashRelativePath: ".anansigallery/trash/a-trashed.png" })],
  placements: [
    { id: "p1", assetId: "a-costume", collectionType: "character", collectionId: "c1", categoryId: "cat-costume", isPrimary: true },
    { id: "p2", assetId: "a-casual", collectionType: "character", collectionId: "c1", categoryId: "cat-casual", isPrimary: true },
    { id: "p3", assetId: "a-costume", collectionType: "character", collectionId: "c1", categoryId: "cat-casual", isPrimary: false }],
  assetCharacters: [], ensembles: [], projects: [],
  ensembleMembers: [], projectMembers: [],
  recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
  trashedAssets: [{ id: "t1", trashedAt: "2026-12-27T00:00:00Z", scopeLabel: "x",
    asset: asset("a-gone", ""), placements: [], castCharacterIds: [], coverRefs: [] }],
  nearDupIgnore: [], dupNameIgnore: [],
  deletedRecords: [{ id: "d1", deletedAt: "2026-12-27T00:00:00Z",
    asset: asset("a-del", ""), placements: [], castCharacterIds: [], coverRefs: [] }],
  deletedProjects: [{ id: "dp1", deletedAt: "2026-12-27T00:00:00Z",
    projects: [{ id: "pr1", name: "Old Project" }], placements: [], cast: [] }],
  lastUndo: null
};
state.connected = true;
state.universeFilter = "all";
state.characterId = "c1"; state.categoryId = "cat-costume"; state.view = "character";

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }

test("character page: G2 header + Artwork default, no stacked editors", () => {
  const h = AG.characterHtml();
  assert(h.includes('class="detail-actions"'), "sticky action bar");
  assert(h.includes("Import Art") && h.includes("Build Prompt") &&
    h.includes("Edit Record"), "header actions");
  assert(h.includes('data-action="character-tab" data-tab="artwork"'),
    "Artwork tab");
  assert(!h.includes('id="all-images"'),
    "batch editor is a mode, not always open");
  assert(!h.includes('id="prompt-profile"'),
    "appearance/wardrobe not stacked under artwork");
  assert(!h.includes('id="character-record"'),
    "Edit Record on demand");
  assert(h.includes("Copy Prompt") && h.includes("Edit Prompt"),
    "per-asset prompt actions");
});

test("all categories together: labels, inline prompts, category dropdowns, lights", () => {
  const rows = AG.characterImageRows(state.cat.characters[0]);
  assert.strictEqual(rows.length, 3, "costume + casual + reference rows");
  const h = AG.allImagesHtml(state.cat.characters[0]);
  assert(h.includes("Costume (1)") && h.includes("Casual (2)"), "grouped by category");
  assert(h.includes('data-asset-category="a-costume"'), "category dropdown on primary");
  assert(h.includes('data-asset-category="a-casual"'), "casual dropdown too");
  assert(h.includes(">Costume</option>") && h.includes(">Casual</option>"), "outfit options");
  assert(h.includes('id="img-prompt-a-casual"'), "inline prompt editor per image");
  assert(h.includes('data-action="save-inline-prompt"'), "save prompt button");
  assert(h.includes("✓ ● Prompt saved") && h.includes("● Prompt needed"), "per-image lights");
  assert(h.includes("Reference here"), "reference labeled");
  assert(h.includes("Import") && h.includes("only for adding NEW image files"),
    "import vs category-change distinguished");
});

test("import panel says NEW files and points at category dropdown", () => {
  state.characterUi.importOpen = true;
  const h = AG.characterHtml();
  state.characterUi.importOpen = false;
  assert(h.includes("Import NEW image files into Dana / Costume"), "import heading");
  assert(h.includes("do not re-import it"), "anti-confusion note");
  assert(h.includes("Choose new image files to import"), "button label");
});

test("placements: category dropdown + plain-language remove", () => {
  const h = AG.placementsHtml(state.cat.assets[0]);
  assert(h.includes('data-placement-category="p1"'), "primary category dropdown");
  assert(h.includes('data-placement-category="p3"'), "reference category dropdown");
  assert(h.includes("Remove from here only"), "remove consequence in label");
  assert(h.includes("record and file stay"), "remove explained");
  assert(h.includes("Costume → Casual"), "outfit example");
});

test("trash summary counts all accumulation; maintenance offers cleanup", () => {
  assert.strictEqual(JSON.stringify(AG.trashSummary()),
    JSON.stringify({ bulkTrashed: 1, filesInTrash: 1, deletedRecords: 1, deletedProjects: 1 }));
  const h = AG.maintenanceHtml();
  assert(h.includes("Trash &amp; deleted-record cleanup"), "cleanup section");
  assert(h.includes('data-action="clear-deleted-records"'), "clear deleted records");
  assert(h.includes('data-action="clear-deleted-projects"'), "clear deleted projects");
  assert(h.includes("never deletes image files"), "cleanup consequence");
  assert(AG.sidebarHtml().includes("4 trash/deleted"), "sidebar counts all four");
});

(async () => {
  const r = await AG.changeAssetCategory("a-costume", "cat-costume");
  assert.strictEqual(r.unchanged, true);
  await assert.rejects(AG.changeAssetCategory("nope", "cat-casual"));
  await assert.rejects(AG.changeAssetCategory("a-costume", "nope"));
  passed++; console.log("ok - category change guards");
  console.log("\n" + passed + " image-mgmt-friction tests passed.");
})();
