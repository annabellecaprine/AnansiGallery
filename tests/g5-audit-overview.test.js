"use strict";
/* G5 Audit/Overview canaries (Bradley approved brief Jan 1, 2027):
   Overview drilldown cards with real counts / honest unavailable;
   Audit two shelves (Creative Readiness frozen while editing until
   explicit Refresh; Library Health read-only findings, previewed
   repairs with backup-first warnings); Gallery-local Settings with
   Document Root/LLM/courier pointing at Dashboard Settings;
   migration tools discoverable, not primary nav. Rendering and
   navigation mutate nothing. Disposable fixture only.
   Run: node tests/g5-audit-overview.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const { disposableCatalogue } = require("./fixtures/disposable-catalogue");

/* ---------- fake File System Access (gated-save apply test) ---------- */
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

/* ---------- minimal DOM (same shape as g4 harness) ---------- */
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
let passed = 0;
const same = (a,b,msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
const el = (id, kind) => ({ getAttribute: n =>
  n === "data-id" ? id : n === "data-kind" ? kind : null });

/* Enriched disposable fixture: hero needs prompt (blank casual),
   project needs prompt, partner+twin duplicate/unlinked/profile/
   coverage gaps, twin reference-only, one orphan asset, one
   exact-hash duplicate. Cover/element shelf assets have no
   placement and must NOT read as orphans. */
function enrichedCatalogue() {
  const cat = disposableCatalogue();
  cat.assets.find(a => a.id === "a-casual-1").prompt = "";
  cat.characters.push({ id: "ch-twin", universeId: "u-fixture",
    name: "Fixture Partner (Twin)", alias: "", coverAssetId: null,
    futureCharacter: "twin" });
  cat.assets.push(
    { id: "a-refonly", title: "Ref Only", prompt: "REF PROMPT",
      localRelativePath: "Fixture Universe/Fixture Hero/Costume/ref.png",
      contentHash: "href" },
    { id: "a-orphan", title: "Orphan Asset", prompt: "ORPHAN PROMPT",
      localRelativePath: "Nowhere/orphan.png", contentHash: "horphan" },
    { id: "a-project-blank", title: "Project Blank", prompt: "",
      localRelativePath: "Projects/Cover Elements/blank.png",
      contentHash: "hproj" },
    { id: "a-hash-dup", title: "Hash Dup", prompt: "DUP PROMPT",
      localRelativePath: "Inbox/dup.png", contentHash: "h1" });
  cat.placements.push(
    { id: "p-refonly", assetId: "a-refonly", collectionType: "character",
      collectionId: "ch-twin", categoryId: "c-costume", isPrimary: false },
    { id: "p-project", assetId: "a-project-blank",
      collectionType: "project", collectionId: "pr-cover",
      categoryId: null, isPrimary: true },
    { id: "p-hashdup", assetId: "a-hash-dup", collectionType: "inbox",
      collectionId: null, categoryId: null, isPrimary: true });
  AG.normalizeCatalogue(cat);
  return cat;
}

(async () => {
  const cat = enrichedCatalogue();
  const root = new DirHandle("lib");
  state.cat = cat; state.root = root;
  state.loadedRevision = cat.revision;
  await writePath(root, ".anansigallery/catalogue.json",
    JSON.stringify(cat));

  await test("overview cards drill down; real counts, honest unavailable", () => {
    const before = JSON.stringify(cat), rev = cat.revision;
    const h = AG.overviewHtml();
    for (const frag of [
      'data-action="open-inbox"', "📥 Intake", "🎟 Open stubs",
      'data-action="nav-coverage"', "👤 Characters", "with Costume",
      "with Civilian",
      'data-action="entity-tab" data-id="ensembles"',
      'data-action="entity-tab" data-id="institutions"',
      'data-action="entity-tab" data-id="covers"',
      'data-action="nav-queue"', "📋 Build Queue",
      'data-action="nav-review"', "✓ Generation Review",
      "— unavailable", /* takes: ledger not loaded, never simulated 0 */
      'data-action="nav-issues"', "⚠ Known generation issues",
      'data-action="shell-audit"', "● Records needing prompt",
      "(characters/projects)",
      'data-action="nav-profile-audit"', "🩺 Profile readiness"
    ]) assert(h.includes(frag), frag);
    const n = AG.overviewCounts(cat);
    assert.strictEqual(n.missingPrompts, 2,
      "hero + project records, not blank assets");
    assert.strictEqual(n.review, null);
    assert.strictEqual(JSON.stringify(cat), before);
    assert.strictEqual(cat.revision, rev);
  });

  await test("readiness rows: prompt unit, profile, issues, coverage", () => {
    const rows = AG.creativeReadinessRows(cat);
    same(rows.missingPrompts.map(r => r.id).sort(),
      ["ch-hero", "pr-cover"]);
    assert(rows.missingPrompts.find(r => r.id === "ch-hero")
      .detail.includes("3/4 primary"));
    same(rows.profile.map(r => r.id).sort(),
      ["ch-partner", "ch-twin"]);
    same(rows.issues.map(r => r.id), ["ch-hero"]);
    same(rows.coverage.map(r => r.id).sort(),
      ["ch-partner", "ch-twin"]);
    assert(rows.coverage.find(r => r.id === "ch-partner")
      .detail.includes("Costume, Casual"));
    assert(rows.coverage.find(r => r.id === "ch-twin")
      .detail.includes("Missing default categories: Casual"),
      "reference placement counts for coverage, as Coverage view does");
  });

  await test("library health findings are exact and read-only", () => {
    const before = JSON.stringify(cat);
    const f = AG.libraryHealthFindings(cat);
    assert.strictEqual(f.duplicateGroups.length, 1);
    assert.strictEqual(f.duplicateGroups[0].members.length, 2);
    assert.strictEqual(f.exactHashDuplicates.length, 1);
    same(f.unlinkedIdentity.map(r => r.id).sort(),
      ["ch-partner", "ch-twin"], "hero linked; ensembles not flagged");
    same(f.orphanAssets.map(a => a.id).sort(), ["a-missing", "a-orphan"],
      "cover/element shelf items are not orphans");
    same(f.referenceOnlyAssets.map(a => a.id),
      ["a-refonly"]);
    same(f.referenceOnlyRecords.map(r => r.id),
      ["ch-twin"]);
    assert.strictEqual(f.integrity.unfixable, 1, "exact-hash duplicate");
    assert(f.integrity.fixable >= 2, "no-primary rows safely fixable");
    assert.strictEqual(JSON.stringify(cat), before);
    assert.strictEqual(cat.futureTopLevel.canary, "top",
      "unknown-field canary intact");
  });

  await test("audit shelves render; every prior operation discoverable", () => {
    const before = JSON.stringify(cat), rev = cat.revision;
    const h = AG.auditSettingsHtml();
    for (const frag of [
      "🎨 Creative Readiness", "🧾 Library Health",
      "● Records needing prompt (2)", "characters/projects with primary art",
      "🩺 Profile readiness (2)", "⚠ Known generation issues (1)",
      "▦ Coverage gaps (2)", "↻ Refresh readiness lists",
      "❄ Order and membership are frozen",
      'data-action="open-character" data-id="ch-hero"',
      'data-action="open-project" data-id="pr-cover"',
      'data-action="prompt-toggle" data-kind="character" data-id="ch-hero"',
      "⧉ Duplicates (1 name group(s) · 1 exact-hash duplicate(s))",
      "🪪 Unlinked Forge identity (2 character(s))",
      'data-action="audit-identity-preview"',
      "🧭 Orphan / reference-only (2 orphan asset(s)",
      "— unavailable (not scanned yet",
      "🧾 Catalogue integrity", "⚠ Backup first:",
      'data-action="maint-integrity-fix"',
      "💾 Backup / restore status", "Catalogue revision",
      'data-action="export-catalogue"',
      'data-action="maint-verify-backup"',
      'data-action="restore-catalogue"',
      /* every pre-G5 Audit operation, still one click away */
      'data-action="nav-coverage"', 'data-action="nav-profile-audit"',
      'data-action="nav-issues"', 'data-action="nav-duplicates"',
      'data-action="nav-migration"', 'data-action="nav-maintenance"',
      'data-action="nav-search"',
      "trash &amp; deleted-record cleanup", "missing-file relink",
      "orphan-file staging", "thumbnail repair", "near-duplicate review",
      "custom categories", "Forge cover steal",
      /* settings: local only + Dashboard pointers, no duplicated forms */
      "⚙ Settings — Gallery-local", 'data-action="pick-root"',
      'data-action="open-recipes"', "Dashboard Settings",
      "Document Root", "LLM model pool", "courier/Transport",
      "🚚 Courier status: — unavailable",
      /* migration: discoverable here, not primary nav */
      "🔀 Migration tools", "Dashboard Utilities",
      'data-action="forge-open"'
    ]) assert(h.includes(frag), frag);
    assert(!h.includes("builder-llm-"), "no duplicated LLM form");
    assert(!h.includes("generation-courier-"), "no duplicated courier form");
    assert(!AG.shellTopbarHtml().includes("nav-migration"),
      "migration stays out of primary nav");
    assert.strictEqual(JSON.stringify(cat), before,
      "audit rendering mutates nothing");
    assert.strictEqual(cat.revision, rev);
  });

  await test("frozen readiness: inline edit stays, Refresh recomputes", async () => {
    let h = AG.auditSettingsHtml();
    assert(h.includes('data-audit-row="prompt:character:ch-hero"'));
    /* Inline edit through the real gated-save action. */
    AG.actions["prompt-toggle"](el("ch-hero", "character"));
    await new Promise(r => setTimeout(r, 20));
    assert.strictEqual(
      cat.characters.find(c => c.id === "ch-hero").promptStatusOverride,
      "done");
    assert.strictEqual(AG.creativeReadinessRows(cat).missingPrompts.length,
      1, "live list dropped hero");
    h = AG.auditSettingsHtml();
    assert(h.includes('data-audit-row="prompt:character:ch-hero"'),
      "frozen row does not vanish mid-edit");
    assert(h.includes("2 shown (frozen) · 1 live"),
      "frozen vs live counts both honest");
    AG.actions["audit-refresh"]();
    h = AG.auditSettingsHtml();
    assert(!h.includes('data-audit-row="prompt:character:ch-hero"'),
      "explicit Refresh recomputes membership");
    assert(h.includes("● Records needing prompt (1)"));
  });

  await test("identity preview rows; apply never overwrites a link", () => {
    const rows = AG.identityLinkPreviewRows([
      { name: "Fixture Partner", uuid: "U-partner", slug: "partner" },
      { name: "Fixture Hero", uuid: "U-other", slug: "hero" }
    ], cat);
    const byId = Object.fromEntries(rows.map(r => [r.id, r.status]));
    assert.strictEqual(byId["ch-partner"], "would-link");
    assert.strictEqual(byId["ch-hero"], "already-linked");
    assert.strictEqual(byId["ch-twin"], "no-match");
    const amb = AG.identityLinkPreviewRows([
      { name: "Fixture Partner", uuid: "U1" },
      { name: "fixture partner", uuid: "U2" }
    ], cat);
    assert.strictEqual(amb.find(r => r.id === "ch-partner").status,
      "ambiguous");
    const clone = JSON.parse(JSON.stringify(cat));
    const r1 = AG.applyIdentityLinks(clone, rows);
    assert.strictEqual(r1.linked, 1);
    assert.strictEqual(clone.characters.find(c => c.id === "ch-partner")
      .forgeIdentity.uuid, "U-partner");
    assert.strictEqual(clone.characters.find(c => c.id === "ch-hero")
      .forgeIdentityId, "ACS-fixture-identity", "existing link untouched");
    assert.strictEqual(AG.applyIdentityLinks(clone, rows).linked, 0,
      "second apply is a no-op");
  });

  await test("identity apply is preview-gated through gated save", async () => {
    const revBefore = cat.revision;
    const rows = AG.identityLinkPreviewRows([
      { name: "Fixture Partner", uuid: "U-partner", slug: "partner" }
    ], cat);
    AG.auditG5State().identityPreview =
      { rows, forgeCount: 1, at: "2027-01-01T12:00:00Z" };
    const before = JSON.stringify(cat);
    const h = AG.auditSettingsHtml();
    assert(h.includes("👁 Identity-link preview — nothing written yet"));
    assert(h.includes("⚠ Backup first:"));
    assert(h.includes('data-action="audit-identity-apply"'));
    assert.strictEqual(JSON.stringify(cat), before,
      "preview render writes nothing");
    AG.actions["audit-identity-apply"]();
    await new Promise(r => setTimeout(r, 20));
    assert.strictEqual(cat.characters.find(c => c.id === "ch-partner")
      .forgeIdentity.uuid, "U-partner");
    assert(cat.revision > revBefore, "gated save bumped revision once");
    assert.strictEqual(AG.auditG5State().identityPreview, null,
      "preview consumed by apply");
    assert.strictEqual(cat.futureTopLevel.canary, "top");
  });

  await test("navigation tour mutates nothing", () => {
    const before = JSON.stringify(cat), rev = cat.revision;
    AG.shellNavigate("overview");
    AG.overviewHtml();
    AG.shellNavigate("audit-settings");
    AG.auditSettingsHtml();
    AG.shellNavigate("entities", "covers");
    AG.shellNavigate("art-department");
    AG.shellNavigate("overview");
    assert.strictEqual(JSON.stringify(cat), before);
    assert.strictEqual(cat.revision, rev);
  });

  console.log(passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
