"use strict";
/* Build Queue Archive canaries (Bradley Jan 1, 2027). Run: node tests/queue-archive.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const { disposableCatalogue } = require("./fixtures/disposable-catalogue");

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
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
async function connect(cat) {
  const root = new DirHandle("lib");
  state.cat = cat; AG.normalizeCatalogue(state.cat);
  state.root = root; state.loadedRevision = state.cat.revision;
  await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
  return root;
}
function ledgerWith(jobs, takes) {
  state.generation.ledger = AG.normalizeGenerationLedger(
    { generationJobs: jobs, generationTakes: takes, generationBatches: [] });
}

(async () => {
  const cat = disposableCatalogue();
  cat.plannedGenerations = [
    { id: "q-plan", prompt: "planned prompt", status: "planned", sortOrder: 0, futureQ: "keep" },
    { id: "q-done", prompt: "done prompt", status: "done", sortOrder: 1 },
    { id: "q-skip", prompt: "skipped prompt", status: "skipped", sortOrder: 2 },
    { id: "q-fail", prompt: "failed prompt", status: "planned", sortOrder: 3 },
    { id: "q-run", prompt: "running prompt", status: "planned", sortOrder: 4 },
    { id: "q-cancel", prompt: "cancelled prompt", status: "planned", sortOrder: 5 }
  ];
  await connect(cat);
  ledgerWith([
    { id: "j-fail", queueItemId: "q-fail", state: "failed", createdAt: "2027-01-01T12:00:00Z" },
    { id: "j-run", queueItemId: "q-run", state: "running", createdAt: "2027-01-01T12:01:00Z" },
    { id: "j-cancel", queueItemId: "q-cancel", state: "cancelled", createdAt: "2027-01-01T12:02:00Z" }
  ], [
    { id: "take-fail", jobId: "j-fail", queueItemId: "q-fail", state: "pending-review",
      createdAt: "2027-01-01T12:03:00Z", stagedRelativePath: "x/f.png" }
  ]);
  state.queue.showArchived = false; state.queue.filter = "all"; state.queue.buildListId = "all";

  await test("eligibility: done/skipped/failed/cancelled yes, planned/running no", () => {
    assert.strictEqual(AG.queueItemArchivable(AG.queueItemById("q-done")), true);
    assert.strictEqual(AG.queueItemArchivable(AG.queueItemById("q-skip")), true);
    assert.strictEqual(AG.queueItemArchivable(AG.queueItemById("q-fail")), true);
    assert.strictEqual(AG.queueItemArchivable(AG.queueItemById("q-cancel")), true);
    assert.strictEqual(AG.queueItemArchivable(AG.queueItemById("q-plan")), false);
    assert.strictEqual(AG.queueItemArchivable(AG.queueItemById("q-run")), false);
    assert.deepStrictEqual(plain(AG.queueArchiveCounts()),
      { active: 6, archived: 0, archivable: 4 });
    const h = AG.queueHtml({ hideReview: true });
    assert(h.includes("📦 Archive all completed (4)"), "archive-all with honest count");
    assert(h.includes("📦 Archived (0)"), "archived toggle with count");
    assert.strictEqual((h.match(/data-action="queue-archive"/g) || []).length, 4,
      "archive button only on eligible items");
  });

  await test("archive one: flag not delete, hidden default, counts honest", async () => {
    await AG.archiveQueueItems(["q-done", "q-plan"]);
    const done = AG.queueItemById("q-done");
    assert(done && done.archivedAt, "record kept with archivedAt flag");
    assert.strictEqual(AG.queueItemById("q-plan").archivedAt, undefined,
      "planned refused");
    assert(!AG.queueVisibleItems().some(r => r.id === "q-done"), "hidden by default");
    assert.deepStrictEqual(plain(AG.queueArchiveCounts()),
      { active: 5, archived: 1, archivable: 3 });
    assert.strictEqual(AG.queuePlannedCount(), 4);
    assert.strictEqual(AG.artDeptCounts().archived, 1);
    const h = AG.queueHtml({ hideReview: true });
    assert(!h.includes("done prompt"), "archived card absent from default list");
    assert(h.includes("📦 1 archived"), "header archived badge");
    assert.strictEqual(cat.plannedGenerations.length, 6, "nothing deleted");
  });

  await test("archived view shows log with Restore; restore returns item", async () => {
    state.queue.showArchived = true;
    assert.deepStrictEqual(plain(AG.queueVisibleItems().map(r => r.id)), ["q-done"]);
    const h = AG.queueHtml({ hideReview: true });
    assert(h.includes("done prompt") && h.includes("📦 Archived log"));
    assert(h.includes("↩ Restore"), "restore action in archived view");
    assert(!h.includes("planned prompt"), "active items absent from archived view");
    await AG.restoreQueueItems(["q-done"]);
    assert.strictEqual(AG.queueItemById("q-done").archivedAt, undefined);
    assert.strictEqual(AG.queueVisibleItems().length, 0, "archived view now empty");
    state.queue.showArchived = false;
    assert(AG.queueVisibleItems().some(r => r.id === "q-done"), "back in active list");
  });

  await test("archive all completed; review unaffected; unknown fields kept", async () => {
    const targets = await AG.archiveAllCompletedQueueItems();
    assert.deepStrictEqual(plain(targets).sort(),
      ["q-cancel", "q-done", "q-fail", "q-skip"]);
    assert.deepStrictEqual(plain(AG.queueVisibleItems().map(r => r.id)),
      ["q-plan", "q-run"], "only planned/running remain visible");
    assert.strictEqual(AG.queuePlannedCount(), 2, "archived planned excluded");
    assert.strictEqual(AG.overviewCounts(cat).queued, 2, "overview honest");
    assert.strictEqual(AG.artDeptCounts().planned, 2);
    assert.strictEqual(cat.plannedGenerations.length, 6, "log kept, nothing deleted");
    const round = AG.normalizePlannedGenerations(cat.plannedGenerations);
    assert(round.find(r => r.id === "q-fail").archivedAt, "archivedAt survives normalize");
    assert.strictEqual(round.find(r => r.id === "q-plan").futureQ, "keep",
      "unknown field preserved");
    const review = AG.generationReviewHtml();
    assert(review.includes("✓ Generation Review"), "review surface unaffected");
    assert.strictEqual(AG.overviewCounts(cat).review, 1, "pending take still counts");
    assert(!AG.exportBuildListText("all", true).includes("failed prompt"),
      "export excludes archived log");
    const plan = AG.generationBatchPlan(["q-fail", "q-plan"]);
    assert.strictEqual(plan.eligible.length, 1, "batch skips archived");
    assert.strictEqual(plan.skipped[0].reason, "archived");
  });

  console.log(passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
