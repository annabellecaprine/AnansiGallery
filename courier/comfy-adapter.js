"use strict";
/* Real ComfyUI adapter for the Anansi local courier.
   Courier, not owner: this module talks to ComfyUI and returns normalized
   receipts/bytes. It never writes into the Gallery catalogue root and
   never logs prompts, tokens, private paths, or image data. */
const http = require("http");
const https = require("https");
const crypto = require("crypto");
const workflow = require("./comfy-workflow");

const ADAPTER_ID = "comfyui";
const ADAPTER_VERSION = "0.1.0";

function nowIso() { return new Date().toISOString(); }
function trimSlash(s) { return String(s || "").replace(/\/+$/, ""); }
function isTerminal(state) {
  return state === "succeeded" || state === "failed" || state === "cancelled";
}
function pngDimensions(buf) {
  if (!buf || buf.length < 24) return null;
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < sig.length; i++) if (buf[i] !== sig[i]) return null;
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
function collectStrings(value, out, depth) {
  const result = out || [];
  if ((depth || 0) > 6 || value == null) return result;
  if (typeof value === "string") {
    if (value.trim()) result.push(value);
    return result;
  }
  if (Array.isArray(value)) {
    value.forEach(v => collectStrings(v, result, (depth || 0) + 1));
    return result;
  }
  if (typeof value === "object") {
    Object.keys(value).forEach(k => {
      if (k === "images" || k === "filename" || k === "subfolder" || k === "type") return;
      collectStrings(value[k], result, (depth || 0) + 1);
    });
  }
  return result;
}
function optionList(objectInfo, nodeClass, field) {
  try {
    const spec = objectInfo[nodeClass].input.required[field];
    if (Array.isArray(spec) && Array.isArray(spec[0])) return spec[0];
    if (spec && Array.isArray(spec.options)) return spec.options;
  } catch (e) { /* fall through */ }
  return null;
}
function classifyComfyError(message) {
  const text = String(message || "").toLowerCase();
  if (/not in list|not found|no such file|missing|does not exist/.test(text) &&
      /model|checkpoint|unet|clip|vae|lora|safetensors|ckpt/.test(text)) {
    return "missing-model";
  }
  if (/node|class_type|object_info|incompatible|version/.test(text)) {
    return "incompatible-version";
  }
  return "engine-error";
}

/* Turn ComfyUI validation/execution detail into one plain sentence.
   Missing model files get named with the file ComfyUI could not find,
   never a raw node_errors dump as the headline. */
function plainComfyDetail(detail) {
  const text = typeof detail === "string" ? detail : JSON.stringify(detail || "");
  const missingFile = text.match(/['"]([^'"]+\.(?:safetensors|ckpt|pt|pth|bin|gguf))['"][^'"]*(?:not in|not found|missing)/i) ||
    text.match(/(?:not in list|missing|not found)[^'"]*['"]([^'"]+\.(?:safetensors|ckpt|pt|pth|bin|gguf))['"]/i) ||
    text.match(/([\w.\-]+\.(?:safetensors|ckpt|pt|pth|bin|gguf))\s+(?:not found|missing|does not exist)/i);
  if (missingFile || classifyComfyError(text) === "missing-model") {
    return "ComfyUI is missing a required model file" +
      (missingFile ? ": " + missingFile[1].split(/[\\/]/).pop() : "") +
      ". Install it in the folder the profile manifest names, then test again. No substitution was made.";
  }
  const messages = [];
  collectStrings(detail, messages);
  const useful = messages.filter(m => m.length > 3 && !/^\d+$/.test(m)).slice(0, 3);
  return useful.length ? useful.join("; ").slice(0, 500) : text.slice(0, 500);
}
function mimeForFile(name) {
  const ext = String(name || "").toLowerCase().split(".").pop();
  return { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
    webp: "image/webp", gif: "image/gif", mp4: "video/mp4",
    webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav",
    flac: "audio/flac", pdf: "application/pdf", stl: "model/stl"
  }[ext] || "application/octet-stream";
}

function createComfyAdapter(options) {
  const opts = options || {};
  const baseUrl = trimSlash(opts.comfyUrl || process.env.ANANSI_COMFY_URL ||
    "http://127.0.0.1:8188");
  const template = opts.workflowTemplate || workflow.loadWorkflowTemplate();
  const templateErrors = workflow.validateWorkflowTemplate(template);
  const timeoutMs = opts.timeoutMs == null
    ? Number(process.env.ANANSI_COURIER_JOB_TIMEOUT_MS || 10 * 60 * 1000)
    : opts.timeoutMs;
  const requestTimeoutMs = opts.requestTimeoutMs == null ? 5000 : opts.requestTimeoutMs;

  function request(pathname, requestOptions) {
    const ro = requestOptions || {};
    return new Promise((resolve, reject) => {
      let target;
      try { target = new URL(baseUrl + pathname); }
      catch (e) { reject(Object.assign(new Error("Invalid ComfyUI URL."), { code: "invalid-package" })); return; }
      const lib = target.protocol === "https:" ? https : http;
      const body = ro.body == null ? null :
        (typeof ro.body === "string" || Buffer.isBuffer(ro.body)
          ? ro.body : JSON.stringify(ro.body));
      const req = lib.request(target, {
        method: ro.method || "GET",
        headers: Object.assign(
          body ? { "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(body) } : {},
          ro.headers || {})
      }, res => {
        const chunks = [];
        res.on("data", c => chunks.push(c));
        res.on("end", () => resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks)
        }));
      });
      req.setTimeout(ro.timeoutMs || requestTimeoutMs, () => {
        req.destroy(Object.assign(new Error("ComfyUI request timed out."),
          { code: "timeout" }));
      });
      req.on("error", err => {
        if (!err.code || err.code === "ECONNREFUSED" || err.code === "ENOTFOUND" ||
            err.code === "EHOSTUNREACH" || err.code === "ECONNRESET") {
          err = Object.assign(new Error("ComfyUI is offline or unreachable at " + baseUrl + "."),
            { code: "engine-offline", cause: err });
        }
        reject(err);
      });
      if (body) req.write(body);
      req.end();
    });
  }
  async function requestJson(pathname, requestOptions) {
    const res = await request(pathname, requestOptions);
    let parsed = null;
    try { parsed = res.body.length ? JSON.parse(res.body.toString("utf8")) : null; }
    catch (e) {
      throw Object.assign(new Error("ComfyUI returned malformed JSON."),
        { code: "malformed-output", status: res.status });
    }
    return { status: res.status, body: parsed, headers: res.headers };
  }

  async function health() {
    const checkedAt = nowIso();
    if (templateErrors.length) {
      return { ok: false, state: "incompatible", checkedAt, comfyUrl: baseUrl,
        error: { code: "incompatible-version",
          message: "Krea workflow template is invalid: " + templateErrors.join("; "),
          retryable: false, engineStateKnown: true },
        workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
          valid: false, errors: templateErrors } };
    }
    try {
      const stats = await requestJson("/system_stats");
      if (stats.status !== 200) {
        return { ok: false, state: "degraded", checkedAt, comfyUrl: baseUrl,
          error: { code: "engine-error",
            message: "ComfyUI system_stats returned HTTP " + stats.status + ".",
            retryable: true, engineStateKnown: true },
          workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
            valid: true, errors: [] } };
      }
      const infoRes = await requestJson("/object_info", { timeoutMs: 15000 });
      if (infoRes.status !== 200 || !infoRes.body || typeof infoRes.body !== "object") {
        return { ok: false, state: "incompatible", checkedAt, comfyUrl: baseUrl,
          error: { code: "incompatible-version",
            message: "ComfyUI object_info was unavailable or malformed.",
            retryable: true, engineStateKnown: true },
          workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
            valid: true, errors: [] } };
      }
      const info = infoRes.body;
      const missingNodes = Array.from(new Set(Object.values(workflow.EXPECTED_NODES)))
        .filter(classType => !info[classType]);
      if (missingNodes.length) {
        return { ok: false, state: "incompatible", checkedAt, comfyUrl: baseUrl,
          error: { code: "incompatible-version",
            message: "ComfyUI is missing required node type(s): " + missingNodes.join(", ") + ".",
            retryable: false, engineStateKnown: true },
          workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
            valid: true, errors: [] } };
      }
      const aspectOptions = optionList(info, "ResolutionSelector", "aspect_ratio");
      if (aspectOptions) {
        const missingAspects = Object.keys(workflow.ASPECT_RATIOS)
          .filter(value => !aspectOptions.includes(value));
        if (missingAspects.length) {
          return { ok: false, state: "incompatible", checkedAt, comfyUrl: baseUrl,
            error: { code: "incompatible-version",
              message: "ComfyUI ResolutionSelector is missing aspect ratio option(s): " +
                missingAspects.join(", ") + ".",
              retryable: false, engineStateKnown: true },
            workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
              valid: true, errors: [] } };
        }
      }
      const checks = [
        ["UNet", optionList(info, "UNETLoader", "unet_name"), workflow.MODEL_STACK.unet],
        ["CLIP", optionList(info, "CLIPLoader", "clip_name"), workflow.MODEL_STACK.clip],
        ["VAE", optionList(info, "VAELoader", "vae_name"), workflow.MODEL_STACK.vae]
      ];
      const missingModels = [];
      const unknownLists = [];
      checks.forEach(([label, list, wanted]) => {
        if (!list) unknownLists.push(label);
        else if (!list.includes(wanted)) missingModels.push(label + ": " + wanted);
      });
      if (missingModels.length) {
        return { ok: false, state: "missing-model", checkedAt, comfyUrl: baseUrl,
          error: { code: "missing-model",
            message: "ComfyUI is missing required model(s): " + missingModels.join("; ") + ". No substitution was made.",
            retryable: false, engineStateKnown: true },
          workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
            valid: true, errors: [] } };
      }
      if (unknownLists.length) {
        return { ok: false, state: "incompatible", checkedAt, comfyUrl: baseUrl,
          error: { code: "incompatible-version",
            message: "ComfyUI did not report model options for: " + unknownLists.join(", ") + ".",
            retryable: true, engineStateKnown: true },
          workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
            valid: true, errors: [] } };
      }
      return { ok: true, state: "ready", checkedAt, comfyUrl: baseUrl,
        system: stats.body && stats.body.system ? {
          os: stats.body.system.os || null,
          comfyuiVersion: stats.body.system.comfyui_version || null
        } : null,
        models: Object.assign({}, workflow.MODEL_STACK),
        workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
          valid: true, errors: [] } };
    } catch (err) {
      return { ok: false, state: err.code === "engine-offline" ? "offline" : "degraded",
        checkedAt, comfyUrl: baseUrl,
        error: { code: err.code || "engine-offline", message: err.message,
          retryable: true, engineStateKnown: err.code !== "timeout" },
        workflow: { id: workflow.WORKFLOW_ID, version: workflow.WORKFLOW_VERSION,
          valid: !templateErrors.length, errors: templateErrors } };
    }
  }

  async function submit(job) {
    const healthResult = await health();
    if (!healthResult.ok) {
      const err = new Error(healthResult.error.message);
      err.code = healthResult.error.code;
      err.retryable = healthResult.error.retryable;
      err.engineStateKnown = healthResult.error.engineStateKnown;
      err.status = 503;
      throw err;
    }
    const prompt = workflow.instantiateWorkflow(template, job.package);
    const res = await requestJson("/prompt", {
      method: "POST",
      body: { prompt, client_id: "anansi-courier-" + job.jobId },
      timeoutMs: 15000
    });
    if (res.status !== 200 || !res.body || !res.body.prompt_id) {
      const detail = res.body && (res.body.error || res.body.node_errors)
        ? JSON.stringify(res.body.error || res.body.node_errors) : "";
      const err = new Error("ComfyUI rejected the workflow" +
        (detail ? ": " + detail.slice(0, 500) : " (HTTP " + res.status + ")."));
      err.code = classifyComfyError(detail);
      if (err.code === "engine-error") err.code = "invalid-package";
      err.retryable = false;
      err.engineStateKnown = true;
      err.status = 502;
      throw err;
    }
    if (res.body.node_errors && Object.keys(res.body.node_errors).length) {
      const err = new Error("ComfyUI reported workflow node errors: " +
        JSON.stringify(res.body.node_errors).slice(0, 500));
      err.code = "incompatible-version";
      err.retryable = false;
      err.engineStateKnown = true;
      err.status = 502;
      throw err;
    }
    return { promptId: String(res.body.prompt_id), queueNumber: res.body.number || null };
  }

  function extractEnhancedPrompt(record, entry) {
    const outputs = (entry && entry.outputs) || {};
    const candidates = [];
    ["30:20", "30:21", "30:16"].forEach(nodeId => {
      if (outputs[nodeId]) collectStrings(outputs[nodeId], candidates);
    });
    const intent = String(record.intentPrompt || "").trim();
    const unique = Array.from(new Set(candidates.map(s => s.trim()).filter(Boolean)));
    const enhanced = unique.filter(s => s !== intent)
      .sort((a, b) => b.length - a.length)[0] || null;
    if (enhanced) {
      record.provenance.enhancedPrompt = enhanced;
      record.provenance.executedPrompt = enhanced;
    } else if (record.provenance.promptEnhance) {
      const warning = "Prompt enhancement was on, but ComfyUI history did not expose the enhanced prompt; enhancement is recorded as an opaque workflow step.";
      if (!record.warnings.includes(warning)) record.warnings.push(warning);
      if (!record.provenance.warnings.includes(warning)) {
        record.provenance.warnings.push(warning);
      }
    }
  }
  function historyFailure(entry) {
    const status = (entry && entry.status) || {};
    const messages = Array.isArray(status.messages) ? status.messages : [];
    for (const message of messages) {
      const kind = Array.isArray(message) ? message[0] : null;
      const detail = Array.isArray(message) ? message[1] : null;
      if (kind === "execution_error" || kind === "execution_interrupted") {
        const text = detail && (detail.exception_message || detail.message ||
          detail.node_type) || kind;
        return { code: kind === "execution_interrupted" ? "cancelled" :
            classifyComfyError(text),
          message: "ComfyUI execution failed: " + String(text).slice(0, 500),
          retryable: true, engineStateKnown: true };
      }
    }
    if (status.status_str === "error") {
      return { code: "engine-error", message: "ComfyUI reported an execution error.",
        retryable: true, engineStateKnown: true };
    }
    return null;
  }
  async function fetchImage(image) {
    const params = new URLSearchParams({
      filename: image.filename || "",
      subfolder: image.subfolder || "",
      type: image.type || "output"
    });
    const res = await request("/view?" + params.toString(), { timeoutMs: 30000 });
    if (res.status !== 200 || !res.body.length) {
      throw Object.assign(new Error("ComfyUI output image could not be fetched."),
        { code: "output-missing", retryable: true, engineStateKnown: true });
    }
    return res.body;
  }
  async function queueState(promptId) {
    try {
      const res = await requestJson("/queue");
      if (res.status !== 200 || !res.body) return null;
      const running = Array.isArray(res.body.queue_running) ? res.body.queue_running : [];
      const pending = Array.isArray(res.body.queue_pending) ? res.body.queue_pending : [];
      const has = list => list.some(item => Array.isArray(item) && String(item[1]) === promptId);
      if (has(running)) return "running";
      if (has(pending)) return "queued";
      return "absent";
    } catch (e) {
      return null;
    }
  }

  async function refresh(record) {
    if (record.profileJob) return refreshProfileJob(record);
    if (isTerminal(record.state)) return record;
    let entry = null;
    try {
      const res = await requestJson("/history/" + encodeURIComponent(record.promptId));
      if (res.status === 200 && res.body && typeof res.body === "object") {
        entry = res.body[record.promptId] || null;
      }
    } catch (err) {
      if (Date.now() - record.startedMs >= timeoutMs) {
        record.state = "timed-out";
        record.finishedAt = nowIso();
        record.durationMs = Date.now() - record.startedMs;
        record.error = { code: "timeout",
          message: "ComfyUI job timed out; engine state is unknown. Status recovery remains available while the courier is running.",
          retryable: true, engineStateKnown: false };
      }
      return record;
    }
    if (entry) {
      extractEnhancedPrompt(record, entry);
      const outputs = entry.outputs || {};
      const saveOutput = outputs["29"] || {};
      const images = Array.isArray(saveOutput.images) ? saveOutput.images : [];
      if (images.length) {
        try {
          const bytes = await fetchImage(images[0]);
          const dims = pngDimensions(bytes);
          record.content = bytes;
          record.take = {
            takeId: record.takeId,
            kind: "image",
            mimeType: "image/png",
            width: dims ? dims.width : null,
            height: dims ? dims.height : null,
            fileSize: bytes.length,
            contentHash: crypto.createHash("sha256").update(bytes).digest("hex"),
            warnings: []
          };
          if (dims) {
            record.provenance.width = dims.width;
            record.provenance.height = dims.height;
          }
          record.state = "succeeded";
          record.finishedAt = nowIso();
          record.durationMs = Date.now() - record.startedMs;
          record.error = null;
          return record;
        } catch (err) {
          record.state = "failed";
          record.finishedAt = nowIso();
          record.durationMs = Date.now() - record.startedMs;
          record.error = { code: err.code || "output-missing", message: err.message,
            retryable: true, engineStateKnown: true };
          return record;
        }
      }
      const failure = historyFailure(entry);
      if (failure) {
        record.state = failure.code === "cancelled" ? "cancelled" : "failed";
        record.finishedAt = nowIso();
        record.durationMs = Date.now() - record.startedMs;
        record.error = failure;
        return record;
      }
      const status = entry.status || {};
      if (status.completed === true || status.status_str === "success") {
        record.state = "failed";
        record.finishedAt = nowIso();
        record.durationMs = Date.now() - record.startedMs;
        record.error = { code: "output-missing",
          message: "ComfyUI completed without a SaveImage output.",
          retryable: true, engineStateKnown: true };
        return record;
      }
    }
    const queued = await queueState(record.promptId);
    if (queued === "absent" && record.cancelRequested) {
      record.state = "cancelled";
      record.finishedAt = nowIso();
      record.durationMs = Date.now() - record.startedMs;
      record.error = { code: "cancelled",
        message: "ComfyUI job is no longer queued or running after cancellation was requested.",
        retryable: true, engineStateKnown: true };
      return record;
    }
    if (Date.now() - record.startedMs >= timeoutMs) {
      record.state = "timed-out";
      record.finishedAt = nowIso();
      record.durationMs = Date.now() - record.startedMs;
      record.error = { code: "timeout",
        message: "ComfyUI job timed out; engine state is unknown. Status recovery remains available while the courier is running.",
        retryable: true, engineStateKnown: false };
      return record;
    }
    record.state = queued === "queued" ? "queued" : "running";
    return record;
  }

  /* Engine Profile test: submit the supplied graph directly. No Krea
     template health gate — an arbitrary profile (Flux, FrankFlux, cheese)
     must not fail because Krea models are absent. ComfyUI's own validation
     is the authority; its errors surface plain. */
  async function submitProfileTest(test) {
    const res = await requestJson("/prompt", {
      method: "POST",
      body: { prompt: test.graph, client_id: "anansi-profile-test-" + test.id },
      timeoutMs: 15000
    });
    const nodeErrors = res.body && res.body.node_errors;
    if (res.status !== 200 || !res.body || !res.body.prompt_id ||
        (nodeErrors && Object.keys(nodeErrors).length)) {
      const detail = nodeErrors && Object.keys(nodeErrors).length
        ? nodeErrors : (res.body && res.body.error) || ("HTTP " + res.status);
      const err = new Error("ComfyUI rejected the profile workflow: " +
        plainComfyDetail(detail));
      err.code = classifyComfyError(JSON.stringify(detail));
      if (err.code === "engine-error") err.code = "invalid-package";
      err.retryable = false;
      err.engineStateKnown = true;
      err.status = 502;
      throw err;
    }
    return { promptId: String(res.body.prompt_id), queueNumber: res.body.number || null };
  }
  function profileOutputFiles(entry, outputNodeId) {
    const outputs = (entry && entry.outputs) || {};
    const collect = nodeOut => {
      const files = [];
      ["images", "audio", "video", "gifs", "files"].forEach(kind => {
        (Array.isArray(nodeOut && nodeOut[kind]) ? nodeOut[kind] : [])
          .forEach(f => { if (f && f.filename) files.push(f); });
      });
      return files;
    };
    if (outputNodeId != null && outputs[String(outputNodeId)]) {
      const named = collect(outputs[String(outputNodeId)]);
      if (named.length) return named;
    }
    for (const nodeOut of Object.values(outputs)) {
      const files = collect(nodeOut);
      if (files.length) return files;
    }
    return [];
  }
  async function refreshProfileTest(record) {
    if (isTerminal(record.state) || record.state === "timed-out") return record;
    let entry = null;
    try {
      const res = await requestJson("/history/" + encodeURIComponent(record.promptId));
      if (res.status === 200 && res.body && typeof res.body === "object") {
        entry = res.body[record.promptId] || null;
      }
    } catch (err) {
      if (Date.now() - record.startedMs >= timeoutMs) {
        record.state = "timed-out";
        record.finishedAt = nowIso();
        record.durationMs = Date.now() - record.startedMs;
        record.error = { code: "timeout",
          message: "Profile test timed out; engine state is unknown.",
          retryable: true, engineStateKnown: false };
      }
      return record;
    }
    if (entry) {
      const files = profileOutputFiles(entry, record.outputNodeId);
      if (files.length) {
        try {
          const bytes = await fetchImage(files[0]);
          record.content = bytes;
          record.state = "succeeded";
          record.finishedAt = nowIso();
          record.durationMs = Date.now() - record.startedMs;
          record.error = null;
          record.result = {
            contentUrl: "/v1/profile-tests/" + encodeURIComponent(record.id) + "/content",
            fileName: files[0].filename,
            mimeType: mimeForFile(files[0].filename),
            fileSize: bytes.length,
            durationMs: record.durationMs,
            comfyPromptId: record.promptId
          };
          return record;
        } catch (err) {
          record.state = "failed";
          record.finishedAt = nowIso();
          record.durationMs = Date.now() - record.startedMs;
          record.error = { code: err.code || "output-missing", message: err.message,
            retryable: true, engineStateKnown: true };
          return record;
        }
      }
      const failure = historyFailure(entry);
      if (failure) {
        record.state = failure.code === "cancelled" ? "cancelled" : "failed";
        record.finishedAt = nowIso();
        record.durationMs = Date.now() - record.startedMs;
        record.error = { code: failure.code,
          message: "ComfyUI execution failed: " +
            plainComfyDetail(failure.message.replace(/^ComfyUI execution failed: /, "")),
          retryable: true, engineStateKnown: true };
        return record;
      }
      const status = entry.status || {};
      if (status.completed === true || status.status_str === "success") {
        record.state = "failed";
        record.finishedAt = nowIso();
        record.durationMs = Date.now() - record.startedMs;
        record.error = { code: "output-missing",
          message: "ComfyUI completed without an output file from the profile's output node.",
          retryable: true, engineStateKnown: true };
        return record;
      }
    }
    const queued = await queueState(record.promptId);
    if (Date.now() - record.startedMs >= timeoutMs) {
      record.state = "timed-out";
      record.finishedAt = nowIso();
      record.durationMs = Date.now() - record.startedMs;
      record.error = { code: "timeout",
        message: "Profile test timed out; engine state is unknown.",
        retryable: true, engineStateKnown: false };
      return record;
    }
    record.state = queued === "queued" ? "queued" : "running";
    return record;
  }

  /* Engine Profile job (slice 3): same graph submit/poll as a profile
     test, but the result lands in job/take shape for Gallery Review. */
  async function refreshProfileJob(record) {
    await refreshProfileTest(record);
    if (record.state === "succeeded" && record.content && !record.take) {
      const dims = pngDimensions(record.content);
      record.take = {
        takeId: record.takeId, kind: "image",
        mimeType: (record.result && record.result.mimeType) || "image/png",
        width: dims ? dims.width : null,
        height: dims ? dims.height : null,
        fileSize: record.content.length,
        contentHash: crypto.createHash("sha256").update(record.content).digest("hex"),
        warnings: []
      };
      if (dims) { record.provenance.width = dims.width; record.provenance.height = dims.height; }
      record.provenance.comfyPromptId = record.promptId;
      record.provenance.durationMs = record.durationMs;
    }
    return record;
  }

  async function cancel(record) {
    await refresh(record);
    if (isTerminal(record.state)) return record;
    const queued = await queueState(record.promptId);
    record.cancelRequested = true;
    try {
      if (queued === "queued") {
        await requestJson("/queue", { method: "POST",
          body: { delete: [record.promptId] } });
      } else {
        await requestJson("/interrupt", { method: "POST", body: {} });
      }
    } catch (err) {
      const warning = "Cancellation was requested, but ComfyUI did not confirm it: " + err.message;
      if (!record.warnings.includes(warning)) record.warnings.push(warning);
      return record;
    }
    const warning = "Cancellation requested from ComfyUI; confirmation is pending status recovery.";
    if (!record.warnings.includes(warning)) record.warnings.push(warning);
    await refresh(record);
    return record;
  }

  return { adapterId: ADAPTER_ID, adapterVersion: ADAPTER_VERSION,
    baseUrl, timeoutMs, health, submit, refresh, cancel,
    submitProfileTest, refreshProfileTest, refreshProfileJob };
}

module.exports = { createComfyAdapter, pngDimensions, classifyComfyError,
  plainComfyDetail, mimeForFile, ADAPTER_ID, ADAPTER_VERSION };
