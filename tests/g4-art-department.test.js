"use strict";
/* G4 Art Department canaries (Bradley approved Jan 1, 2027): Intake
   stubs+Inbox bulk mover here only, Open Builder queue, Build Queue
   honest job states/retry/cancel, Generation Review accept/reject/
   reroll/compare/accepted route. Run: node tests/g4-art-department.test.js */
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
const tick = () => new Promise(r => setTimeout(r, 0));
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
  await connect(cat);

  await test("tabs render; navigation read-only; bulk mover Intake only", () => {
    const before = JSON.stringify(cat), rev = cat.revision;
    const intake = AG.artDepartmentHtml("intake");
    assert(intake.includes("📥 Intake") && intake.includes("🎟 Intake stubs"));
    assert(intake.includes("Open art order"), "fixture stub listed");
    assert(intake.includes("Import → Inbox"), "import prefilled to inbox");
    assert(intake.includes("assign-bar") || intake.includes("Assignment") ||
      intake.includes("selected"), "inbox triage present");
    const builder = AG.artDepartmentHtml("builder");
    assert(builder.includes("🖌 Open Builder") && builder.includes("🧩 Prompt Builder"));
    assert(!builder.includes("🎟 Intake stubs"));
    const queue = AG.artDepartmentHtml("queue");
    assert(queue.includes("📋 Queue state") && queue.includes("📋 Build queue"));
    assert(!queue.includes("🖼 Review:"), "review distinct from queue tab");
    const review = AG.artDepartmentHtml("review");
    assert(review.includes("✓ Generation Review"));
    assert(review.includes("ledger not loaded"), "honest unavailable");
    assert.strictEqual(JSON.stringify(cat), before);
    assert.strictEqual(cat.revision, rev);
  });

  await test("stub create AG- id, unknown fields kept, close Built link-back", async () => {
    const rec = await AG.createArtStub("Rooftop Cafe establishing", "dawn, empty");
    assert(rec && /^AG-/.test(rec.id), rec && rec.id);
    assert.strictEqual(AG.artStubById("stub-1").futureStub, "stub");
    await AG.patchArtStub(rec.id,
      { status: "built", builtAssetId: "a-cover", closedAt: "2027-01-01T12:00:00Z" },
      "built");
    const done = AG.artStubById(rec.id);
    assert.strictEqual(done.status, "built");
    assert.strictEqual(done.builtAssetId, "a-cover");
    assert(AG.intakeStubsHtml().includes("🔗 Built asset"));
    assert.strictEqual(AG.overviewCounts(cat).openStubs, 1);
  });

  await test("open builder queues open-canvas item linked to stub", async () => {
    const ui = AG.artDeptState();
    ui.openStubId = "stub-1"; ui.openTitle = "Open art order";
    ui.openPrompt = "A rooftop cafe at dawn, comic illustration";
    ui.openNotes = "establishing";
    documentStub.getElementById("open-builder-title").value = ui.openTitle;
    documentStub.getElementById("open-builder-prompt").value = ui.openPrompt;
    documentStub.getElementById("open-builder-notes").value = ui.openNotes;
    const rec = await AG.saveOpenBuilder();
    assert(rec && rec.mode === "open" && /^AG-/.test(rec.id));
    assert.strictEqual(rec.stubId, "stub-1");
    assert.strictEqual(AG.queueLabel(rec), "🖌 Open canvas — Open art order");
    assert.strictEqual(AG.artStubById("stub-1").queuedQueueItemId, rec.id);
    const round = AG.normalizePlannedGenerations([Object.assign({}, rec, { futureQ: 1 })]);
    assert.strictEqual(round[0].mode, "open");
    assert.strictEqual(round[0].stubId, "stub-1");
    assert.strictEqual(round[0].futureQ, 1, "unknown field preserved");
    documentStub.getElementById("open-builder-prompt").value = "  ";
    assert.strictEqual(await AG.saveOpenBuilder(), null, "empty canvas refused");
  });

  await test("queue honest job states, retry failed, cancel running", () => {
    const item = AG.queueItems()[0];
    ledgerWith([
      { id: "job-run", queueItemId: item.id, state: "running", createdAt: "2027-01-01T12:01:00Z" },
      { id: "job-fail", queueItemId: item.id, state: "failed", createdAt: "2027-01-01T12:00:00Z",
        error: { code: "E1", message: "boom" } },
      { id: "job-q", queueItemId: item.id, state: "queued", createdAt: "2027-01-01T11:59:00Z" },
      { id: "job-ok", queueItemId: item.id, state: "succeeded", createdAt: "2027-01-01T11:58:00Z" }
    ], []);
    const n = AG.artDeptCounts();
    assert.strictEqual(n.runningJobs, 1); assert.strictEqual(n.failedJobs, 1);
    assert.strictEqual(n.queuedJobs, 1); assert.strictEqual(n.doneJobs, 1);
    const h = AG.artDepartmentHtml("queue");
    assert(h.includes("▶ Running: 1") && h.includes("✕ Failed: 1"));
    assert(h.includes("↻ Retry generation"), "retry where backend supports");
    assert(h.includes("⏭ Cancel"), "cancel running/queued");
    assert(h.includes("🎨 Generate locally"), "engine bridge preserved");
  });

  await test("review accept/reject/reroll/compare/accepted route", () => {
    const item = AG.queueItems()[0];
    ledgerWith([], [
      { id: "take-1", jobId: "j1", queueItemId: item.id, state: "pending-review",
        createdAt: "2027-01-01T12:02:00Z", stagedRelativePath: "x/1.png" },
      { id: "take-2", jobId: "j2", queueItemId: item.id, state: "pending-review",
        createdAt: "2027-01-01T12:03:00Z", stagedRelativePath: "x/2.png" },
      { id: "take-3", jobId: "j3", queueItemId: item.id, state: "accepted",
        acceptedAssetId: "a-costume-1", createdAt: "2027-01-01T12:04:00Z" }
    ]);
    state.generation.reviewTab = "all";
    AG.artDeptState().compare = { "take-1": true, "take-2": true };
    const h = AG.artDepartmentHtml("review");
    assert(h.includes("✓ Accept") && h.includes("🗑 Reject"));
    assert(h.includes("🎲 Reroll"), "reroll pending take");
    assert(h.includes("⚖ Compare takes (2)"), "compare side by side");
    assert(h.includes("🔗 Accepted into: 👤 Character: Fixture Hero / Costume"),
      "accepted route shown");
    assert.strictEqual(AG.overviewCounts(cat).review, 2,
      "overview review count = pending takes");
    AG.artDeptState().compare = {};
  });

  await test("old catalogue without artStubs normalizes to real zero", () => {
    const bare = disposableCatalogue(); delete bare.artStubs;
    AG.normalizeCatalogue(bare);
    assert.deepStrictEqual(plain(bare.artStubs), []);
    assert.strictEqual(AG.overviewCounts(bare).openStubs, 0);
  });

  console.log(passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
