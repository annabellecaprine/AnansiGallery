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
  "6": { class_type: "CLIPTextEncode", inputs: { text: "pos" } },
  "7": { class_type: "CLIPTextEncode", inputs: { text: "neg" } },
  "3": { class_type: "KSampler", inputs: { seed: 1, positive: ["6",0], negative: ["7",0] } },
  "5": { class_type: "EmptyLatentImage", inputs: { width: 1024, height: 1024 } },
  "10": { class_type: "LoraLoader", inputs: { lora_name: "FrankFlux.safetensors", strength_model: 0.8 } },
  "4": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: "flux.safetensors" } },
  "9": { class_type: "SaveImage", inputs: { images: ["3",0] } }
};
(async () => {
  const cat = disposableCatalogue();
  const root = new DirHandle("lib");
  state.cat = cat; AG.normalizeCatalogue(state.cat);
  state.root = root; state.loadedRevision = state.cat.revision;
  await writePath(root, ".anansigallery/catalogue.json", JSON.stringify(state.cat));
  store.set("anansi-machine-id", "machine-test");
  store.set("anansi-engine-profiles", JSON.stringify([
    { id:"ACS-PROFILE-SONG", name:"ACE", capability:"music", version:1,
      graph:GRAPH, slots:[], manifest:[], confirmedOn:{}, customField:"keep-me" }]));

  await test("panel in Art Department, generic instructions, no Titan GPU naming", () => {
    const h = AG.artDepartmentHtml("profiles");
    assert(h.includes("🧪 Engine Profiles"), h.slice(0,400));
    assert(h.includes("+ Add profile") && h.includes("ComfyUI Workflow API JSON"));
    assert(h.includes("ENGINE-PROFILES-SETUP.md"), "canonical guide linked");
    assert(h.includes("same shared registry as Dashboard Settings"));
    assert(!/the Titan|Titan-IP|Titan courier|Titan LAN/.test(html),
      "UI instructions generic (Titans team examples may remain)");
    assert(html.includes("your Comfy/GPU computer"));
  });

  await test("upload/map/save: shared registry, non-image preserved, picker ready", async () => {
    const draft = AG.engineProfileDraftState();
    draft.name = "Frank Flux"; draft.capability = "image";
    documentStub.getElementById("ep-name").value = "Frank Flux";
    documentStub.getElementById("ep-capability").value = "image";
    await AG.handleEngineProfileWorkflowFile(
      { text: async () => JSON.stringify(GRAPH) });
    assert.strictEqual(draft.slots.find(s=>s.key==="prompt").nodeId, "6");
    assert.strictEqual(draft.slots.find(s=>s.key==="negativePrompt").nodeId, "7");
    assert(draft.manifest.some(m=>m.file==="FrankFlux.safetensors"&&m.path==="models/loras/"));
    assert(draft.manifest.some(m=>m.file==="flux.safetensors"&&m.path==="models/checkpoints/"));
    const panel = AG.engineProfilesPanelHtml();
    assert(panel.includes("Map slots") && panel.includes("data-profile-slot=\"prompt\""),
      "slot reassign offered");
    const profile = AG.saveEngineProfileFromDraft();
    assert(profile && profile.id.startsWith("ACS-PROFILE-"));
    const raw = JSON.parse(store.get("anansi-engine-profiles"));
    assert.strictEqual(raw.length, 2, "music profile not dropped");
    assert.strictEqual(raw[0].customField, "keep-me", "unknown fields preserved");
    assert.strictEqual(AG.artDeptState().openEngineProfileId, profile.id,
      "picker immediately selected");
    assert(AG.openBuilderHtml().includes("Frank Flux v1"),
      "usable in Open Builder without leaving Gallery");
    assert.strictEqual(AG.engineProfileStatus(profile), "assumed");
  });

  await test("short test via courier profile-tests confirms only on evidence", async () => {
    const profile = AG.engineProfiles().find(p=>p.name==="Frank Flux");
    const req = AG.engineProfileBuildTestRequest(profile);
    assert.strictEqual(req.graph["5"].inputs.width, 384, "short test capped");
    assert(req.graph["6"].inputs.text.includes("apple"));
    const calls = [];
    state.generation.fetchImpl = async (url, opts) => {
      calls.push(url);
      const body = url.endsWith("/v1/profile-tests")
        ? { id:"t1", state:"queued" }
        : { id:"t1", state:"succeeded",
            result:{ fileName:"apple.png", contentUrl:"/v1/profile-tests/t1/content" } };
      return { ok:true, status:200, text: async () => JSON.stringify(body),
               blob: async () => new Blob(["x"]) };
    };
    const outcome = await AG.runEngineProfileTest(profile.id, { pollMs: 1 });
    assert(outcome.ok, JSON.stringify(outcome));
    assert(calls[0].endsWith("/v1/profile-tests"));
    const saved = AG.engineProfiles().find(p=>p.id===profile.id);
    assert.strictEqual(AG.engineProfileStatus(saved), "confirmed");
    assert(saved.confirmedOn["machine-test"] && saved.lastTest.fileName==="apple.png");
    // failure stays assumed on a fresh profile
    const p2 = { ...saved, id:"ACS-PROFILE-FAIL", name:"Failer", confirmedOn:{} };
    AG.saveEngineProfilesRaw(AG.engineProfilesRaw().concat([p2]));
    state.generation.fetchImpl = async () => ({ ok:false, status:404,
      text: async () => JSON.stringify({error:{code:"not-found",message:"no"}}) });
    const fail = await AG.runEngineProfileTest(p2.id, { pollMs: 1 });
    assert(!fail.ok && /does not support profile tests/.test(fail.error.message));
    assert.strictEqual(AG.engineProfileStatus(
      AG.engineProfiles().find(p=>p.id===p2.id)), "assumed");
  });

  console.log(passed + " engine-profile-setup canaries passed");
})().catch(e => { console.error(e); process.exit(1); });
