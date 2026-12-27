"use strict";
/* Prompt-completion light tests (Bradley Dec 27, 2026).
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

function char(id, name, extra) {
  return Object.assign({ id, universeId: "u1", name, alias: "", baseDescription: "",
    priority: "Normal", coverAssetId: null, sortOrder: 0,
    knownGenerationIssues: false, generationIssueNotes: "" }, extra || {});
}
function asset(id, prompt) {
  return { id, title: id, prompt: prompt || "", recipeId: null, tags: [], notes: "",
    hostedUrl: "", localRelativePath: id + ".png", originalFilename: id + ".png",
    contentHash: id, format: "png", width: 10, height: 10, fileSize: 1,
    favorite: false, reviewState: "unreviewed", importedAt: "2026-12-27T00:00:00Z",
    updatedAt: "2026-12-27T00:00:00Z", fileTrashed: false };
}
function place(id, assetId, type, collId, primary) {
  return { id, assetId, collectionType: type, collectionId: collId,
    categoryId: type === "character" ? "cat-costume" : null, isPrimary: !!primary };
}
state.cat = {
  schemaVersion: 1, revision: 1167,
  createdAt: "2026-12-27T00:00:00Z", updatedAt: "2026-12-27T00:00:00Z",
  universes: [{ id: "u1", name: "Marvel", sortOrder: 0 }],
  categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
    folderName: "Costume", sortOrder: 0, isDefault: true }],
  characters: [
    char("c-done", "Done Dana"), char("c-needs", "Needs Ned"),
    char("c-partial", "Partial Pam"), char("c-noart", "Noart Nora"),
    char("c-manual", "Manual Mo", { promptStatusOverride: "done" }),
    char("c-flagged", "Flagged Fran", { promptStatusOverride: "needs" }),
    char("c-refonly", "Amara the African Wild Dog")],
  characterCategories: [], recipes: [],
  assets: [asset("a1", "full prompt"), asset("a2", ""), asset("a3", "p"),
           asset("a4", "  "), asset("a5", ""), asset("a6", "p"),
           asset("a7", "p"), asset("a8", "project prompt"), asset("a9", ""),
           asset("a10", "shared hall prompt"), asset("a11", "")],
  placements: [
    place("p1", "a1", "character", "c-done", true),
    place("p2", "a2", "character", "c-needs", true),
    place("p3", "a3", "character", "c-partial", true),
    place("p4", "a4", "character", "c-partial", true),
    place("p5", "a5", "character", "c-manual", true),
    place("p6", "a6", "character", "c-flagged", true),
    place("p7", "a7", "character", "c-needs", false),
    place("p8", "a8", "project", "pr-done", true),
    place("p9", "a9", "project", "pr-needs", true),
    place("p10", "a10", "character", "c-refonly", false),
    place("p11", "a11", "project", "pr-refonly", false)],
  assetCharacters: [], ensembles: [],
  projects: [
    { id: "pr-done", name: "Done Project", universeId: "u1", description: "", coverAssetId: null, sortOrder: 0 },
    { id: "pr-needs", name: "Needs Project", universeId: "u1", description: "", coverAssetId: null, sortOrder: 0 },
    { id: "pr-refonly", name: "Reference Project", universeId: "u1", description: "", coverAssetId: null, sortOrder: 0 }],
  ensembleMembers: [], projectMembers: [],
  recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
  trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
  deletedRecords: [], deletedProjects: [], lastUndo: null
};
state.connected = true;
state.universeFilter = "all";

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }

test("derivation: done / needs / partial / no-art, references ignored", () => {
  assert.strictEqual(AG.promptStatusFor("character", "c-done").status, "done");
  const needs = AG.promptStatusFor("character", "c-needs");
  assert.strictEqual(needs.status, "needs");
  assert.strictEqual(needs.total, 1, "reference placement not counted");
  const partial = AG.promptStatusFor("character", "c-partial");
  assert.strictEqual(partial.status, "needs", "any primary missing prompt = needs");
  assert.strictEqual(partial.filled, 1); assert.strictEqual(partial.total, 2);
  const noart = AG.promptStatusFor("character", "c-noart");
  assert.strictEqual(noart.status, "noart", "no art is its own state, not needs (0/0)");
  const nora = state.cat.characters.find(c => c.id === "c-noart");
  assert(AG.promptLightHtml("character", nora).includes("○ No art yet"));
  assert(!AG.promptLightHtml("character", nora).includes("0/0"), "never 0/0");
});

test("manual override wins both ways and is labeled", () => {
  assert.strictEqual(AG.promptStatusFor("character", "c-manual").status, "done");
  assert.strictEqual(AG.promptStatusFor("character", "c-flagged").status, "needs");
  const rec = state.cat.characters.find(c => c.id === "c-manual");
  assert(AG.promptLightHtml("character", rec).includes("(manual)"));
  assert(AG.promptLightHtml("character", rec).includes("✓ ● Prompt done"));
  const ned = state.cat.characters.find(c => c.id === "c-needs");
  assert(AG.promptLightHtml("character", ned).includes("● Prompt needed (0/1)"));
});

test("filling the prompt flips the light automatically", () => {
  state.cat.assets.find(a => a.id === "a2").prompt = "now filled";
  state.cat.revision++;
  assert.strictEqual(AG.promptStatusFor("character", "c-needs").status, "done");
  state.cat.assets.find(a => a.id === "a2").prompt = "";
  state.cat.revision++;
  assert.strictEqual(AG.promptStatusFor("character", "c-needs").status, "needs",
    "cleared prompt is needed again");
});

test("progress counts characters and projects", () => {
  const pc = AG.promptProgress("character");
  assert.deepStrictEqual([pc.done, pc.total, pc.remaining, pc.noArt, pc.refOnly], [2, 5, 3, 1, 1],
    "no-art and reference-only excluded from prompt progress");
  const pp = AG.promptProgress("project");
  assert.deepStrictEqual([pp.done, pp.total, pp.remaining, pp.noArt, pp.refOnly], [1, 2, 1, 0, 1]);
});

test("roster: Needs-prompt filter, prompt sort, progress + toggle on cards", () => {
  state.roster.promptOnly = true;
  assert.deepStrictEqual(AG.visibleCharacters().map(c => c.id).sort(),
    ["c-flagged", "c-needs", "c-partial"]);
  state.roster.promptOnly = false;
  state.sort = "prompt";
  const ids = AG.visibleCharacters().map(c => c.id);
  assert(ids.indexOf("c-needs") < ids.indexOf("c-done"), "needs first");
  state.sort = "name";
  const h = AG.rosterHtml();
  assert(h.includes("Prompt progress: 2/5 done · 3 remaining"), "progress readout");
  assert(h.includes("○ 1 no art yet (not counted)"), "no-art noted, not counted");
  assert(h.includes("○ 1 reference art only (not counted)"), "reference-only noted, not counted");
  assert(h.includes("○ Reference art only (1/1 prompts)"), "Amara badge matches visible art");
  assert(!h.includes("Amara the African Wild Dog") || !/Amara[\s\S]{0,400}○ No art yet/.test(h),
    "reference-only card never says No art yet");
  assert(h.includes("● Needs prompt only (3)"), "filter count");
  assert(h.includes('data-action="prompt-toggle"'), "card toggle");
  assert(h.includes("● Prompt needed"), "card light");
  assert(AG.sidebarHtml().includes("● 3 prompt"), "sidebar remaining badge");
});

test("projects: light, filter, sort, progress", () => {
  state.collPromptOnly = true;
  const h = AG.collectionListHtml("project");
  assert(h.includes("Needs Project") && !h.includes("Done Project"), "filter");
  assert(h.includes("Prompt progress: 1/2 done · 1 remaining"), "progress");
  state.collPromptOnly = false;
  state.collSort = "prompt";
  const all = AG.collectionListHtml("project");
  assert(all.indexOf("Needs Project") < all.indexOf("Done Project"), "needs first");
  assert(all.includes("✓ ● Prompt done"), "done light on project card");
  state.collSort = "name";
});

test("reference-only character/project, mixed primary+reference", () => {
  const amara = AG.promptStatusFor("character", "c-refonly");
  assert.strictEqual(amara.status, "refonly", "visible reference art is not no-art");
  assert.deepStrictEqual([amara.placements, amara.total, amara.refTotal, amara.refFilled], [1, 0, 1, 1]);
  const rec = state.cat.characters.find(c => c.id === "c-refonly");
  const badge = AG.promptLightHtml("character", rec);
  assert(badge.includes("○ Reference art only (1/1 prompts)"));
  assert(!badge.includes("No art yet") && !badge.includes("0/0"));
  const proj = AG.promptStatusFor("project", "pr-refonly");
  assert.strictEqual(proj.status, "refonly");
  assert.deepStrictEqual([proj.placements, proj.total, proj.refTotal, proj.refFilled], [1, 0, 1, 0]);
  const prec = state.cat.projects.find(r => r.id === "pr-refonly");
  assert(AG.promptLightHtml("project", prec).includes("○ Reference art only (0/1 prompts)"));
  const mixed = AG.promptStatusFor("character", "c-needs");
  assert.strictEqual(mixed.status, "needs", "primary governs when mixed");
  assert.deepStrictEqual([mixed.placements, mixed.total, mixed.refTotal], [2, 1, 1]);
  state.roster.promptOnly = true;
  assert(!AG.visibleCharacters().some(c => c.id === "c-refonly"), "refonly not in needs filter");
  state.roster.promptOnly = false;
});

console.log("\n" + passed + " prompt-light tests passed.");
