"use strict";
/* Prompt Builder outfits (spec v1.1, Bradley Dec 27, 2026):
   character.promptProfile.outfits[] — named/described/selectable,
   categoryId as a filter tag, legacy attire/grooming maps migrate
   on load. asset.prompt stays canonical.
   Run: node tests/prompt-builder-outfits.test.js */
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
      { id: "cat-casual", key: "casual", label: "Casual", folderName: "Casual", sortOrder: 2, isDefault: true },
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
const tick = () => new Promise(r => setTimeout(r, 15));
async function waitFor(fn, what) {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await tick(); }
  throw new Error("timed out waiting for " + what);
}

/* Fake outfit-card DOM mirroring promptProfileHtml output, so the real
   collect + action handlers run against it. */
function fakeCard(o) {
  const fields = { name: o.name || "", description: o.description || "",
    categoryId: o.categoryId || "", grooming: o.grooming || "",
    tags: (o.tags || []).join(", ") };
  const attrs = { "data-outfit-id": o.id, "data-category-id": o.categoryId || "",
    "data-outfit-source": o.source || "manual" };
  return { style: {}, textContent: "",
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); },
      toggle(c, force) { if (force) this._s.add(c); else this._s.delete(c); } },
    getAttribute: k => (k in attrs ? attrs[k] : null),
    setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; },
    scrollIntoView() {},
    querySelector(sel) {
      const m = /data-outfit-field="(\w+)"/.exec(sel);
      if (m) return { value: fields[m[1]] };
      if (sel.includes("data-outfit-default"))
        return { getAttribute: () => (o.default ? "true" : "false") };
      return { focus() {}, select() {} };
    } };
}
function fakeChip(filter, label, count) {
  const attrs = { "data-id": filter, "data-filter-label": label };
  return { style: {}, textContent: label + " (" + count + ")",
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); },
      toggle(c, force) { if (force) this._s.add(c); else this._s.delete(c); } },
    getAttribute: k => (k in attrs ? attrs[k] : null),
    setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; } };
}
let domCards = [], domChips = [];
function installDom(outfits, identity) {
  domCards = outfits.map(fakeCard);
  documentStub.querySelectorAll = sel =>
    sel.includes("data-outfit-card") ? domCards :
    sel.includes("outfit-filter") ? domChips : [];
  const idn = identity || {};
  documentStub.getElementById("pp-appearance").value = idn.appearance || "";
  documentStub.getElementById("pp-signature").value = idn.signature || "";
  documentStub.getElementById("pp-palette").value = idn.palette || "";
}
const fakeEl = (id, outfitId) => ({ getAttribute: k =>
  k === "data-id" ? id : k === "data-outfit-id" ? outfitId : null });

function outfit(id, name, categoryId, extra) {
  return Object.assign({ id, name, description: name + " description",
    categoryId, grooming: "", tags: [], source: "manual" }, extra || {});
}

(async () => {
  await test("round-trip: many outfits, same category, default, tags, sources", () => {
    const c = catalogue();
    c.characters[0].name = "Dick Grayson";
    c.characters[0].promptProfile = { appearance: "Athletic, dark hair",
      signature: "", palette: "blue/black", source: "manual", outfits: [
        outfit("robin-classic", "Robin (classic)", "cat-costume",
          { tags: ["classic", "pixie boots"], default: true }),
        outfit("robin-modern", "Robin (modern)", "cat-costume"),
        outfit("nightwing-blue", "Nightwing (blue)", "cat-costume",
          { grooming: "hair swept back", source: "llm" }),
        outfit("nightwing-red", "Nightwing (red)", "cat-costume"),
        outfit("agent37", "Agent 37", null, { source: "migrated" }),
        outfit("winter", "Winter casual", "cat-casual", { tags: ["winter"] }) ] };
    AG.normalizeCatalogue(c);
    const rt = plain(c);
    const outfits = rt.characters[0].promptProfile.outfits;
    assert.deepStrictEqual(outfits.map(o => o.id),
      ["robin-classic", "robin-modern", "nightwing-blue", "nightwing-red",
       "agent37", "winter"], "order preserved, category does not cap count");
    assert.strictEqual(outfits[0].default, true);
    assert.strictEqual(outfits.filter(o => o.default).length, 1);
    assert.deepStrictEqual(outfits[0].tags, ["classic", "pixie boots"]);
    assert.strictEqual(outfits[2].source, "llm");
    assert.strictEqual(outfits[4].categoryId, null);
    assert.strictEqual(rt.characters[0].promptProfile.attireByCategory, undefined);
    assert.strictEqual(rt.assets[0].prompt, "CONFIRMED PROMPT",
      "canonical asset.prompt untouched");
    const c2 = plain(c); AG.normalizeCatalogue(c2);
    assert.deepStrictEqual(plain(c2), rt, "second normalize is a fixed point");
  });

  await test("legacy maps migrate with category labels, deterministic ids", () => {
    const c = catalogue();
    c.characters[0].promptProfile = { appearance: "Tall blonde",
      attireByCategory: { "cat-dinner": "evening gown",
        "cat-costume": "black leotard", "cat-mystery": "??? look" },
      groomingByCategory: { "cat-costume": "mask on",
        "cat-casual": "ponytail" } };
    AG.normalizeCatalogue(c);
    const prof = plain(c.characters[0].promptProfile);
    assert.deepStrictEqual(prof.outfits, [
      { id: "legacy-cat-costume", name: "Costume outfit",
        description: "black leotard", categoryId: "cat-costume",
        grooming: "mask on", tags: [], source: "migrated" },
      { id: "legacy-cat-casual", name: "Casual outfit", description: "",
        categoryId: "cat-casual", grooming: "ponytail", tags: [],
        source: "migrated" },
      { id: "legacy-cat-dinner", name: "Dinner outfit",
        description: "evening gown", categoryId: "cat-dinner",
        grooming: "", tags: [], source: "migrated" },
      { id: "legacy-cat-mystery", name: "cat-mystery outfit",
        description: "??? look", categoryId: "cat-mystery",
        grooming: "", tags: [], source: "migrated" }],
      "categoryDefs order first, grooming-only kept, unknown id named by id");
    assert.strictEqual(prof.attireByCategory, undefined, "legacy maps dropped");
    assert.strictEqual(prof.groomingByCategory, undefined);
    const c2 = plain(c); AG.normalizeCatalogue(c2);
    assert.deepStrictEqual(plain(c2), plain(c), "migration is a fixed point");
    // Without categoryDefs, names fall back to the category id.
    const bare = AG.normalizePromptProfile(
      { attireByCategory: { "cat-costume": "leotard" } });
    assert.strictEqual(bare.outfits[0].name, "cat-costume outfit");
    assert.strictEqual(bare.outfits[0].id, "legacy-cat-costume");
  });

  await test("legacy merges around existing outfits, never overwrites", () => {
    const c = catalogue();
    c.characters[0].promptProfile = { appearance: "", outfits: [
        outfit("legacy-cat-costume", "My renamed costume", "cat-costume"),
        outfit("gala", "Gala", "cat-dinner") ],
      attireByCategory: { "cat-costume": "old leotard",
        "cat-casual": "jeans and tee" } };
    AG.normalizeCatalogue(c);
    const outfits = plain(c.characters[0].promptProfile.outfits);
    assert.deepStrictEqual(outfits.map(o => o.id),
      ["legacy-cat-costume", "gala", "legacy-cat-casual"]);
    assert.strictEqual(outfits[0].name, "My renamed costume");
    assert.strictEqual(outfits[0].description, "My renamed costume description",
      "existing outfit wins over its legacy entry");
    assert.strictEqual(outfits[2].name, "Casual outfit");
  });

  await test("malformed outfits dropped; ids/tags/defaults normalized", () => {
    const prof = AG.normalizePromptProfile({ appearance: "X", outfits: [
      "junk", null, { name: "No id", description: "d" },
      { id: "  ", name: "Blank id" },
      { id: "blank", name: " ", description: "" },
      outfit("a", "First", "cat-costume",
        { tags: [" winter ", "winter", 7, "", "formal"], default: true }),
      outfit("a", "Duplicate id", "cat-casual"),
      outfit("b", "Second default", 42, { source: "bogus", default: true }),
      { id: "c", name: "", description: "description only", tags: "x, y, x",
        default: "yes" } ] });
    assert.deepStrictEqual(plain(prof.outfits).map(o => o.id), ["a", "b", "c"]);
    assert.deepStrictEqual(plain(prof.outfits[0].tags), ["winter", "formal"],
      "tags trimmed and deduped");
    assert.strictEqual(prof.outfits[0].default, true, "first default wins");
    assert.strictEqual(prof.outfits[1].default, undefined);
    assert.strictEqual(prof.outfits[1].categoryId, null, "non-string tag -> null");
    assert.strictEqual(prof.outfits[1].source, "manual", "bogus source -> manual");
    assert.deepStrictEqual(plain(prof.outfits[2].tags), ["x", "y"]);
    assert.strictEqual(prof.outfits[2].default, undefined, "only true is default");
    assert.deepStrictEqual(plain(AG.normalizePromptOutfits("nope")), []);
    // Empty profile -> null; outfit-only profile survives.
    assert.strictEqual(AG.normalizePromptProfile(
      { appearance: " ", outfits: [] }), null);
    assert.strictEqual(AG.normalizePromptProfile(
      { outfits: [{ id: "x", name: "", description: "" }] }), null);
    assert(AG.normalizePromptProfile({ outfits: [outfit("x", "Solo", null)] }));
  });

  await test("old catalogue loads; outfit-only and legacy-only profiles kept", () => {
    const c = catalogue();
    assert.strictEqual(AG.validateCatalogue(c), null);
    AG.normalizeCatalogue(c);
    assert.strictEqual(c.characters[0].promptProfile, undefined);
    assert.strictEqual(c.assets[0].prompt, "CONFIRMED PROMPT");
    const c2 = catalogue();
    c2.characters[0].promptProfile =
      { groomingByCategory: { "cat-costume": "mask on" } };
    AG.normalizeCatalogue(c2);
    assert.strictEqual(c2.characters[0].promptProfile.outfits[0].name,
      "Costume outfit", "grooming-only legacy profile is not empty");
  });

  await test("UI: editor cards, filter chips with counts, default star", () => {
    state.cat = catalogue();
    state.outfitFilter = "all";
    state.cat.characters[0].promptProfile = { appearance: "Tall blonde",
      signature: "", palette: "", outfits: [
        outfit("o1", "Classic", "cat-costume", { default: true, tags: ["classic"] }),
        outfit("o2", "Modern", "cat-costume"),
        outfit("o3", "Off duty", null) ] };
    const h = AG.promptProfileHtml(state.cat.characters[0]);
    assert(h.includes('data-action="outfit-add"') && h.includes("+ Add outfit"));
    assert(h.includes("All outfits (3)"), "All chip with count");
    assert(h.includes("Costume (2)"), "category chip with count");
    assert(h.includes("○ No category (1)"), "untagged chip with count");
    assert(!h.includes(">Dinner (0)"), "no chip for empty categories");
    assert(h.includes("★ Default") && h.includes("☆ Default"),
      "star + text default toggle");
    assert(h.includes("★ Default outfit"), "default badge icon+text");
    assert(h.includes('data-action="outfit-delete"'));
    assert(h.includes('data-action="outfit-move-up"') &&
           h.includes('data-action="outfit-move-down"'));
    assert(h.includes("↑ Move up") && h.includes("↓ Move down"));
    assert(h.includes('value="classic"'), "tags input comma-joined");
    assert(h.includes("○ No category</option>"), "category select has None");
    // First card cannot move up, last cannot move down.
    const cards = h.split('data-outfit-card').slice(1);
    assert.strictEqual(cards.length, 3);
    assert(/outfit-move-up"[^>]*disabled/.test(cards[0]));
    assert(/outfit-move-down"[^>]*disabled/.test(cards[2]));
    // Filtered view: non-matching cards hidden but still in the DOM.
    state.outfitFilter = "cat-costume";
    const hf = AG.promptProfileHtml(state.cat.characters[0]);
    assert(hf.includes('data-outfit-id="o3"'), "hidden outfit still rendered");
    assert(/data-outfit-id="o3"[^>]*display:none/.test(hf),
      "hidden outfit display:none so save still collects it");
    assert(hf.includes("✓ Costume (2)"), "active chip marked icon+text");
    // Stale filter with no matching outfits falls back to All.
    state.outfitFilter = "cat-dinner";
    const hs = AG.promptProfileHtml(state.cat.characters[0]);
    assert(!/data-outfit-card[^>]*display:none/.test(hs), "stale filter hides no card");
    assert(hs.includes("✓ All outfits (3)"));
    state.outfitFilter = "all";
    // Unknown category tag survives in the select.
    state.cat.characters[0].promptProfile.outfits =
      [outfit("o9", "Mystery", "cat-gone")];
    assert(AG.promptProfileHtml(state.cat.characters[0])
      .includes("Unknown category (cat-gone)"));
    // Empty state.
    state.cat.characters[0].promptProfile = { appearance: "X", outfits: [] };
    assert(AG.promptProfileHtml(state.cat.characters[0])
      .includes("○ No outfits yet"));
  });

  await test("collect reads identity + hidden cards, parses tags/default", () => {
    const cards = [fakeCard(outfit("o1", "Classic", "cat-costume",
        { default: true, tags: ["a", "b"] })),
      fakeCard({ id: "o2", name: "", description: "", categoryId: null,
        grooming: "hair up", tags: [], source: "migrated" })];
    const root = { getElementById: id => ({ value:
        { "pp-appearance": "App", "pp-signature": "Sig",
          "pp-palette": "Pal" }[id] || "" }),
      querySelectorAll: () => cards };
    const values = AG.collectPromptProfileValues(root);
    assert.strictEqual(values.appearance, "App");
    assert.strictEqual(values.outfits.length, 2, "hidden cards collected");
    assert.deepStrictEqual(plain(values.outfits[0].tags), ["a", "b"]);
    assert.strictEqual(values.outfits[0].default, true);
    assert.strictEqual(values.outfits[1].name, "Untitled outfit",
      "grooming-only card named instead of dropped on save");
    assert.strictEqual(values.outfits[1].source, "migrated",
      "source provenance preserved through collect");
  });

  await test("filter action toggles visibility in place, edits untouched", () => {
    state.outfitFilter = "all";
    const outfits = [outfit("o1", "Classic", "cat-costume"),
                     outfit("o2", "Gala", "cat-dinner")];
    installDom(outfits, { appearance: "UNSAVED EDIT" });
    domChips = [fakeChip("all", "All outfits", 2),
                fakeChip("cat-costume", "Costume", 1)];
    AG.actions["outfit-filter"](fakeEl("cat-costume"));
    assert.strictEqual(state.outfitFilter, "cat-costume");
    assert.strictEqual(domCards[0].style.display, "");
    assert.strictEqual(domCards[1].style.display, "none");
    assert.strictEqual(documentStub.getElementById("pp-appearance").value,
      "UNSAVED EDIT", "no rerender, unsaved identity edit intact");
    assert(domChips[1].textContent.startsWith("✓ Costume"));
    assert.strictEqual(domChips[1].getAttribute("aria-pressed"), "true");
    AG.actions["outfit-filter"](fakeEl("all"));
    assert.strictEqual(domCards[1].style.display, "");
    state.outfitFilter = "all";
  });

  await test("gated actions: add/default/move/delete preserve identity", async () => {
    const root = new DirHandle("Library");
    const seed = catalogue();
    seed.characters[0].promptProfile = { appearance: "Original",
      signature: "", palette: "", outfits: [
        outfit("o1", "Classic", "cat-costume"),
        outfit("o2", "Gala", "cat-dinner") ] };
    await writePath(root, ".anansigallery/catalogue.json",
      JSON.stringify(seed, null, 2));
    state.root = root;
    await AG.loadCatalogueFromRoot();
    const manifest = async () =>
      JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    const prof = async () => (await manifest()).characters[0].promptProfile;

    // Add: unsaved identity edit rides along; new outfit is editable.
    installDom((await prof()).outfits, { appearance: "Edited appearance" });
    AG.actions["outfit-add"](fakeEl("ch1"));
    await waitFor(async () => (await prof()).outfits.length === 3, "add outfit");
    let p = await prof();
    assert.strictEqual(p.appearance, "Edited appearance",
      "structural op preserves unsaved identity edits");
    assert.strictEqual(p.outfits[2].name, "New outfit");
    assert.strictEqual(p.outfits[2].description, "");
    assert.strictEqual(p.outfits[2].source, "manual");
    assert.strictEqual((await manifest()).assets[0].prompt, "CONFIRMED PROMPT");

    // Default: radio-like set, then toggle off.
    installDom(p.outfits, { appearance: p.appearance });
    AG.actions["outfit-default"](fakeEl("ch1", "o2"));
    await waitFor(async () =>
      (await prof()).outfits.some(o => o.id === "o2" && o.default), "set default");
    p = await prof();
    installDom(p.outfits, { appearance: p.appearance });
    AG.actions["outfit-default"](fakeEl("ch1", "o1"));
    await waitFor(async () =>
      (await prof()).outfits.some(o => o.id === "o1" && o.default), "move default");
    p = await prof();
    assert.strictEqual(p.outfits.filter(o => o.default).length, 1);
    installDom(p.outfits, { appearance: p.appearance });
    AG.actions["outfit-default"](fakeEl("ch1", "o1"));
    await waitFor(async () =>
      !(await prof()).outfits.some(o => o.default), "clear default");
    p = await prof();

    // Move down swaps order.
    installDom(p.outfits, { appearance: p.appearance });
    AG.actions["outfit-move-down"](fakeEl("ch1", "o1"));
    await waitFor(async () => (await prof()).outfits[0].id === "o2", "move down");
    p = await prof();
    assert.deepStrictEqual(p.outfits.map(o => o.id).slice(0, 2), ["o2", "o1"]);

    // Delete behind confirmDialog.
    const doomed = p.outfits[2].id;
    installDom(p.outfits, { appearance: p.appearance });
    AG.actions["outfit-delete"](fakeEl("ch1", doomed));
    await tick();
    assert.strictEqual((await prof()).outfits.length, 3,
      "nothing deleted before confirmation");
    AG.actions["confirm-yes"]();
    await waitFor(async () => (await prof()).outfits.length === 2, "delete outfit");
    p = await prof();
    assert(!p.outfits.some(o => o.id === doomed));
    assert.strictEqual(p.appearance, "Edited appearance");
  });

  await test("filtered move swaps with nearest visible outfit", async () => {
    const root = new DirHandle("Library");
    const seed = catalogue();
    seed.characters[0].promptProfile = { appearance: "X", outfits: [
      outfit("a", "Costume A", "cat-costume"),
      outfit("x", "Casual X", "cat-casual"),
      outfit("c", "Costume C", "cat-costume") ] };
    await writePath(root, ".anansigallery/catalogue.json",
      JSON.stringify(seed, null, 2));
    state.root = root;
    await AG.loadCatalogueFromRoot();
    state.outfitFilter = "cat-costume";
    installDom(seed.characters[0].promptProfile.outfits, { appearance: "X" });
    AG.actions["outfit-move-up"](fakeEl("ch1", "c"));
    await waitFor(async () => {
      const m = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
      return m.characters[0].promptProfile.outfits[0].id === "c";
    }, "filtered move");
    const m = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
    assert.deepStrictEqual(
      m.characters[0].promptProfile.outfits.map(o => o.id), ["c", "x", "a"],
      "hidden outfit keeps its slot");
    state.outfitFilter = "all";
  });

  console.log("\n" + passed + " passed");
})().catch(e => { console.error(e); process.exit(1); });
