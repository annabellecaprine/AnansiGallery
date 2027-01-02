"use strict";
/* G6 federation canaries (Bradley approved Jan 1, 2027): Dashboard
   deep links use only verified Studio routes (?screen=, host-aware
   Pages swap); metrics summary envelope matches Dashboard consumer
   shape; stub receipts publish link-backs without note bodies;
   config pointers show counts/names only, never keys/secrets;
   cross-pollinator proposal apply preserves forgeIdentity UUID onto
   unlinked characters and never overwrites a different link.
   Disposable fixture only. Run: node tests/g6-federation.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const { disposableCatalogue } = require("./fixtures/disposable-catalogue");

function makeEl(id) {
  return { id: id || "", innerHTML: "", textContent: "", value: "",
    checked: false, hidden: false, disabled: false, offsetHeight: 0,
    scrollTop: 0, isConnected: true, style: { setProperty() {} },
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); },
      toggle(c, force) { if (force === undefined) force = !this._s.has(c);
        if (force) this._s.add(c); else this._s.delete(c); return force; } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getAttribute() { return null; }, appendChild() {}, remove() {},
    click() {}, focus() {}, select() {}, scrollIntoView() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    contains() { return false; } };
}
const elements = new Map();
const documentStub = {
  activeElement: null, body: makeEl("body"),
  documentElement: makeEl("html"),
  getElementById(id) { if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id); },
  querySelector() { return null; }, querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; }, addEventListener() {}
};
documentStub.activeElement = documentStub.body;
const store = new Map();
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox = { console, document: documentStub, navigator: {},
  setTimeout, clearTimeout, URL, Blob, crypto: globalThis.crypto,
  isSecureContext: true, scrollTo() {}, addEventListener() {},
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null,
                  setItem: (k, v) => store.set(k, String(v)),
                  removeItem: k => store.delete(k) } };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const state = AG.state;
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }

function enriched() {
  const cat = disposableCatalogue();
  cat.artStubs.push(
    { id: "AG-stub-built", title: "Built cover", status: "built",
      notes: "SECRET NOTE BODY", source: "dashboard-stories",
      createdAt: "2027-01-01T00:00:00Z",
      closedAt: "2027-01-01T01:00:00Z", builtAssetId: "a-cover",
      futureStub: "keep" },
    { id: "AG-stub-closed", title: "Dropped idea", status: "closed",
      closedAt: "2027-01-01T02:00:00Z" });
  AG.normalizeCatalogue(cat);
  return cat;
}

(async () => {
  const cat = enriched();
  state.cat = cat; state.loadedRevision = cat.revision;

  await test("dashboard deep links: verified screens, host-aware", () => {
    assert.strictEqual(AG.dashboardUrl("settings", "anansicreationstudio.com"),
      "../?screen=settings");
    assert.strictEqual(AG.dashboardUrl("utilities", "anansicreationstudio.com"),
      "../?screen=utilities");
    assert.strictEqual(AG.dashboardUrl("metrics", "annabellecaprine.github.io"),
      "/AnansiCreationStudio/?screen=metrics");
    assert.strictEqual(AG.dashboardUrl("", "annabellecaprine.github.io"),
      "/AnansiCreationStudio/");
    assert.strictEqual(AG.dashboardUrl("invented", "anansicreationstudio.com"),
      "../", "unknown screen never invented");
    const top = AG.shellTopbarHtml();
    assert(top.includes("← Dashboard"));
    const audit = AG.auditSettingsHtml();
    for (const frag of ["?screen=settings", "?screen=utilities",
      "?screen=metrics", "?screen=stories", "🌐 Federation"])
      assert(audit.includes(frag), frag);
  });

  await test("metrics envelope matches Dashboard consumer shape", () => {
    const before = JSON.stringify(cat);
    const sum = AG.metricsSummary(cat);
    assert.strictEqual(sum.tool, "gallery");
    assert(sum.generatedAt && sum.sourceVersion === "catalogue-r" + cat.revision);
    for (const k of ["characters", "assets", "ensembles", "institutions",
      "covers", "identityLinked", "identityUnlinked", "openStubs",
      "builtStubs", "queuedBuilds", "inbox"])
      assert.strictEqual(typeof sum.counts[k], "number", k);
    assert.strictEqual(sum.counts.institutions, 1);
    assert.strictEqual(sum.counts.openStubs, 1);
    assert.strictEqual(sum.counts.builtStubs, 1);
    assert.strictEqual(sum.counts.identityLinked, 1,
      "legacy forgeIdentityId counts as linked");
    assert(Array.isArray(sum.gaps) &&
      sum.gaps.every(g => g.name && g.kind));
    assert(sum.attachments.every(a => a.kind &&
      typeof a.count === "number"));
    assert.strictEqual(typeof sum.health.revision, "number");
    assert(!JSON.stringify(sum).includes("SECRET NOTE BODY"));
    assert.strictEqual(JSON.stringify(cat), before, "builder is pure");
  });

  await test("stub receipts publish link-backs, no note bodies", () => {
    const sr = AG.stubReceipts(cat);
    assert.deepStrictEqual(
      [sr.counts.open, sr.counts.built, sr.counts.closed, sr.counts.total],
      [1, 1, 1, 3]);
    const built = sr.receipts.find(r => r.id === "AG-stub-built");
    assert.strictEqual(built.builtAssetId, "a-cover");
    assert.strictEqual(built.source, "dashboard-stories");
    assert(!("notes" in built));
    AG.publishMetricsSummary();
    const pub = JSON.parse(store.get("anansi-gallery-stub-receipts"));
    assert.strictEqual(pub.counts.built, 1);
    const met = JSON.parse(store.get("anansi-metrics-summary-gallery"));
    assert.strictEqual(met.counts.builtStubs, 1);
    const links = JSON.parse(store.get("anansi-gallery-identity-links"));
    assert.strictEqual(
      links.links.find(l => l.name === "Fixture Hero").forgeUuid,
      "ACS-fixture-identity");
    const intake = AG.intakeStubsHtml();
    assert(intake.includes("🧾 Receipt: Built"));
    assert(intake.includes("🌐 Source: dashboard-stories"));
  });

  await test("config pointers: counts/names only, never secrets", () => {
    store.set("anansi-document-root", "StudioRoot");
    store.set("anansi-llm-pool", JSON.stringify([
      { source: "x", name: "m1", tools: ["Gallery"], apiKey: "KEY-SECRET" },
      { source: "y", name: "m2", tools: ["Forge"], apiKey: "KEY2" }]));
    store.set("anansi-guest-keys", JSON.stringify([
      { username: "g1", scopes: ["gallery"], secret: "GUEST-SECRET" },
      { username: "g2", scopes: [], revoked: true, secret: "G2" }]));
    const fed = AG.federationPointers();
    assert.strictEqual(fed.documentRoot, "StudioRoot");
    assert.strictEqual(fed.llmModels, 2);
    assert.strictEqual(fed.llmGalleryModels, 1);
    assert.strictEqual(fed.guestKeys, 1);
    const audit = AG.auditSettingsHtml();
    assert(audit.includes("StudioRoot"));
    assert(audit.includes("1 enabled for Gallery"));
    assert(!audit.includes("KEY-SECRET") && !audit.includes("GUEST-SECRET"));
    store.delete("anansi-llm-pool"); store.delete("anansi-guest-keys");
    store.delete("anansi-document-root");
    const bare = AG.federationPointers();
    assert.strictEqual(bare.llmModels, null, "absent pool is unavailable, not 0");
    assert.strictEqual(bare.guestKeys, null);
  });

  await test("bee proposal apply links UUID, never overwrites", () => {
    const c2 = enriched();
    const partner = c2.characters.find(c => c.id === "ch-partner");
    const hero = c2.characters.find(c => c.id === "ch-hero");
    assert(!AG.characterForgeUuid(partner));
    const candidate = { characters: [
      { id: "ch-partner", name: partner.name,
        forgeIdentity: { uuid: "ACS-partner-uuid", slug: "partner" },
        promptProfile: { forms: [{ id: "form-base", name: "Base",
          traits: [{ id: "AG-TRAIT-AGE", trait: "Age",
            short: "adult", long: "adult" }] }], outfits: [] } },
      { id: "ch-hero", name: hero.name,
        forgeIdentity: { uuid: "ACS-DIFFERENT", slug: "hero" },
        promptProfile: { forms: [{ id: "form-base", name: "Base",
          traits: [{ id: "AG-TRAIT-AGE", trait: "Age",
            short: "adult", long: "adult" }] }], outfits: [] } }
    ]};
    const preview = AG.profileProposalPreview(candidate, c2, false);
    assert.strictEqual(
      preview.rows.find(r => r.id === "ch-partner").identityState,
      "will-link");
    assert.strictEqual(
      preview.rows.find(r => r.id === "ch-hero").identityState, "conflict");
    const result = AG.applyProfileProposalImport(
      candidate, ["ch-partner", "ch-hero"], c2);
    assert.strictEqual(result.identityLinked, 1);
    assert.strictEqual(AG.characterForgeUuid(partner), "ACS-partner-uuid");
    assert.strictEqual(partner.forgeIdentity.slug, "partner");
    assert.strictEqual(AG.characterForgeUuid(hero), "ACS-fixture-identity",
      "existing different link preserved");
  });

  console.log(passed + " tests passed");
})().catch(e => { console.error(e); process.exit(1); });
