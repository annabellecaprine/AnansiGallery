"use strict";
/* ComfyUI Krea workflow v1 mapping/validation.
   This module only templates Bradley's exported API workflow as data.
   It does not call ComfyUI; the real adapter is a later slice. */
const fs = require("fs");
const path = require("path");

const WORKFLOW_ID = "gallery-krea-v1";
const WORKFLOW_VERSION = "1";
const EXPECTED_NODES = {
  "29": "SaveImage",
  "49": "ResolutionSelector",
  "30:3": "KSampler",
  "30:10": "UNETLoader",
  "30:11": "CLIPLoader",
  "30:12": "VAELoader",
  "30:15": "LoraLoaderModelOnly",
  "30:19": "PrimitiveStringMultiline",
  "30:20": "PreviewAny",
  "30:21": "ComfySwitchNode",
  "30:23": "PrimitiveBoolean",
  "30:24": "PrimitiveBoolean",
  "30:27": "StringConcatenate"
};
/* Exact ResolutionSelector combo values in ComfyUI comfy-core.
   Dimensions mirror its execute(): megapixels * 1024^2 total pixels,
   distributed by ratio and rounded to the workflow multiple (8). */
const ASPECT_RATIOS = {
  "1:1 (Square)": [1, 1],
  "2:3 (Portrait Photo)": [2, 3],
  "3:2 (Photo)": [3, 2],
  "3:4 (Portrait Standard)": [3, 4],
  "4:3 (Standard)": [4, 3],
  "9:16 (Portrait Widescreen)": [9, 16],
  "16:9 (Widescreen)": [16, 9],
  "21:9 (Ultrawide)": [21, 9]
};
const DEFAULT_ASPECT_RATIO = "1:1 (Square)";
function isSupportedAspectRatio(value) {
  return Object.prototype.hasOwnProperty.call(ASPECT_RATIOS, value);
}
function dimensionsForAspectRatio(value, megapixels) {
  if (!isSupportedAspectRatio(value)) return null;
  const mp = Number(megapixels == null ? 1 : megapixels);
  if (!isFinite(mp) || mp < 0.1 || mp > 16) return null;
  const ratio = ASPECT_RATIOS[value];
  const scale = Math.sqrt((mp * 1024 * 1024) / (ratio[0] * ratio[1]));
  return {
    width: Math.round(ratio[0] * scale / 8) * 8,
    height: Math.round(ratio[1] * scale / 8) * 8
  };
}
const MODEL_STACK = {
  unet: "krea2_turbo_fp8_scaled.safetensors",
  clip: "Huihui-Qwen3-VL-4B-Instruct-abliterated.safetensors",
  vae: "qwen_image_vae.safetensors"
};

function loadWorkflowTemplate(file) {
  const target = file || path.join(__dirname, "krea-workflow-v1.json");
  return JSON.parse(fs.readFileSync(target, "utf8"));
}
function validateWorkflowTemplate(workflow) {
  const errors = [];
  if (!workflow || typeof workflow !== "object" || Array.isArray(workflow)) {
    return ["workflow template is not an object"];
  }
  for (const [id, classType] of Object.entries(EXPECTED_NODES)) {
    const node = workflow[id];
    if (!node) errors.push("missing node " + id);
    else if (node.class_type !== classType) {
      errors.push("node " + id + " is " + node.class_type + ", expected " + classType);
    }
  }
  if (!errors.length) {
    if (workflow["30:10"].inputs.unet_name !== MODEL_STACK.unet) errors.push("unexpected UNet model");
    if (workflow["30:11"].inputs.clip_name !== MODEL_STACK.clip) errors.push("unexpected CLIP model");
    if (workflow["30:12"].inputs.vae_name !== MODEL_STACK.vae) errors.push("unexpected VAE model");
  }
  return errors;
}
function instantiateWorkflow(template, jobPackage) {
  const errors = validateWorkflowTemplate(template);
  if (errors.length) throw new Error("Invalid Krea workflow v1: " + errors.join("; "));
  const pkg = jobPackage || {};
  const intent = pkg.intent || {};
  const render = pkg.render || {};
  const comfy = ((pkg.engineOptions || {}).comfyui) || {};
  if (!String(intent.prompt || "").trim()) throw new Error("intent.prompt is required");
  const workflow = JSON.parse(JSON.stringify(template));
  workflow["30:19"].inputs.value = String(intent.prompt);
  workflow["30:24"].inputs.value = comfy.promptEnhance === true;
  workflow["30:23"].inputs.value = comfy.loraEnabled === true;
  workflow["30:27"].inputs.string_b = comfy.loraEnabled === true
    ? String(comfy.loraTrigger || "") : "";
  if (comfy.loraEnabled === true && comfy.loraName) {
    workflow["30:15"].inputs.lora_name = String(comfy.loraName);
    workflow["30:15"].inputs.strength_model = Number(comfy.loraStrength || 0);
  }
  const aspectRatio = String(render.aspectRatio || DEFAULT_ASPECT_RATIO);
  if (!isSupportedAspectRatio(aspectRatio)) {
    throw new Error("Unsupported aspectRatio: " + aspectRatio);
  }
  const megapixels = Number(render.megapixels == null ? 1 : render.megapixels);
  if (!dimensionsForAspectRatio(aspectRatio, megapixels)) {
    throw new Error("Unsupported megapixels: " + render.megapixels);
  }
  workflow["49"].inputs.aspect_ratio = aspectRatio;
  workflow["49"].inputs.megapixels = megapixels;
  workflow["30:3"].inputs.seed = Number(render.seed || 0);
  return workflow;
}
module.exports = {
  WORKFLOW_ID, WORKFLOW_VERSION, EXPECTED_NODES, MODEL_STACK,
  ASPECT_RATIOS, DEFAULT_ASPECT_RATIO, isSupportedAspectRatio,
  dimensionsForAspectRatio,
  loadWorkflowTemplate, validateWorkflowTemplate, instantiateWorkflow
};
