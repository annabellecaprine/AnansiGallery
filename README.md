# AnansiGallery

A standalone personal artwork library for organizing, browsing, retrieving and
tracking reusable visual assets — character illustrations, alternate wardrobes,
team portraits and project artwork — without growing AnansiForge or its backups.

Artwork lives as ordinary image files in a user-selected local folder, organized
in nested directories. A lightweight JSON catalogue manifest inside that folder
is the source of truth; each asset may also carry an optional hosted image URL,
its generation prompt, and a reusable generation recipe preset.

**Status:** V1 specification decided (December 25, 2026). The storage spike
passed all eight steps in Chrome on GitHub Pages — folder pick, manifest
write/read, thumbnail, trash/restore, rotating backup, and reconnect after
reload with permission persisting. The current `index.html` is the vertical
slice test build: universes, characters with the five default categories,
character-by-character audit import with rename-on-import and recipe presets,
browse/preview, and catalogue backups. Slice 2.5 bulk import/assignment and slice 3 ensembles/projects are in:
staging Inbox, triage with character/ensemble/project destinations,
additional placements and depicted cast. Slice 4 retrieval is in: global
search, combinable asset filters, roster filters, category-coverage matrix,
and Known Generation Issues list. Slice 5 hardening completes V1: trash
purge/restore, folder-moving renames, universe merge, and a Maintenance view
(missing-file relink, orphans, thumbnail repair, near-duplicates, integrity,
backup verification). The Section 7 safety slice adds serialized saves and a global file-operation gate, rollback on every file-moving path, the last 10 timestamped catalogue backups as `.json.gz` generations with generation-ledger copy + hash manifest (raw fallback when CompressionStream unavailable, plus raw `catalogue.bak1.json`), corrupt-manifest recovery, verified file moves, persisted undo, and modal focus safety. A one-way AnansiForge roster importer (preview, universe
mapping, Appearance → Base Description) seeds characters from a Forge backup;
Stories and Launch Pad releases can also become empty Project shells (name,
universe, description, cast links — no images; artwork keeps its normal
import path). Launch Pad Release iterations ("X (Release #1)") are filtered
as duplicates when X already has a Story or Project in the same universe
(cast merges into that shell; an unmatched Release imports under its base
name), with an opt-in to import them separately. The Projects list supports
multi-select (checkboxes, select-all-visible, Shift ranges) and batch delete
behind a typed `DELETE` confirmation with exact counts; primary assets
return to the Inbox, and a restore entry plus persisted undo can bring the
batch back. Navigation is grouped by job: 📚 Library / Collections
(Characters, Ensembles, Projects, Wardrobe, Search, Inbox), ✨ Create
(Prompt Builder, Build queue), and 🩺 Audit (Coverage, Profile readiness,
Prompt migration, Known issues, Duplicate names, Maintenance). The
🌐 Universe filter sits below navigation with All characters first, then
universes A–Z (case-insensitive), then Unassigned; picking a universe opens
its Characters / Ensembles / Projects tab view with counts, remembering
the last-used tab. Duplicate/likely-duplicate names across characters and
projects (exact, normalized, and similar tiers; cross-kind groups flagged)
are badged on cards, filterable and sortable ("Duplicates first") in both
lists, and reviewable side-by-side under Duplicate names in the sidebar;
"Not duplicates" pairs persist in the catalogue. Detection only — nothing
auto-merges or deletes. A prompt-completion light on character and project
cards (● Prompt needed / ✓ ● Prompt done, icon + text) is derived from
primary-asset prompt text — filling prompts flips it automatically — with a
manual override toggle on each card (and "Use automatic" on the detail page)
for records whose prompt lives elsewhere. "Needs prompt only" filter,
"Prompt needed first" sort, and a done/total progress readout in both lists
(remaining count also badged in the sidebar) support prompt backfill passes.
Records with no artwork show "○ No art yet"; records whose artwork is all
reference placements show "○ Reference art only (filled/total prompts)" —
prompts tracked on the primary record. Both are excluded from prompt
progress (never "0/0"). The character page opens with a sticky action bar and
an all-images editor — every category's images together with per-image prompt
editing, prompt light, and a Category dropdown that changes outfit type
(Costume → Casual, file moves with the primary) — so image editing no longer
lives at the bottom of the page or category by category. Import panels are
labeled "Import NEW image files" to distinguish adding files from changing an
existing image's category. Remove-from-collection, delete-record-only, and
trash-file are labeled with their consequences; Maintenance counts all
trash/deleted accumulation in one place and can clear restore records without
touching files. Prompt Builder slice 1 (spec v1.0) adds the additive
prompt-component schema — `character.promptProfile` (Appearance /
Signature / Palette), `recipe.promptTemplate` (Opening / Composition &
Style / Avoid), `asset.promptParts` provenance, and global
universe-taggable `catalogue.promptPresets` — with a Prompt profile
editor high on the character page (✓ Filled / ○ Empty badges) and
template fields in the recipe dialog. Spec v1.1 replaces per-category
attire/grooming with `promptProfile.outfits[]`: any number of named,
described, selectable outfits per character (classic/modern variants,
seasonal casuals), each with its own grooming, tags, an optional
category tag used only for filtering, and at most one ★ Default. The
outfit list editor supports add/delete (confirmed), reorder, default
toggle, and category filter chips with counts; structural edits save
the whole profile through the gated mutate path, preserving unsaved
identity edits. Legacy `attireByCategory`/`groomingByCategory` maps
migrate into outfits on load (`legacy-<categoryId>`, named
"<Category> outfit", source `migrated`) and are dropped. `asset.prompt`
remains the canonical assembled string; old catalogues load unchanged
and malformed additive data is dropped on load. Spec v1.2 adds
wardrobe scopes — three levels of wardrobe: 🌐 Universal and
👥 Team / Organization outfits in `catalogue.wardrobe[]` (team outfits
scoped by `ensembleIds` and/or `universeIds`), alongside
👤 Character-specific `promptProfile.outfits[]`. A Wardrobe view
(sidebar, under 📚 Library / Collections) manages the shared levels; each
character page lists applicable shared wardrobe read-only (selectable
reference + copy) under their prompt profile. Name resolution for the
builder is character-specific > team > universal, with shadowing
spelled out in the UI. Bradley's five universal starters (Tuxedo,
Little black dress, Business suit, Pajamas, Evening gown) seed only
when `wardrobe` is absent; they are ordinary editable/deletable
entries and deleting all of them sticks (explicit `[]` never
reseeds). Outfit cards are density-collapsed by default to a one-line
summary (name, scope icon+text, category, tags) on the Wardrobe page,
the character outfit list, and applicable shared wardrobe — click to
expand and edit, with expand-all/collapse-all per surface. The
Wardrobe page adds a sticky search/scope/category toolbar, sticky
section headers, and a list/grid toggle (expanded cards span the
grid). Collapsing, filtering, and layout changes apply in place
without rerendering, and card bodies stay in the DOM, so unsaved
edits in collapsed or filtered-out cards are still collected on
gated save. Slice 2 adds prompt migration: a deterministic heuristic
splitter (Appearance → "Wearing…" attire → pose/setting, style tail
recognized; opening style prefixes — including a leading
". portrait. comic book art" fragment, recorded as Style — and
garment-sentence attire without a "Wearing…" marker handled, with
posture sentences opening the scene and a hat/helmet/hood inside
Appearance flagged for Signature/Attire review rather than moved)
proposes a consensus Appearance, named outfits per category, and
per-image pose/setting (placeholder prompts such as "GPT"/"Unknown"
or very short stubs are ignored for consensus and proposals; a
placeholder-only character proposes blank Appearance at low
confidence), reviewed character-by-character in the
🔀 Prompt migration view (sidebar badge shows remaining). Confidence
is icon+text with flags spelled out; outfit/asset cards are collapsed
by default. Accept merges into any existing profile without
duplicating outfits and writes `asset.promptParts` provenance through
the gated save; skip leaves the character untouched. Review progress
persists in `catalogue.promptMigration.reviewed`, so the queue
resumes where it stopped; skipped characters can be revisited and
progress reset without deleting written profiles. `asset.prompt` is
canonical and never altered by migration. Slice 3 adds the manual
single-character 🧩 Prompt Builder (dedicated view; sidebar ✨ Create, character
page sticky bar, and Coverage missing-cell 🧩 Build entries — a
Coverage entry preselects the best-scope outfit tagged for that
category): search/pick character, recipe (Opening / Composition /
Avoid), and outfit grouped 👤 character-specific / 👥 team /
🌐 universal with same-name shadowed outfits flagged ⚠ and
unselectable (character > team > universal), plus pose/setting from
global presets or free text with save-as-preset (gated save, duplicate
detection). Assembly follows the recipe `assemblyOrder` (omitted
fields appended in default order, never dropped; attire gains
"Wearing", palette/avoid are labeled, every segment ends as a
sentence) with a live preview, character count, and missing-field
warnings. Copy sends the assembled prompt to the clipboard; Save
planned generation writes an additive `catalogue.plannedGenerations[]`
record (prompt, character/category/recipe/outfit refs, pose/setting,
status `planned`) through the gated save — queue management is
slice 5, LLM polish slice 6. Slice 4 adds ensemble mode
(load an ensemble roster or build cast by hand; numbered left-to-right
cast cards with move-left/right, structured position/depth, per-member
outfit/pose preset/pose, bulk outfit-name/category apply, spread
left-to-right, clear poses/placement, cast summary with outfit/pose/
placement coverage and duplicate warnings, shared setting/interaction/
composition, ⚠ cast-size warning past ~4 and stronger past ~6).
Selecting **○ No outfit / custom one-time** in single or ensemble mode
shows a custom outfit text box: blank means truly no outfit text, while
nonblank text is a one-time outfit for that build/planned record only and
is not saved to the wardrobe and prop/scenery mode
(subject, details/materials, exact visible text with short-text
guidance, setting-as-surface, optional project link), entered from
ensemble/project pages or the builder mode tabs. Presets deepen to
pose/setting/interaction/composition with save/load/delete, global
or 🌐 universe-tagged (matching presets sort first; re-saving an
existing preset can add a universe tag); a filled composition
preset overrides recipe Composition in every mode. Planned
generations record mode plus ensemble cast or prop subject/text;
`asset.prompt` remains canonical and untouched. Slice 5 adds the
📋 Build queue: planned generations with planned/done/skipped status,
reorder, edit, typed-`DELETE` bulk delete, named build lists with
clean batch prompt export, and batch-import tagging with
click-to-match auto-fill (prompt/parts/cast, review-and-confirm).
Slice 6 adds optional ✨ LLM polish (manual-first; the builder works
fully without AI): Pose / Setting / Interaction — including ensemble
member poses — may be rewritten freely from the field text plus an
optional brief, while Appearance / Signature / Palette / outfit /
exact Text / composition are never polish targets and are never sent
(Side A only: no identity, paths, or URLs). Provider config follows
the Forge multi-model standard (Chutes savable models or local
Ollama, OpenAI-compatible chat endpoint) and lives in localStorage
only, key masked, never in the catalogue or backups. Proposals show
a before/after diff and apply all-or-nothing on accept (stale
proposals are refused); every success or failure lands in a durable
status line. The 🩺 Profile readiness audit (sidebar 🩺 Audit) is a deterministic,
manual-first check of each character's appearance / signature / palette for
generation anchors — explicit age/adult status, face details, skin tone,
hair, eyes, build/body, signature item/mark, and palette. Characters sort
as ○ Missing profile, ⚠ Needs anchors, or ✓ Ready, with search/filter,
per-check evidence naming the fields searched, copy/download of the audit
list as Markdown, and readiness warnings in Prompt Builder single mode and
on ensemble cast cards. Age risk is called out specifically: no explicit
adult anchor may render too young, and youthful wording without one is a
stronger flag. Flags are provisional evidence for Bradley's review pass,
not verdicts — the audit never auto-edits a profile and never blocks
generation. Criteria are species/form-aware (re-review Dec 28, 2026):
a row explicitly marked none / n/a / bald / no hair counts satisfied
(⊘, via the trait editor's **⊘ Mark N/A / none** button or descriptive
text like "no hair, cranial fin instead"), anchors described in other
rows satisfy their row (fur/scales/bark/metal for Skin, muzzle/mask for
Face, fin/fur/horns for Hair, visor/glasses for Eyes), animal species
satisfies Hair/Face/Skin/Build, and Signature/Palette are optional
(○) — genuinely none/common never blocks ✓ Ready. Ready means no
critical anchor (Age/Skin/Face/Eyes/Hair/Build) is missing; weak
wording is a ◐ note, not a failure. Trait-fields profile rebuild adds
`promptProfile.forms[]`: everyone defaults to one Base form, with
**+ Add form** for bodies that actually change (Billy vs Shazam,
shapeshifters, armored transformations). Each form has
Trait | Descriptor Short | Descriptor Long boxes — standard Age, Skin,
Face, Eyes, Hair, Build, Signature, and Palette rows plus custom traits
that can be added, removed, and reordered. Traits describe the
person/base (Bruce Wayne); outfits describe the role (Batman). Long
descriptors generate editable appearance prose for single portraits;
Short descriptors serve ensembles. Signature and Palette remain separate
assembly fields. Legacy Appearance / Signature / Palette are preserved as
the Base-form mirror, and a deterministic migration proposal can mine them
into blank trait boxes without silent overwrite. Vague wording such as
“young” or “short” gets a specificity hint, never an auto-edit. The
readiness audit now checks trait rows first and labels legacy fallback
evidence; Prompt Builder shows a form picker only when a character has
more than one form, and planned generations record `formId` / `formName`
(single and ensemble cast). LLM filling of Short boxes is a later layer;
existing LLM polish still never receives identity fields. Broad profile
repopulation import lives in **🩺 Audit → 🩺 Profile readiness →
⬆ Import trait profile proposals**: choose a merged candidate JSON
(for example `profile-rebuild-merged-candidate-v3.json`), preview
matched / unmatched / OC set-aside / conflicts / row and outfit
changes, keep **Include OC / set-aside records** off for the default
non-OC pass, type `IMPORT`, then Apply. Merge semantics are
promptProfile-only: blank trait rows fill, differing non-blank rows
replace only for high-confidence / evidence-backed proposals,
hand-polished appearance prose is preserved, outfits merge by id/name
with existing outfits preserved, and assets / character identity /
universes are never touched. Apply uses the existing gated catalogue
save, which writes backups, bumps revision, and rolls back on save
failure.

- Specification: [docs/AnansiGallery-V1.2-Project-Specification.md](docs/AnansiGallery-V1.2-Project-Specification.md)
- App: `index.html` (serve from HTTPS or `http://localhost` in Chrome/Edge;
  the folder picker does not run from `file://`)

Find the right image. Know what artwork exists. Know what still needs
generating. Preserve the prompt and the lessons learned. Keep the files organized.

## Tests

No dependencies; Node only:

```sh
node tests/safety.test.js        # pure safety logic extracted from index.html
node tests/simulated-fs.test.js  # real script vs simulated File System Access
node tests/project-shells.test.js # shells, Release filter, multi-project delete
node tests/quick-wins.test.js    # ergonomics: coverage/grid sorts, no-mutate nav
node tests/nav.test.js           # sidebar order, universe tabs + memory
node tests/duplicate-names.test.js # duplicate-name tiers, grouping, filters
node tests/prompt-light.test.js  # prompt light derivation, override, progress
node tests/image-mgmt-friction.test.js # all-images editor, category change, trash cleanup
node tests/prompt-builder-slice1.test.js # prompt schema + profile fields UI
node tests/prompt-builder-outfits.test.js # outfits list, legacy migration, editor actions
node tests/wardrobe-scopes.test.js    # wardrobe scopes, seeding, applicability, resolution
node tests/wardrobe-density.test.js   # collapsed outfit cards, wardrobe filter/layout
node tests/prompt-builder-slice2.test.js # heuristic splitter, migration review queue
node tests/prompt-splitter-shapes.test.js # splitter failure shapes: opening leak, garment/posture, attire-noun flag
node tests/prompt-builder-slice3.test.js # manual builder, assembly, presets, planned stub
node tests/profile-readiness-audit.test.js # profile readiness anchors, age risk, export
node tests/trait-fields-profile.test.js # forms, trait boxes, proposal, builder form selection
node tests/profile-proposal-import.test.js # candidate validation, preview, OC set-aside, merge/apply
node tests/prompt-builder-slice4.test.js # ensemble/prop modes, presets depth, planned per mode
node tests/prompt-builder-slice5.test.js # queue management, named build lists, match auto-fill
node tests/prompt-builder-slice6.test.js # LLM polish: Side A, proposal accept/reject, mock fetch
node tests/generation-bridge.test.js # Gallery -> Krea mock courier, ledger, staging, accept/reject
node tests/comfy-adapter.test.js     # real ComfyUI adapter against fake ComfyUI server
node tests/forge-cover-steal.test.js # Forge IndexedDB cover steal plan -> Inbox
```

## Steal covers from Forge

**🛠 Maintenance → ⬆ Steal covers from Forge (IndexedDB)** reads Forge
covers read-only from this browser's `anansi-forge` database (opened
without a version, never written or upgraded). Preview shows found /
already-in-Gallery / duplicate / invalid / orphan counts with suggested
matches. Type `STEAL` to import every non-duplicate cover into
**📥 Inbox** — nothing is auto-assigned as a cover; assign or delete
from Inbox triage. Provenance (`forgeCoverProvenance`: cover id, owner,
SHA-256, suggested match) and notes ride on each asset. Run it in the
browser/profile that holds the real Forge data; cross-machine moves use
the manual Forge export package fallback. **⬇ Download references.json**
emits `anansi-cover-references` v1 for Forge import; run Preview first
so already-in-Gallery covers (no provenance) are mapped by cover id + hash.

## Local generation bridge

The Build queue can submit one planned item through a disposable Node
courier. Gallery owns `.anansigallery/generation-ledger.json`,
`_Generation/Staging`, `_Generation/Trash`, provenance, and canonical
assets. The courier keeps only transient in-memory receipts and never writes
into the catalogue root. Manual copy/import remains available when the
courier or ComfyUI is off.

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
