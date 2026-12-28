"use strict";
/* Prompt Builder slice 6 (Bradley Dec 27, 2026): LLM polish.
   Mock fetch only — no live calls. Run: node tests/prompt-builder-slice6.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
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

function catalogue() {
  return {
    schemaVersion: 1, revision: 2093,
    createdAt: "2026-12-27T00:00:00Z", updatedAt: "2026-12-27T00:00:00Z",
    universes: [{ id: "u1", name: "DC", sortOrder: 0 }],
    categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
      folderName: "Costume", sortOrder: 0, isDefault: true }],
    characters: [{ id: "ch-dick", universeId: "u1", name: "Dick Grayson",
      alias: "Nightwing", baseDescription: "", priority: "Normal",
      coverAssetId: null, sortOrder: 0,
      promptProfile: { appearance: "SECRET-APPEARANCE lean acrobatic man",
        signature: "SECRET-SIGNATURE blue bird emblem", palette: "blue/black",
        outfits: [{ id: "o1", name: "Nightwing classic", categoryId: "cat-costume",
          description: "SECRET-OUTFIT black bodysuit", grooming: "", tags: [],
          source: "manual", default: true }] } }],
    characterCategories: [],
    recipes: [{ id: "r1", name: "Tensor comic",
      promptTemplate: { opening: "American superhero comic illustration",
        composition: "Bold ink lines", avoid: "blurry faces" } }],
    assets: [{ id: "a1", title: "Dick", prompt: "CANONICAL PROMPT",
      localRelativePath: "DC/Dick Grayson/Costume/dick.png",
      hostedUrl: "https://example.invalid/dick.png" }],
    placements: [], assetCharacters: [], ensembles: [], projects: [],
    ensembleMembers: [], projectMembers: [], recentCharacterIds: [],
    recentEnsembleIds: [], recentProjectIds: [], trashedAssets: [],
    nearDupIgnore: [], dupNameIgnore: [], deletedRecords: [],
    deletedProjects: [], lastUndo: null, wardrobe: [],
    promptPresets: { poses: [], settings: [], interactions: [] } };
}
function reset() {
  state.cat = catalogue(); AG.normalizeCatalogue(state.cat);
  state.builder = { mode: "single", characterId: "ch-dick", search: "",
    recipeId: "r1", outfitKey: "", categoryId: "", pose: "Perched on a gargoyle",
    setting: "Rainy rooftop", posePresetId: "", settingPresetId: "",
    posePresetName: "", settingPresetName: "", feedback: "", composition: "",
    compositionPresetId: "", compositionPresetName: "", interaction: "",
    interactionPresetId: "", interactionPresetName: "", presetUniverseId: "",
    ensembleId: "", ensembleMembers: [], addCharacterId: "", propProjectId: "",
    propSubject: "", propDetails: "", propText: "", propSetting: "",
    polishBrief: "tense dawn standoff", polishStatus: "",
    polishProposal: null, polishBusy: false };
  state.view = "builder"; state.llmConfig = null;
  store.clear(); elements.clear();
  /* Mirror builder fields into the DOM stub: syncBuilderFromDom reads
     real field values in the browser, empty stubs here otherwise. */
  documentStub.getElementById("builder-character").value = "ch-dick";
  documentStub.getElementById("builder-recipe").value = "r1";
  documentStub.getElementById("builder-pose").value = state.builder.pose;
  documentStub.getElementById("builder-setting").value = state.builder.setting;
  documentStub.getElementById("builder-polish-brief").value = state.builder.polishBrief;
}
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
function okFetch(text, capture) {
  return async (url, req) => { if (capture) { capture.url = url; capture.req = req; }
    return { ok: true, status: 200, statusText: "OK",
      json: async () => ({ choices: [{ message: { content: text } }] }) }; };
}
const CHUTES = { provider: "chutes", model: "test-model", apiKey: "sk-test-123" };

(async () => {
  await test("config localStorage-only, key masked, endpoints normalized", () => {
    reset();
    const r = AG.saveLlmConfig(CHUTES);
    assert(r.stored);
    assert(store.get("anansigallery.llmPolish.v1").includes("sk-test-123"));
    assert(!JSON.stringify(state.cat).includes("sk-test-123"),
      "key never in catalogue/backups");
    const html = AG.builderPolishHtml();
    assert(html.includes("🔑 key saved (masked)"), html.slice(0, 400));
    assert(!html.includes("sk-test-123"), "key never rendered");
    assert(html.includes('type="password"'));
    assert.strictEqual(AG.llmEndpoint(CHUTES),
      "https://llm.chutes.ai/v1/chat/completions");
    assert.strictEqual(AG.llmEndpoint({ provider: "ollama", model: "qwen3" }),
      "http://localhost:11434/v1/chat/completions");
    assert.strictEqual(AG.llmEndpoint({ provider: "ollama", model: "q",
      baseUrl: "http://localhost:11434/v1/chat/completions/" }),
      "http://localhost:11434/v1/chat/completions");
    assert.strictEqual(AG.normalizeLlmConfig({ provider: "bogus" }).provider, "chutes");
    AG.clearLlmApiKey();
    assert.strictEqual(AG.llmConfig().apiKey, "");
    assert(state.builder.polishStatus.includes("✓ API key cleared"));
  });
  await test("Side A request, proposal diff, accept whole field only", async () => {
    reset();
    const cap = {};
    const p = await AG.polishBuilderField("poses", null,
      { config: CHUTES, fetchFn: okFetch(
        "Pose: Crouched on a rain-slick gargoyle, coiled to spring.", cap) });
    assert(p && p.after.startsWith("Crouched on a rain-slick gargoyle"));
    assert.strictEqual(cap.url, "https://llm.chutes.ai/v1/chat/completions");
    assert.strictEqual(cap.req.headers.Authorization, "Bearer sk-test-123");
    const body = cap.req.body;
    assert(body.includes("Perched on a gargoyle") && body.includes("tense dawn standoff"));
    for (const secret of ["SECRET-APPEARANCE", "SECRET-SIGNATURE", "SECRET-OUTFIT",
        "Dick Grayson", "Nightwing", "example.invalid", "dick.png", "sk-test-123"])
      assert(!body.includes(secret), "Side A leak: " + secret);
    assert.strictEqual(state.builder.pose, "Perched on a gargoyle",
      "unchanged until accept");
    const html = AG.builderPolishHtml();
    assert(html.includes("− Before") && html.includes("+ After"));
    assert(html.includes("✓ Accept whole proposal"));
    AG.acceptPolishProposal();
    documentStub.getElementById("builder-pose").value = state.builder.pose;
    assert.strictEqual(state.builder.pose,
      "Crouched on a rain-slick gargoyle, coiled to spring.");
    assert.strictEqual(state.builder.setting, "Rainy rooftop", "only pose changed");
    assert.strictEqual(state.cat.assets[0].prompt, "CANONICAL PROMPT",
      "asset.prompt canonical untouched");
    assert(state.builder.polishStatus.includes("✓ Pose replaced"));
  });
  await test("reject and stale-proposal accept refused", async () => {
    reset();
    await AG.polishBuilderField("settings", null,
      { config: CHUTES, fetchFn: okFetch("A rain-lashed rooftop at dawn.") });
    AG.rejectPolishProposal();
    assert.strictEqual(state.builder.setting, "Rainy rooftop");
    assert(state.builder.polishStatus.includes("✕ Proposal rejected"));
    await AG.polishBuilderField("settings", null,
      { config: CHUTES, fetchFn: okFetch("A rain-lashed rooftop at dawn.") });
    state.builder.setting = "Edited by hand since";
    documentStub.getElementById("builder-setting").value = state.builder.setting;
    assert.strictEqual(AG.acceptPolishProposal(), null);
    assert.strictEqual(state.builder.setting, "Edited by hand since",
      "stale accept never overwrites newer text");
    assert(state.builder.polishStatus.includes("⚠ Proposal discarded"));
  });
  await test("every failure lands in durable status, field unchanged", async () => {
    reset();
    let calls = 0;
    const counting = async () => { calls++; throw new Error("down"); };
    await AG.polishBuilderField("poses", null,
      { config: { provider: "chutes", model: "", apiKey: "k" }, fetchFn: counting });
    assert(state.builder.polishStatus.includes("✕ Polish failed: no model"));
    await AG.polishBuilderField("poses", null,
      { config: { provider: "chutes", model: "m", apiKey: "" }, fetchFn: counting });
    assert(state.builder.polishStatus.includes("needs an API key"));
    state.builder.pose = ""; state.builder.polishBrief = "";
    documentStub.getElementById("builder-pose").value = "";
    documentStub.getElementById("builder-polish-brief").value = "";
    await AG.polishBuilderField("poses", null, { config: CHUTES, fetchFn: counting });
    assert(state.builder.polishStatus.includes("nothing to polish"));
    assert.strictEqual(calls, 0, "validation failures never call provider");
    state.builder.pose = "Perched";
    documentStub.getElementById("builder-pose").value = "Perched";
    await AG.polishBuilderField("poses", null, { config: CHUTES,
      fetchFn: async () => ({ ok: false, status: 401, statusText: "Unauthorized",
        json: async () => ({ error: { message: "bad key" } }) }) });
    assert(state.builder.polishStatus.includes("✕ Polish failed: provider returned 401"));
    assert(state.builder.polishStatus.includes("bad key"));
    await AG.polishBuilderField("poses", null,
      { config: CHUTES, fetchFn: async () => { throw new Error("socket hangup"); } });
    assert(state.builder.polishStatus.includes("could not reach Chutes"));
    await AG.polishBuilderField("poses", null, { config: CHUTES,
      fetchFn: async () => ({ ok: true, status: 200, json: async () => ({}) }) });
    assert(state.builder.polishStatus.includes("no message text"));
    assert.strictEqual(state.builder.pose, "Perched");
    assert.strictEqual(state.builder.polishProposal, null);
    assert.strictEqual(state.builder.polishBusy, false);
  });
  await test("identity fields refused, URL proposal refused, buttons scoped", async () => {
    reset();
    let calls = 0;
    const counting = async () => { calls++; return okFetch("x")(); };
    for (const kind of ["appearance", "signature", "palette", "compositions", "text"]) {
      await AG.polishBuilderField(kind, null, { config: CHUTES, fetchFn: counting });
      assert(state.builder.polishStatus.includes("only Pose, Setting, and Interaction"),
        kind);
    }
    assert.strictEqual(calls, 0);
    await AG.polishBuilderField("poses", null, { config: CHUTES,
      fetchFn: okFetch("See https://example.invalid/pose for reference") });
    assert(state.builder.polishStatus.includes("URL or file path"));
    assert.strictEqual(state.builder.polishProposal, null);
    const html = AG.promptBuilderHtml();
    assert(html.includes('data-action="builder-polish" data-kind="poses"'));
    assert(html.includes('data-action="builder-polish" data-kind="settings"'));
    assert(!html.includes('data-action="builder-polish" data-kind="compositions"'),
      "composition has no polish button");
    assert(html.includes("✨ LLM polish"));
  });
  await test("ensemble interaction + member pose targets, ollama no key", async () => {
    reset();
    state.builder.mode = "ensemble";
    state.builder.ensembleMembers = [{ characterId: "ch-dick",
      outfitKey: "", pose: "Standing ready", placement: "left", foreground: true }];
    state.builder.interaction = "Facing off";
    documentStub.getElementById("builder-interaction").value = "Facing off";
    const cap = {};
    await AG.polishBuilderField("interactions", null,
      { config: { provider: "ollama", model: "qwen3" },
        fetchFn: okFetch("Back-to-back, covering each other.", cap) });
    assert.strictEqual(cap.url, "http://localhost:11434/v1/chat/completions");
    assert(!cap.req.headers.Authorization, "ollama sends no auth without key");
    AG.acceptPolishProposal();
    documentStub.getElementById("builder-interaction").value = state.builder.interaction;
    assert.strictEqual(state.builder.interaction, "Back-to-back, covering each other.");
    await AG.polishBuilderField("poses", 0,
      { config: { provider: "ollama", model: "qwen3" },
        fetchFn: okFetch("Low crouch, escrima sticks raised.") });
    assert(state.builder.polishProposal.label.includes("Dick Grayson"),
      "member label is local UI only");
    AG.acceptPolishProposal();
    assert.strictEqual(state.builder.ensembleMembers[0].pose,
      "Low crouch, escrima sticks raised.");
    assert(AG.promptBuilderHtml().includes('data-member="0"'));
  });
  console.log("\n" + passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
