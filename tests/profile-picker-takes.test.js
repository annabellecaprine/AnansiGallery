"use strict";
/* Engine Profiles slice 3 canaries: Gallery picker (Prompt/Open/Queue),
   queue item profile stamp, courier profile-graph job contract,
   take provenance stamp, old Krea default lane unchanged.
   Run: node tests/profile-picker-takes.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const { disposableCatalogue } = require("./fixtures/disposable-catalogue");
const { createCourierServer, validateJob } = require("../courier/server");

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
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }

const GRAPH = {
  "6": { class_type: "CLIPTextEncode", inputs: { text: "old prompt" } },
  "3": { class_type: "KSampler", inputs: { seed: 1, positive: ["6", 0] } },
  "5": { class_type: "EmptyLatentImage", inputs: { width: 512, height: 512 } },
  "9": { class_type: "SaveImage", inputs: { images: ["3", 0] } }
};
const SLOTS = [
  { key: "prompt", label: "Positive prompt", nodeId: "6", input: "text", classType: "CLIPTextEncode", auto: true },
  { key: "seed", label: "Seed", nodeId: "3", input: "seed", classType: "KSampler", auto: true },
  { key: "width", label: "Width", nodeId: "5", input: "width", classType: "EmptyLatentImage", auto: true },
  { key: "height", label: "Height", nodeId: "5", input: "height", classType: "EmptyLatentImage", auto: true },
  { key: "output", label: "Output", nodeId: "9", input: null, classType: "SaveImage", auto: true }
];
const CONFIRMED = { id: "ACS-PROFILE-APPLE", name: "NSFW", capability: "image",
  version: 1, graph: GRAPH, slots: SLOTS, manifest: [],
  confirmedOn: { "machine-test": "2027-01-01T21:38:00Z" } };
const ASSUMED = { id: "ACS-PROFILE-FLUX", name: "Frank Flux", capability: "image",
  version: 2, graph: GRAPH, slots: SLOTS, manifest: [], confirmedOn: {} };
const MUSIC = { id: "ACS-PROFILE-SONG", name: "ACE", capability: "music",
  version: 1, graph: GRAPH, slots: SLOTS, manifest: [], confirmedOn: {} };

(async () => {
  const cat = disposableCatalogue();
  const root = new DirHandle("lib");
  state.cat = cat; AG.normalizeCatalogue(state.cat);
  state.root = root; state.loadedRevision = state.cat.revision;
  await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
  store.set("anansi-machine-id", "machine-test");
  store.set("anansi-engine-profiles", JSON.stringify([CONFIRMED, ASSUMED, MUSIC]));

  await test("picker: emoji tags, confirmed plain, assumed warning, music excluded", () => {
    const profiles = AG.engineProfiles();
    assert.strictEqual(profiles.length, 2, "image-capable only");
    assert.strictEqual(AG.engineProfileStatus(CONFIRMED), "confirmed");
    assert.strictEqual(AG.engineProfileStatus(ASSUMED), "assumed");
    const h = AG.engineProfilePickerHtml(ASSUMED.id, 'id="x"');
    assert(h.includes("🖼 NSFW v1 · ✓ Confirmed working"), h);
    assert(h.includes("🖼 Frank Flux v2 · ⚠ Assumed working"), h);
    assert(h.includes("Assumed working</strong> on this machine"), "warning labeled");
    assert(h.includes("Krea 2 Turbo — Local ComfyUI (default lane)"));
    assert(!h.includes("ACE"), "music profile not offered in Gallery");
    const missing = AG.engineProfilePickerHtml("ACS-PROFILE-GONE", 'id="y"');
    assert(missing.includes("Missing profile"), "missing named, not substituted");
  });

  await test("picker present in Prompt Builder, Open Builder, Queue card", async () => {
    assert(AG.openBuilderHtml().includes('id="open-builder-engine-profile"'));
    assert(AG.promptBuilderHtml().includes('id="builder-engine-profile"'));
    const ui = AG.artDeptState();
    ui.openTitle = "Wombat"; ui.openPrompt = "A wombat"; ui.openNotes = "";
    ui.openEngineProfileId = CONFIRMED.id;
    documentStub.getElementById("open-builder-title").value = "Wombat";
    documentStub.getElementById("open-builder-prompt").value = "A wombat";
    documentStub.getElementById("open-builder-notes").value = "";
    documentStub.getElementById("open-builder-engine-profile").value = CONFIRMED.id;
    const rec = await AG.saveOpenBuilder();
    assert.strictEqual(rec.engineProfileId, CONFIRMED.id);
    assert.strictEqual(rec.engineProfileName, "NSFW");
    assert.strictEqual(rec.engineProfileVersion, 1);
    const round = AG.normalizePlannedGenerations([rec])[0];
    assert.strictEqual(round.engineProfileId, CONFIRMED.id, "stamp survives normalize");
    const card = AG.generationForQueueItemHtml(AG.queueItemById(rec.id));
    assert(card.includes('data-engine-profile="' + rec.id + '"'), "queue picker");
    assert(card.includes("✓ Confirmed working"), "queue badge");
    // switch queue item to assumed, then back to default lane
    await AG.setQueueItemEngineProfile(rec.id, ASSUMED.id);
    assert.strictEqual(AG.queueItemById(rec.id).engineProfileVersion, 2);
    assert(AG.generationForQueueItemHtml(AG.queueItemById(rec.id))
      .includes("⚠ Assumed working"));
    await AG.setQueueItemEngineProfile(rec.id, "");
    assert(!AG.queueItemById(rec.id).engineProfileId, "default lane clears stamp");
    await AG.setQueueItemEngineProfile(rec.id, CONFIRMED.id);
  });

  await test("profile job package: graph slots filled, provenance stamp", async () => {
    const item = AG.queueItems().filter(r => r.engineProfileId === CONFIRMED.id)[0];
    state.generation.ledger = AG.normalizeGenerationLedger(
      { generationJobs: [], generationTakes: [], generationBatches: [] });
    const job = await AG.createGenerationJob(item.id, { seed: 42 });
    assert.strictEqual(job.engineProfileId, CONFIRMED.id);
    assert.strictEqual(job.registryEntryId, CONFIRMED.id);
    assert.strictEqual(job.selectionSource, "engine-profile");
    const prof = job.package.engineOptions.comfyui.profile;
    assert(prof && prof.id === CONFIRMED.id && prof.version === 1);
    assert.strictEqual(prof.graph["6"].inputs.text, "A wombat", "prompt slot");
    assert.strictEqual(prof.graph["3"].inputs.seed, 42, "seed slot");
    assert.strictEqual(prof.graph["5"].inputs.width, 1024, "size slot");
    assert.strictEqual(prof.outputNodeId, "9");
    assert.strictEqual(GRAPH["6"].inputs.text, "old prompt", "source graph untouched");
    const prov = AG.normalizeGenerationProvenance({
      engineProfileId: CONFIRMED.id, engineProfileName: "NSFW",
      engineProfileVersion: 1, engineProfileCapability: "image",
      provider: "local", engine: "comfyui", durationMs: 18000 });
    assert.strictEqual(prov.engineProfileName, "NSFW");
    const summary = AG.generationProvenanceSummary(prov,
      { state: "pending-review" });
    assert(summary.includes("🖼 NSFW v1"), summary);
    assert(!summary.includes("Krea"), summary);
  });

  await test("default Krea lane unchanged; missing profile refuses", async () => {
    const ui = AG.artDeptState();
    ui.openTitle = "Plain"; ui.openPrompt = "A plain wombat"; ui.openNotes = "";
    ui.openEngineProfileId = "";
    documentStub.getElementById("open-builder-title").value = "Plain";
    documentStub.getElementById("open-builder-prompt").value = "A plain wombat";
    documentStub.getElementById("open-builder-notes").value = "";
    documentStub.getElementById("open-builder-engine-profile").value = "";
    const rec = await AG.saveOpenBuilder();
    assert(!rec.engineProfileId);
    const job = await AG.createGenerationJob(rec.id, { seed: 7 });
    assert.strictEqual(job.registryEntryId,
      "krea2-turbo-local-comfyui-gallery-krea-v1");
    assert.strictEqual(job.package.engineOptions.comfyui.workflowId, "gallery-krea-v1");
    assert(!job.package.engineOptions.comfyui.profile, "no profile in default lane");
    await AG.setQueueItemEngineProfile(rec.id, CONFIRMED.id);
    store.set("anansi-engine-profiles", JSON.stringify([ASSUMED]));
    await assert.rejects(() => AG.createGenerationJob(rec.id, {}),
      /no longer in the registry; no substitution/);
    store.set("anansi-engine-profiles", JSON.stringify([CONFIRMED, ASSUMED, MUSIC]));
  });

  await test("courier contract: profile job validates, mock refuses honestly", async () => {
    const item = AG.queueItems().filter(r => r.engineProfileId === CONFIRMED.id)[0];
    const job = await AG.createGenerationJob(item.id, { seed: 9 });
    const envelope = { contractVersion: "0.1", jobId: job.id,
      capability: "image.generate",
      source: { product: "gallery", recordType: "build-queue-item",
        recordId: item.id, recordHash: "sha256:x" },
      selection: { registryEntryId: job.registryEntryId,
        selectionSource: job.selectionSource },
      package: job.package,
      privacy: { classification: "local-only", containsSideB: true },
      requestedAt: job.createdAt };
    assert.deepStrictEqual(validateJob(envelope), []);
    const bad = JSON.parse(JSON.stringify(envelope));
    bad.selection.registryEntryId = "ACS-PROFILE-OTHER";
    assert(validateJob(bad).some(e => /must name the profile/.test(e)));
    const server = createCourierServer({ adapter: "mock", token: "t" });
    await new Promise(r => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    try {
      const res = await fetch("http://127.0.0.1:" + port + "/v1/jobs", {
        method: "POST",
        headers: { Authorization: "Bearer t", "Content-Type": "application/json" },
        body: JSON.stringify(envelope) });
      const body = await res.json();
      assert.strictEqual(res.status, 503);
      assert.strictEqual(body.error.code, "profile-jobs-require-comfy");
      const unauth = await fetch("http://127.0.0.1:" + port + "/v1/jobs", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(envelope) });
      assert.strictEqual(unauth.status, 401, "owner token only");
    } finally { server.close(); }
  });

  await test("courier comfy: profile job succeeds into take shape + provenance", async () => {
    const http = require("http");
    const { MOCK_PNG } = require("../courier/server");
    const comfy = http.createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      const json = (status, body) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(body)); };
      if (req.method === "POST" && url.pathname === "/prompt") {
        let text = ""; req.on("data", c => { text += c; });
        req.on("end", () => {
          const body = JSON.parse(text);
          assert.strictEqual(body.prompt["6"].inputs.text, "A wombat");
          json(200, { prompt_id: "prompt-job", number: 1 }); });
        return; }
      if (url.pathname === "/history/prompt-job") {
        json(200, { "prompt-job": { outputs: { "9": { images: [
          { filename: "wombat.png", subfolder: "", type: "output" }] } },
          status: { completed: true, status_str: "success", messages: [] } } });
        return; }
      if (url.pathname === "/view") {
        res.writeHead(200, { "Content-Type": "image/png" }); res.end(MOCK_PNG); return; }
      if (url.pathname === "/queue") { json(200, { queue_running: [], queue_pending: [] }); return; }
      json(404, {});
    });
    await new Promise(r => comfy.listen(0, "127.0.0.1", r));
    const courier = createCourierServer({ token: "t", adapter: "comfy",
      comfyUrl: "http://127.0.0.1:" + comfy.address().port });
    await new Promise(r => courier.listen(0, "127.0.0.1", r));
    const base = "http://127.0.0.1:" + courier.address().port;
    const auth = { Authorization: "Bearer t", "Content-Type": "application/json" };
    try {
      const item = AG.queueItems().filter(r => r.engineProfileId === CONFIRMED.id)[0];
      const job = await AG.createGenerationJob(item.id, { seed: 11 });
      const envelope = { contractVersion: "0.1", jobId: job.id,
        capability: "image.generate",
        source: { product: "gallery", recordType: "build-queue-item",
          recordId: item.id, recordHash: "sha256:x" },
        selection: { registryEntryId: job.registryEntryId,
          selectionSource: job.selectionSource },
        package: job.package,
        privacy: { classification: "local-only", containsSideB: true },
        requestedAt: job.createdAt };
      let res = await fetch(base + "/v1/jobs",
        { method: "POST", headers: auth, body: JSON.stringify(envelope) });
      let body = await res.json();
      assert.strictEqual(res.status, 202, JSON.stringify(body));
      for (let i = 0; i < 20 && body.state !== "succeeded"; i++) {
        await new Promise(r => setTimeout(r, 50));
        res = await fetch(base + "/v1/jobs/" + job.id, { headers: auth });
        body = await res.json();
      }
      assert.strictEqual(body.state, "succeeded", JSON.stringify(body));
      assert.strictEqual(body.takes.length, 1);
      assert.strictEqual(body.takes[0].mimeType, "image/png");
      assert(body.takes[0].contentHash, "take hash for staging verify");
      assert.strictEqual(body.provenance.engineProfileId, CONFIRMED.id);
      assert.strictEqual(body.provenance.engineProfileName, "NSFW");
      assert.strictEqual(body.provenance.engineProfileVersion, 1);
      const content = await fetch(base + "/v1/jobs/" + job.id +
        "/takes/" + body.takes[0].takeId + "/content", { headers: auth });
      assert.strictEqual(content.status, 200);
      assert.strictEqual(content.headers.get("content-type"), "image/png");
    } finally { courier.close(); comfy.close(); }
  });

  console.log(passed + " tests passed");
})().catch(err => { console.error(err); process.exit(1); });
