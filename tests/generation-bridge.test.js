"use strict";
/* Gallery -> Krea mock-adapter bridge.
   Run: node tests/generation-bridge.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const { createCourierServer, REGISTRY_ENTRY } = require("../courier/server");
const workflow = require("../courier/comfy-workflow");

class FakeFile extends Blob {
  constructor(parts, name) { super(parts); this.name = name; }
}
function notFound(name) { const e = new Error(name); e.name = "NotFoundError"; return e; }
class FileHandle {
  constructor(parent, name, blob) { this.kind = "file"; this.parent = parent; this.name = name; this.blob = blob; }
  async getFile() { return this.blob; }
  async createWritable() {
    let pending = null;
    return { write: async d => { pending = new FakeFile([d], this.name); },
      close: async () => { this.blob = pending; } };
  }
}
class DirHandle {
  constructor(name) { this.kind = "directory"; this.name = name; this.children = new Map(); }
  async getDirectoryHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) {
      if (!opts || !opts.create) throw notFound(name);
      h = new DirHandle(name); this.children.set(name, h);
    }
    return h;
  }
  async getFileHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) {
      if (!opts || !opts.create) throw notFound(name);
      h = new FileHandle(this, name, new FakeFile([], name)); this.children.set(name, h);
    }
    return h;
  }
  async removeEntry(name) { if (!this.children.delete(name)) throw notFound(name); }
  values() {
    const entries = Array.from(this.children.values()); let i = 0;
    return { next: async () => i < entries.length
      ? { done: false, value: entries[i++] } : { done: true } };
  }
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
async function existsPath(root, rel) {
  try { await readPath(root, rel); return true; } catch (e) { return false; }
}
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

function catalogue() {
  return {
    schemaVersion: 1, revision: 2093,
    createdAt: "2026-12-28T00:00:00Z", updatedAt: "2026-12-28T00:00:00Z",
    universes: [{ id: "u1", name: "DC", sortOrder: 0 }],
    categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
      folderName: "Costume", sortOrder: 0, isDefault: true }],
    characters: [{ id: "ch-dick", universeId: "u1", name: "Dick Grayson",
      alias: "", baseDescription: "", priority: "Normal", coverAssetId: null,
      sortOrder: 0 }],
    characterCategories: [],
    recipes: [{ id: "r1", name: "Tensor comic" }],
    assets: [], placements: [], assetCharacters: [],
    ensembles: [], projects: [], ensembleMembers: [], projectMembers: [],
    recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
    trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
    deletedRecords: [], deletedProjects: [], lastUndo: null, wardrobe: [],
    promptPresets: { poses: [], settings: [], interactions: [] },
    plannedGenerations: [{ id: "q1", mode: "single", characterId: "ch-dick",
      categoryId: "cat-costume", recipeId: "r1", prompt: "Dick prompt one",
      pose: "Perched", setting: "Rooftop", status: "planned", sortOrder: 0,
      createdAt: "2026-12-28T01:00:00Z" }],
    buildLists: [] };
}
async function setup(courierUrl) {
  const root = new DirHandle("lib");
  state.cat = catalogue(); AG.normalizeCatalogue(state.cat);
  state.root = root; state.loadedRevision = state.cat.revision;
  state.queue = { selected: {}, filter: "all", buildListId: "all",
    feedback: "", editId: "", matchListId: "" };
  state.generation = { ledger: null, loadedRevision: null, feedback: "",
    health: "", busy: {}, thumbUrls: {}, config: null,
    fetchImpl: globalThis.fetch };
  AG.saveGenerationConfig({ courierUrl, token: "test-token" });
  await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
  await AG.loadGenerationLedger();
  return root;
}
function envelope(jobId, prompt, aspectRatio) {
  return { contractVersion: "0.1", jobId, capability: "image.generate",
    source: { product: "gallery", recordType: "build-queue-item", recordId: "q1" },
    selection: { registryEntryId: REGISTRY_ENTRY.id, selectionSource: "task-default" },
    package: { intent: { prompt: prompt || "A test prompt", mode: "single" },
      render: { aspectRatio: aspectRatio || "1:1 (Square)", megapixels: 1,
        width: aspectRatio === "3:4 (Portrait Standard)" ? 888 : 1024,
        height: aspectRatio === "3:4 (Portrait Standard)" ? 1184 : 1024,
        seed: 42, takeCount: 1 },
      engineOptions: { comfyui: { workflowId: "gallery-krea-v1", workflowVersion: "1",
        promptEnhance: false, loraEnabled: false, loraTrigger: "" } } },
    privacy: { classification: "local-only", containsSideB: true } };
}

(async () => {
  const server = createCourierServer({ token: "test-token", mockDelayMs: 5,
    serveGallery: true });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const auth = { Authorization: "Bearer test-token", "Content-Type": "application/json" };
  try {
    await test("workflow template validates and instantiates with LoRA off", () => {
      const template = workflow.loadWorkflowTemplate();
      assert.deepStrictEqual(workflow.validateWorkflowTemplate(template), []);
      assert.strictEqual(template["30:19"].inputs.value, "", "template prompt sanitized");
      const built = workflow.instantiateWorkflow(template, envelope("x").package);
      assert.strictEqual(built["30:19"].inputs.value, "A test prompt");
      assert.strictEqual(built["30:23"].inputs.value, false);
      assert.strictEqual(built["30:27"].inputs.string_b, "");
      assert.strictEqual(built["30:3"].inputs.seed, 42);
    });
    await test("courier requires token and reports mock health", async () => {
      const gallery = await fetch(base + "/");
      assert.strictEqual(gallery.status, 200);
      assert.ok((await gallery.text()).includes("AnansiGallery"));
      assert.strictEqual((await fetch(base + "/v1/health")).status, 401);
      const res = await fetch(base + "/v1/health", { headers: auth });
      const body = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(body.registryEntry.id, REGISTRY_ENTRY.id);
      assert.strictEqual(body.workflow.valid, true);
    });
    await test("courier submit is idempotent and content is fetchable", async () => {
      const first = await fetch(base + "/v1/jobs", { method: "POST", headers: auth,
        body: JSON.stringify(envelope("job-dup")) });
      const second = await fetch(base + "/v1/jobs", { method: "POST", headers: auth,
        body: JSON.stringify(envelope("job-dup")) });
      assert.strictEqual((await first.json()).jobId, "job-dup");
      assert.strictEqual((await second.json()).jobId, "job-dup");
      assert.strictEqual(server.anansiJobs.size, 1);
      await new Promise(r => setTimeout(r, 15));
      const status = await (await fetch(base + "/v1/jobs/job-dup", { headers: auth })).json();
      assert.strictEqual(status.state, "succeeded");
      assert.strictEqual(status.takes.length, 1);
      const content = await fetch(base + "/v1/jobs/job-dup/takes/take-job-dup/content",
        { headers: auth });
      assert.strictEqual(content.status, 200);
      assert.strictEqual(content.headers.get("content-type"), "image/png");
    });
    await test("courier simulated failure and cancel are normalized", async () => {
      await fetch(base + "/v1/jobs", { method: "POST", headers: auth,
        body: JSON.stringify(envelope("job-fail", "__MOCK_FAIL__")) });
      await new Promise(r => setTimeout(r, 15));
      const failed = await (await fetch(base + "/v1/jobs/job-fail", { headers: auth })).json();
      assert.strictEqual(failed.state, "failed");
      assert.strictEqual(failed.error.code, "engine-error");
      await fetch(base + "/v1/jobs", { method: "POST", headers: auth,
        body: JSON.stringify(envelope("job-cancel")) });
      const cancelled = await (await fetch(base + "/v1/jobs/job-cancel/cancel",
        { method: "POST", headers: auth, body: "{}" })).json();
      assert.strictEqual(cancelled.state, "cancelled");
    });
    await test("selection precedence and prompt-enhance defaults", async () => {
      await setup(base);
      assert.strictEqual(AG.resolveGenerationSelection({
        jobSelection: "job", projectPin: "pin", taskDefault: "task",
        suiteDefault: "suite" }).selectionSource, "job");
      assert.strictEqual(AG.resolveGenerationSelection({
        projectPin: "pin", taskDefault: "task" }).selectionSource, "project-pin");
      const single = AG.buildGenerationPackage(AG.queueItemById("q1"));
      assert.strictEqual(single.engineOptions.comfyui.promptEnhance, false);
      assert.strictEqual(single.engineOptions.comfyui.loraEnabled, false);
      const ensemble = AG.buildGenerationPackage(
        Object.assign({}, AG.queueItemById("q1"), { mode: "ensemble" }));
      assert.strictEqual(ensemble.engineOptions.comfyui.promptEnhance, true);
    });
    await test("offline courier records durable failure and manual path remains", async () => {
      const root = await setup("http://127.0.0.1:9");
      const take = await AG.generateQueueItemLocally("q1");
      assert.strictEqual(take, null);
      const jobs = AG.generationJobsForQueueItem("q1");
      assert.strictEqual(jobs.length, 1);
      assert.strictEqual(jobs[0].state, "failed");
      assert.strictEqual(jobs[0].error.code, "endpoint-unreachable");
      const ledger = JSON.parse(await readPath(root, ".anansigallery/generation-ledger.json"));
      assert.strictEqual(ledger.generationJobs[0].state, "failed");
      assert(AG.queueHtml().includes("📋 Copy prompt"), "manual copy still present");
      assert(AG.queueHtml().includes("🎨 Generate locally"));
    });
    await test("mock generation stages take outside canonical assets", async () => {
      const root = await setup(base);
      const take = await AG.generateQueueItemLocally("q1", { seed: 123 });
      assert(take && take.state === "pending-review");
      assert(take.stagedRelativePath.startsWith("_Generation/Staging/"));
      assert.strictEqual(state.cat.assets.length, 0, "not canonical before accept");
      assert(await existsPath(root, take.stagedRelativePath));
      assert.strictEqual(AG.generationJobsForQueueItem("q1")[0].state, "succeeded");
      const duplicate = await AG.submitGenerationJob(take.jobId);
      assert.strictEqual(duplicate.id, take.id, "duplicate submit returns existing take");
      assert(AG.queueHtml().includes("🧪 Mock adapter"));
      assert(AG.queueHtml().includes("Inspect provenance"));
    });
    await test("stale detection, reject/restore, and trash purge", async () => {
      const root = await setup(base);
      const take = await AG.generateQueueItemLocally("q1");
      await AG.editQueueItem("q1", { prompt: "Dick prompt edited", pose: "Diving",
        setting: "Alley", notes: "" });
      assert.strictEqual(AG.generationTakeIsStale(AG.generationTakeById(take.id)), true);
      assert(AG.queueHtml().includes("⚠ Stale source"));
      await AG.rejectGenerationTake(take.id);
      let current = AG.generationTakeById(take.id);
      assert.strictEqual(current.state, "rejected");
      assert(current.trashRelativePath.startsWith("_Generation/Trash/"));
      assert(current.trashExpiresAt);
      assert(await existsPath(root, current.trashRelativePath));
      await AG.restoreGenerationTake(take.id);
      current = AG.generationTakeById(take.id);
      assert.strictEqual(current.state, "pending-review");
      await AG.rejectGenerationTake(take.id);
      assert.strictEqual(await AG.purgeGenerationTrash({ expiredOnly: false, typed: "no" }), 0);
      assert.strictEqual(await AG.purgeGenerationTrash({ expiredOnly: false, typed: "DELETE" }), 1);
      current = AG.generationTakeById(take.id);
      assert.strictEqual(current.trashRelativePath, "");
      assert(current.purgedAt && current.provenance, "provenance remains after purge");
    });
    await test("accept reuses safe import + queue match and records provenance", async () => {
      const root = await setup(base);
      const take = await AG.generateQueueItemLocally("q1", { seed: 999 });
      const asset = await AG.acceptGenerationTake(take.id);
      assert(asset && asset.id);
      assert.strictEqual(state.cat.assets.length, 1);
      assert.strictEqual(asset.prompt, "Dick prompt one");
      assert.strictEqual(asset.promptParts.pose, "Perched");
      assert.strictEqual(asset.generationProvenance.mock, true);
      assert.strictEqual(asset.generationProvenance.seed, 999);
      assert.strictEqual(asset.generationProvenance.registryEntryId, REGISTRY_ENTRY.id);
      assert(state.cat.assetCharacters.some(x =>
        x.assetId === asset.id && x.characterId === "ch-dick"));
      assert.strictEqual(AG.queueItemById("q1").status, "done");
      assert.strictEqual(AG.queueItemById("q1").matchedAssetId, asset.id);
      assert.strictEqual(AG.generationTakeById(take.id).state, "accepted");
      const saved = JSON.parse(await readPath(root, ".anansigallery/catalogue.json"));
      assert.strictEqual(saved.assets[0].generationProvenance.mock, true,
        "provenance survives catalogue save/normalization");
      AG.normalizeCatalogue(state.cat);
      assert.strictEqual(state.cat.assets[0].generationProvenance.seed, 999);
    });
    await test("aspect ratio default, per-item override, package, and mock provenance", async () => {
      await setup(base);
      AG.saveGenerationConfig({ defaultAspectRatio: "3:4 (Portrait Standard)" });
      assert.strictEqual(AG.generationConfig().defaultAspectRatio,
        "3:4 (Portrait Standard)");
      let pkg = AG.buildGenerationPackage(AG.queueItemById("q1"));
      assert.deepStrictEqual(
        [pkg.render.aspectRatio, pkg.render.width, pkg.render.height],
        ["3:4 (Portrait Standard)", 888, 1184]);
      await AG.setQueueItemAspectRatio("q1", "16:9 (Widescreen)");
      assert.strictEqual(AG.queueItemById("q1").aspectRatio, "16:9 (Widescreen)");
      pkg = AG.buildGenerationPackage(AG.queueItemById("q1"));
      assert.deepStrictEqual(
        [pkg.render.aspectRatio, pkg.render.width, pkg.render.height],
        ["16:9 (Widescreen)", 1368, 768]);
      assert.strictEqual(AG.normalizePlannedGenerations([
        { id: "bad", prompt: "x", aspectRatio: "4:5 (Nope)" }])[0].aspectRatio,
        undefined);
      assert(AG.generationBridgePanelHtml().includes("generation-default-aspect-ratio"));
      assert(AG.queueHtml().includes('data-generation-aspect="q1"'));
      state.queue.editId = "q1"; state.queue.editDraft = null;
      assert(AG.queueHtml().includes("queue-edit-aspect-ratio"));
      state.queue.editId = ""; state.queue.editDraft = null;
      await AG.setQueueItemAspectRatio("q1", "3:4 (Portrait Standard)");
      const take = await AG.generateQueueItemLocally("q1", { seed: 314 });
      assert.strictEqual(take.width, 1, "mock fixture dimensions remain honest");
      assert.strictEqual(take.provenance.aspectRatio, "3:4 (Portrait Standard)");
      assert.strictEqual(take.provenance.requestedWidth, 888);
      assert.strictEqual(take.provenance.requestedHeight, 1184);
      assert(AG.queueHtml().includes("object-fit:contain"));
      const invalid = envelope("job-bad-aspect", "x", "4:5 (Nope)");
      invalid.package.render.width = 1024; invalid.package.render.height = 1024;
      const rejected = await fetch(base + "/v1/jobs", { method: "POST", headers: auth,
        body: JSON.stringify(invalid) });
      assert.strictEqual(rejected.status, 400);
      assert((await rejected.json()).error.message.includes("unsupported render.aspectRatio"));
    });
    await test("bridge setup instructions are findable with rebuild checklist", async () => {
      await setup(base);
      const panel = AG.generationBridgePanelHtml();
      const html = AG.generationBridgeSetupHtml();
      assert(panel.includes("🧭 Bridge setup / rebuild instructions"), panel);
      for (const text of [
        "Build queue → Local generation bridge",
        "Node.js", "ComfyUI", "127.0.0.1:8188", "Do not port-forward",
        "git clone https://github.com/annabellecaprine/AnansiGallery.git",
        "git pull --ff-only", "nested folder", "courier\\server.js",
        "node courier/server.js --serve-gallery --adapter comfy",
        'ANANSI_COURIER_HOST = &quot;0.0.0.0&quot;',
        'ANANSI_COURIER_TOKEN = &quot;choose-a-real-token&quot;',
        "Never use <code>mock-local</code> on the LAN",
        "ipconfig", "Windows Firewall", "Private",
        "http://&lt;Titan-IP&gt;:8765", "Save bridge config",
        "Check courier health", "3:4 Portrait", "Generate locally",
        "Accept or Reject", "Manual fallback", "Unauthorized",
        "Cannot find module", "Courier offline/unreachable",
        "ComfyUI offline or missing model", "Head cropped", "Stale take",
        "GitHub Pages", "data-action=\"generation-setup-copy\""
      ]) assert(html.includes(text), "missing setup text: " + text);
      assert(AG.GENERATION_SETUP_SNIPPETS.lan.includes("ANANSI_COURIER_HOST"));
      const fs = require("fs"), path = require("path");
      for (const rel of ["README.md", "courier/README.md"]) {
        const doc = fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
        assert(doc.includes("## Bridge setup / rebuild checklist"), rel);
        assert(doc.includes("🧭 Bridge setup / rebuild instructions"), rel);
        assert(doc.includes("Never use `mock-local` on the LAN"), rel);
        assert(doc.includes("ANANSI_COURIER_HOST"), rel);
      }
    });
    console.log("\n" + passed + " tests passed");
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
})().catch(e => { console.error(e); process.exit(1); });
