# Anansi local courier

Disposable localhost Node courier for the Gallery → Krea bridge contract.
Adapter selection is explicit:

- **Mock adapter (default):** validates/templates `krea-workflow-v1.json`
  as data and returns a 1×1 PNG fixture. ComfyUI is not called.
- **Real ComfyUI adapter:** `--adapter comfy` or
  `ANANSI_COURIER_ADAPTER=comfy`. Submits the templated Krea workflow to
  ComfyUI, polls history/queue, fetches the SaveImage output, and captures
  enhanced-prompt evidence from history when ComfyUI exposes it.

## Run: mock

From the repository root:

```powershell
node courier/server.js --serve-gallery
```

## Run: real ComfyUI

Start ComfyUI first. Then, from the repository root:

```powershell
node courier/server.js --serve-gallery --adapter comfy
```

Open `http://127.0.0.1:8765/` for Gallery; the same process serves the
bridge API. No Python/static server is needed. Omit `--serve-gallery` to run
only the API. Test with a minimal/test library first.

Defaults:

- Courier URL: `http://127.0.0.1:8765`
- Pairing token: `mock-local` (test only)
- ComfyUI URL: `http://127.0.0.1:8188`
- Job timeout: 10 minutes

Overrides:

```powershell
$env:ANANSI_COURIER_PORT = "8765"
$env:ANANSI_COURIER_TOKEN = "choose-a-local-token"
$env:ANANSI_COMFY_URL = "http://127.0.0.1:8188"
$env:ANANSI_COURIER_JOB_TIMEOUT_MS = "600000"
node courier/server.js --serve-gallery --adapter comfy
```

In Gallery, open **Build queue**, set the courier URL/token in **Local
generation bridge**, save, and run the health check. Health names the active
adapter and, for real ComfyUI, verifies the workflow template, required node
types, and the exact Krea model stack. Missing models or offline ComfyUI are
explicit failures; no model substitution is made.

## Aspect ratio

The bridge panel has a default aspect ratio, and each planned queue item can
override it in its generation row or Queue Edit. Choices are the exact
ComfyUI `ResolutionSelector` values at 1.0 megapixel: 1:1 Square
(1024×1024), 3:4 Portrait (888×1184), 2:3 Portrait (840×1256), 9:16 Portrait
(768×1368), 4:3 Landscape (1184×888), 3:2 Landscape (1256×840), 16:9
Landscape (1368×768), and 21:9 Ultrawide (1568×672).

For seated or full-body character prompts, start with **3:4 Portrait** (or
2:3 for more headroom). Square framing can crop heads even when the prompt
says “full body,” because the model tries to fit feet, furniture, and torso
into 1:1. Aspect and requested dimensions are recorded in provenance; mock
takes remain a 1×1 fixture and say so through their actual take dimensions.

## Ownership

The courier is not an owner. It keeps only transient in-memory job receipts
and staged output bytes until Gallery fetches them, never writes into the
Gallery catalogue root, and does not log prompts, tokens, private paths, or
image data. Gallery owns the generation ledger, staging, trash, provenance,
and canonical assets.
