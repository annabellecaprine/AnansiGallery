"use strict";
/* Section 7 safety-slice tests. No dependencies: extracts the
   SAFETY-PURE section from index.html and pins its behavior.
   Run: node tests/safety.test.js */
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const start = html.indexOf("/* SAFETY-PURE-START");
const end = html.indexOf("/* SAFETY-PURE-END */");
assert(start >= 0 && end > start, "SAFETY-PURE markers present");
const pure = html.slice(start, end);
// The pure section must not reach for DOM/filesystem/catalogue globals.
for (const banned of ["document.", "window.", "state.", "indexedDB", "fetch("]) {
  assert(!pure.includes(banned), "pure section must not reference " + banned);
}
const api = new Function(pure + `
  return {BACKUP_KEEP, backupFileName, isBackupFileName, selectBackupsToPrune, backupGenerationNames, backupCompanionNames, buildBackupManifest,
    snapshotFileName, safeHttpUrl, needsLargeBatchConfirm, makeSerialQueue,
    characterFolderCollisionIn, categoryFolderCollisionIn,
    findHashRestoreCandidate, makeLastUndo, normalizeLastUndoShape,
    validateCatalogue, integrityIssuesFor, sanitizeFolder, slugify};`)();

let passed = 0;
function test(name, fn) {
  return Promise.resolve().then(fn).then(() => {
    passed++; console.log("ok - " + name);
  });
}

function baseCatalogue() {
  return {
    schemaVersion: 1, revision: 537, createdAt: "2026-12-25T00:00:00Z",
    updatedAt: "2026-12-25T00:00:00Z",
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0 }],
    categoryDefs: [
      { id: "c1", key: "costume", label: "Costume", folderName: "Costume", sortOrder: 0, isDefault: true },
      { id: "c2", key: "beach-pool", label: "Beach/Pool", folderName: "Beach-Pool", sortOrder: 4, isDefault: true }
    ],
    characters: [{ id: "ch1", universeId: "u1", name: "Dinah Lance", coverAssetId: null }],
    characterCategories: [{ characterId: "ch1", categoryId: "c1", sortOrder: 0 }],
    recipes: [{ id: "r1", name: "Recipe" }],
    assets: [{ id: "a1", title: "Dinah — Costume 001", contentHash: "hash1",
      recipeId: "r1", localRelativePath: "Marvel/Dinah Lance/Costume/x.png" }],
    placements: [{ id: "p1", assetId: "a1", collectionType: "character",
      collectionId: "ch1", categoryId: "c1", isPrimary: true }],
    assetCharacters: [{ assetId: "a1", characterId: "ch1" }],
    ensembles: [], projects: [], ensembleMembers: [],
    recentCharacterIds: [], recentEnsembleIds: [], recentProjectIds: [],
    trashedAssets: [], nearDupIgnore: []
    // note: no deletedRecords / lastUndo — pre-safety-slice shape
  };
}

(async () => {
  await test("backup names are timestamped, sortable, recognized", () => {
    const d = new Date(2026, 11, 25, 19, 50, 45, 123);
    const name = api.backupFileName(d, 537, "ab12cd34");
    assert.strictEqual(name, "catalogue-20261225-195045-123-r537-ab12cd34.json");
    assert(api.isBackupFileName(name));
    assert(!api.isBackupFileName("catalogue.bak1.json"));
    assert(!api.isBackupFileName("catalogue.json"));
    assert(!api.isBackupFileName("other-20261225-195045-123-r537-x.json"));
  });

  await test("backup prune keeps newest 10, ignores foreign files", () => {
    const names = [];
    for (let i = 1; i <= 14; i++) {
      names.push(api.backupFileName(new Date(2026, 11, 25, 10, 0, i, 0), 500 + i, "r" + i));
    }
    names.push("catalogue.bak1.json", "notes.txt");
    const doomed = api.selectBackupsToPrune(names.slice().reverse());
    assert.strictEqual(api.BACKUP_KEEP, 10);
    assert.strictEqual(doomed.length, 4);
    // Oldest four generations are pruned.
    for (let i = 1; i <= 4; i++) assert(doomed.some(n => n.includes("-r" + (500 + i) + "-")));
    assert.deepStrictEqual(api.selectBackupsToPrune(names.slice(0, 5)), []);
    assert.strictEqual(api.selectBackupsToPrune(names, 3).length, 11);
  });

  await test("gzip backup names, companions, manifest ledger scope", () => {
    const names = api.backupGenerationNames(new Date(2026,11,25,19,50,45,123),537,"ab12cd34",true);
    assert(names.catalogue.endsWith(".json.gz") && api.isBackupFileName(names.catalogue));
    assert(names.ledger.startsWith("generation-ledger-") && names.ledger.endsWith(".json.gz"));
    assert(names.manifest.endsWith(".manifest.json"));
    assert(api.backupCompanionNames(names.catalogue).includes(names.manifest));
    const manifest = api.buildBackupManifest({catalogueRevision:537,files:[
      {role:"catalogue",name:names.catalogue,bytes:10,sha256:"a",encoding:"gzip"},
      {role:"generation-ledger",name:names.ledger,bytes:5,sha256:"b",encoding:"gzip"}]});
    assert.strictEqual(manifest.ledgerIncluded,true);
    assert.strictEqual(manifest.files.length,2);
  });

  await test("snapshot names carry ms + random suffix", () => {
    const d = new Date(2026, 11, 25, 19, 50, 45, 7);
    assert.strictEqual(
      api.snapshotFileName("catalogue.pre-restore", d, "zz99"),
      "catalogue.pre-restore-20261225-195045-007-zz99.json");
    assert.notStrictEqual(
      api.snapshotFileName("catalogue.corrupt", d, "aaaa"),
      api.snapshotFileName("catalogue.corrupt", d, "bbbb"));
  });

  await test("hosted URL allowlist is http/https only", () => {
    assert.strictEqual(api.safeHttpUrl("https://example.com/x.png"), "https://example.com/x.png");
    assert.strictEqual(api.safeHttpUrl(" http://example.com "), "http://example.com/");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd",
      "//example.com/x", "example.com/x", "", "  ", null, undefined]) {
      assert.strictEqual(api.safeHttpUrl(bad), null, "rejected: " + bad);
    }
  });

  await test("large-batch confirm threshold is >25", () => {
    assert.strictEqual(api.needsLargeBatchConfirm(25), false);
    assert.strictEqual(api.needsLargeBatchConfirm(26), true);
    assert.strictEqual(api.needsLargeBatchConfirm(0), false);
  });

  await test("serial queue runs in order and survives rejection", async () => {
    const q = api.makeSerialQueue();
    const order = [];
    const slow = q.enqueue(() => new Promise(res =>
      setTimeout(() => { order.push("slow"); res("slow"); }, 30)));
    const fast = q.enqueue(() => { order.push("fast"); return "fast"; });
    const boom = q.enqueue(() => { order.push("boom"); throw new Error("nope"); });
    const after = q.enqueue(() => { order.push("after"); return "after"; });
    assert.strictEqual(await slow, "slow");
    assert.strictEqual(await fast, "fast");
    await assert.rejects(boom, /nope/);
    assert.strictEqual(await after, "after");
    assert.deepStrictEqual(order, ["slow", "fast", "boom", "after"]);
  });

  await test("character folder collision is same-universe only", () => {
    const chars = [
      { id: "1", name: "Dinah Lance", universeId: "u1" },
      { id: "2", name: "Dinah Lance", universeId: "u2" },
      { id: "3", name: "Solo", universeId: null }
    ];
    assert.strictEqual(api.characterFolderCollisionIn(chars, "Dinah Lance", "u1", null).id, "1");
    // Sanitized folder equality, not display-name equality.
    assert.strictEqual(api.characterFolderCollisionIn(chars, "Dinah/Lance", "u1", null), null);
    assert.strictEqual(api.characterFolderCollisionIn(
      [{ id: "9", name: "A/B", universeId: "u1" }], "A-B", "u1", null).id, "9");
    assert.strictEqual(api.characterFolderCollisionIn(chars, "Dinah Lance", "u3", null), null);
    assert.strictEqual(api.characterFolderCollisionIn(chars, "Dinah Lance", "u1", "1"), null);
    assert.strictEqual(api.characterFolderCollisionIn(chars, "Solo", null, null).id, "3");
    assert.strictEqual(api.characterFolderCollisionIn(chars, "Solo", "u1", null), null);
  });

  await test("category folder collision catches Beach/Pool vs Beach-Pool", () => {
    const defs = [
      { id: "c2", label: "Beach/Pool", folderName: "Beach-Pool" },
      { id: "c1", label: "Costume", folderName: "Costume" }
    ];
    assert.strictEqual(api.categoryFolderCollisionIn(defs, "Beach-Pool", null).id, "c2");
    assert.strictEqual(api.categoryFolderCollisionIn(defs, "beach-pool", null).id, "c2");
    assert.strictEqual(api.categoryFolderCollisionIn(defs, "Beach-Pool", "c2"), null);
    assert.strictEqual(api.categoryFolderCollisionIn(defs, "Training", null), null);
  });

  await test("hash restore candidate prefers deleted, then trashed", () => {
    const c = baseCatalogue();
    c.trashedAssets = [{ id: "t1", asset: { id: "a9", title: "Trashed", contentHash: "h9" } }];
    c.deletedRecords = [{ id: "d1", asset: { id: "a8", title: "Deleted", contentHash: "h8" } }];
    assert.strictEqual(api.findHashRestoreCandidate(c, "h8").kind, "deleted");
    assert.strictEqual(api.findHashRestoreCandidate(c, "h9").kind, "trashed");
    assert.strictEqual(api.findHashRestoreCandidate(c, "nope"), null);
    assert.strictEqual(api.findHashRestoreCandidate(baseCatalogue(), "h9"), null);
    c.deletedRecords.push({ id: "d2", asset: { id: "a7", title: "Both", contentHash: "h9" } });
    assert.strictEqual(api.findHashRestoreCandidate(c, "h9").kind, "deleted");
  });

  await test("last-undo shape round-trips and rejects malformed", () => {
    const assign = api.makeLastUndo("assign", "Last: 2 item(s) → X",
      [{ assetId: "a1", fromPath: "_Inbox/x.png", toPath: "U/C/x.png" }], null, "2026-12-25T00:00:00Z");
    const round = api.normalizeLastUndoShape(JSON.parse(JSON.stringify(assign)));
    assert.strictEqual(round.kind, "assign");
    assert.strictEqual(round.items.length, 1);
    const del = api.makeLastUndo("delete-record", "Deleted record", null, "entry1", null);
    assert.strictEqual(api.normalizeLastUndoShape(del).entryId, "entry1");
    for (const bad of [null, undefined, "x", [], {}, { kind: "nope" },
      { kind: "assign", items: [] }, { kind: "assign", items: [{ noId: 1 }] },
      { kind: "delete-record" }, { kind: "delete-record", entryId: 5 }]) {
      assert.strictEqual(api.normalizeLastUndoShape(bad), null, "rejected " + JSON.stringify(bad));
    }
  });

  await test("pre-slice catalogue (rev537 shape, no new fields) validates", () => {
    assert.strictEqual(api.validateCatalogue(baseCatalogue()), null);
    const withNew = baseCatalogue();
    withNew.deletedRecords = [];
    withNew.lastUndo = api.makeLastUndo("reassign", "x", [{ assetId: "a1" }], null, null);
    assert.strictEqual(api.validateCatalogue(withNew), null);
  });

  await test("validation rejects broken shapes", () => {
    assert(api.validateCatalogue(null));
    assert(api.validateCatalogue({ schemaVersion: 2 }));
    const c = baseCatalogue(); delete c.assets;
    assert(/assets/.test(api.validateCatalogue(c)));
    const c2 = baseCatalogue(); c2.revision = "537";
    assert(/revision/.test(api.validateCatalogue(c2)));
    const c3 = baseCatalogue(); c3.characters.push({ name: "No id" });
    assert(/id/.test(api.validateCatalogue(c3)));
    const c4 = baseCatalogue(); c4.deletedRecords = {};
    assert(/deletedRecords/.test(api.validateCatalogue(c4)));
  });

  await test("integrity: clean catalogue has no issues", () => {
    const r = api.integrityIssuesFor(baseCatalogue());
    assert.deepStrictEqual(r.issues, []);
    assert.strictEqual(r.fixable + r.unfixable, 0);
  });

  await test("integrity catches semantic breakage shape checks miss", () => {
    const c = baseCatalogue();
    assert.strictEqual(api.validateCatalogue(c), null);
    c.placements.push({ id: "p2", assetId: "a1", collectionType: "character",
      collectionId: "ghost", categoryId: "c1", isPrimary: true }); // dangling + multi-primary
    c.assets.push({ id: "a2", title: "Dupe", contentHash: "hash1", recipeId: "ghost-recipe" });
    c.characters.push({ id: "ch2", universeId: "u1", name: "Dinah Lance", coverAssetId: "ghost" });
    c.categoryDefs.push({ id: "c9", label: "Beach-Pool", folderName: "Beach-Pool" });
    c.assets[0].decodeError = true;
    c.deletedRecords = [{ id: "d1", asset: { id: "a1", title: "Live dupe" } }];
    c.lastUndo = { kind: "assign", items: [] };
    const r = api.integrityIssuesFor(c);
    const kinds = r.issues.map(i => i.kind);
    for (const k of ["dangling-placement", "multi-primary", "duplicate-hash",
      "no-primary", "dangling-recipe", "character-folder-collision",
      "category-folder-collision", "dangling-cover", "decode-error",
      "restore-entry-duplicate", "broken-last-undo"]) {
      assert(kinds.includes(k), "expected issue kind " + k + " in " + kinds.join(","));
    }
    assert(r.fixable > 0 && r.unfixable > 0);
  });

  console.log("\n" + passed + " safety tests passed.");
})().catch(err => {
  console.error("FAIL:", err && err.stack || err);
  process.exit(1);
});
