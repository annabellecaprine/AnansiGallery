"use strict";
/* Real ComfyUI adapter against a fake ComfyUI HTTP server.
   Run: node tests/comfy-adapter.test.js */
const http = require("http");
const assert = require("assert");
const { createCourierServer, registryEntryFor, MOCK_PNG } = require("../courier/server");
const workflow = require("../courier/comfy-workflow");

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
function listen(server) {
  return new Promise(resolve => server.listen(0, "127.0.0.1", () =>
    resolve("http://127.0.0.1:" + server.address().port)));
}
function close(server) { return new Promise(resolve => server.close(resolve)); }
function readBody(req) {
  return new Promise(resolve => {
    const chunks = [];
    req.on("data", c => chunks.push(c));
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      try { resolve(text ? JSON.parse(text) : {}); } catch (e) { resolve({}); }
    });
  });
}
function objectInfo(missingModel) {
  const info = {};
  Array.from(new Set(Object.values(workflow.EXPECTED_NODES))).forEach(classType => {
    info[classType] = { input: { required: {} } };
  });
  info.UNETLoader.input.required.unet_name = [[
    missingModel ? "other.safetensors" : workflow.MODEL_STACK.unet]];
  info.CLIPLoader.input.required.clip_name = [[workflow.MODEL_STACK.clip]];
  info.VAELoader.input.required.vae_name = [[workflow.MODEL_STACK.vae]];
  return info;
}
function envelope(jobId, prompt, promptEnhance, aspectRatio) {
  return { contractVersion: "0.1", jobId, capability: "image.generate",
    source: { product: "gallery", recordType: "build-queue-item", recordId: "q1" },
    selection: { registryEntryId: registryEntryFor("comfy").id,
      selectionSource: "task-default" },
    package: { intent: { prompt: prompt || "A test prompt", mode: "ensemble" },
      render: { aspectRatio: aspectRatio || "1:1 (Square)", megapixels: 1,
        width: aspectRatio === "3:4 (Portrait Standard)" ? 888 :
          aspectRatio === "16:9 (Widescreen)" ? 1368 : 1024,
        height: aspectRatio === "3:4 (Portrait Standard)" ? 1184 :
          aspectRatio === "16:9 (Widescreen)" ? 768 : 1024,
        seed: 42, takeCount: 1 },
      engineOptions: { comfyui: { workflowId: "gallery-krea-v1", workflowVersion: "1",
        promptEnhance: promptEnhance !== false, loraEnabled: false, loraTrigger: "" } } },
    privacy: { classification: "local-only", containsSideB: true } };
}
function fakeComfy(options) {
  const opts = options || {};
  const state = { prompts: [], interrupted: 0, deleted: [], mode: opts.mode || "success" };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const json = (status, body) => {
      const text = JSON.stringify(body);
      res.writeHead(status, { "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(text) });
      res.end(text);
    };
    if (url.pathname === "/system_stats") {
      return json(200, { system: { os: "win32", comfyui_version: "test" } });
    }
    if (url.pathname === "/object_info") return json(200, objectInfo(opts.missingModel));
    if (url.pathname === "/prompt" && req.method === "POST") {
      const body = await readBody(req);
      state.prompts.push(body);
      return json(200, { prompt_id: "prompt-" + state.prompts.length,
        number: state.prompts.length, node_errors: {} });
    }
    if (url.pathname.startsWith("/history/")) {
      const promptId = decodeURIComponent(url.pathname.slice("/history/".length));
      if (state.mode === "running" || state.mode === "queued") return json(200, {});
      if (state.mode === "failure") {
        return json(200, { [promptId]: { outputs: {}, status: {
          status_str: "error", completed: false,
          messages: [["execution_error", { exception_message: "CUDA out of memory" }]]
        } } });
      }
      if (state.mode === "missing-output") {
        return json(200, { [promptId]: { outputs: {}, status: {
          status_str: "success", completed: true, messages: [] } } });
      }
      return json(200, { [promptId]: {
        outputs: {
          "29": { images: [{ filename: "Krea2_turbo_00001.png", subfolder: "", type: "output" }] },
          "30:20": { text: ["Enhanced ensemble prompt with distinct identities"] }
        },
        status: { status_str: "success", completed: true, messages: [] }
      } });
    }
    if (url.pathname === "/queue" && req.method === "GET") {
      const promptId = "prompt-" + state.prompts.length;
      if (state.mode === "queued" && !state.deleted.length) {
        return json(200, { queue_running: [], queue_pending: [[1, promptId]] });
      }
      if (state.mode === "running" && !state.interrupted) {
        return json(200, { queue_running: [[1, promptId]], queue_pending: [] });
      }
      return json(200, { queue_running: [], queue_pending: [] });
    }
    if (url.pathname === "/queue" && req.method === "POST") {
      const body = await readBody(req);
      state.deleted = body.delete || [];
      return json(200, {});
    }
    if (url.pathname === "/interrupt" && req.method === "POST") {
      await readBody(req);
      state.interrupted++;
      return json(200, {});
    }
    if (url.pathname === "/view") {
      res.writeHead(200, { "Content-Type": "image/png",
        "Content-Length": MOCK_PNG.length });
      return res.end(MOCK_PNG);
    }
    return json(404, { error: "unknown fake route" });
  });
  return { server, state };
}
async function courierFor(comfyUrl, extra) {
  const server = createCourierServer(Object.assign({
    token: "test-token", adapter: "comfy", comfyUrl
  }, extra || {}));
  const base = await listen(server);
  return { server, base,
    auth: { Authorization: "Bearer test-token", "Content-Type": "application/json" } };
}

(async () => {
  await test("real adapter health ready, submit/status/content, enhanced prompt", async () => {
    const fake = fakeComfy();
    const comfyUrl = await listen(fake.server);
    const courier = await courierFor(comfyUrl);
    try {
      const health = await fetch(courier.base + "/v1/health", { headers: courier.auth });
      const healthBody = await health.json();
      assert.strictEqual(health.status, 200);
      assert.strictEqual(healthBody.adapter.adapterId, "comfyui");
      assert.strictEqual(healthBody.adapter.mock, false);
      assert.strictEqual(healthBody.registryEntry.displayName, "Krea 2 Turbo — Local ComfyUI");
      const submit = await fetch(courier.base + "/v1/jobs", { method: "POST",
        headers: courier.auth, body: JSON.stringify(envelope("job-real")) });
      const submitted = await submit.json();
      assert.strictEqual(submit.status, 202);
      assert.strictEqual(submitted.state, "succeeded");
      assert.strictEqual(submitted.adapterJobRef, "prompt-1");
      assert.strictEqual(submitted.provenance.mock, false);
      assert.strictEqual(submitted.provenance.adapterId, "comfyui");
      assert.strictEqual(submitted.provenance.intentPrompt, "A test prompt");
      assert.strictEqual(submitted.provenance.enhancedPrompt,
        "Enhanced ensemble prompt with distinct identities");
      assert.strictEqual(submitted.takes[0].width, 1);
      assert.strictEqual(submitted.takes[0].fileSize, MOCK_PNG.length);
      assert.strictEqual(fake.state.prompts[0].prompt["30:19"].inputs.value, "A test prompt");
      assert.strictEqual(fake.state.prompts[0].prompt["30:24"].inputs.value, true);
      assert.strictEqual(fake.state.prompts[0].prompt["30:23"].inputs.value, false);
      const again = await fetch(courier.base + "/v1/jobs", { method: "POST",
        headers: courier.auth, body: JSON.stringify(envelope("job-real")) });
      assert.strictEqual((await again.json()).adapterJobRef, "prompt-1");
      assert.strictEqual(fake.state.prompts.length, 1, "idempotent by Gallery jobId");
      const content = await fetch(
        courier.base + "/v1/jobs/job-real/takes/take-job-real/content",
        { headers: courier.auth });
      assert.strictEqual(content.status, 200);
      assert.strictEqual(Buffer.from(await content.arrayBuffer()).length, MOCK_PNG.length);
    } finally { await close(courier.server); await close(fake.server); }
  });

  await test("real adapter health offline and submit refuses without substitution", async () => {
    const courier = await courierFor("http://127.0.0.1:9");
    try {
      const health = await fetch(courier.base + "/v1/health", { headers: courier.auth });
      const body = await health.json();
      assert.strictEqual(health.status, 503);
      assert.strictEqual(body.adapter.mock, false);
      assert.strictEqual(body.error.code, "engine-offline");
      const submit = await fetch(courier.base + "/v1/jobs", { method: "POST",
        headers: courier.auth, body: JSON.stringify(envelope("job-offline")) });
      assert.strictEqual(submit.status, 503);
      assert.strictEqual((await submit.json()).error.code, "engine-offline");
      assert.strictEqual(courier.server.anansiJobs.size, 0);
    } finally { await close(courier.server); }
  });

  await test("real adapter missing model health is explicit", async () => {
    const fake = fakeComfy({ missingModel: true });
    const comfyUrl = await listen(fake.server);
    const courier = await courierFor(comfyUrl);
    try {
      const health = await fetch(courier.base + "/v1/health", { headers: courier.auth });
      const body = await health.json();
      assert.strictEqual(health.status, 503);
      assert.strictEqual(body.state, "missing-model");
      assert.strictEqual(body.error.code, "missing-model");
      assert(body.error.message.includes(workflow.MODEL_STACK.unet));
    } finally { await close(courier.server); await close(fake.server); }
  });

  await test("real adapter execution failure and missing output normalize", async () => {
    for (const [mode, code] of [["failure", "engine-error"],
                                ["missing-output", "output-missing"]]) {
      const fake = fakeComfy({ mode });
      const comfyUrl = await listen(fake.server);
      const courier = await courierFor(comfyUrl);
      try {
        const submit = await fetch(courier.base + "/v1/jobs", { method: "POST",
          headers: courier.auth, body: JSON.stringify(envelope("job-" + mode)) });
        const body = await submit.json();
        assert.strictEqual(body.state, "failed", mode);
        assert.strictEqual(body.error.code, code, mode);
      } finally { await close(courier.server); await close(fake.server); }
    }
  });

  await test("real adapter cancel queued and running jobs", async () => {
    for (const mode of ["queued", "running"]) {
      const fake = fakeComfy({ mode });
      const comfyUrl = await listen(fake.server);
      const courier = await courierFor(comfyUrl);
      try {
        const submit = await fetch(courier.base + "/v1/jobs", { method: "POST",
          headers: courier.auth, body: JSON.stringify(envelope("job-cancel-" + mode)) });
        const submitted = await submit.json();
        assert.strictEqual(submitted.state, mode === "queued" ? "queued" : "running");
        const cancel = await fetch(
          courier.base + "/v1/jobs/job-cancel-" + mode + "/cancel",
          { method: "POST", headers: courier.auth, body: "{}" });
        const body = await cancel.json();
        assert.strictEqual(body.state, "cancelled", mode);
        if (mode === "queued") assert.deepStrictEqual(fake.state.deleted, ["prompt-1"]);
        else assert.strictEqual(fake.state.interrupted, 1);
      } finally { await close(courier.server); await close(fake.server); }
    }
  });

  await test("real adapter timeout keeps recovery by job id", async () => {
    const fake = fakeComfy({ mode: "running" });
    const comfyUrl = await listen(fake.server);
    const courier = await courierFor(comfyUrl, { jobTimeoutMs: 1 });
    try {
      const submit = await fetch(courier.base + "/v1/jobs", { method: "POST",
        headers: courier.auth, body: JSON.stringify(envelope("job-timeout")) });
      const body = await submit.json();
      assert.strictEqual(body.state, "timed-out");
      assert.strictEqual(body.error.code, "timeout");
      assert.strictEqual(body.error.engineStateKnown, false);
      const status = await fetch(courier.base + "/v1/jobs/job-timeout",
        { headers: courier.auth });
      assert.strictEqual((await status.json()).state, "timed-out");
    } finally { await close(courier.server); await close(fake.server); }
  });

  await test("real adapter instantiates portrait and landscape ResolutionSelector values", async () => {
    const fake = fakeComfy();
    const comfyUrl = await listen(fake.server);
    const courier = await courierFor(comfyUrl);
    try {
      for (const [jobId, aspect, width, height] of [
        ["job-portrait", "3:4 (Portrait Standard)", 888, 1184],
        ["job-landscape", "16:9 (Widescreen)", 1368, 768]]) {
        const submit = await fetch(courier.base + "/v1/jobs", { method: "POST",
          headers: courier.auth,
          body: JSON.stringify(envelope(jobId, "Aspect test", false, aspect)) });
        const body = await submit.json();
        assert.strictEqual(submit.status, 202, aspect);
        assert.strictEqual(body.provenance.aspectRatio, aspect);
        assert.strictEqual(body.provenance.requestedWidth, width);
        assert.strictEqual(body.provenance.requestedHeight, height);
      }
      assert.strictEqual(fake.state.prompts[0].prompt["49"].inputs.aspect_ratio,
        "3:4 (Portrait Standard)");
      assert.strictEqual(fake.state.prompts[0].prompt["49"].inputs.megapixels, 1);
      assert.strictEqual(fake.state.prompts[1].prompt["49"].inputs.aspect_ratio,
        "16:9 (Widescreen)");
      assert.strictEqual(fake.state.prompts[1].prompt["49"].inputs.megapixels, 1);
    } finally { await close(courier.server); await close(fake.server); }
  });

  console.log("\n" + passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
