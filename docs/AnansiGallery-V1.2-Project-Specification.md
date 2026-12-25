# AnansiGallery
## V1 Project Specification

**Revision:** 1.2 — bulk import/assignment added as slice 2.5 (December 25, 2026)  
**Date:** December 25, 2026  
**Status:** Storage spike passed; vertical slice live on GitHub Pages and in real-folder testing  
**Product owner:** Mikah  

### Revision 1.2 changes (decided December 25, 2026)

Bulk import and assignment is planned as a **secondary** population path, built
as slice 2.5 — after the vertical slice, before ensembles/projects. The
character-by-character audit flow remains primary. This supersedes the
Revision 1.1 "no general Inbox" position as an absolute, without changing the
audit-first workflow. Design: section 11.2 (Bulk import and assignment);
sequence: section 14; acceptance: section 15.

### Revision 1.1 changes (decided December 25, 2026)

1. **Runtime:** static application following the Anansi suite deployment pattern, using the browser File System Access API for the local artwork root. Chrome/Edge only for local-folder features; no local helper or server.
2. **Catalogue:** a JSON manifest inside the artwork root (`.anansigallery/catalogue.json`) with rotating backups is the source of truth. The browser holds only the directory handle and disposable caches.
3. **Population:** character-by-character, audit-style as the primary path; multi-image drop into a character/category. (Revision 1.2 adds bulk import/assignment as a secondary path, slice 2.5.)
4. **Placements:** many-to-many from day one. Exactly one primary placement decides the on-disk folder; additional placements are references and never duplicate the file.
5. **Categories:** global definitions with stable keys, assigned to characters; custom categories are created globally and assigned where wanted.
6. **Generation recipes:** reusable presets (platform, base model, LoRA and strength, notes) selected at import; the prompt itself remains per-asset text.
7. **Import renaming:** files are renamed to a readable template by default; the original filename is preserved in metadata.
8. **Deletion:** file deletion moves the file to a trash folder inside the root (`.anansigallery/trash/`), restorable. Removing a placement or deleting a record never touches the file.

Supporting proposals from the same review, adopted as defaults unless implementation proves them unworkable: cover/preferred image per character, ensemble and project; nullable universe assignment for cross-universe records; priority as a High/Normal/Low enum; thumbnails stored on disk in the root; search covering prompt, notes and recipe; status and issue indicators never conveyed by color alone.

---

## 1. Executive summary

AnansiGallery is a standalone personal artwork library for organizing, browsing, retrieving and tracking reusable visual assets. It is intended to feel visually and functionally familiar to an AnansiForge user, while remaining entirely independent of AnansiForge in V1.

The application originated from a successful series of comic-style image generation experiments. Those experiments established that a growing library of individual character illustrations, alternate wardrobes, team portraits and project-specific artwork would be valuable. They also exposed the organizational problem: a potentially large number of reusable images must remain easy to find, without increasing the size of AnansiForge or its backups.

AnansiGallery solves that problem by maintaining a lightweight catalogue of artwork stored as ordinary image files in a user-selected, nested local directory structure. Each asset may also have an optional hosted image URL. The local archive and catalogue are the library; the hosted URL is a convenience for using artwork elsewhere.

**Primary success criterion:** Mikah can find the right image, retrieve its generation prompt if retained, open the local original, or copy its hosted URL quickly, even after the library grows to thousands of assets.

The goal is not to automate image generation, integrate the Anansi applications, or reproduce the functionality of a general-purpose digital asset management platform. It is to build a useful personal librarian with low-friction manual workflows.

## 2. Scope and design principles

### 2.1 Agreed V1 requirements

- Standalone application, independent of AnansiForge and its data.
- Visual and functional conventions that feel like managing collections in AnansiForge.
- A user-configurable local artwork root, with logically organized nested directories.
- Optional hosted image location for each asset.
- Four organizational areas: Universes, Characters, Ensembles and Project Assets.
- Character-level Base Description for reusable prompting.
- Five default character artwork categories: **Costume, Action, Casual, Dinner, Beach/Pool**.
- Expandable character categories; multiple images may belong to each category.
- Named ensembles with associated character records and shared artwork.
- Named projects containing project-specific assets.
- Character-level Known Generation Issues flag with explanatory notes.
- Manual population and organization of the library, with effective sorting, filtering, browsing and retrieval.
- A storage strategy that does not embed the full image library in application state or normal metadata backups.
- Static Chrome/Edge application using the File System Access API; no local helper (Revision 1.1).
- Catalogue manifest inside the artwork root with rotating backups (Revision 1.1).
- Many-to-many asset placements with exactly one primary placement (Revision 1.1).
- Global category definitions with stable keys (Revision 1.1).
- Reusable generation recipe presets (Revision 1.1).
- Readable rename-on-import by default, original filename retained (Revision 1.1).
- Trash-folder file deletion inside the root (Revision 1.1).
- Bulk import and assignment as a secondary population path, slice 2.5 (Revision 1.2).

### 2.2 Supporting implementation proposals

The following details are recommended to make the agreed requirements usable: multi-image drop into a character/category, thumbnail previews, persistent sorting/filter selections, fast character creation, optional prompt metadata, manual priority and simple completion visibility, duplicate detection, and catalogue backup/restore. The precise UI and persistence mechanism are open to Muse's implementation review. These are supporting features, not a mandate to build a complicated management pipeline.

### 2.3 Explicitly out of scope

- AnansiForge integration, data synchronization or automated imports from Forge.
- Bio Builder integration or automatic placement of artwork into bios.
- Automated character usage rankings based on Forge data.
- Image-generation APIs, batch generation, AI image analysis or AI tagging.
- Automated prompt assembly or a separate image-generation workbench.
- Automatic upload to image hosts, publication, or hosting-provider account management.
- Mandatory completion of every artwork category for every character.
- AI-assisted assignment of bulk imports (no auto-recognition or auto-tagging; assignment is manual, made fast).
- Local-folder access in browsers without the File System Access API (Firefox/Safari); hosted-URL-only use there is not a V1 requirement.

Integration is not assumed to be a future requirement. The existing Bio Builder placeholder workflow and manual use of hosted URLs may remain entirely adequate. Any integration should be justified by actual usage of AnansiGallery after V1.

## 3. Information architecture

| Area | Responsibility | Typical contents |
|---|---|---|
| Universes | Sorting and grouping only | DC Comics, Marvel Comics, Firefly, Original Characters |
| Characters | Individual visual identities and their artwork | Base descriptions, costume and civilian collections, generation issue notes, related ensemble images |
| Ensembles | Named groups of characters and shared artwork | Titans, Young Justice, Birds of Prey, X-Terminators, couples and recurring groups |
| Project Assets | Named, freeform artwork collections | Bot covers, banners, backgrounds, scenario illustrations, location art and decorative assets |

Universes are a classification dimension, not creative projects. They do not require descriptions, images, lore or a development pipeline. An ensemble is not the same thing as a project: an ensemble represents a recurring group of people, while a project represents the work for which artwork is collected.

A single image should be represented by one asset record and, where locally stored, one original file. Character associations allow that artwork to appear in multiple relevant views without creating copies. Asset placements are many-to-many: exactly one primary placement determines the on-disk folder, and additional placements reference the same asset from other collections without duplicating the file. Universe assignment is nullable on characters, ensembles and projects, so cross-universe records do not need a fake universe.

## 4. Universes

A Universe is a simple named grouping used to organize and filter the other three areas.

**Required behavior**

- Create, rename and browse universes.
- Select a universe to narrow the character, ensemble and project lists.
- Offer an All Universes view so the user can search across the entire library.
- Retain the current universe selection while adding multiple records or switching relevant views, where practical.
- Do not impose additional required universe metadata.

Recommended behavior: allow a user-defined display order, and provide a way to reassign records before removing a universe. Deleting a sorting container must not silently delete its artwork. A universe should not be a hard security or ownership boundary: a cross-universe ensemble may contain characters from different universes.

## 5. Characters

### 5.1 Character record

A character record represents a visual identity, not a copy of the character's AnansiForge personality profile.

| Field | Requirement / intent |
|---|---|
| Stable ID | Internal identifier, independent of display name and file path |
| Name | Required; primary display name |
| Alias / hero name | Optional; searchable |
| Universe | Organizational assignment |
| Base Description | Reusable text describing physical appearance for image prompts |
| Artwork categories | Default five categories plus user-defined additions |
| Known Generation Issues | Boolean character-level flag; off by default |
| Generation issue notes | Freeform explanatory text, retained even if flag is cleared |
| Priority | Manually assigned production priority: High, Normal or Low |
| Cover image | Optional preferred asset shown on roster cards; defaults to the first Costume image |

The Base Description is editable and independently copyable. It should focus on durable visual traits: complexion, hair, eyes, facial structure, stature, physique and distinguishing physical characteristics. It is not necessarily the entire generation prompt. Costume, setting, pose, powers and style instructions can be retained in full prompts attached to individual images. V1 does not need to assemble those pieces automatically.

Different continuity or appearance variants may be represented by separate records when genuinely useful. No requirement to mirror every AnansiForge profile. The user should curate only the visual identities they want to maintain.

### 5.2 Default artwork categories

Every new character starts with the following exact user-facing categories:

| Category | Intended use |
|---|---|
| Costume | Base or definitive costumed portrait, including ordinary poses |
| Action | Character in motion, fighting or demonstrating abilities, if applicable |
| Casual | Everyday civilian clothing and informal scenes |
| Dinner | Smart, evening or formal civilian attire |
| Beach/Pool | Recreational beach, pool or resort attire |

Costume and Action are the two initial costumed collections; Casual, Dinner and Beach/Pool are the three initial civilian collections. They are categories rather than five hard-coded single-image slots. Each category may be empty, contain one preferred image, or contain multiple images. Existing artwork can be reclassified without requiring regeneration.

Categories are global definitions with stable keys (`costume`, `action`, `casual`, `dinner`, `beach-pool`, plus user-created keys), assigned to characters; the five defaults are assigned automatically at character creation. Users may add custom categories, for example Training, Winter, Alternate Costume, Historical or Sleepwear, created globally and assigned only where wanted. Category labels are editable globally — renaming a label updates it everywhere while the key and folder mapping stay stable — with safe handling of assets when a category assignment is removed. Global keys keep cross-character filters (for example, all Dinner art in a universe) exact. The five defaults are automatically supplied to reduce repetitive setup, not to force completionism. A civilian-only character may never need Costume or Action art.

### 5.3 Character detail view

Recommended layout, adapted from AnansiForge's established interaction patterns:

```text
Characters  /  DC Comics                         [Search] [Add Character]

Dinah Laurel Lance / Black Canary                 [Edit] [Add Artwork]
DC Comics                                         [Priority, if used]

BASE DESCRIPTION                                 [Edit] [Copy]
[Reusable physical description]

[Known Generation Issues: warning if enabled]      [View / Edit notes]

[Costume] [Action] [Casual] [Dinner] [Beach/Pool] [+ Category]
[Thumbnail] [Thumbnail] [Thumbnail] [+ Import]

ENSEMBLE APPEARANCES
[Birds of Prey portrait] [Oliver & Dinah scene] ...
```

The ensemble section shows actual shared artwork associated with this character, not simply a list of every image belonging to a team of which the character is a member. Selecting an ensemble image opens the same asset record used by the ensemble view.

### 5.4 Manual roster population and production tracking

The anticipated setup workflow is to open AnansiForge in another tab and populate AnansiGallery universe by universe, character by character, audit-style, as with previous roster audits. Generation and filing happen in the same pass, since the artwork is not all generated yet. This is intentional, and is why the audit flow is primary; bulk import/assignment (Revision 1.2, slice 2.5) is the secondary path for generation-session dumps, not a replacement for the audit. Manual entry provides an opportunity to curate the visual roster and avoids unnecessary cross-application coupling.

Recommended conveniences:

- Fast Add Character dialog with only name and universe necessary to begin.
- Alias and Base Description may be entered later.
- Save & Add Another retains the selected universe.
- Create characters even when no artwork has been generated.
- Display the number of images in each category, allowing empty categories to be identified without opening every character.
- Sort or filter by manually assigned priority, category availability and generation issue flag.
- Use category counts for V1 coverage tracking rather than a complex certification workflow. If lightweight review statuses are included, they should distinguish available/approved artwork from work needing revision without making review mandatory.

The production approach is to populate and illustrate the most commonly used characters first, then expand outward as needed. Priority is assigned by the user in V1; no Forge usage analytics are required.

## 6. Known Generation Issues

### 6.1 Purpose

This feature records significant, persistent or reproducible problems that affect the ability to generate usable artwork of a specific character. It is not a defect log for every imperfect image.

Required behavior:

- A toggle labelled **Known Generation Issues** on the character record.
- A freeform notes field describing the issue and any relevant model, style, attempted solution or successful workaround.
- A visible warning indicator in character lists/cards and on the detail view when enabled.
- Ability to filter characters with known issues.
- Notes remain available if the flag is cleared after a solution is found. A flag records an observation, not a permanent claim about every model.

The notes can remain plain text. A separate issue database, per-attempt logging and severity taxonomy are not required for V1.

### 6.2 Initial examples from the generation tests

| Character | Suggested initial treatment | Notes |
|---|---|---|
| Kurt Wagner / Nightcrawler | Flag | Krea-2-Turbo generation was refused with a restricted-character-content message when the prompt described his distinctive blue fur, digit configuration and prehensile tail. Record the observed refusal and model; do not assume all models will refuse him. |
| Henry McCoy / Beast | Flag | The generated image reproduced the blue-furred body but rendered the face with human-colored skin instead of consistent blue fur. This affects a defining visual characteristic. Record as a significant observed failure, not proof that the model can never render the face correctly. |
| Jubilation Lee / Jubilee | Historical note; flag at user's discretion | Four reported ensemble attempts produced a distinctly childlike appearance despite adult intent. A revised prompt specifying mature facial structure, explicit age, comparable standing heights and adult proportions produced an acceptable adult depiction. Retain the successful prompt and correction notes. |
| Laura Kinney / Wolverine | Do not flag | Two claws extended from one hand were character-accurate; the other hand could remain retracted. |
| Gabby Kinney / Honey Badger | Do not flag | Incorrect claw count in an individual image is a manageable image-level defect, not a character-level blocker. |

Ordinary weapon geometry errors, small emblem variations and minor artistic deviations should generally remain image-level notes or be handled by replacing the image. This keeps the flag meaningful rather than covering the entire roster in warnings.

## 7. Ensembles

### 7.1 Ensemble record

An Ensemble is a named collection for recurring groups of characters. It can represent a superhero team, family, couple, partnership or informal group.

| Field | Requirement / intent |
|---|---|
| Stable ID | Internal reference |
| Name | Required; e.g. Titans or Oliver & Dinah |
| Universe | Sorting assignment |
| Members | References to existing character IDs, not duplicated character records |
| Cover image | Optional preferred asset for ensemble cards |
| Artwork | Collection of ensemble image references |

The member list may be edited as the ensemble evolves. Membership does not imply that every member appears in every piece of artwork.

### 7.2 Shared asset behavior

When importing an image into an ensemble, the named team members should be offered as the default character associations. The user can remove absent members or add other characters who actually appear in the image. Those selections are saved on the individual asset.

Example:

- The Titans ensemble has eleven named members.
- The full-team portrait is stored once in the ensemble's directory.
- The asset references all eleven characters, so it appears in each of their Ensemble Appearances sections.
- A later illustration showing only Dick and Donna belongs to the same ensemble but references only those two characters.

Changing the team's default member list should not silently rewrite the cast of existing illustrations. An asset's actual depicted character associations should remain editable independently.

Removing an association must not delete the shared asset. Removing or deleting the ensemble itself must also account for any still-referenced artwork; destructive deletion should require an explicit decision.

Ensembles do not require the five standard character categories. They can contain multiple freely named images, such as Team Portrait, Pizza Night, Training or Beach Day. Tags and search provide further organization.

## 8. Project Assets

A Project is a named, freeform collection containing artwork for a specific creative project. It is not an AnansiForge bot record and does not require a connection to one.

Required record fields: stable ID, name, optional universe sorting assignment, optional cover image and a collection of artwork references.

Typical project assets include:

- Covers and alternate covers.
- Scenario illustrations and ensemble scenes.
- Locations, interiors and backgrounds.
- Logos, banners, decorative artwork and bio images.

Examples: **Titans: Costa Rica**, **Firefly: Salvage Rights**, **Oops, All Pick Mes** and **Birds of Prey**.

No mandatory project categories, stages, character profiles or completeness requirements. Individual images may have titles, tags and optional character associations. The user should be able to locate a project, browse its artwork and retrieve any image without navigating a separate publishing system.

Decided December 25, 2026: placements are many-to-many in the data model from day one, so where a project uses an existing character or ensemble asset it references that asset rather than requiring a second physical copy. The user interface for adding such references may follow once basic project collections work, but the model must not need retrofitting. This is internal library organization, not AnansiForge integration.

## 9. Common artwork asset record

All artwork should use the same underlying asset type regardless of whether its primary collection is a character category, ensemble or project.

| Field | Purpose |
|---|---|
| Asset ID | Stable unique identifier; independent of filename |
| Title | Editable, with a sensible default based on filename |
| Placements | Many-to-many collection references; exactly one primary placement (character/category, ensemble or project) owns the local organizational location |
| Local relative path | Path under the selected artwork root, when present |
| Hosted image URL | Optional externally hosted image address |
| Character associations | IDs of depicted characters; especially important for ensembles |
| Original filename | Filename as imported, retained when the file is renamed on import |
| Content hash | Hash of the file bytes, for exact-duplicate detection |
| Full generation prompt | Optional original or successful generation text, with copy action |
| Recipe | Optional reference to a reusable generation recipe preset (platform, base model, LoRA and strength, settings notes) |
| Tags | Optional searchable descriptors |
| Notes | Optional image-specific observations |
| File metadata | Automatically captured where possible: format, dimensions, file size, import date |
| Favorite / review state | Optional lightweight browsing aids, not mandatory workflow stages |

Do not require all metadata on import. A usable name and collection assignment are enough to organize a local image; the prompt, hosted URL and supplementary information may be added later. For older artwork where the exact generation recipe is unknown, leave the fields blank rather than reconstructing them as fact.

Generation settings that repeat across the library belong in a recipe preset, entered once and selected at import — for example, recipe #1: Tensor, base Krea-2 - Turbo (KREA_2), LoRA MK Brutal Dark Comics DBX - krea2 at 0.8. Per-asset freeform notes remain available for one-off settings such as seed. Searching a recipe finds every asset made with it. The data model should be extensible without making the interface burdensome.

## 10. Storage architecture

Decided December 25, 2026: AnansiGallery is a static application following the existing Anansi suite deployment pattern. Local directory access uses the browser File System Access API (`showDirectoryPicker`), which means Chrome/Edge only for local-folder features and no local helper or server. The directory handle is persisted in browser storage; the browser may require a click to re-authorize access after a restart, and "catalogue loaded, folder awaiting re-authorization" is a normal state with a one-click reconnect, not an error. Before any collection UI is built, a throwaway storage spike must prove the round-trip in the user's Chrome: pick root, write a file and the manifest, reload, re-authorize, read back, generate a thumbnail.

### 10.1 Hybrid local and hosted model

AnansiGallery maintains the catalogue of actual artwork. It does not make remote hosting mandatory or assume that every locally stored image will be published.

- Local originals live in a user-selected artwork root and ordinary nested directories.
- A hosted URL is optional per asset and may be added or changed independently of its local path.
- Prefer the local file when displaying an available local asset. Fall back to the hosted image where appropriate if the local file is unavailable.
- Provide an explicit Copy Hosted URL action. Do not substitute a local file path for a missing public URL.
- A hosted-only entry may be useful for artwork not yet archived locally; support is recommended provided it does not complicate the basic workflow.
- If neither location is accessible, retain the metadata and clearly mark the asset unavailable. Do not silently remove the record.

No automatic hosting, uploading or copying external images to public locations. Hosted URLs are entered and maintained by the user.

### 10.2 Proposed directory convention

The exact root is user-configurable. The following is an illustrative structure, not a required hard-coded Windows path:

```text
<Selected Gallery Root>/
  DC Comics/
    Characters/
      Dinah Laurel Lance/
        Costume/
        Action/
        Casual/
        Dinner/
        Beach - Pool/
    Ensembles/
      Birds of Prey/
      Oliver and Dinah/
    Project Assets/
      Titans - Costa Rica/
  Marvel Comics/
    Characters/
      Kurt Wagner/
      Henry McCoy/
    Ensembles/
      X-Terminators/
    Project Assets/
  Firefly/
  Original Characters/
```

The on-disk directory for Beach/Pool must use a filesystem-safe name such as `Beach - Pool` while retaining the intended UI label.

Universe-first organization is a proposed convenience to make the archive browsable outside the application. Universes remain sorting metadata; they should not cause duplicate storage when an image is referenced by multiple characters or projects. Create folders on demand or at character creation, whichever is simpler and clearer.

### 10.3 File handling and reliability

- Store relative local paths in the portable catalogue; keep the absolute root path or directory permission in local settings.
- Preserve original image bytes and formats unless the user explicitly chooses conversion. Generate thumbnails separately if needed.
- Import by copying the source file by default, rather than moving or deleting the user's downloaded original.
- Sanitize directory/file names and prevent path traversal or unintended writes outside the chosen root.
- Avoid overwriting an existing image with the same name; use collision-safe filenames or prompt for explicit replacement.
- Rename on import by default to a readable template such as `Dinah-Laurel-Lance_Costume_001.webp` (slug, category, sequence; short ID suffix on collision), preserving the original filename in metadata. Renaming is a setting, not a mandate.
- When a character, category label or universe is renamed, offer to rename the corresponding folder to match (default yes for character/category; confirm with a count for universe-level bulk moves). Partial failure must report which files moved and keep catalogue paths consistent.
- Deletion is three distinct operations: removing a placement, deleting an asset record, and deleting the file. The first two never touch the file. File deletion moves the file to `.anansigallery/trash/` inside the root, from which it can be restored; emptying the trash is a separate explicit action. Deleting a character, ensemble, project or universe requires choosing what happens to its assets — never a silent cascade.
- Use stable asset IDs so renames, category changes and root relocation do not break logical associations.
- If a file is moved, update its stored path after the move succeeds; if it fails, preserve the old reference and report the problem.
- Handle missing files, denied directory permissions and inaccessible hosted URLs gracefully. Provide a way to relink a missing local asset rather than forcing a new record.
- Detect exact duplicate files using a content hash stored on the asset. On importing an exact duplicate, offer adding a placement to the existing asset instead of storing a second copy. Do not confuse identical filenames with identical artwork. Visual similarity detection is not required.
- Use lazy thumbnail loading or equivalent bounded-memory browsing. A collection view should not load every full-resolution original at once.

The archive should remain useful through ordinary file browsing independently of AnansiGallery.

### 10.4 Persistence and backups

The catalogue should be lightweight, portable and separately recoverable from the images. A JSON metadata export is a reasonable V1 backup format, regardless of how the application persists active records internally.

Separate three concerns:

1. **Catalogue:** universes, character records, descriptions, categories, ensemble/project records, assets, paths, URLs, associations and notes.
2. **Image archive:** the actual original files, backed up through ordinary filesystem tools or another user-selected mechanism.
3. **Thumbnail cache:** derived artwork previews stored on disk under `.anansigallery/thumbs/` (for example `<assetId>.webp`, roughly 512px); disposable and regenerable. Thumbnails are not stored in browser storage, so Gallery does not compete with other Anansi suite applications for shared browser-storage quota.

Do not embed images or thumbnail binaries as Base64 inside the normal catalogue export. Export and restore should preserve relationships, IDs, custom categories, issue flags and relative paths. Include a schema version in the metadata export and validate imported metadata before replacing or merging the current catalogue.

Root relocation or restoration on another machine must be possible by selecting the appropriate image root and resolving relative paths. The application should explain that a metadata-only backup does not contain the original artwork files.

Decided December 25, 2026: the catalogue manifest inside the selected library root (`.anansigallery/catalogue.json`) is the source of truth, so backing up the root backs up the catalogue with it and clearing browser data loses nothing but the directory handle. Each save writes rotating backups (`catalogue.bak1.json`, and so on) so a crash mid-write never destroys the only copy. A revision counter with a last-modified check prevents two open tabs from silently overwriting each other; the stale tab is prompted to reload. Export is a copy of the manifest; restore replaces the current catalogue after backing it up, with schema-version validation. Merge-restore is not required in V1.

## 11. User experience and workflows

### 11.1 Visual direction

Use the existing AnansiForge application as the design reference for visual styling and interaction conventions: navigation, typography, spacing, colors/themes, panels, collection lists, edit dialogs, search controls and settings. Do not invent an unrelated UI design system. Reuse existing patterns where practical, without requiring a runtime dependency on AnansiForge.

The exact current AnansiForge interface has not been inspected for this specification. Muse should use the available code or running application as the authoritative visual reference.

The gallery must also prioritize images: thumbnail grids, useful thumbnail sizing, full-size preview, readable titles and easy navigation back to the originating collection. List or compact table views are useful for organizing large rosters and seeing missing categories. The user should not need to open a modal simply to discover which character has a generation issue.

### 11.2 Core workflows

**Initial setup:** Open Gallery, choose the local artwork root, confirm write access and establish the catalogue. The application should clearly show the configured root and any unavailable storage state. On later visits, if folder permission needs re-authorization, show the catalogue with a one-click reconnect rather than an error.

**Universe-by-universe population:** Create or select a universe, add several character records in succession, optionally paste Base Descriptions, set production priority and move on to the next universe. Character creation should not require an image upload.

**Individual artwork import:** Open a character and category, drop one or more images, review the proposed import destinations and renamed filenames, select the generation recipe, save them to the archive and create their records. Add or edit prompts and hosted URLs as desired. Reclassify images later if necessary. This character-by-character audit flow is the primary population path.

**Bulk import and assignment (secondary, slice 2.5):** For generation sessions that produce many files at once, a staging Inbox archives first and assigns second. Drop many files or pick a whole folder (recursive, images only); files copy immediately into `_Inbox/` inside the root with hash and thumbnail computed at staging, so Downloads can be purged before assignment. Exact duplicates are flagged on entry and never copied twice; source files are never deleted by the application. The triage view shows unassigned thumbnails with multi-select (click, shift-range, select-all-visible), sorting by filename/date/size, and a large-preview sequential assign-and-next mode. The assignment bar selects character (searchable, recent characters first, create-character inline), category (hotkeys 1–5 for the defaults), recipe preset and an optional shared prompt. Assignment moves the staged file into the character/category folder under the same rename template and sequence rules as audit import — one filing code path. Undo last assignment and a durable results summary (filed / duplicates / failed) are required; an unassigned-count badge keeps the Inbox from silently becoming the new Downloads. Staged items are real assets whose primary placement is the Inbox until assignment swaps it; no schema change is needed. No AI tagging or auto-recognition.

**Ensemble import:** Create or select a named ensemble, select member characters, import its image and confirm the actual depicted cast. The artwork appears in the ensemble and associated character views without extra files.

**Project import:** Create or select a project, drop artwork into its freeform collection and optionally add titles or tags. A background or logo can be stored without any associated characters.

**Retrieval:** Search or filter, open the preview, then open the local original or copy a hosted URL/prompt. Keep these actions close to the artwork, not hidden inside an elaborate edit workflow.

**Maintenance:** Correct titles, tags, categories, character associations or URLs. Relink missing files, replace artwork deliberately and export metadata for backup. Removing a placement, deleting a record and trashing a file are three clearly distinguished actions; trashed files can be restored from `.anansigallery/trash/`.

### 11.3 Search, sorting and filtering

The application should make the following queries natural:

| Task | Expected path |
|---|---|
| Find all artwork featuring Dinah | Search by name/alias; open character collection including ensemble appearances |
| Find civilian beachwear | Filter by Beach/Pool category, across all characters or within a universe |
| Find the full Titans team portrait | Ensembles > Titans; browse/search artwork |
| Find all artwork for Costa Rica | Project Assets > Titans: Costa Rica |
| Retrieve Rose's successful prompt | Open image details and copy the saved prompt |
| Copy a public image address | Copy Hosted URL on the asset |
| Find high-priority characters missing Casual art | Character list sorted/filtered by priority and category availability |
| Identify characters with generation problems | Filter Known Generation Issues |

Suggested search fields: character name and alias, ensemble/project names, asset title, tags, full prompt, notes and recipe. With an in-memory index over a few thousand records this is inexpensive. Suggested sort options: alphabetical, manual priority, date imported and category availability as applicable. Status and Known Generation Issues indicators must use icon plus text, never color alone.

## 12. Proposed logical data model

This is a conceptual model for Muse's review, not a prescribed database technology or exact API contract.

```text
Universe
  id, name, sortOrder

CategoryDef
  id, key, label, folderName, sortOrder, isDefault

Character
  id, universeId?, name, alias, baseDescription,
  knownGenerationIssues, generationIssueNotes,
  priority, coverAssetId?, sortOrder

CharacterCategory
  characterId, categoryId, sortOrder

Ensemble
  id, universeId?, name, coverAssetId?, sortOrder

EnsembleMember
  ensembleId, characterId

Project
  id, universeId?, name, coverAssetId?, sortOrder

Recipe
  id, name, platform?, baseModel?, lora?, loraStrength?, notes?

Asset
  id, title, originalFilename?, localRelativePath?, hostedUrl?,
  prompt?, recipeId?, tags[], notes?, contentHash?,
  format?, width?, height?, fileSize?,
  favorite, reviewState, importedAt, updatedAt

AssetPlacement
  assetId, collectionType, collectionId, categoryId?, isPrimary

AssetCharacter
  assetId, characterId
```

A simpler serialized JSON structure is acceptable provided the following invariants are retained:

- Characters, categories, ensembles, projects and assets have stable IDs.
- An asset has exactly one primary placement, which determines its local organizational location, with additional placements allowed as references.
- A staged bulk-import asset's primary placement is the Inbox (`_Inbox/` in the root) until assignment swaps it to a character/category placement and moves the file (Revision 1.2).
- Category identity is by stable global key, not by label or per-character record.
- Priority is one of High, Normal or Low. Review state, if used, is one of unreviewed, approved or needs-revision, alongside a favorite flag.
- A character may be linked to multiple ensemble assets; an ensemble asset may link to multiple characters.
- The ensemble's member list and the actual depicted cast of an image are separate relationships.
- A reference does not create a second image file.
- The hosted URL is independent of the local path.
- No binary artwork is part of the metadata catalogue.

For individual artwork, its owning character can be automatically associated with the asset. For ensemble artwork, explicitly record the selected cast. Character views can then query the association rather than requiring duplicated image data.

## 13. Implementation decisions and remaining questions

The open technical questions from Revision 1.0 were walked and decided on December 25, 2026:

| Topic | Decision |
|---|---|
| Application runtime | Static application following the Anansi suite deployment pattern; no local helper or server. |
| Filesystem access | Browser File System Access API; Chrome/Edge only for local-folder features. Directory handle persisted; re-authorization is a normal one-click state. Storage spike proves the round-trip before collection UI is built. |
| Active catalogue | JSON manifest inside the artwork root (`.anansigallery/catalogue.json`) with rotating backups and a revision check against multi-tab overwrites. Browser holds only the handle and disposable caches. |
| Physical folder convention | Universe-first nested folders, browsable outside the application. Renames offer matching folder renames with partial-failure reporting. |
| Shared references | Placements many-to-many from day one; exactly one primary placement owns the on-disk location. Reference-adding UI may follow basic collections. |
| Import ergonomics | Character-by-character, audit-style primary; multi-image drop into a category, rename-on-import by default, recipe preset selected at import, exact-duplicate detection by content hash. Bulk import/assignment secondary (Revision 1.2, slice 2.5): staging Inbox archives immediately, manual triage assigns with the same filing rules. |
| Thumbnails and scale | Thumbnails on disk in `.anansigallery/thumbs/`, lazy-loaded; full-resolution originals are never all loaded at once; metadata backup stays small. |
| Backup and restore | Manifest export/restore with schema validation; reconnecting an archive is selecting its root. Rotating manifest backups cover crash-during-save. |
| Deletion semantics | Remove placement, delete record and trash file are distinct; only trashing touches the file, and it is restorable. |
| Visual consistency | Reuse AnansiForge components, themes and layout conventions as the design reference, without a runtime dependency on AnansiForge. The running application or its code is the authoritative visual reference. |

Remaining implementation details, to be settled during the spike and vertical slice rather than in this specification: exact manifest schema versioning and migration shape, thumbnail dimensions and format, rename-template tokens, and how much of the reference-adding UI lands in the first project-collections slice.

Potential design risks: an overly complex data model for a single-user library, accidental destructive file operations, loss of browser-held metadata, duplicated originals, excessive thumbnail memory use, hosted URLs expiring, and treating Universe as a hard ownership boundary. The decisions above address these in the simplest way compatible with the core requirements: files and manifest on disk, trash instead of erasure, one file per asset, thumbnails on disk and lazy-loaded, hosted URLs as convenience only, and nullable universe assignment.

## 14. Suggested implementation sequence

This sequence is a recommendation for development, not a schedule or a claim that implementation has started.

1. **Storage spike (throwaway, first):** pick root, write a file and the manifest, reload, re-authorize, read back, generate a thumbnail — tested by the user in Chrome. Go/no-go on the architecture before building on it.
2. **Vertical slice:** one universe, character records with the five global default categories, character-by-character audit import with rename-on-import and recipe selection, browse/preview, copy prompt and hosted URL, manifest backups. Test with a real generation batch.
2.5. **Bulk import and assignment (Revision 1.2):** staging Inbox (`_Inbox/`), folder-recursive and multi-file intake, duplicate flagging at staging, triage grid with multi-select and sequential assign-and-next, assignment bar (character search/recents/inline create, category hotkeys, recipe, shared prompt), undo last assignment, unassigned-count badge. Test against a real generation-session dump.
3. **Shared and project artwork:** ensembles, named members, per-image character associations, shared character view, freeform project collections, additional placements.
4. **Retrieval and usability:** search, sort, filters, previews, copy actions, quick manual roster entry, issue flags, lightweight priority/category coverage tracking.
5. **Hardening:** duplicate and collision handling, renames and folder moves, trash and restore, relinking, thumbnail performance, persistence and restore testing. Test with real images and realistic catalogue size before expanding scope.

Each slice is tested by the user before the next begins; nothing is pushed without the user's go-ahead.

These can be built as vertical slices if that better suits the existing development approach. No integration or generation tooling should become a prerequisite for completing a slice.

## 15. V1 acceptance checklist

The following tests use real scenarios from the image generation experiments and should be achievable in the finished V1.

- [ ] Configure a local artwork root and reopen the application with the catalogue intact; handle denied or lost access without data loss.
- [ ] Add multiple characters in one universe quickly, without entering unnecessary metadata or importing images first.
- [ ] New characters have Costume, Action, Casual, Dinner and Beach/Pool categories automatically.
- [ ] Add a custom category and store multiple images in a category.
- [ ] Save, edit and copy a character Base Description independently of its images.
- [ ] Import a local artwork file into the appropriate nested directory; preserve the original and display a thumbnail and full-size preview.
- [ ] Add, edit and copy a hosted URL; the local original remains independently accessible.
- [ ] Import two files with the same filename without silently overwriting either one.
- [ ] Store the Titans eleven-character portrait once, associate all eleven members and find the same asset from each character's Ensemble Appearances view.
- [ ] Import an ensemble illustration featuring only a subset of the team; absent members do not show the artwork as an appearance.
- [ ] Create Titans: Costa Rica and store a mixture of cover art, beach illustrations and location images without mandatory character categories.
- [ ] Flag Kurt and Beast, enter explanatory notes, and retrieve them via the Known Generation Issues filter.
- [ ] Clear a flag while preserving its historical notes; ordinary image defects need not activate it.
- [ ] Find artwork by character name/alias, universe, category, team, project or relevant tags; copy an available prompt or hosted URL.
- [ ] Identify priority characters with empty categories without needing to open every record; empty categories are not treated as failures.
- [ ] Missing local files or invalid hosted URLs are reported without silently deleting the metadata; relinking restores access where available.
- [ ] Removing a shared reference does not delete the original file or break the remaining references.
- [ ] Export a metadata-only backup with no embedded image binaries, restore it, reconnect the image root and recover the character/ensemble/project relationships and notes.
- [ ] Browse a representative large collection without loading every full-resolution image or requiring the full image archive to be serialized into memory.
- [ ] Complete every workflow without opening, connecting to or modifying AnansiForge or Bio Builder.
- [ ] Multi-image drop into a character/category files a whole audit batch for that character without per-image dialogs.
- [ ] Re-importing an exact duplicate offers a placement on the existing asset instead of a second copy.
- [ ] Renaming a character renames its folder; catalogue paths stay valid; partial failure is reported, not silent.
- [ ] Trashing a file moves it to `.anansigallery/trash/` and it can be restored; removing a placement never touches the file.
- [ ] A corrupted or deleted manifest recovers from the rotating backup with no record loss beyond the last save.
- [ ] With two tabs open, saving in one prompts the other to reload rather than overwriting.
- [ ] Folder permission lost on reopen: catalogue remains browsable from metadata and thumbnails, and one-click reconnect restores access to originals.
- [ ] A cross-universe project exists without a universe assignment.
- [ ] A character cover image can be chosen and persists; roster cards show it.
- [ ] A recipe selected at import is searchable, and finds every asset made with it.
- [ ] Imported files carry readable template names in the archive, with original filenames retained in metadata.
- [ ] Bulk import stages a whole generation-session dump into `_Inbox/`; Downloads originals can be deleted before assignment with no loss.
- [ ] Triage assigns a multi-selected set to a character/category in one action; files land renamed and sequenced exactly as audit import would file them.
- [ ] Sequential assign-and-next files a mixed batch character by character without leaving triage; undo reverses the last assignment.
- [ ] A duplicate already in the library is flagged at staging and never copied a second time.
- [ ] The unassigned count is visible until the Inbox is empty.

## 16. Definition of done

AnansiGallery V1 is complete when the user can maintain a curated, retrievable artwork archive independently of AnansiForge, with a familiar interface and a sensible on-disk structure. The artwork is easy to find both inside and outside Gallery, optional hosted references can be copied manually, ensemble artwork is shared rather than duplicated, and noteworthy generation problems are visible before the next generation session.

The initial value proposition is deliberately simple:

**Find the right image. Know what artwork exists. Know what still needs generating. Preserve the prompt and the lessons learned. Keep the files organized.**

Anything beyond that must earn its place through practical use of the library.
