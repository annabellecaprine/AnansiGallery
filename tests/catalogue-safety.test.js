"use strict";
/* Gallery catalogue safety (Dec 31, 2026 truncation lesson):
   unknown fields survive load->save at every level; restore accepts
   .json.gz directly and backup envelopes; plain success/failure.
   Run: node tests/catalogue-safety.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const zlib = require("zlib");
const assert = require("assert");

function makeEl(id) {
  return { id: id || "", innerHTML: "", textContent: "", value: "",
    checked: false, hidden: false, disabled: false, offsetHeight: 0,
    scrollTop: 0, isConnected: true, style: { setProperty() {} },
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getAttribute() { return null; }, appendChild() {}, remove() {},
    click() {}, focus() {}, select() {}, scrollIntoView() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    contains() { return false; } };
}
const elements = new Map();
const documentStub = {
  activeElement: null, body: makeEl("body"), documentElement: makeEl("html"),
  getElementById(id) { if (!elements.has(id)) elements.set(id, makeEl(id)); return elements.get(id); },
  querySelector() { return null; }, querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; }, addEventListener() {}
};
documentStub.activeElement = documentStub.body;
const store = new Map();
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox = { console, document: documentStub, navigator: {}, setTimeout,
  clearTimeout, URL, Blob, crypto: globalThis.crypto, isSecureContext: true,
  TextDecoder, TextEncoder, Response,
  DecompressionStream: globalThis.DecompressionStream,
  CompressionStream: globalThis.CompressionStream,
  scrollTo() {}, addEventListener() {},
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null,
                  setItem: (k, v) => store.set(k, String(v)) } };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const plain = x => JSON.parse(JSON.stringify(x));

function catalogue() {
  return {
    schemaVersion: 1, revision: 2218,
    createdAt: "2026-12-31T00:00:00Z", updatedAt: "2026-12-31T00:00:00Z",
    futureTopLevel: { canary: "top", nested: [1, { two: true }] },
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0, futureUniverse: "u" }],
    categoryDefs: [{ id: "c1", key: "costume", label: "Costume",
      folderName: "Costume", sortOrder: 0, isDefault: true, futureCat: 7 }],
    characters: [{ id: "ch1", universeId: "u1", name: "Zoe", alias: "",
      baseDescription: "base", coverAssetId: null, futureCharacter: "ch",
      promptProfile: {
        appearance: "adult woman", signature: "sig", palette: "pal",
        futureProfile: { keep: true },
        forms: [{ id: "form-base", name: "Base", futureForm: "f",
          appearanceProse: "adult woman",
          traits: [{ id: "trait-age", trait: "Age", short: "adult",
            long: "adult woman", futureTrait: "t" }] }],
        outfits: [{ id: "o1", name: "Coat", description: "brown coat",
          categoryId: "c1", grooming: "", tags: [], source: "manual",
          futureOutfit: "o" }] } }],
    characterCategories: [{ characterId: "ch1", categoryId: "c1",
      sortOrder: 0, futureLink: "cc" }],
    recipes: [{ id: "r1", name: "Recipe", futureRecipe: "r",
      promptTemplate: { opening: "open", composition: "", avoid: "",
        futureTemplate: "tpl" } }],
    assets: [{ id: "a1", title: "Zoe 001", prompt: "PROMPT",
      localRelativePath: "x.png", contentHash: "h1", futureAsset: "a",
      promptParts: { pose: "standing", setting: "", text: "",
        interaction: "", composition: "", futureParts: "pp",
        cast: [{ characterId: "ch1", role: "lead", futureCast: "cast" }],
        assembledFrom: { characterId: "ch1", futureFrom: "af" } },
      generationProvenance: { model: "krea-2-turbo", futureProv: "gp",
        modelStack: { unet: "u", futureStack: "ms" } },
      forgeCoverProvenance: { source: "forge-cover", coverId: "cv1",
        futureForge: "fc" } }],
    placements: [{ id: "p1", assetId: "a1", collectionType: "character",
      collectionId: "ch1", categoryId: "c1", isPrimary: true,
      futurePlacement: "pl" }],
    assetCharacters: [{ assetId: "a1", characterId: "ch1", futureAC: "ac" }],
    ensembles: [{ id: "e1", name: "Crew", futureEnsemble: "e" }],
    projects: [{ id: "pr1", name: "Proj", futureProject: "pr" }],
    ensembleMembers: [{ ensembleId: "e1", characterId: "ch1", futureEM: "em" }],
    projectMembers: [], recentCharacterIds: [], recentEnsembleIds: [],
    recentProjectIds: [], trashedAssets: [], nearDupIgnore: [],
    dupNameIgnore: [], deletedRecords: [], deletedProjects: [],
    lastUndo: { kind: "assign", label: "x", savedAt: null,
      items: [{ assetId: "a1" }], futureUndo: "undo" },
    wardrobe: [{ id: "w1", name: "Tux", description: "tuxedo",
      categoryId: "c1", grooming: "", tags: [], source: "manual",
      scope: "universal", ensembleIds: [], universeIds: [],
      futureWardrobe: "w" }],
    promptPresets: { futurePresets: "presets",
      poses: [{ id: "pose1", name: "Stand", text: "standing",
        futurePreset: "pose" }],
      settings: [], interactions: [], compositions: [] },
    promptMigration: { futureMigration: "mig",
      reviewed: { ch1: { status: "accepted", at: null, futureReview: "rev" } } },
    plannedGenerations: [{ id: "pg1", prompt: "draw zoe", status: "planned",
      futurePlanned: "pg",
      cast: [{ characterId: "ch1", pose: "stand", futurePlannedCast: "pc" }] }],
    buildLists: [{ id: "bl1", name: "List", createdAt: "", futureList: "bl" }]
  };
}

let passed = 0;
async function test(name, fn) {
  await fn(); passed++; console.log("ok - " + name);
}

(async () => {
  await test("unknown fields survive normalize round-trip at all levels", () => {
    const c = catalogue();
    AG.normalizeCatalogue(c);
    const saved = plain(c);               // load -> save serialization
    const reloaded = plain(saved);
    AG.normalizeCatalogue(reloaded);      // second load must be fixed point
    for (const obj of [saved, reloaded]) {
      assert.deepStrictEqual(obj.futureTopLevel, { canary: "top", nested: [1, { two: true }] });
      assert.strictEqual(obj.universes[0].futureUniverse, "u");
      assert.strictEqual(obj.categoryDefs[0].futureCat, 7);
      assert.strictEqual(obj.characters[0].futureCharacter, "ch");
      assert.deepStrictEqual(obj.characters[0].promptProfile.futureProfile, { keep: true });
      assert.strictEqual(obj.characters[0].promptProfile.forms[0].futureForm, "f");
      assert.strictEqual(obj.characters[0].promptProfile.forms[0].traits
        .find(r => r.id === "AG-TRAIT-AGE").futureTrait, "t");
      assert.strictEqual(obj.characters[0].promptProfile.outfits[0].futureOutfit, "o");
      assert.strictEqual(obj.characterCategories[0].futureLink, "cc");
      assert.strictEqual(obj.recipes[0].futureRecipe, "r");
      assert.strictEqual(obj.recipes[0].promptTemplate.futureTemplate, "tpl");
      assert.strictEqual(obj.assets[0].futureAsset, "a");
      assert.strictEqual(obj.assets[0].promptParts.futureParts, "pp");
      assert.strictEqual(obj.assets[0].promptParts.cast[0].futureCast, "cast");
      assert.strictEqual(obj.assets[0].promptParts.assembledFrom.futureFrom, "af");
      assert.strictEqual(obj.assets[0].generationProvenance.futureProv, "gp");
      assert.strictEqual(obj.assets[0].generationProvenance.modelStack.futureStack, "ms");
      assert.strictEqual(obj.assets[0].forgeCoverProvenance.futureForge, "fc");
      assert.strictEqual(obj.placements[0].futurePlacement, "pl");
      assert.strictEqual(obj.assetCharacters[0].futureAC, "ac");
      assert.strictEqual(obj.ensembles[0].futureEnsemble, "e");
      assert.strictEqual(obj.projects[0].futureProject, "pr");
      assert.strictEqual(obj.ensembleMembers[0].futureEM, "em");
      assert.strictEqual(obj.lastUndo.futureUndo, "undo");
      assert.strictEqual(obj.wardrobe[0].futureWardrobe, "w");
      assert.strictEqual(obj.promptPresets.futurePresets, "presets");
      assert.strictEqual(obj.promptPresets.poses[0].futurePreset, "pose");
      assert.strictEqual(obj.promptMigration.futureMigration, "mig");
      assert.strictEqual(obj.promptMigration.reviewed.ch1.futureReview, "rev");
      assert.strictEqual(obj.plannedGenerations[0].futurePlanned, "pg");
      assert.strictEqual(obj.plannedGenerations[0].cast[0].futurePlannedCast, "pc");
      assert.strictEqual(obj.buildLists[0].futureList, "bl");
    }
    assert.strictEqual(AG.validateCatalogue(reloaded), null);
  });

  await test("gzip backup parses via readBackupFileText + parse helper", async () => {
    const text = JSON.stringify(catalogue());
    const gz = zlib.gzipSync(Buffer.from(text, "utf8"));
    assert.strictEqual(gz[0], 0x1f); assert.strictEqual(gz[1], 0x8b);
    // Named .json but gzip magic: detection must not rely on extension.
    const file = new Blob([gz], { type: "application/gzip" });
    file.name = "catalogue-20261231-r2218.json";
    const decoded = await AG.readBackupFileText(file, file.name);
    assert.strictEqual(decoded, text);
    const parsed = AG.parseCatalogueBackupText(decoded, file.name);
    assert.strictEqual(parsed.catalogue.revision, 2218);
    assert.strictEqual(parsed.envelope, null);
    // Plain json still works.
    const plainFile = new Blob([text], { type: "application/json" });
    assert.strictEqual(await AG.readBackupFileText(plainFile, "x.json"), text);
  });

  await test("backup envelopes unwrap; manifest named plainly", () => {
    const cat = catalogue();
    for (const wrapped of [{ catalogue: cat }, { data: { catalogue: cat } },
                           { backup: { catalogue: cat } }]) {
      const parsed = AG.parseCatalogueBackupText(JSON.stringify(wrapped), "b.json");
      assert.strictEqual(parsed.catalogue.revision, 2218);
      assert(parsed.envelope, "envelope kind reported");
    }
    assert.throws(
      () => AG.parseCatalogueBackupText(JSON.stringify(
        { schema: "anansi-gallery-backup", version: 1, files: [] }), "m.json"),
      /backup manifest.*not a catalogue/);
  });

  await test("bad schema error names what was found", () => {
    assert.throws(
      () => AG.parseCatalogueBackupText(
        JSON.stringify({ schemaVersion: 99 }), "future.json"),
      /Restore refused: Unsupported schemaVersion: 99 \(expected 1\)/);
    assert.throws(
      () => AG.parseCatalogueBackupText("{nope", "bad.json"),
      /not valid JSON/);
    assert.throws(
      () => AG.parseCatalogueBackupText(
        JSON.stringify({ catalogue: { schemaVersion: "x" } }), "env.json"),
      /Unsupported schemaVersion: x.*inside envelope catalogue/);
  });

  await test("restore success message carries revision and counts", () => {
    const msg = AG.restoreSuccessMessage(
      { revision: 2219, characters: 332, assets: 706, ensembles: 6, projects: 91 },
      "catalogue-r2218.json.gz", "catalogue.pre-restore-1.json");
    assert(msg.includes("✓ Catalogue restored from catalogue-r2218.json.gz"));
    assert(msg.includes("revision 2219"));
    assert(msg.includes("332 characters"));
    assert(msg.includes("706 assets"));
    assert(msg.includes("catalogue.pre-restore-1.json"));
  });

  await test("restore/verify pickers accept .json.gz; no silent reload path", () => {
    assert(html.includes('id="file-restore" accept=".json,.json.gz'),
      "restore picker accepts gz");
    assert(html.includes('id="file-verify" accept=".json,.json.gz'),
      "verify picker accepts gz");
    assert(!html.includes("location.reload"), "restore never reloads silently");
    assert(html.includes("Restore failed — current catalogue kept"),
      "failure banner plain");
  });

  console.log("\ncatalogue safety ok (" + passed + " tests)");
})().catch(err => { console.error(err); process.exit(1); });
