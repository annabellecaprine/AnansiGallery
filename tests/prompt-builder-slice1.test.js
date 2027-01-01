"use strict";
/* Prompt Builder slice 1 (spec v1.0, outfits v1.1, Bradley Dec 27,
   2026): additive schema (character.promptProfile with outfits[],
   recipe.promptTemplate, asset.promptParts, catalogue.promptPresets)
   + character fields UI. Legacy attireByCategory/groomingByCategory
   maps migrate into outfits (see prompt-builder-outfits.test.js).
   asset.prompt stays canonical; old catalogues load; malformed
   additive data dropped. Run: node tests/prompt-builder-slice1.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

/* ---------- fake File System Access (for gated-save test) ---------- */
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
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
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
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0 }],
    categoryDefs: [
      { id: "cat-costume", key: "costume", label: "Costume", folderName: "Costume", sortOrder: 0, isDefault: true },
      { id: "cat-dinner", key: "dinner", label: "Dinner", folderName: "Dinner", sortOrder: 3, isDefault: true }],
    characters: [{ id: "ch1", universeId: "u1", name: "Dinah Lance", alias: "",
      baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 0 }],
    characterCategories: [{ characterId: "ch1", categoryId: "cat-costume", sortOrder: 0 }],
    recipes: [{ id: "r1", name: "Tensor comic" }],
    assets: [{ id: "a1", title: "Dinah — Costume", prompt: "CONFIRMED PROMPT",
      recipeId: "r1", tags: [], notes: "", hostedUrl: "",
      localRelativePath: "x.png", originalFilename: "x.png", contentHash: "h1",
      format: "png", width: 10, height: 10, fileSize: 1, favorite: false,
      reviewState: "unreviewed", importedAt: "2026-12-27T00:00:00Z",
      updatedAt: "2026-12-27T00:00:00Z", fileTrashed: false }],
    placements: [{ id: "p1", assetId: "a1", collectionType: "character",
      collectionId: "ch1", categoryId: "cat-costume", isPrimary: true }],
    assetCharacters: [], ensembles: [], projects: [], ensembleMembers: [],
    projectMembers: [], recentCharacterIds: [], recentEnsembleIds: [],
    recentProjectIds: [], trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
    deletedRecords: [], deletedProjects: [], lastUndo: null
  }, extra || {});
}

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }

(async () => {
  await test("old catalogue (no prompt fields) loads, presets default", () => {
    const c = catalogue();
    assert.strictEqual(AG.validateCatalogue(c), null);
    AG.normalizeCatalogue(c);
    assert.deepStrictEqual(plain(c.promptPresets),
      { poses: [], settings: [], interactions: [], compositions: [] });
    assert.strictEqual(c.characters[0].promptProfile, undefined);
    assert.strictEqual(c.recipes[0].promptTemplate, undefined);
    assert.strictEqual(c.assets[0].promptParts, undefined);
    assert.strictEqual(c.assets[0].prompt, "CONFIRMED PROMPT");
  });

  await test("schema round-trip: profile/template/parts/presets preserved", () => {
    const c = catalogue({ promptPresets: {
      poses: [{ id: "pose1", name: "Rooftop crouch", text: "crouched on a gargoyle",
                universeIds: ["u1"] }],
      settings: [{ id: "set1", name: "Dusk roof", text: "rain-slick rooftop at dusk" }],
      interactions: [] } });
    c.characters[0].promptProfile = {
      appearance: "Tall blonde woman, blue eyes", signature: "fishnet stockings",
      palette: "black and blue",
      outfits: [
        { id: "out-costume", name: "Black Canary classic",
          description: "black leotard, blue jacket", categoryId: "cat-costume",
          grooming: "hair down, mask on", tags: ["classic"], source: "manual",
          default: true },
        { id: "out-gown", name: "Gala gown", description: "evening gown",
          categoryId: "cat-dinner", grooming: "", tags: [], source: "manual" }],
      source: "manual", confidence: "high" };
    c.recipes[0].promptTemplate = {
      opening: "American superhero comic illustration",
      composition: "bold linework, crosshatching", avoid: "photorealism",
      assemblyOrder: ["opening", "appearance", "attire", "pose", "composition"] };
    c.assets[0].promptParts = { pose: "mid-scream", setting: "alley",
      text: "", interaction: "",
      cast: [{ characterId: "ch1", placement: "foreground", foreground: true }],
      assembledFrom: { characterId: "ch1", categoryId: "cat-costume", recipeId: "r1" } };
    AG.normalizeCatalogue(c);
    const rt = plain(c);
    assert.strictEqual(rt.characters[0].promptProfile.outfits[1].description,
      "evening gown");
    assert.strictEqual(rt.characters[0].promptProfile.outfits[0].grooming,
      "hair down, mask on");
    assert.strictEqual(rt.characters[0].promptProfile.outfits[0].default, true);
    assert.strictEqual(rt.characters[0].promptProfile.attireByCategory, undefined);
    assert.strictEqual(rt.characters[0].promptProfile.groomingByCategory, undefined);
    assert.strictEqual(rt.recipes[0].promptTemplate.opening,
      "American superhero comic illustration");
    assert.deepStrictEqual(rt.recipes[0].promptTemplate.assemblyOrder,
      ["opening", "appearance", "attire", "pose", "composition"]);
    assert.strictEqual(rt.assets[0].promptParts.pose, "mid-scream");
    assert.strictEqual(rt.assets[0].promptParts.cast[0].foreground, true);
    assert.strictEqual(rt.assets[0].prompt, "CONFIRMED PROMPT",
      "canonical prompt untouched by parts");
    assert.deepStrictEqual(rt.promptPresets.poses[0].universeIds, ["u1"]);
    // second normalize is a fixed point
    const c2 = plain(c); AG.normalizeCatalogue(c2);
    assert.deepStrictEqual(plain(c2), rt);
  });

  await test("malformed additive data dropped, catalogue still loads", () => {
    const c = catalogue({ promptPresets: "nope" });
    c.characters[0].promptProfile = { appearance: 42,
      attireByCategory: { "cat-costume": 7, "cat-dinner": "gown" }, source: "bogus" };
    c.recipes[0].promptTemplate = { opening: null, assemblyOrder: ["bogus", "pose", "pose"] };
    c.assets[0].promptParts = { pose: ["x"], cast: [{ nope: 1 }, "junk"] };
    assert.strictEqual(AG.validateCatalogue(c), null);
    AG.normalizeCatalogue(c);
    assert.deepStrictEqual(plain(c.promptPresets),
      { poses: [], settings: [], interactions: [], compositions: [] });
    assert.strictEqual(c.characters[0].promptProfile.appearance, "");
    // legacy attire map migrates: numeric entry dropped, gown outfit kept
    assert.deepStrictEqual(plain(c.characters[0].promptProfile.outfits),
      [{ id: "legacy-cat-dinner", name: "Dinner outfit", description: "gown",
         categoryId: "cat-dinner", grooming: "", tags: [], source: "migrated" }]);
    assert.strictEqual(c.characters[0].promptProfile.attireByCategory, undefined);
    assert.strictEqual(c.characters[0].promptProfile.source, undefined);
    assert.deepStrictEqual(plain(c.recipes[0].promptTemplate.assemblyOrder), ["pose"]);
    assert.strictEqual(c.assets[0].promptParts, undefined);
    // fully-empty profile/template normalize away
    const c2 = catalogue();
    c2.characters[0].promptProfile = { appearance: "  ", outfits: [] };
    c2.recipes[0].promptTemplate = { opening: "", composition: "", avoid: "" };
    AG.normalizeCatalogue(c2);
    assert.strictEqual(c2.characters[0].promptProfile, undefined);
    assert.strictEqual(c2.recipes[0].promptTemplate, undefined);
  });

  await test("fields UI: profile section, badges, outfit editor", () => {
    state.cat = catalogue();
    state.outfitFilter = "all";
    state.cat.characters[0].promptProfile = {
      appearance: "Tall blonde", signature: "", palette: "black/blue",
      outfits: [{ id: "out-1", name: "Classic", description: "leotard",
        categoryId: "cat-costume", grooming: "", tags: ["classic"],
        source: "manual", default: true }] };
    const h = AG.promptProfileHtml(state.cat.characters[0]);
    assert(h.includes('id="trait-fields"') && h.includes("Tall blonde"));
    assert(h.includes("Descriptor Short") && h.includes("Descriptor Long"));
    assert(h.includes('data-trait-id="AG-TRAIT-SIGNATURE"') &&
      h.includes('data-trait-id="AG-TRAIT-PALETTE"'));
    assert(!h.includes("pp-attire-"), "per-category attire fields replaced by outfits");
    assert(h.includes('data-outfit-card') && h.includes('data-outfit-id="out-1"'));
    assert(h.includes('data-outfit-field="name"') && h.includes('value="Classic"'));
    assert(h.includes('data-outfit-field="description"') && h.includes("leotard"));
    assert(h.includes('data-outfit-field="categoryId"'));
    assert(h.includes('data-outfit-field="grooming"'));
    assert(h.includes('data-outfit-field="tags"') && h.includes('value="classic"'));
    assert(h.includes("★ Default"), "default is icon+text, never color alone");
    assert(h.includes("✓ ● Filled") && h.includes("○ Empty"),
      "icon+text state, never color alone");
    assert(h.includes("Outfits: <strong>1</strong>"));
    assert(h.includes('data-action="outfit-add"'), "add outfit button");
    assert(h.includes('data-action="outfit-filter"'), "category filter chips");
    assert(h.includes('data-action="save-prompt-profile"'));
    state.characterId = "ch1"; state.categoryId = "cat-costume";
    const page = AG.characterHtml();
    assert(page.includes('data-tab="appearance"') &&
           page.includes('data-tab="wardrobe"'),
      "profile lives in Appearance/Wardrobe tabs (G2)");
    assert(!page.includes('id="prompt-profile"'),
      "Artwork default does not stack the profile editor");
    state.characterUi.tab = "appearance";
    assert(AG.characterHtml().includes('id="prompt-profile"'),
      "Appearance tab mounts the profile");
    state.characterUi.tab = "artwork";
  });

  await test("recipe dialog exposes template fields", () => {
    state.cat = catalogue();
    state.cat.recipes[0].promptTemplate = { opening: "Comic style",
      composition: "crosshatch", avoid: "photo" };
    AG.recipesDialog("r1");
    const modal = elements.get("modal-box").innerHTML ||
      elements.get("modal-body")?.innerHTML || "";
    const all = Array.from(elements.values()).map(e => e.innerHTML).join("");
    assert(all.includes('id="rec-opening"') && all.includes("Comic style"));
    assert(all.includes('id="rec-composition"') && all.includes('id="rec-avoid"'));
  });

  await test("gated save persists profile; clearing removes it; prompt intact", async () => {
    const root = new DirHandle("Library");
    await writePath(root, ".anansigallery/catalogue.json",
      JSON.stringify(catalogue(), null, 2));
    state.root = root;
    await AG.loadCatalogueFromRoot();
    await AG.savePromptProfile("ch1", {
      appearance: "Tall blonde woman", signature: "fishnets", palette: "black/blue",
      outfits: [
        { id: "out-1", name: "Classic", description: "leotard",
          categoryId: "cat-costume", grooming: "mask on", tags: ["classic"],
          source: "manual", default: true },
        { id: "out-blank", name: "  ", description: "  ", categoryId: null,
          grooming: "", tags: [], source: "manual" }] });
    let manifest = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(manifest.characters[0].promptProfile.appearance,
      "Tall blonde woman");
    assert.strictEqual(manifest.characters[0].promptProfile.source, "manual");
    assert.deepStrictEqual(manifest.characters[0].promptProfile.outfits,
      [{ id: "out-1", name: "Classic", description: "leotard",
         categoryId: "cat-costume", grooming: "mask on", tags: ["classic"],
         source: "manual", default: true }],
      "blank outfit omitted, named outfit persisted");
    assert.strictEqual(manifest.assets[0].prompt, "CONFIRMED PROMPT");
    assert.deepStrictEqual(manifest.promptPresets,
      { poses: [], settings: [], interactions: [], compositions: [] });
    await AG.savePromptProfile("ch1", { appearance: "", signature: "", palette: "",
      outfits: [] });
    manifest = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.strictEqual(manifest.characters[0].promptProfile, undefined,
      "all-empty profile removed, not stored as husk");
  });

  console.log("\n" + passed + " passed");
})().catch(e => { console.error(e); process.exit(1); });
