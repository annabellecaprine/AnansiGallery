# Engine Profiles setup — one canonical checklist

For your Comfy/GPU computer (whatever you call it) and any model ComfyUI
can run. This is the single set of instructions linked from Gallery
(Art Department → 🧪 Engine Profiles) and Dashboard Settings →
Engine Profiles. Both screens read and write the same shared registry
(`anansi-engine-profiles`); set up in whichever place you already are.

## 1. Prove it in ComfyUI first

1. On your Comfy/GPU computer, open ComfyUI and build or load the workflow.
2. Run it once in ComfyUI and confirm it produces the result you expect.
   A failure after import is then ours to own, not the workflow's.
3. Export it with **Save (API Format)** — not the visual workflow save.
   Optionally screenshot the node graph as a visual map image.

## 2. Requirements live on your GPU computer

The profile derives a requirements manifest from the workflow's file
inputs and names where each file belongs, for example
`FrankFlux.safetensors → models/loras/` and checkpoints →
`models/checkpoints/`. Large model files travel however you like
(Drive, Dropbox, sneakernet); the profile itself is small JSON.
ComfyUI stays private on your GPU computer at `127.0.0.1:8188` — never
port-forward it. Only the courier (port 8765) is reachable, owner
pairing token required.

## 3. Add the profile (Gallery or Dashboard, same registry)

- **Gallery:** Art Department → 🧪 Engine Profiles → + Add profile.
- **Dashboard:** Settings → Engine Profiles → + Add profile.

Name it, pick the type (standard emoji tag: 🖼 image, 🎵 music,
🧪 training, 🔍 upscale, 🧩 embed, 🎬 video, 📄 document, 🖨 print,
🧀 future/generic), upload the Workflow API JSON, optionally attach
the visual map, confirm or reassign the auto-detected slots (positive
prompt traced through the sampler, seed, size, LoRA strength, output;
unmapped values stay frozen at their exported values), then **Save
profile**. It starts **○ Assumed working**.

## 4. Short test, then run

Click **▶ Test generation** on the profile card. A short test graph
(small capped size, apple prompt) runs through the courier on your
GPU computer. Only a returned image flips the card to
**✓ Confirmed working** on this machine, with a timestamp; every
failure stays assumed with the plain error named (missing model file,
courier offline, wrong pairing token). Confirmed is per machine —
the same profile on another computer is assumed until tested there.

Then generate for real: in Gallery the profile is already selected in
the Open Builder / Prompt Builder picker after saving here, and queue
items can switch profiles at send-to-build. Takes are stamped with
the profile name and version in provenance. No profile chosen means
the default 🎨 Krea 2 Turbo lane, unchanged.

## Troubleshooting

- **"Save (API Format)" error:** you exported the visual workflow.
- **Missing model file:** the error names the file; put it in the
  folder the requirements manifest names, on your GPU computer.
- **Courier offline / unauthorized:** start the courier
  (`node courier/server.js --adapter comfy`) on your GPU computer and
  check the Courier URL + pairing token in Gallery bridge settings.
- **Assumed working warning:** normal until a test passes on this
  machine; generation still runs the profile graph and fails plainly
  if something is missing — nothing is silently substituted.
