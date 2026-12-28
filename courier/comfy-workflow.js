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
  workflow["49"].inputs.aspect_ratio = String(render.aspectRatio || "1:1 (Square)");
  workflow["49"].inputs.megapixels = Number(render.megapixels || 1);
  workflow["30:3"].inputs.seed = Number(render.seed || 0);
  return workflow;
}
module.exports = {
  WORKFLOW_ID, WORKFLOW_VERSION, EXPECTED_NODES, MODEL_STACK,
  loadWorkflowTemplate, validateWorkflowTemplate, instantiateWorkflow
};
