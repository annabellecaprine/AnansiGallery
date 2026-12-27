"use strict";
/* Wardrobe scopes (spec v1.2, Bradley Dec 27, 2026):
   catalogue.wardrobe[] universal + team/organization outfits,
   character-specific outfits stay on promptProfile. Applicability via
   ensemble membership / universe; resolution character > team >
   universal. Seeded universal starters are editable/deletable and
   deleting all of them sticks (absent seeds, explicit [] does not).
   Run: node tests/wardrobe-scopes.test.js */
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
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0 },
                { id: "u2", name: "DC", sortOrder: 1 }],
    categoryDefs: [
      { id: "cat-costume", key: "costume", label: "Costume", folderName: "Costume", sortOrder: 0, isDefault: true },
      { id: "cat-casual", key: "casual", label: "Casual", folderName: "Casual", sortOrder: 2, isDefault: true },
      { id: "cat-dinner", key: "dinner", label: "Dinner", folderName: "Dinner", sortOrder: 3, isDefault: true }],
    characters: [
      { id: "ch1", universeId: "u1", name: "Kitty Pryde", alias: "",
        baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 0 },
      { id: "ch2", universeId: "u2", name: "Dick Grayson", alias: "",
        baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 1 }],
    characterCategories: [],
    recipes: [{ id: "r1", name: "Tensor comic" }],
    assets: [{ id: "a1", title: "Kitty — Costume", prompt: "CONFIRMED PROMPT",
      recipeId: "r1", tags: [], notes: "", hostedUrl: "",
      localRelativePath: "x.png", originalFilename: "x.png", contentHash: "h1",
      format: "png", width: 10, height: 10, fileSize: 1, favorite: false,
      reviewState: "unreviewed", importedAt: "2026-12-27T00:00:00Z",
      updatedAt: "2026-12-27T00:00:00Z", fileTrashed: false }],
    placements: [],
    assetCharacters: [],
    ensembles: [{ id: "e1", name: "X-Men", universeId: "u1", description: "",
      coverAssetId: null, sortOrder: 0 }],
    projects: [],
    ensembleMembers: [{ ensembleId: "e1", characterId: "ch1", sortOrder: 0 }],
    projectMembers: [], recentCharacterIds: [], recentEnsembleIds: [],
    recentProjectIds: [], trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
    deletedRecords: [], deletedProjects: [], lastUndo: null,
    wardrobe: []
  }, extra || {});
}
function shared(id, name, scope, extra) {
  return Object.assign({ id, name, description: name + " description",
    categoryId: null, grooming: "", tags: [], source: "manual", scope,
    ensembleIds: [], universeIds: [] }, extra || {});
}

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
const tick = () => new Promise(r => setTimeout(r, 15));
async function waitFor(fn, what) {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await tick(); }
  throw new Error("timed out waiting for " + what);
}

/* Fake wardrobe-card DOM mirroring wardrobeCardHtml output. */
function fakeCard(o) {
  const fields = { name: o.name || "", description: o.description || "",
    categoryId: o.categoryId || "", grooming: o.grooming || "",
    tags: (o.tags || []).join(", "), scope: o.scope || "universal" };
  const multis = { ensembleIds: o.ensembleIds || [],
                   universeIds: o.universeIds || [] };
  const attrs = { "data-wardrobe-id": o.id,
    "data-wardrobe-source": o.source || "manual" };
  return { style: {}, textContent: "", scrollIntoView() {},
    getAttribute: k => (k in attrs ? attrs[k] : null),
    querySelector(sel) {
      const m = /data-wardrobe-field="(\w+)"/.exec(sel);
      if (!m) return { focus() {}, select() {} };
      if (m[1] in multis)
        return { selectedOptions: multis[m[1]].map(v => ({ value: v })) };
      return { value: fields[m[1]], focus() {}, select() {} };
    } };
}
function installDom(outfits) {
  const cards = outfits.map(fakeCard);
  documentStub.querySelectorAll = sel =>
    sel.includes("data-wardrobe-card") ? cards : [];
}
const fakeEl = (id, scope) => ({ getAttribute: k =>
  k === "data-id" ? id : k === "data-scope" ? scope : null });

(async () => {
  await test("scope round-trip: universal/team, owners, malformed dropped", () => {
    const c = catalogue({ wardrobe: [
      shared("w-tux", "Tuxedo", "universal",
        { categoryId: "cat-dinner", tags: ["formal"], source: "seeded",
          ensembleIds: ["e1"], universeIds: ["u1"] }),
      shared("w-xmen", "X-Men training uniform", "team",
        { categoryId: "cat-costume", ensembleIds: ["e1", "e1", " e2 "],
          universeIds: ["u1"], grooming: "hair tied back" }),
      shared("w-bogus", "Mystery look", "galactic"),
      "junk", null, { name: "No id", description: "d" },
      shared("w-tux", "Duplicate id", "universal"),
      { id: "w-blank", name: " ", description: "", scope: "team" } ] });
    assert.strictEqual(AG.validateCatalogue(c), null);
    AG.normalizeCatalogue(c);
    const w = plain(c.wardrobe);
    assert.deepStrictEqual(w.map(o => o.id), ["w-tux", "w-xmen", "w-bogus"]);
    assert.strictEqual(w[0].scope, "universal");
    assert.deepStrictEqual(w[0].ensembleIds, [], "universal owners cleared");
    assert.deepStrictEqual(w[0].universeIds, []);
    assert.strictEqual(w[0].source, "seeded");
    assert.deepStrictEqual(w[1].ensembleIds, ["e1", "e2"], "owners deduped/trimmed");
    assert.deepStrictEqual(w[1].universeIds, ["u1"]);
    assert.strictEqual(w[2].scope, "universal", "bogus scope -> universal");
    assert.strictEqual(c.assets[0].prompt, "CONFIRMED PROMPT",
      "canonical asset.prompt untouched");
    const c2 = plain(c); AG.normalizeCatalogue(c2);
    assert.deepStrictEqual(plain(c2), plain(c), "second normalize is a fixed point");
    const bad = catalogue({ wardrobe: "nope" });
    assert(/Invalid array: wardrobe/.test(AG.validateCatalogue(bad)));
    assert.deepStrictEqual(plain(AG.normalizeWardrobe("nope", [])), [],
      "malformed wardrobe dropped, not reseeded");
  });

  await test("seeding: absent seeds Bradley's five; explicit [] stays empty", () => {
    const c = catalogue(); delete c.wardrobe;
    assert.strictEqual(AG.validateCatalogue(c), null, "old catalogue loads");
    AG.normalizeCatalogue(c);
    assert.deepStrictEqual(plain(c.wardrobe).map(o => o.name),
      ["Tuxedo", "Little black dress", "Business suit", "Pajamas", "Evening gown"]);
    assert(c.wardrobe.every(o => o.scope === "universal" && o.source === "seeded"));
    assert.strictEqual(c.wardrobe[0].categoryId, "cat-dinner",
      "seed category resolved by key");
    assert.strictEqual(c.wardrobe[3].categoryId, "cat-casual");
    assert(c.wardrobe.every(o => o.description.trim()), "seeds described");
    const empty = catalogue({ wardrobe: [] });
    AG.normalizeCatalogue(empty);
    assert.deepStrictEqual(plain(empty.wardrobe), [],
      "deleting every seed sticks");
    const fresh = AG.newCatalogue();
    assert.strictEqual(fresh.wardrobe.length, 5, "new catalogue seeded");
    const catIds = new Set(fresh.categoryDefs.map(d => d.id));
    assert(fresh.wardrobe.every(o => !o.categoryId || catIds.has(o.categoryId)),
      "seed category ids match the new catalogue's defs");
    const noCats = AG.seedWardrobeOutfits([]);
    assert(noCats.every(o => o.categoryId === null), "no defs -> untagged seeds");
  });

  await test("applicability: universal all; team by ensemble or universe", () => {
    const c = catalogue({ wardrobe: [
      shared("w-uni", "Tuxedo", "universal"),
      shared("w-ens", "X-Men training uniform", "team", { ensembleIds: ["e1"] }),
      shared("w-univ", "S.H.I.E.L.D. tactical gear", "team", { universeIds: ["u1"] }),
      shared("w-dc", "Bat-family gear", "team", { universeIds: ["u2"] }),
      shared("w-orphan", "Unassigned uniform", "team") ] });
    AG.normalizeCatalogue(c);
    const kitty = AG.applicableWardrobeForCharacter(c.characters[0], c)
      .map(o => o.id);
    assert.deepStrictEqual(plain(kitty), ["w-uni", "w-ens", "w-univ"],
      "ensemble member + universe member; DC and orphan excluded");
    const dick = AG.applicableWardrobeForCharacter(c.characters[1], c)
      .map(o => o.id);
    assert.deepStrictEqual(plain(dick), ["w-uni", "w-dc"]);
    const nobody = { id: "ch9", universeId: null, name: "Nobody" };
    assert.deepStrictEqual(
      plain(AG.applicableWardrobeForCharacter(nobody, c).map(o => o.id)),
      ["w-uni"], "no ensemble/universe -> universal only");
    assert.deepStrictEqual(plain(AG.applicableWardrobeForCharacter(null, c)), []);
  });

  await test("resolution: character > team > universal, shadowing flagged", () => {
    const c = catalogue({ wardrobe: [
      shared("w-uni", "Training uniform", "universal"),
      shared("w-team", "Training Uniform", "team", { ensembleIds: ["e1"] }),
      shared("w-gown", "Evening gown", "universal"),
      shared("w-team-gown", "Evening gown", "team", { universeIds: ["u1"] }) ] });
    c.characters[0].promptProfile = { appearance: "Petite brunette", outfits: [
      { id: "own", name: "training  uniform", description: "her own",
        categoryId: "cat-costume", grooming: "", tags: [], source: "manual" } ] };
    AG.normalizeCatalogue(c);
    const kitty = c.characters[0];
    const r = AG.resolveOutfitForCharacter(kitty, " Training Uniform ", c);
    assert.strictEqual(r.scope, "character", "character-specific wins");
    assert.strictEqual(r.outfit.id, "own");
    const gown = AG.resolveOutfitForCharacter(kitty, "evening gown", c);
    assert.strictEqual(gown.scope, "team", "team beats universal");
    assert.strictEqual(gown.outfit.id, "w-team-gown");
    const dick = c.characters[1];
    assert.strictEqual(
      AG.resolveOutfitForCharacter(dick, "training uniform", c).scope,
      "universal", "non-member falls through to universal");
    assert.strictEqual(AG.resolveOutfitForCharacter(kitty, "cape", c), null);
    assert.strictEqual(AG.resolveOutfitForCharacter(kitty, "  ", c), null);
    const avail = AG.availableOutfitsForCharacter(kitty, c);
    assert.deepStrictEqual(plain(avail.map(e => e.scope)),
      ["character", "team", "team", "universal", "universal"],
      "best scope first");
    const shadowed = plain(avail.filter(e => e.shadowedBy)
      .map(e => [e.outfit.id, e.shadowedBy]));
    assert.deepStrictEqual(shadowed,
      [["w-team", "character"], ["w-uni", "character"],
       ["w-gown", "team"]], "shadowed entries name the winning scope");
  });

  await test("UI: wardrobe view sections, warnings, sidebar nav", () => {
    state.cat = catalogue({ wardrobe: [
      shared("w-tux", "Tuxedo", "universal",
        { categoryId: "cat-dinner", source: "seeded" }),
      shared("w-xmen", "X-Men training uniform", "team",
        { ensembleIds: ["e1"], universeIds: ["u1"] }),
      shared("w-orphan", "Unassigned uniform", "team") ] });
    AG.normalizeCatalogue(state.cat);
    state.view = "wardrobe";
    const h = AG.wardrobeHtml();
    assert(h.includes("🌐 Universal outfits (1)"));
    assert(h.includes("👥 Team / Organization outfits (2)"));
    assert(h.includes('data-action="wardrobe-add" data-scope="universal"'));
    assert(h.includes('data-action="wardrobe-add" data-scope="team"'));
    assert(h.includes("🌱 Seeded starter"), "seed badge icon+text");
    assert(h.includes("⚠ <strong>No team owner assigned</strong>"),
      "orphan team outfit warned");
    assert(h.includes('data-action="save-wardrobe"'));
    assert(h.includes('data-action="wardrobe-delete"'));
    assert(/<option value="e1" selected>X-Men<\/option>/.test(h),
      "ensemble owner preselected");
    assert(/<option value="u1" selected>Marvel<\/option>/.test(h),
      "universe owner preselected");
    assert(h.includes("character-specific &gt; team &gt; universal"),
      "resolution order spelled out");
    const side = AG.sidebarHtml();
    assert(side.includes('data-action="nav-wardrobe"') &&
           side.includes("👔 Wardrobe") && side.includes("3 shared"),
      "sidebar wardrobe nav with count");
    state.view = "roster";
  });

  await test("UI: character page applicable wardrobe, read-only selectable", () => {
    state.cat = catalogue({ wardrobe: [
      shared("w-uni", "Training uniform", "universal"),
      shared("w-team", "X-Men training uniform", "team", { ensembleIds: ["e1"] }),
      shared("w-dc", "Bat-family gear", "team", { universeIds: ["u2"] }) ] });
    state.cat.characters[0].promptProfile = { appearance: "Petite", outfits: [
      { id: "own", name: "Training uniform", description: "her own",
        categoryId: null, grooming: "", tags: [], source: "manual" } ] };
    AG.normalizeCatalogue(state.cat);
    const h = AG.promptProfileHtml(state.cat.characters[0]);
    assert(h.includes("👔 Applicable shared wardrobe (2)"),
      "universal + her team; DC gear excluded");
    assert(h.includes("👥 Team / Organization (1)"));
    assert(h.includes("🌐 Universal (1)"));
    assert(h.includes('name="applicable-wardrobe"'), "selectable reference radio");
    assert(h.includes("Select reference"));
    assert(h.includes('data-action="wardrobe-copy"'));
    assert(h.includes('data-action="nav-wardrobe"'), "manage link");
    assert(h.includes("<strong>Team / organization:</strong> X-Men"),
      "owner named");
    assert(h.includes("⚠ <strong>Shadowed</strong>"),
      "universal shadowed by character outfit of same name");
    assert(!h.includes("Bat-family gear"), "non-applicable team outfit absent");
    assert(!h.includes('data-wardrobe-card'),
      "read-only here; editor cards live in Wardrobe view");
  });

  await test("collect reads scope, owners, tags from cards", () => {
    const cards = [fakeCard(shared("w1", "Gala look", "team",
        { ensembleIds: ["e1"], universeIds: ["u1", "u2"],
          tags: ["formal", "evening"], categoryId: "cat-dinner" })),
      fakeCard({ id: "w2", name: "", description: "", scope: "universal",
        grooming: "hair up", tags: [], ensembleIds: [], universeIds: [] })];
    const root = { querySelectorAll: () => cards };
    const values = AG.collectWardrobeValues(root);
    assert.strictEqual(values.length, 2);
    assert.strictEqual(values[0].scope, "team");
    assert.deepStrictEqual(plain(values[0].ensembleIds), ["e1"]);
    assert.deepStrictEqual(plain(values[0].universeIds), ["u1", "u2"]);
    assert.deepStrictEqual(plain(values[0].tags), ["formal", "evening"]);
    assert.strictEqual(values[1].name, "Untitled outfit",
      "grooming-only card named instead of dropped on save");
  });

  await test("gated actions: add team, save owners, delete, delete-all sticks", async () => {
    const root = new DirHandle("Library");
    const seed = catalogue({ wardrobe: [
      shared("seed-tuxedo", "Tuxedo", "universal", { source: "seeded" }) ] });
    await writePath(root, ".anansigallery/catalogue.json",
      JSON.stringify(seed, null, 2));
    state.root = root;
    await AG.loadCatalogueFromRoot();
    const manifest = async () =>
      JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    const wardrobe = async () => (await manifest()).wardrobe;

    // Add team outfit; unsaved edit on the seed rides along.
    const edited = plain(await wardrobe());
    edited[0].description = "edited tuxedo description";
    installDom(edited);
    AG.actions["wardrobe-add"](fakeEl(null, "team"));
    await waitFor(async () => (await wardrobe()).length === 2, "add team outfit");
    let w = await wardrobe();
    assert.strictEqual(w[0].description, "edited tuxedo description",
      "structural op preserves unsaved edits");
    assert.strictEqual(w[1].name, "New team outfit");
    assert.strictEqual(w[1].scope, "team");
    assert.deepStrictEqual(w[1].ensembleIds, []);
    assert.strictEqual((await manifest()).assets[0].prompt, "CONFIRMED PROMPT");

    // Save with owners + rename via collect.
    w[1].name = "X-Men training uniform";
    w[1].description = "blue and gold training uniform";
    w[1].ensembleIds = ["e1"];
    installDom(w);
    AG.actions["save-wardrobe"]();
    await waitFor(async () =>
      (await wardrobe())[1].name === "X-Men training uniform", "save wardrobe");
    w = await wardrobe();
    assert.deepStrictEqual(w[1].ensembleIds, ["e1"]);

    // Delete behind confirmDialog.
    installDom(w);
    AG.actions["wardrobe-delete"](fakeEl("seed-tuxedo"));
    await tick();
    assert.strictEqual((await wardrobe()).length, 2,
      "nothing deleted before confirmation");
    AG.actions["confirm-yes"]();
    await waitFor(async () => (await wardrobe()).length === 1, "delete outfit");
    w = await wardrobe();
    assert.strictEqual(w[0].id, w[0].id); // sanity
    assert(!w.some(o => o.id === "seed-tuxedo"));

    // Delete everything: explicit [] persists, no reseeding on reload.
    installDom([]);
    AG.actions["save-wardrobe"]();
    await waitFor(async () => (await wardrobe()).length === 0, "clear wardrobe");
    assert.deepStrictEqual(await wardrobe(), []);
    const reloaded = await manifest();
    AG.normalizeCatalogue(reloaded);
    assert.deepStrictEqual(plain(reloaded.wardrobe), [], "empty wardrobe not reseeded");
  });

  console.log("\n" + passed + " passed");
})().catch(e => { console.error(e); process.exit(1); });
