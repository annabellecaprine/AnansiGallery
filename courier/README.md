# Anansi local courier

Disposable localhost Node courier for the Gallery → Krea bridge contract.
Adapter selection is explicit:

- **Mock adapter (default):** validates/templates `krea-workflow-v1.json`
  as data and returns a 1×1 PNG fixture. ComfyUI is not called.
- **Real ComfyUI adapter:** `--adapter comfy` or
  `ANANSI_COURIER_ADAPTER=comfy`. Submits the templated Krea workflow to
  ComfyUI, polls history/queue, fetches the SaveImage output, and captures
  enhanced-prompt evidence from history when ComfyUI exposes it.
- **Engine Profile tests:** `POST /v1/profile-tests` submits an arbitrary
  profile graph directly to ComfyUI (owner pairing token only — guests must
  never reach it through Transport); `GET /v1/profile-tests/:id` polls,
  `GET /v1/profile-tests/:id/content` serves the output file. Mock adapter
  answers 503 and never fakes a result.
- **Engine Profile jobs (slice 3):** `POST /v1/jobs` with
  `package.engineOptions.comfyui.profile {id,name,version,capability:"image",graph,outputNodeId,manifest}`
  and `selection.registryEntryId` naming the profile id runs that graph
  for a real Gallery take (same owner-token gate; mock answers 503
  `profile-jobs-require-comfy`). No profile in the envelope = the fixed
  Krea lane, unchanged. Take provenance stamps profile id/name/version.

## Bridge setup / rebuild checklist

Canonical in-app copy: **Build queue → Local generation bridge →
🧭 Bridge setup / rebuild instructions**. If the bridge falls over, rebuild
from this checklist.

### Prerequisites

- Node.js installed on your Comfy/GPU computer.
- ComfyUI installed on your Comfy/GPU computer with the Krea 2 Turbo model stack available.
- Keep ComfyUI private on your Comfy/GPU computer at `127.0.0.1:8188`. Do not port-forward
  ComfyUI; expose only the courier on your LAN when needed.

### 1. Get or update AnansiGallery on your Comfy/GPU computer

```powershell
git clone https://github.com/annabellecaprine/AnansiGallery.git
cd AnansiGallery
# Already cloned? Update instead:
# git pull --ff-only
```

Zip warning: extracted zips often create a nested folder such as
`AnansiGallery-main-aspect\AnansiGallery-main-aspect\courier\server.js`.
Run commands from the inner folder that contains `index.html` and
`courier\server.js`.

### 2. Start ComfyUI, then the courier

Start ComfyUI first and leave it running. Then choose one courier mode.

Same machine only:

```powershell
node courier/server.js --serve-gallery --adapter comfy
```

Open `http://127.0.0.1:8765/`. Courier URL is `http://127.0.0.1:8765`; the
test token `mock-local` is acceptable only on localhost.

Desktop Gallery → GPU-computer generation (LAN), run on your GPU computer:

```powershell
$env:ANANSI_COURIER_HOST = "0.0.0.0"
$env:ANANSI_COURIER_TOKEN = "choose-a-real-token"
node courier/server.js --serve-gallery --adapter comfy
```

Never use `mock-local` on the LAN. Replace `choose-a-real-token` with a real
token and use that same token in desktop Gallery.

Find your GPU computer LAN IP:

```powershell
ipconfig
```

Use your GPU computer IPv4 address, for example `192.168.1.50`. If Windows Firewall
asks, allow Node on **Private** networks only. On the desktop, set Courier
URL to `http://<GPU-computer-IP>:8765` (for example `http://192.168.1.50:8765`) and
enter the real token.

Mock adapter, for contract testing without ComfyUI:

```powershell
node courier/server.js --serve-gallery
```

Mock is the default; real ComfyUI requires `--adapter comfy` or
`ANANSI_COURIER_ADAPTER=comfy`. Omit `--serve-gallery` to run only the API.
No Python/static server is needed.

Defaults and overrides:

- Courier URL: `http://127.0.0.1:8765`
- Pairing token: `mock-local` (localhost test only)
- ComfyUI URL: `http://127.0.0.1:8188`
- Job timeout: 10 minutes

```powershell
$env:ANANSI_COURIER_PORT = "8765"
$env:ANANSI_COMFY_URL = "http://127.0.0.1:8188"
$env:ANANSI_COURIER_JOB_TIMEOUT_MS = "600000"
```

### 3. Connect Gallery and generate

1. Open **Build queue → Local generation bridge**.
2. Enter Courier URL and pairing token, then click **Save bridge config**.
3. Click **Check courier health**. It should name the real ComfyUI adapter
   and workflow, and verify required node types and the exact Krea model
   stack. Missing models or offline ComfyUI are explicit failures; no model
   substitution is made.
4. Set **Default aspect ratio** to **3:4 Portrait** for seated/full-body
   work; use 2:3 for more headroom. Each queue item can override aspect in
   its generation row or Queue Edit.
5. On a planned item, click **Generate locally**, or use **Generate
   selected locally** / **Generate all visible planned locally** for batch
   send. Selected means checked items; all visible respects the current
   status filter and build list. Batch submissions go one by one, ComfyUI
   serializes the work, and each item keeps its own job, take, aspect,
   preset metadata, and provenance. Done/skipped/already-running items are
   skipped with reasons in the durable batch summary. Review staged takes,
   inspect provenance, then Accept or Reject. Rejected takes go to
   generation trash for 30 days.

Manual fallback: if the courier or ComfyUI is down, Gallery still works. Use
Copy prompt, generate manually, then import/match the image in Build queue.

### Troubleshooting

- **Unauthorized / missing or incorrect pairing token:** token in Gallery
  must exactly match `ANANSI_COURIER_TOKEN` on your GPU computer. Save bridge
  config, then health-check again.
- **Cannot find module ... courier\server.js:** you are in the outer
  extracted folder. `cd` into the inner repo folder containing
  `courier\server.js`.
- **Courier offline/unreachable:** confirm the courier PowerShell window is
  still running, the URL/IP is current, and Windows Firewall allows Node on
  Private networks.
- **ComfyUI offline or missing model:** start ComfyUI on your GPU computer and
  confirm the exact Krea model stack loads. The bridge fails explicitly; it
  does not substitute another model.
- **Head cropped:** switch the item or bridge default to 3:4 Portrait, or
  2:3 for more headroom. Square framing can crop heads even with “full
  body” wording.
- **Stale take:** the queue item changed after generation. Review the
  source, then regenerate or accept only if the old take is still intended.
- **Gallery page looks old after a push:** wait for GitHub Pages to refresh,
  then hard-refresh the browser. Restart the courier on your GPU computer from updated code
  when courier files changed.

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
