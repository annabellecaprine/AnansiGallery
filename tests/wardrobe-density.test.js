"use strict";
/* Wardrobe density (Bradley Dec 27, 2026): outfit cards collapse to a
   one-line summary (name, scope icon+text, category, tags) by default
   on the Wardrobe page, the character outfit list, and applicable
   shared wardrobe; expand on click to edit; expand-all/collapse-all;
   Wardrobe search + scope/category filter + sticky toolbar/section
   headers + list/grid toggle. Bodies stay in the DOM while collapsed
   or filtered out, so unsaved edits survive collapse/filter and are
   still collected on gated save.
   Run: node tests/wardrobe-density.test.js */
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
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0 }],
    categoryDefs: [
      { id: "cat-costume", key: "costume", label: "Costume", folderName: "Costume", sortOrder: 0, isDefault: true },
      { id: "cat-casual", key: "casual", label: "Casual", folderName: "Casual", sortOrder: 2, isDefault: true },
      { id: "cat-dinner", key: "dinner", label: "Dinner", folderName: "Dinner", sortOrder: 3, isDefault: true }],
    characters: [{ id: "ch1", universeId: "u1", name: "Kitty Pryde", alias: "",
      baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 0 }],
    characterCategories: [],
    recipes: [{ id: "r1", name: "Tensor comic" }],
    assets: [{ id: "a1", title: "Kitty — Costume", prompt: "CONFIRMED PROMPT",
      recipeId: "r1", tags: [], notes: "", hostedUrl: "",
      localRelativePath: "x.png", originalFilename: "x.png", contentHash: "h1",
      format: "png", width: 10, height: 10, fileSize: 1, favorite: false,
      reviewState: "unreviewed", importedAt: "2026-12-27T00:00:00Z",
      updatedAt: "2026-12-27T00:00:00Z", fileTrashed: false }],
    placements: [], assetCharacters: [],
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
function resetUi() {
  state.outfitExpanded = {}; state.wardrobeExpanded = {};
  state.applicableExpanded = {};
  state.wardrobeUi = { query: "", scope: "all", categoryId: "all", layout: "list" };
  state.outfitFilter = "all";
}

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
const tick = () => new Promise(r => setTimeout(r, 15));
async function waitFor(fn, what) {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await tick(); }
  throw new Error("timed out waiting for " + what);
}

/* Fake collapsible card DOM mirroring the rendered summary + body. */
function fakeCard(attrs, fields, fieldAttr) {
  const body = { style: {}, _attrs: { hidden: "" },
    setAttribute(k, v) { this._attrs[k] = v; },
    removeAttribute(k) { delete this._attrs[k]; },
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; } };
  const chev = { textContent: "▸" }, lab = { textContent: "Expand" };
  const btn = { _attrs: { "aria-expanded": "false" },
    setAttribute(k, v) { this._attrs[k] = v; },
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    querySelector(sel) {
      if (sel.includes("data-expand-chevron")) return chev;
      if (sel.includes("data-expand-label")) return lab;
      return null; } };
  const card = { style: {}, textContent: "", scrollIntoView() {},
    classList: { _s: new Set(),
      toggle(c, force) { if (force) this._s.add(c); else this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    _attrs: Object.assign({}, attrs),
    setAttribute(k, v) { this._attrs[k] = v; },
    removeAttribute(k) { delete this._attrs[k]; },
    getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
    querySelector(sel) {
      if (sel.includes("data-card-body")) return body;
      if (sel.includes("data-expand-toggle")) return btn;
      const m = new RegExp(fieldAttr + '="(\\w+)"').exec(sel);
      if (m) {
        if (Array.isArray(fields[m[1]]))
          return { selectedOptions: fields[m[1]].map(v => ({ value: v })) };
        return fields[m[1]]; /* {value} object, mutated by tests */
      }
      if (sel.includes("data-outfit-default")) return null;
      return { focus() {}, select() {} };
    } };
  return { card, body, btn, chev, lab };
}
function wardrobeFake(o) {
  const fields = { name: { value: o.name || "" },
    description: { value: o.description || "" },
    categoryId: { value: o.categoryId || "" },
    grooming: { value: o.grooming || "" },
    tags: { value: (o.tags || []).join(", ") },
    scope: { value: o.scope || "universal" },
    ensembleIds: o.ensembleIds || [], universeIds: o.universeIds || [] };
  const f = fakeCard({ "data-wardrobe-id": o.id,
    "data-wardrobe-source": o.source || "manual", "data-scope": o.scope,
    "data-category-id": o.categoryId || "",
    "data-search-text": AG.wardrobeSearchText(o) },
    fields, "data-wardrobe-field");
  f.fields = fields;
  return f;
}
const toggleEl = (card, id) => ({ closest: () => card,
  getAttribute: k => (k === "data-id" || k === "data-outfit-id") ? id : null });

(async () => {
  await test("collapsed by default: wardrobe, character outfits, applicable", () => {
    resetUi();
    state.cat = catalogue({ wardrobe: [
      shared("w-tux", "Tuxedo", "universal",
        { categoryId: "cat-dinner", tags: ["formal", "evening"], source: "seeded" }),
      shared("w-xmen", "X-Men training uniform", "team",
        { categoryId: "cat-costume", ensembleIds: ["e1"], tags: ["uniform"] }) ] });
    state.cat.characters[0].promptProfile = { appearance: "Petite", outfits: [
      { id: "own1", name: "Shadowcat classic", description: "blue suit",
        categoryId: "cat-costume", grooming: "", tags: ["classic"],
        source: "manual", default: true } ] };
    AG.normalizeCatalogue(state.cat);

    const w = AG.wardrobeHtml();
    assert.strictEqual((w.match(/aria-expanded="false"/g) || []).length, 2,
      "both wardrobe cards collapsed");
    assert.strictEqual((w.match(/data-card-body hidden/g) || []).length, 2,
      "editor bodies hidden but present in DOM");
    assert(w.includes("🌐 Tuxedo") && w.includes("👥 X-Men training uniform"),
      "summary: scope icon + name");
    assert(w.includes("🏷 Dinner") && w.includes("🏷 formal, evening"),
      "summary: category + tags");
    assert(w.includes("👥 Team / Organization") && w.includes("X-Men"),
      "summary: scope text + owner");
    assert(w.includes(">Expand</span>"), "expand affordance is text, not color");
    assert(w.includes('data-wardrobe-field="description"'),
      "editor fields still in DOM for collect-on-save");

    const p = AG.promptProfileHtml(state.cat.characters[0]);
    assert(p.includes('data-action="outfit-toggle"') &&
           p.includes('aria-expanded="false"'), "character outfit collapsed");
    assert(p.includes("★ Shadowcat classic") &&
           p.includes("👤 Character-specific") && p.includes("🏷 classic"),
      "character summary line");
    assert(p.includes('data-action="outfit-expand-all"') &&
           p.includes('data-action="outfit-collapse-all"'));
    assert(p.includes('data-action="applicable-toggle"'),
      "applicable wardrobe collapsed too");
    assert(p.includes('data-action="applicable-expand-all"') &&
           p.includes('data-action="applicable-collapse-all"'));
  });

  await test("expanded state renders open and survives rerender", () => {
    resetUi();
    state.cat = catalogue({ wardrobe: [
      shared("w-tux", "Tuxedo", "universal"), shared("w-gown", "Evening gown", "universal") ] });
    AG.normalizeCatalogue(state.cat);
    state.wardrobeExpanded["w-tux"] = true;
    const w = AG.wardrobeHtml();
    assert.strictEqual((w.match(/aria-expanded="true"/g) || []).length, 1);
    assert.strictEqual((w.match(/data-card-body hidden/g) || []).length, 1,
      "only the unexpanded body stays hidden");
    assert(w.includes(">Collapse</span>"));
    assert(/outfit-card expanded" data-wardrobe-card data-wardrobe-id="w-tux"/.test(w));
  });

  await test("toggle in place preserves unsaved edits", () => {
    resetUi();
    const f = wardrobeFake(shared("w1", "Tuxedo", "universal"));
    f.fields.description.value = "UNSAVED EDIT";
    AG.actions["wardrobe-toggle"](toggleEl(f.card, "w1"));
    assert.strictEqual(state.wardrobeExpanded["w1"], true);
    assert.strictEqual(f.btn.getAttribute("aria-expanded"), "true");
    assert.strictEqual(f.chev.textContent, "▾");
    assert.strictEqual(f.lab.textContent, "Collapse");
    assert.strictEqual(f.body.getAttribute("hidden"), null);
    assert(f.card.classList.contains("expanded"));
    AG.actions["wardrobe-toggle"](toggleEl(f.card, "w1"));
    assert.strictEqual(state.wardrobeExpanded["w1"], undefined);
    assert.strictEqual(f.body.getAttribute("hidden"), "");
    assert.strictEqual(f.fields.description.value, "UNSAVED EDIT",
      "collapse never touches field values");
    const values = AG.collectWardrobeValues(
      { querySelectorAll: () => [f.card] });
    assert.strictEqual(values[0].description, "UNSAVED EDIT",
      "collapsed card still collected on save");
  });

  await test("expand-all / collapse-all per surface", () => {
    resetUi();
    const a = wardrobeFake(shared("w1", "Tuxedo", "universal"));
    const b = wardrobeFake(shared("w2", "Gown", "universal"));
    documentStub.querySelectorAll = sel =>
      sel.includes("data-wardrobe-card") ? [a.card, b.card] : [];
    b.card.setAttribute("hidden", ""); /* filtered out */
    AG.actions["wardrobe-expand-all"]();
    assert.deepStrictEqual(plain(state.wardrobeExpanded), { w1: true },
      "expand-all opens visible cards only");
    assert.strictEqual(a.body.getAttribute("hidden"), null);
    b.card.removeAttribute("hidden");
    AG.actions["wardrobe-expand-all"]();
    assert.deepStrictEqual(plain(state.wardrobeExpanded), { w1: true, w2: true });
    AG.actions["wardrobe-collapse-all"]();
    assert.deepStrictEqual(plain(state.wardrobeExpanded), {});
    assert.strictEqual(b.body.getAttribute("hidden"), "");
    documentStub.querySelectorAll = () => [];
  });

  await test("filter matching: search, scope, category, none", () => {
    const tux = shared("w-tux", "Tuxedo", "universal",
      { categoryId: "cat-dinner", tags: ["formal"] });
    const xmen = shared("w-xmen", "X-Men training uniform", "team",
      { categoryId: "cat-costume", ensembleIds: ["e1"], tags: ["uniform"] });
    const pjs = shared("w-pj", "Pajamas", "universal");
    const ui = q => Object.assign(
      { query: "", scope: "all", categoryId: "all" }, q);
    assert(AG.wardrobeOutfitMatches(tux, ui({ query: "tux" })));
    assert(AG.wardrobeOutfitMatches(tux, ui({ query: "FORMAL" })), "tags, case-insensitive");
    assert(AG.wardrobeOutfitMatches(xmen, ui({ query: "uniform description" })),
      "description searchable");
    assert(!AG.wardrobeOutfitMatches(tux, ui({ query: "uniform" })));
    assert(!AG.wardrobeOutfitMatches(tux, ui({ scope: "team" })));
    assert(AG.wardrobeOutfitMatches(xmen, ui({ scope: "team" })));
    assert(!AG.wardrobeOutfitMatches(tux, ui({ categoryId: "cat-costume" })));
    assert(AG.wardrobeOutfitMatches(pjs, ui({ categoryId: "none" })));
    assert(!AG.wardrobeOutfitMatches(tux, ui({ categoryId: "none" })));
    const ownerText = AG.wardrobeSearchText(xmen, "Costume", "X-Men");
    assert(AG.wardrobeOutfitMatches(xmen, ui({ query: "x-men" }), ownerText),
      "owner searchable via search text");
  });

  await test("applyWardrobeFilter in place; hidden edits still collected", () => {
    resetUi();
    const tux = wardrobeFake(shared("w-tux", "Tuxedo", "universal",
      { categoryId: "cat-dinner", tags: ["formal"] }));
    const xmen = wardrobeFake(shared("w-xmen", "X-Men training uniform", "team",
      { categoryId: "cat-costume", ensembleIds: ["e1"] }));
    tux.fields.description.value = "UNSAVED TUX EDIT";
    const showing = { textContent: "" };
    const empties = { universal: { style: {}, _a: {},
        setAttribute(k, v) { this._a[k] = v; }, removeAttribute(k) { delete this._a[k]; } },
      team: { style: {}, _a: {},
        setAttribute(k, v) { this._a[k] = v; }, removeAttribute(k) { delete this._a[k]; } } };
    const root = {
      querySelectorAll: () => [tux.card, xmen.card],
      getElementById: id => id === "wardrobe-showing" ? showing : null,
      querySelector: sel => {
        const m = /data-wardrobe-filter-empty="(\w+)"/.exec(sel);
        return m ? empties[m[1]] : null; } };
    state.wardrobeUi.query = "uniform";
    assert.strictEqual(AG.applyWardrobeFilter(root), 1);
    assert.strictEqual(tux.card.style.display, "none");
    assert.strictEqual(tux.card.getAttribute("hidden"), "");
    assert.strictEqual(xmen.card.style.display, "");
    assert.strictEqual(showing.textContent, "Showing 1 of 2 outfits");
    assert.strictEqual(empties.universal.style.display, "",
      "emptied section explains itself");
    assert.strictEqual(empties.team.style.display, "none");
    const values = AG.collectWardrobeValues(root);
    assert.strictEqual(values.length, 2, "filtered-out card still collected");
    assert.strictEqual(values[0].description, "UNSAVED TUX EDIT",
      "unsaved edit survives filtering");
    state.wardrobeUi = { query: "", scope: "all", categoryId: "all", layout: "list" };
    assert.strictEqual(AG.applyWardrobeFilter(root), 2, "clearing restores all");
    assert.strictEqual(tux.card.style.display, "");
  });

  await test("toolbar, sticky headers, grid/list toggle", () => {
    resetUi();
    state.cat = catalogue({ wardrobe: [
      shared("w-tux", "Tuxedo", "universal", { categoryId: "cat-dinner" }) ] });
    AG.normalizeCatalogue(state.cat);
    const w = AG.wardrobeHtml();
    assert(w.includes('id="wardrobe-search"'), "search box");
    assert(w.includes('id="wardrobe-scope-filter"'), "scope filter");
    assert(w.includes('id="wardrobe-category-filter"'), "category filter");
    assert(w.includes('data-action="wardrobe-expand-all"') &&
           w.includes('data-action="wardrobe-collapse-all"'));
    assert(w.includes('data-action="wardrobe-layout" data-layout="list"'));
    assert(w.includes('data-action="wardrobe-layout" data-layout="grid"'));
    assert(w.includes("Showing 1 of 1 outfits"));
    assert(w.includes('class="panel wardrobe-section" data-wardrobe-section="universal"'));
    assert(!w.includes("layout-grid"), "list is the default layout");
    state.wardrobeUi.layout = "grid";
    const g = AG.wardrobeHtml();
    assert(g.includes("wardrobe-cards layout-grid"), "grid layout renders");
    assert(/data-layout="grid" aria-pressed="true"/.test(g));
    /* CSS pins: sticky toolbar + section headers, compact summaries. */
    assert(/\.wardrobe-toolbar\{position:sticky/.test(html), "toolbar sticky");
    assert(/\.wardrobe-section>h2\{position:sticky/.test(html),
      "section headers sticky");
    assert(/\.wardrobe-cards\.layout-grid\{display:grid/.test(html));
    assert(/\.outfit-body\[hidden\]\{display:none\}/.test(html));
    resetUi();
  });

  await test("character outfit toggle + collect preserves unsaved", () => {
    resetUi();
    const fields = { name: { value: "Shadowcat classic" },
      description: { value: "UNSAVED OUTFIT EDIT" },
      categoryId: { value: "cat-costume" }, grooming: { value: "" },
      tags: { value: "classic" } };
    const f = fakeCard({ "data-outfit-id": "own1",
      "data-outfit-source": "manual", "data-category-id": "cat-costume" },
      fields, "data-outfit-field");
    AG.actions["outfit-toggle"](toggleEl(f.card, "own1"));
    assert.strictEqual(state.outfitExpanded["own1"], true);
    AG.actions["outfit-toggle"](toggleEl(f.card, "own1"));
    const root = { getElementById: () => ({ value: "" }),
      querySelectorAll: () => [f.card] };
    const values = AG.collectPromptProfileValues(root);
    assert.strictEqual(values.outfits[0].description, "UNSAVED OUTFIT EDIT",
      "collapsed character outfit still collected");
  });

  await test("gated save from collapsed card; add auto-expands", async () => {
    resetUi();
    const root = new DirHandle("Library");
    const seed = catalogue({ wardrobe: [
      shared("w-tux", "Tuxedo", "universal", { source: "seeded" }) ] });
    await writePath(root, ".anansigallery/catalogue.json",
      JSON.stringify(seed, null, 2));
    state.root = root;
    await AG.loadCatalogueFromRoot();
    const manifest = async () =>
      JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    const wardrobe = async () => (await manifest()).wardrobe;

    /* Edit inside a collapsed card, save through gated mutate. */
    const f = wardrobeFake((await wardrobe())[0]);
    f.fields.description.value = "edited while collapsed";
    documentStub.querySelectorAll = sel =>
      sel.includes("data-wardrobe-card") ? [f.card] : [];
    AG.actions["save-wardrobe"]();
    await waitFor(async () =>
      (await wardrobe())[0].description === "edited while collapsed",
      "collapsed edit saved");
    assert.strictEqual((await manifest()).assets[0].prompt, "CONFIRMED PROMPT",
      "canonical asset.prompt untouched");

    /* Add: new outfit saved expanded, filter that would hide it cleared. */
    state.wardrobeUi.query = "no-such-outfit";
    const edited = plain(await wardrobe());
    const g = wardrobeFake(edited[0]);
    documentStub.querySelectorAll = sel =>
      sel.includes("data-wardrobe-card") ? [g.card] : [];
    AG.actions["wardrobe-add"]({ getAttribute: k =>
      k === "data-scope" ? "team" : null });
    await waitFor(async () => (await wardrobe()).length === 2, "add team outfit");
    const added = (await wardrobe())[1];
    assert.strictEqual(added.name, "New team outfit");
    assert.strictEqual(state.wardrobeExpanded[added.id], true,
      "new card opens for editing");
    assert.strictEqual(state.wardrobeUi.query, "",
      "hiding filter cleared for the new card");
    documentStub.querySelectorAll = () => [];
  });

  console.log("\n" + passed + " passed");
})().catch(e => { console.error(e); process.exit(1); });
