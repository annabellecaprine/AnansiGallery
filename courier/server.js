"use strict";
/* Anansi local courier — disposable stepping stone.
   Courier, not owner: transient in-memory job receipts only. It never
   writes into the Gallery catalogue root and never logs prompts/tokens.
   Adapter is explicit: mock by default, real ComfyUI with --adapter comfy
   or ANANSI_COURIER_ADAPTER=comfy. */
const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const workflow = require("./comfy-workflow");
const { createComfyAdapter } = require("./comfy-adapter");

const CONTRACT_VERSION = "0.1";
const BASE_REGISTRY_ENTRY = {
  id: "krea2-turbo-local-comfyui-gallery-krea-v1",
  displayName: "Krea 2 Turbo — Local ComfyUI",
  provider: "local",
  engine: "comfyui",
  model: "krea-2-turbo",
  modelVersion: "krea2_turbo_fp8_scaled.safetensors",
  workflowId: workflow.WORKFLOW_ID,
  workflowVersion: workflow.WORKFLOW_VERSION,
  capabilities: ["image.generate"],
  privacy: "local-only"
};
function registryEntryFor(adapterName) {
  const mock = adapterName !== "comfy";
  return Object.assign({}, BASE_REGISTRY_ENTRY, {
    displayName: BASE_REGISTRY_ENTRY.displayName + (mock ? " (mock adapter)" : ""),
    adapterId: mock ? "mock-comfyui" : "comfyui",
    adapterVersion: "0.1.0",
    mock
  });
}
const REGISTRY_ENTRY = registryEntryFor("mock");
/* 1x1 transparent PNG fixture. Mock output only; Gallery treats it as a
   staged proposal, never as a canonical asset until Bradley accepts. */
const MOCK_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64");

function nowIso() { return new Date().toISOString(); }
function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(text),
    "Cache-Control": "no-store"
  });
  res.end(text);
}
function errorBody(code, message, retryable, engineStateKnown) {
  return { error: { code, message, retryable: !!retryable,
    engineStateKnown: engineStateKnown !== false } };
}
function readJson(req, maxBytes) {
  const cap = maxBytes || 1024 * 1024;
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", chunk => {
      size += chunk.length;
      if (size > cap) reject(Object.assign(new Error("request too large"),
        { status: 413, code: "invalid-package" }));
      else chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}
function jobProfile(job) {
  const comfy = (((job || {}).package || {}).engineOptions || {}).comfyui || {};
  return comfy.profile && typeof comfy.profile === "object" &&
    !Array.isArray(comfy.profile) ? comfy.profile : null;
}
function validateJob(job) {
  const errors = [];
  if (!job || typeof job !== "object" || Array.isArray(job)) return ["job envelope is not an object"];
  if (job.contractVersion !== CONTRACT_VERSION) errors.push("unsupported contractVersion");
  if (!job.jobId || typeof job.jobId !== "string") errors.push("jobId is required");
  if (job.capability !== "image.generate") errors.push("capability must be image.generate");
  const profile = jobProfile(job);
  if (profile) {
    if (!profile.id || typeof profile.id !== "string") errors.push("profile.id is required");
    if (!profile.name || typeof profile.name !== "string") errors.push("profile.name is required");
    if (String(profile.capability || "image").toLowerCase() !== "image") {
      errors.push("profile capability must be image for Gallery jobs");
    }
    if (!job.selection || job.selection.registryEntryId !== profile.id) {
      errors.push("selection.registryEntryId must name the profile id");
    }
    errors.push(...validateProfileTest({
      contractVersion: job.contractVersion, graph: profile.graph,
      outputNodeId: profile.outputNodeId
    }).filter(e => e !== "unsupported contractVersion"));
  } else if (!job.selection || job.selection.registryEntryId !== BASE_REGISTRY_ENTRY.id) {
    errors.push("unknown registryEntryId");
  }
  if (!job.privacy || job.privacy.classification !== "local-only") {
    errors.push("bridge accepts local-only packages only");
  }
  const pkg = job.package || {};
  if (!pkg.intent || !String(pkg.intent.prompt || "").trim()) errors.push("package.intent.prompt is required");
  if (!pkg.render || pkg.render.takeCount !== 1) errors.push("bridge is one take per job");
  const render = pkg.render || {};
  const aspectRatio = render.aspectRatio || workflow.DEFAULT_ASPECT_RATIO;
  const megapixels = render.megapixels == null ? 1 : Number(render.megapixels);
  const dims = workflow.dimensionsForAspectRatio(aspectRatio, megapixels);
  if (!workflow.isSupportedAspectRatio(aspectRatio)) {
    errors.push("unsupported render.aspectRatio: " + aspectRatio);
  } else if (!dims) {
    errors.push("unsupported render.megapixels: " + render.megapixels);
  } else {
    if (render.width != null && Number(render.width) !== dims.width) {
      errors.push("render.width does not match aspectRatio/megapixels");
    }
    if (render.height != null && Number(render.height) !== dims.height) {
      errors.push("render.height does not match aspectRatio/megapixels");
    }
  }
  const comfy = ((pkg.engineOptions || {}).comfyui) || {};
  if (!profile && (comfy.workflowId !== workflow.WORKFLOW_ID || String(comfy.workflowVersion) !== workflow.WORKFLOW_VERSION)) {
    errors.push("unknown workflowId/workflowVersion");
  }
  return errors;
}
/* Engine Profile test envelope (Studio slice 2 contract). Arbitrary graph
   = owner pairing token only; the global auth check above every route is
   that gate. Guests must never reach this through Transport. */
const PROFILE_TEST_MAX_NODES = 500;
const PROFILE_TEST_MAX_GRAPH_BYTES = 2 * 1024 * 1024;
function validateProfileTest(body) {
  const errors = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["profile test envelope is not an object"];
  }
  if (body.contractVersion !== CONTRACT_VERSION) errors.push("unsupported contractVersion");
  const graph = body.graph;
  if (!graph || typeof graph !== "object" || Array.isArray(graph)) {
    errors.push("graph must be a ComfyUI API graph object");
    return errors;
  }
  const entries = Object.entries(graph);
  if (!entries.length) errors.push("graph has no nodes");
  if (entries.length > PROFILE_TEST_MAX_NODES) {
    errors.push("graph exceeds " + PROFILE_TEST_MAX_NODES + " nodes");
  }
  if (Buffer.byteLength(JSON.stringify(graph)) > PROFILE_TEST_MAX_GRAPH_BYTES) {
    errors.push("graph exceeds " + PROFILE_TEST_MAX_GRAPH_BYTES + " bytes");
  }
  for (const [nodeId, node] of entries) {
    if (!node || typeof node !== "object" || Array.isArray(node) ||
        typeof node.class_type !== "string" || !node.class_type.trim()) {
      errors.push("node " + nodeId + " has no class_type");
      break;
    }
    if (node.inputs != null &&
        (typeof node.inputs !== "object" || Array.isArray(node.inputs))) {
      errors.push("node " + nodeId + " inputs must be an object");
      break;
    }
  }
  if (body.outputNodeId != null && !graph[String(body.outputNodeId)]) {
    errors.push("outputNodeId is not a node in the graph");
  }
  return errors;
}
function publicProfileTest(record) {
  return {
    contractVersion: CONTRACT_VERSION,
    id: record.id,
    profileId: record.profileId || null,
    state: record.state,
    startedAt: record.startedAt,
    finishedAt: record.finishedAt || null,
    durationMs: record.durationMs || null,
    result: record.state === "succeeded" ? record.result : null,
    error: record.error || null
  };
}
function refreshMock(record) {
  const elapsed = Date.now() - record.startedMs;
  if (record.state === "running" && elapsed >= record.mockDelayMs) {
    record.state = record.shouldFail ? "failed" : "succeeded";
    record.finishedAt = nowIso();
    record.durationMs = elapsed;
    if (record.shouldFail) {
      record.error = { code: "engine-error", message: "Mock adapter simulated failure.",
        retryable: true, engineStateKnown: true };
    } else {
      record.content = MOCK_PNG;
      record.take = {
        takeId: record.takeId, kind: "image", mimeType: "image/png",
        width: 1, height: 1, fileSize: MOCK_PNG.length,
        requestedWidth: record.provenance.requestedWidth,
        requestedHeight: record.provenance.requestedHeight,
        contentHash: crypto.createHash("sha256").update(MOCK_PNG).digest("hex"),
        warnings: ["Mock adapter output — not a real Krea generation."]
      };
    }
  }
  return record;
}
function publicJob(record) {
  return {
    contractVersion: CONTRACT_VERSION,
    jobId: record.jobId,
    attemptId: record.attemptId,
    state: record.state,
    adapterJobRef: record.adapterJobRef,
    startedAt: record.startedAt,
    finishedAt: record.finishedAt || null,
    durationMs: record.durationMs || null,
    takes: record.state === "succeeded" && record.take ? [record.take] : [],
    provenance: record.provenance,
    warnings: record.warnings,
    error: record.error || null
  };
}
function parseAdapterArg(argv) {
  const args = argv || process.argv;
  const eq = args.find(a => a.startsWith("--adapter="));
  if (eq) return eq.slice("--adapter=".length);
  const idx = args.indexOf("--adapter");
  if (idx >= 0 && args[idx + 1]) return args[idx + 1];
  return process.env.ANANSI_COURIER_ADAPTER || "mock";
}
function createCourierServer(options) {
  const opts = options || {};
  const adapterName = String(opts.adapter || parseAdapterArg([]) || "mock").toLowerCase();
  if (!["mock", "comfy"].includes(adapterName)) {
    throw new Error("Unknown courier adapter '" + adapterName + "'. Use mock or comfy.");
  }
  const registryEntry = registryEntryFor(adapterName);
  const token = opts.token || process.env.ANANSI_COURIER_TOKEN || "mock-local";
  const mockDelayMs = opts.mockDelayMs == null ? 250 : opts.mockDelayMs;
  const serveGallery = !!opts.serveGallery;
  const galleryIndexPath = opts.galleryIndexPath ||
    path.join(__dirname, "..", "index.html");
  const template = opts.workflowTemplate || workflow.loadWorkflowTemplate();
  const templateErrors = workflow.validateWorkflowTemplate(template);
  const comfy = adapterName === "comfy"
    ? (opts.comfyAdapter || createComfyAdapter({
        comfyUrl: opts.comfyUrl,
        workflowTemplate: template,
        timeoutMs: opts.jobTimeoutMs,
        requestTimeoutMs: opts.comfyRequestTimeoutMs
      }))
    : null;
  const jobs = new Map();
  const profileTests = new Map();

  async function refreshRecord(record) {
    if (adapterName === "comfy") return comfy.refresh(record);
    return refreshMock(record);
  }
  function baseRecord(job) {
    const comfyOptions = ((job.package.engineOptions || {}).comfyui) || {};
    const profile = jobProfile(job);
    const render = job.package.render || {};
    const aspectRatio = render.aspectRatio || workflow.DEFAULT_ASPECT_RATIO;
    const megapixels = render.megapixels == null ? 1 : Number(render.megapixels);
    const dims = workflow.dimensionsForAspectRatio(aspectRatio, megapixels) ||
      { width: 1024, height: 1024 };
    const warnings = adapterName === "mock"
      ? ["Mock adapter: ComfyUI was not called."] : [];
    return {
      id: job.jobId,
      profileJob: !!profile,
      profileId: profile ? profile.id : null,
      outputNodeId: profile && profile.outputNodeId != null
        ? String(profile.outputNodeId) : null,
      result: null,
      jobId: job.jobId,
      attemptId: "attempt-" + job.jobId,
      takeId: "take-" + job.jobId,
      adapterJobRef: null,
      promptId: null,
      intentPrompt: String(job.package.intent.prompt),
      state: "running",
      startedAt: nowIso(),
      startedMs: Date.now(),
      mockDelayMs,
      shouldFail: adapterName === "mock" &&
        String(job.package.intent.prompt).includes("__MOCK_FAIL__"),
      cancelRequested: false,
      content: null,
      take: null,
      warnings,
      provenance: {
        registryEntryId: profile ? profile.id : registryEntry.id,
        provider: registryEntry.provider,
        engine: registryEntry.engine,
        model: profile ? profile.name : registryEntry.model,
        modelVersion: profile ? "v" + (Number(profile.version) || 1)
          : registryEntry.modelVersion,
        modelStack: profile ? undefined : workflow.MODEL_STACK,
        workflowId: profile ? profile.id : workflow.WORKFLOW_ID,
        workflowVersion: profile ? String(Number(profile.version) || 1)
          : workflow.WORKFLOW_VERSION,
        engineProfileId: profile ? profile.id : undefined,
        engineProfileName: profile ? profile.name : undefined,
        engineProfileVersion: profile ? (Number(profile.version) || 1) : undefined,
        engineProfileCapability: profile ? "image" : undefined,
        adapterId: registryEntry.adapterId,
        adapterVersion: registryEntry.adapterVersion,
        contractVersion: CONTRACT_VERSION,
        seed: render.seed || null,
        aspectRatio,
        megapixels,
        requestedWidth: dims.width,
        requestedHeight: dims.height,
        intentPrompt: String(job.package.intent.prompt),
        promptEnhance: !!comfyOptions.promptEnhance,
        loraEnabled: !!comfyOptions.loraEnabled,
        mock: adapterName === "mock",
        warnings: warnings.slice()
      },
      error: null
    };
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Anansi-Contract");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

    const url = new URL(req.url, "http://127.0.0.1");
    if (serveGallery && req.method === "GET" &&
        (url.pathname === "/" || url.pathname === "/index.html")) {
      fs.readFile(galleryIndexPath, (err, body) => {
        if (err) {
          sendJson(res, 500, errorBody("unknown", "Gallery index.html could not be read.", false));
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8",
          "Content-Length": body.length, "Cache-Control": "no-store" });
        res.end(body);
      });
      return;
    }
    const auth = req.headers.authorization || "";
    if (auth !== "Bearer " + token) {
      sendJson(res, 401, errorBody("unauthorized", "Missing or incorrect courier pairing token.", false));
      return;
    }
    try {
      if (req.method === "GET" && url.pathname === "/v1/health") {
        if (adapterName === "comfy") {
          const health = await comfy.health();
          sendJson(res, health.ok ? 200 : 503, {
            ok: health.ok,
            state: health.state,
            contractVersion: CONTRACT_VERSION,
            adapter: { adapterId: registryEntry.adapterId,
              adapterVersion: registryEntry.adapterVersion, mock: false,
              contractVersions: [CONTRACT_VERSION],
              capabilities: registryEntry.capabilities, profileTests: true, profileJobs: true },
            registryEntry,
            workflow: health.workflow,
            comfy: { url: health.comfyUrl, state: health.state,
              system: health.system || null, models: health.models || null },
            error: health.error || null,
            checkedAt: health.checkedAt
          });
          return;
        }
        sendJson(res, templateErrors.length ? 503 : 200, {
          ok: !templateErrors.length,
          state: templateErrors.length ? "incompatible" : "ready",
          contractVersion: CONTRACT_VERSION,
          adapter: { adapterId: registryEntry.adapterId,
            adapterVersion: registryEntry.adapterVersion, mock: true,
            contractVersions: [CONTRACT_VERSION], capabilities: registryEntry.capabilities,
            profileTests: false, profileJobs: false },
          registryEntry,
          workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
            valid: !templateErrors.length, errors: templateErrors },
          checkedAt: nowIso()
        });
        return;
      }
      if (req.method === "POST" && url.pathname === "/v1/jobs") {
        const job = await readJson(req, 4 * 1024 * 1024);
        const errors = validateJob(job);
        if (errors.length) {
          sendJson(res, 400, errorBody("invalid-package", errors.join("; "), false));
          return;
        }
        if (jobs.has(job.jobId)) {
          const existing = await refreshRecord(jobs.get(job.jobId));
          sendJson(res, 200, publicJob(existing));
          return;
        }
        const record = baseRecord(job);
        if (record.profileJob && adapterName !== "comfy") {
          /* Never fake a profile take: mock cannot run an arbitrary graph. */
          sendJson(res, 503, errorBody("profile-jobs-require-comfy",
            "Engine Profile jobs require the comfy adapter — restart the " +
            "courier with --adapter comfy. The mock adapter will not fake " +
            "a profile take.", true));
          return;
        }
        if (adapterName === "comfy") {
          try {
            const submitted = record.profileJob
              ? await comfy.submitProfileTest(
                  { id: record.jobId, graph: jobProfile(job).graph })
              : await comfy.submit(job);
            record.promptId = submitted.promptId;
            record.adapterJobRef = submitted.promptId;
            record.provenance.comfyPromptId = submitted.promptId;
          } catch (err) {
            sendJson(res, err.status || 503, errorBody(
              err.code || "engine-offline", err.message,
              err.retryable !== false, err.engineStateKnown));
            return;
          }
        } else {
          /* Validate/template the real workflow as data; do not execute it. */
          workflow.instantiateWorkflow(template, job.package);
          record.adapterJobRef = "mock-" + job.jobId;
        }
        jobs.set(job.jobId, record);
        sendJson(res, 202, publicJob(await refreshRecord(record)));
        return;
      }
      const statusMatch = url.pathname.match(/^\/v1\/jobs\/([^/]+)$/);
      if (req.method === "GET" && statusMatch) {
        const record = jobs.get(decodeURIComponent(statusMatch[1]));
        if (!record) { sendJson(res, 404, errorBody("unknown", "Unknown job.", false)); return; }
        sendJson(res, 200, publicJob(await refreshRecord(record)));
        return;
      }
      const cancelMatch = url.pathname.match(/^\/v1\/jobs\/([^/]+)\/cancel$/);
      if (req.method === "POST" && cancelMatch) {
        const record = jobs.get(decodeURIComponent(cancelMatch[1]));
        if (!record) { sendJson(res, 404, errorBody("unknown", "Unknown job.", false)); return; }
        if (adapterName === "comfy") {
          await comfy.cancel(record);
        } else {
          refreshMock(record);
          if (record.state === "running") {
            record.state = "cancelled";
            record.finishedAt = nowIso();
            record.durationMs = Date.now() - record.startedMs;
            record.error = { code: "cancelled", message: "Cancelled by Gallery.",
              retryable: true, engineStateKnown: true };
          }
        }
        sendJson(res, 200, publicJob(record));
        return;
      }
      const contentMatch = url.pathname.match(/^\/v1\/jobs\/([^/]+)\/takes\/([^/]+)\/content$/);
      if (req.method === "GET" && contentMatch) {
        const record = jobs.get(decodeURIComponent(contentMatch[1]));
        const takeId = decodeURIComponent(contentMatch[2]);
        if (record) await refreshRecord(record);
        if (!record || record.takeId !== takeId || record.state !== "succeeded" ||
            !record.content) {
          sendJson(res, 404, errorBody("output-missing", "Take content is not available.", false));
          return;
        }
        res.writeHead(200, {
          "Content-Type": (record.take && record.take.mimeType) || "image/png",
          "Content-Length": record.content.length, "Cache-Control": "no-store" });
        res.end(record.content);
        return;
      }
      if (req.method === "POST" && url.pathname === "/v1/profile-tests") {
        const body = await readJson(req, 4 * 1024 * 1024);
        const errors = validateProfileTest(body);
        if (errors.length) {
          sendJson(res, 400, errorBody("invalid-package", errors.join("; "), false));
          return;
        }
        if (adapterName !== "comfy") {
          /* Never fake a test image: mock cannot prove a profile works. */
          sendJson(res, 503, errorBody("profile-tests-require-comfy",
            "Profile tests require the comfy adapter — restart the courier " +
            "with --adapter comfy. The mock adapter will not fake a result. " +
            "Profile stays assumed working.", true));
          return;
        }
        const record = {
          id: "profile-test-" + crypto.randomBytes(8).toString("hex"),
          profileId: typeof body.profileId === "string" ? body.profileId : null,
          outputNodeId: body.outputNodeId != null ? String(body.outputNodeId) : null,
          promptId: null,
          state: "running",
          startedAt: nowIso(),
          startedMs: Date.now(),
          finishedAt: null,
          durationMs: null,
          content: null,
          result: null,
          error: null
        };
        try {
          const submitted = await comfy.submitProfileTest(
            { id: record.id, graph: body.graph });
          record.promptId = submitted.promptId;
        } catch (err) {
          sendJson(res, err.status || 503, errorBody(
            err.code || "engine-offline", err.message,
            err.retryable !== false, err.engineStateKnown));
          return;
        }
        profileTests.set(record.id, record);
        while (profileTests.size > 100) {
          profileTests.delete(profileTests.keys().next().value);
        }
        sendJson(res, 202, publicProfileTest(await comfy.refreshProfileTest(record)));
        return;
      }
      const profileContentMatch =
        url.pathname.match(/^\/v1\/profile-tests\/([^/]+)\/content$/);
      if (req.method === "GET" && profileContentMatch) {
        const record = profileTests.get(decodeURIComponent(profileContentMatch[1]));
        if (record && adapterName === "comfy") await comfy.refreshProfileTest(record);
        if (!record || record.state !== "succeeded" || !record.content) {
          sendJson(res, 404, errorBody("output-missing",
            "Profile test content is not available.", false));
          return;
        }
        res.writeHead(200, {
          "Content-Type": (record.result && record.result.mimeType) ||
            "application/octet-stream",
          "Content-Length": record.content.length, "Cache-Control": "no-store" });
        res.end(record.content);
        return;
      }
      const profileStatusMatch = url.pathname.match(/^\/v1\/profile-tests\/([^/]+)$/);
      if (req.method === "GET" && profileStatusMatch) {
        const record = profileTests.get(decodeURIComponent(profileStatusMatch[1]));
        if (!record) {
          sendJson(res, 404, errorBody("unknown", "Unknown profile test.", false));
          return;
        }
        if (adapterName === "comfy") await comfy.refreshProfileTest(record);
        sendJson(res, 200, publicProfileTest(record));
        return;
      }
      sendJson(res, 404, errorBody("unknown", "Unknown courier route.", false));
    } catch (err) {
      sendJson(res, err.status || 500, errorBody(
        err.code || "unknown", err.message || String(err),
        err.retryable, err.engineStateKnown));
    }
  });
  server.anansiJobs = jobs;
  server.anansiProfileTests = profileTests;
  server.anansiAdapterName = adapterName;
  server.anansiRegistryEntry = registryEntry;
  return server;
}
if (require.main === module) {
  const port = Number(process.env.ANANSI_COURIER_PORT || 8765);
  const host = process.env.ANANSI_COURIER_HOST || "127.0.0.1";
  const serveGallery = process.argv.includes("--serve-gallery");
  const adapter = parseAdapterArg(process.argv);
  const server = createCourierServer({ serveGallery, adapter });
  server.listen(port, host, () => {
    console.log("Anansi courier listening on http://" + host + ":" + port);
    if (serveGallery) console.log("Gallery test page: http://" + host + ":" + port + "/");
    if (adapter === "comfy") {
      console.log("Real ComfyUI adapter: " +
        (process.env.ANANSI_COMFY_URL || "http://127.0.0.1:8188"));
    } else {
      console.log("Mock adapter only: ComfyUI will not be called. " +
        "Use --adapter comfy for the real adapter.");
    }
    console.log("Pairing token: set ANANSI_COURIER_TOKEN, or use the documented mock-local test token.");
  });
}
module.exports = { createCourierServer, validateJob, validateProfileTest, jobProfile,
  publicProfileTest, registryEntryFor,
  REGISTRY_ENTRY, CONTRACT_VERSION, MOCK_PNG };
