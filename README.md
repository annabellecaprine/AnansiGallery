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
backup verification). The Section 7 safety slice adds serialized saves and a global file-operation gate, rollback on every file-moving path, the last 10 timestamped catalogue backups (plus `catalogue.bak1.json`), corrupt-manifest recovery, verified file moves, persisted undo, and modal focus safety. A one-way AnansiForge roster importer (preview, universe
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
batch back. Navigation puts Characters, Coverage, and Collections
(Ensembles/Projects) at the top of the sidebar; picking a universe opens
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
(sidebar, under Collections) manages the shared levels; each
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
single-character 🧩 Prompt Builder (dedicated view; sidebar, character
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
(load an ensemble roster or build cast by hand; per-character
outfit/pose/placement/⭐ foreground, shared setting/interaction/
composition, ⚠ cast-size warning past ~4) and prop/scenery mode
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
status line.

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
node tests/prompt-builder-slice4.test.js # ensemble/prop modes, presets depth, planned per mode
node tests/prompt-builder-slice5.test.js # queue management, named build lists, match auto-fill
node tests/prompt-builder-slice6.test.js # LLM polish: Side A, proposal accept/reject, mock fetch
node tests/generation-bridge.test.js # Gallery -> Krea mock courier, ledger, staging, accept/reject
node tests/comfy-adapter.test.js     # real ComfyUI adapter against fake ComfyUI server
```

## Local generation bridge

The Build queue can submit one planned item through a disposable localhost
Node courier. Adapter selection is explicit: **mock by default**, real
ComfyUI only with `--adapter comfy` (or `ANANSI_COURIER_ADAPTER=comfy`).
Gallery owns `.anansigallery/generation-ledger.json`, `_Generation/Staging`,
`_Generation/Trash`, provenance, and canonical assets. The courier keeps only
transient in-memory receipts and never writes into the catalogue root.
Manual copy/import remains available when the courier or ComfyUI is off.

Mock test, from the repository root:

```powershell
node courier/server.js --serve-gallery
```

Real ComfyUI test — start ComfyUI first, then from the repository root:

```powershell
node courier/server.js --serve-gallery --adapter comfy
```

Open `http://127.0.0.1:8765/` — the courier serves Gallery and the bridge API
from the same localhost origin, so no Python/static server is needed. Test
with a minimal/test library first. Pairing token is `mock-local` unless
`ANANSI_COURIER_TOKEN` overrides it. ComfyUI defaults to
`http://127.0.0.1:8188`; override with `ANANSI_COMFY_URL`.

In Gallery, open **Build queue**, save the courier URL/token in **Local
generation bridge**, check health (it names mock vs real adapter), then use
**Generate locally** on a planned item. The bridge panel sets a default
aspect ratio; each queue item can override it in the generation row or Queue
Edit. Use 3:4 or 2:3 portrait for seated/full-body prompts — square can crop
heads despite full-body wording. See `courier/README.md`.
