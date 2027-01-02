"use strict";
/* Courier Engine Profile tests endpoint.
   Run: node tests/courier-profile-tests.test.js */
const http = require("http");
const assert = require("assert");
const { createCourierServer, validateProfileTest, MOCK_PNG } =
  require("../courier/server");

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log("ok - " + name); }
  catch (e) { failed++; console.log("FAIL - " + name + ": " + e.message); }
}
function listen(server) {
  return new Promise(r => server.listen(0, "127.0.0.1", () =>
    r("http://127.0.0.1:" + server.address().port)));
}
const GRAPH = {
  "1": { class_type: "CheckpointLoaderSimple",
    inputs: { ckpt_name: "flux.safetensors" } },
  "6": { class_type: "CLIPTextEncode", inputs: { text: "a red apple" } },
  "9": { class_type: "SaveImage", inputs: { images: ["6", 0] } }
};
const BODY = { contractVersion: "0.1", profileId: "ACS-PROFILE-TEST",
  profileName: "Frank Flux", capability: "image", graph: GRAPH,
  outputNodeId: "9", manifest: [], test: { prompt: "a red apple", seed: 1 } };
const AUTH = { Authorization: "Bearer test-token",
  "Content-Type": "application/json" };

/* Fake ComfyUI: behavior keyed by checkpoint filename in the graph. */
function fakeComfy() {
  const seen = { graphs: [] };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const json = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.method === "POST" && url.pathname === "/prompt") {
      let text = "";
      req.on("data", c => { text += c; });
      req.on("end", () => {
        const body = JSON.parse(text);
        seen.graphs.push(body.prompt);
        const ckpt = body.prompt["1"].inputs.ckpt_name;
        if (ckpt.includes("missing")) {
          json(400, { error: { message: "Prompt outputs failed validation" },
            node_errors: { "1": { errors: [{ message:
              "Value not in list: ckpt_name: '" + ckpt + "' not in []" }] } } });
        } else if (ckpt.includes("boom")) {
          json(200, { prompt_id: "prompt-boom", number: 1 });
        } else {
          json(200, { prompt_id: "prompt-ok", number: 1 });
        }
      });
      return;
    }
    if (url.pathname === "/history/prompt-ok") {
      json(200, { "prompt-ok": { outputs: { "9": { images: [
        { filename: "profile-test.png", subfolder: "", type: "output" }] } },
        status: { completed: true, status_str: "success", messages: [] } } });
      return;
    }
    if (url.pathname === "/history/prompt-boom") {
      json(200, { "prompt-boom": { outputs: {},
        status: { completed: false, status_str: "error", messages: [
          ["execution_error", { exception_message:
            "FrankFlux.safetensors not found in models/loras" }]] } } });
      return;
    }
    if (url.pathname === "/view") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(MOCK_PNG);
      return;
    }
    if (url.pathname === "/queue") {
      json(200, { queue_running: [], queue_pending: [] });
      return;
    }
    json(404, {});
  });
  return { server, seen };
}

(async () => {
  await test("validateProfileTest rejects missing class_type and oversize", () => {
    assert.ok(validateProfileTest(BODY).length === 0);
    const bad = JSON.parse(JSON.stringify(BODY));
    delete bad.graph["9"].class_type;
    assert.ok(validateProfileTest(bad).some(e => /class_type/.test(e)));
    const badOut = Object.assign({}, BODY, { outputNodeId: "99" });
    assert.ok(validateProfileTest(badOut).some(e => /outputNodeId/.test(e)));
  });

  const mock = createCourierServer({ token: "test-token" });
  const mockBase = await listen(mock);
  await test("auth: profile-tests routes reject missing/wrong token", async () => {
    for (const [method, path] of [["POST", "/v1/profile-tests"],
        ["GET", "/v1/profile-tests/x"], ["GET", "/v1/profile-tests/x/content"]]) {
      const noAuth = await fetch(mockBase + path, { method,
        headers: { "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify(BODY) : undefined });
      assert.strictEqual(noAuth.status, 401, path);
      const guest = await fetch(mockBase + path, { method,
        headers: { Authorization: "Bearer guest-key",
          "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify(BODY) : undefined });
      assert.strictEqual(guest.status, 401, path + " guest");
    }
  });
  await test("mock adapter: 503 honest, never a fake image", async () => {
    const res = await fetch(mockBase + "/v1/profile-tests",
      { method: "POST", headers: AUTH, body: JSON.stringify(BODY) });
    assert.strictEqual(res.status, 503);
    const body = await res.json();
    assert.strictEqual(body.error.code, "profile-tests-require-comfy");
    assert.ok(/--adapter comfy/.test(body.error.message));
    assert.ok(!body.result && !body.id);
    const health = await (await fetch(mockBase + "/v1/health",
      { headers: AUTH })).json();
    assert.strictEqual(health.adapter.profileTests, false);
  });
  await test("validation: bad graph 400 before adapter check", async () => {
    const bad = JSON.parse(JSON.stringify(BODY));
    bad.graph["1"] = { inputs: {} };
    const res = await fetch(mockBase + "/v1/profile-tests",
      { method: "POST", headers: AUTH, body: JSON.stringify(bad) });
    assert.strictEqual(res.status, 400);
  });
  mock.close();

  const comfy = fakeComfy();
  const comfyBase = await listen(comfy.server);
  const courier = createCourierServer({ token: "test-token",
    adapter: "comfy", comfyUrl: comfyBase });
  const base = await listen(courier);
  await test("comfy: graph submitted, result evidence + content served", async () => {
    const res = await fetch(base + "/v1/profile-tests",
      { method: "POST", headers: AUTH, body: JSON.stringify(BODY) });
    assert.strictEqual(res.status, 202);
    const body = await res.json();
    assert.ok(body.id);
    assert.strictEqual(comfy.seen.graphs.length, 1);
    assert.strictEqual(
      comfy.seen.graphs[0]["1"].inputs.ckpt_name, "flux.safetensors");
    assert.strictEqual(body.state, "succeeded");
    assert.strictEqual(body.result.fileName, "profile-test.png");
    assert.strictEqual(body.result.mimeType, "image/png");
    assert.strictEqual(body.result.comfyPromptId, "prompt-ok");
    assert.ok(body.result.contentUrl.endsWith("/content"));
    const polled = await (await fetch(base + "/v1/profile-tests/" + body.id,
      { headers: AUTH })).json();
    assert.strictEqual(polled.state, "succeeded");
    const content = await fetch(base + body.result.contentUrl,
      { headers: AUTH });
    assert.strictEqual(content.status, 200);
    assert.ok(Buffer.from(await content.arrayBuffer()).equals(MOCK_PNG));
    const noAuth = await fetch(base + body.result.contentUrl);
    assert.strictEqual(noAuth.status, 401);
  });
  await test("comfy: missing checkpoint is a plain named failure", async () => {
    const bad = JSON.parse(JSON.stringify(BODY));
    bad.graph["1"].inputs.ckpt_name = "missing-flux.safetensors";
    const res = await fetch(base + "/v1/profile-tests",
      { method: "POST", headers: AUTH, body: JSON.stringify(bad) });
    assert.strictEqual(res.status, 502);
    const body = await res.json();
    assert.strictEqual(body.error.code, "missing-model");
    assert.ok(/missing a required model file: missing-flux\.safetensors/
      .test(body.error.message), body.error.message);
  });
  await test("comfy: execution failure polls to failed, plain message", async () => {
    const bad = JSON.parse(JSON.stringify(BODY));
    bad.graph["1"].inputs.ckpt_name = "boom.safetensors";
    const res = await fetch(base + "/v1/profile-tests",
      { method: "POST", headers: AUTH, body: JSON.stringify(bad) });
    assert.strictEqual(res.status, 202);
    const body = await res.json();
    assert.strictEqual(body.state, "failed");
    assert.ok(/FrankFlux\.safetensors/.test(body.error.message),
      body.error.message);
    assert.strictEqual(body.result, null);
  });
  await test("unknown profile test 404", async () => {
    const res = await fetch(base + "/v1/profile-tests/nope", { headers: AUTH });
    assert.strictEqual(res.status, 404);
  });
  courier.close();
  comfy.server.close();

  console.log(passed + " passed, " + failed + " failed");
  if (failed) process.exit(1);
})();
