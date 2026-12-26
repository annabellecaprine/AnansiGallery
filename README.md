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
auto-merges or deletes.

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
```
