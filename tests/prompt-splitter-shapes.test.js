"use strict";
/* Splitter improvement pass (Bradley approved Dec 27, 2026): the four
   failure shapes from migration review — opening-prefix leak
   (Constantine/Oliver), no-"Wearing" garment + posture sentences
   (Bobby Drake), attire noun inside Appearance (Jervis Tetch).
   Fixtures per the Dec 27 test sheet; attire/pose/style tails marked
   † there are reconstructed. asset.prompt canonical, never altered.
   Run: node tests/prompt-splitter-shapes.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

/* ---------- minimal DOM (same harness as prompt-builder-slice2) ---------- */
function makeEl(id) {
  return { id: id || "", innerHTML: "", textContent: "", value: "", checked: false,
    hidden: false, disabled: false, offsetHeight: 0, scrollTop: 0, isConnected: true,
    style: { setProperty() {} },
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); },
      toggle(c, force) { if (force === undefined) force = !this._s.has(c);
        if (force) this._s.add(c); else this._s.delete(c); return force; } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getAttribute() { return null; }, appendChild() {}, remove() {}, click() {},
    focus() {}, select() {}, scrollIntoView() {},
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
  scrollTo() {}, addEventListener() {},
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null,
                  setItem: (k, v) => store.set(k, String(v)) } };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const plain = x => JSON.parse(JSON.stringify(x));

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }

const CONSTANTINE = ". portrait. comic book art A lean British occult detective in his late thirties with short, tousled sandy-blonde hair, tired blue eyes, light facial stubble, and weathered angular features. Wearing a rumpled beige trench coat over a white shirt and loosened red tie. Standing in a rain-slick London alley at night, cigarette smoke curling upward. Highly detailed comic book illustration, intricate crosshatching.";
const OLIVER = ". portrait. comic book art a tall, athletic man in his early thirties with short blond hair and a trimmed goatee. A small green domino mask surrounds his eyes. Wearing a dark green hooded tactical suit with brown leather straps and a quiver across his back. Standing on a city rooftop at night, bow lowered at his side. Highly detailed comic book illustration, intricate crosshatching.";
const BOBBY = "A young adult man formed entirely of translucent blue ice, with a lean athletic build. His smooth ice skin catches the light, and his short crystalline hair is swept back. Bright blue eyes and a confident grin complete his frozen features. Dark blue fitted superhero shorts with a red circular X-emblem belt buckle. Relaxed standing posture, faint frost beneath his feet, understated futuristic interior.";
const JERVIS = "A slight, eccentric man in his forties with pale skin, a long pointed nose, and a nervous grin. Wispy untidy blond hair extends beneath an oversized forest-green Victorian top hat decorated with a cream paper card reading \"10/6\". Wearing a green tailcoat over a cream waistcoat with a large bow tie. Standing in a whimsical tea garden, teacup raised in one hand. Highly detailed comic book illustration, intricate crosshatching.";
const DICK = "A handsome adult male acrobatic vigilante in his late twenties with a lean gymnast physique, bright blue eyes, and thick tousled jet-black hair. Wearing a streamlined fitted black tactical bodysuit with a brilliant electric-blue bird emblem across his chest. A small angular black domino mask surrounds his eyes. Black gloves and lightweight combat boots. No cape, no hood, no bulky armor. Perched casually on the edge of a metropolitan rooftop at night, one foot raised on the parapet, wearing a charming grin. Blue moonlight and warm city lights. Highly detailed American superhero comic book illustration, bold variable-weight ink lines, intricate crosshatching, rich saturated colors, dramatic directional lighting.";

test("opening leak: Constantine fragment moves to Style, remainder capitalized", () => {
  const s = AG.splitPromptHeuristic(CONSTANTINE);
  assert(s.appearance.startsWith("A lean British occult detective"), s.appearance);
  assert(!s.appearance.includes("portrait"), s.appearance);
  assert(s.style.includes("portrait. comic book art"), s.style);
  assert(s.attire.includes("trench coat"), s.attire);
  assert.strictEqual(s.confidence, "high", JSON.stringify(s.flags));
  assert.deepStrictEqual(plain(s.flags), []);
});

test("opening leak: Oliver lower-case remainder capitalized, mask stays identity", () => {
  const s = AG.splitPromptHeuristic(OLIVER);
  assert(s.appearance.startsWith("A tall, athletic man"), s.appearance);
  assert(s.appearance.includes("domino mask"), s.appearance);
  assert(!s.attire.includes("domino mask"), s.attire);
  assert(s.style.includes("portrait. comic book art"), s.style);
  assert(!s.flags.some(f => f.includes("attire noun")),
    "mask excluded from attire-noun flag: " + s.flags.join());
  assert.strictEqual(s.confidence, "high", JSON.stringify(s.flags));
});

test("opening leak: plain 'comic book art' opening strips too", () => {
  const s = AG.splitPromptHeuristic("comic book art a lean British occult detective with sandy-blonde hair and tired blue eyes. Wearing a rumpled beige trench coat. Standing in a London alley at night.");
  assert(s.appearance.startsWith("A lean British occult detective"), s.appearance);
  assert.strictEqual(s.style, "comic book art", s.style);
});

test("opening guard: mid-prompt fragment and short remainder never strip", () => {
  const mid = AG.splitPromptHeuristic("A tall woman with long red hair and green eyes. Wearing a black evening gown. Standing in a garden. Comic book art with bold ink lines and rich colors throughout.");
  assert(mid.appearance.startsWith("A tall woman"), mid.appearance);
  assert(!mid.style.includes("comic book art"), "mid-prompt not stripped: " + mid.style);
  const short = AG.splitPromptHeuristic("comic book art A man.");
  assert(short.appearance.includes("comic book art"),
    "insubstantial remainder keeps fragment: " + short.appearance);
  assert.strictEqual(short.style, "");
});

test("Bobby: garment-sentence attire + posture pose, fused flag, medium", () => {
  const s = AG.splitPromptHeuristic(BOBBY);
  assert(s.appearance.includes("translucent blue ice"), s.appearance);
  assert(s.appearance.includes("confident grin"), s.appearance);
  assert(!s.appearance.includes("shorts"), s.appearance);
  assert(!s.appearance.includes("posture"), s.appearance);
  assert.strictEqual(s.attire,
    "Dark blue fitted superhero shorts with a red circular X-emblem belt buckle.");
  assert.strictEqual(s.pose,
    "Relaxed standing posture, faint frost beneath his feet, understated futuristic interior.",
    "fused sentence kept whole as Pose");
  assert.strictEqual(s.setting, "");
  assert(s.flags.some(f => f.includes("Wearing")), "no-marker flag stays: " + s.flags.join());
  assert(s.flags.includes("setting fused into pose sentence"), s.flags.join());
  assert(!s.flags.some(f => f.includes("no attire")), s.flags.join());
  assert(!s.flags.some(f => f.includes("no pose/setting")), s.flags.join());
  assert.strictEqual(s.confidence, "medium", JSON.stringify(s.flags));
});

test("garment guard: body/face vocabulary keeps sentence in Appearance", () => {
  const s = AG.splitPromptHeuristic("A graceful adult woman with long red hair and green eyes. A scarlet dress hugs her curvy body beneath flowing crimson hair. Standing in an elegant ballroom interior.");
  assert(s.appearance.includes("scarlet dress"), s.appearance);
  assert.strictEqual(s.attire, "");
  assert(s.flags.some(f => f.includes("no attire")), s.flags.join());
  assert.strictEqual(s.confidence, "low", JSON.stringify(s.flags));
});

test("garment guard: mask sentence stays Appearance, shorts still attire", () => {
  const s = AG.splitPromptHeuristic("A tall athletic man with short blond hair and a trimmed goatee. A small green domino mask surrounds his eyes above the goatee. Dark green fitted shorts with a brown leather belt. Relaxed standing posture on a city rooftop at night.");
  assert(s.appearance.includes("domino mask"), s.appearance);
  assert(s.attire.includes("fitted shorts"), s.attire);
  assert(!s.attire.includes("mask"), s.attire);
  assert(s.pose.includes("Relaxed standing posture"), s.pose);
  assert.strictEqual(s.confidence, "medium", JSON.stringify(s.flags));
});

test("Jervis: hat flagged in Appearance, never moved, capped medium", () => {
  const s = AG.splitPromptHeuristic(JERVIS);
  assert(s.appearance.includes("Victorian top hat"), "hat stays put: " + s.appearance);
  assert(!s.attire.includes("top hat"), s.attire);
  assert(s.attire.includes("green tailcoat"), s.attire);
  assert(s.flags.includes("attire noun in Appearance — check Signature/Attire"),
    s.flags.join());
  assert.strictEqual(s.confidence, "medium", JSON.stringify(s.flags));
});

test("attire-noun flag: hood in Appearance also flags, stays put", () => {
  const s = AG.splitPromptHeuristic("A mysterious adult woman with dark hair and violet eyes. A deep hood shadows her face. Wearing a black cloak with a silver clasp. Standing in a moonlit garden. Highly detailed comic book illustration, intricate crosshatching.");
  assert(s.appearance.includes("deep hood"), s.appearance);
  assert(s.flags.some(f => f.includes("attire noun in Appearance")), s.flags.join());
  assert.strictEqual(s.confidence, "medium", JSON.stringify(s.flags));
});

test("regression: Dick Grayson split unchanged, no new flags", () => {
  const s = AG.splitPromptHeuristic(DICK);
  assert(s.appearance.includes("bright blue eyes"), s.appearance);
  assert(s.attire.includes("black tactical bodysuit"), s.attire);
  assert(s.attire.includes("domino mask"), "attire continuation: " + s.attire);
  assert(s.attire.includes("No cape"), s.attire);
  assert(s.pose.includes("Perched casually"), s.pose);
  assert(s.style.includes("crosshatching"), s.style);
  assert.strictEqual(s.confidence, "high", JSON.stringify(s.flags));
  assert.deepStrictEqual(plain(s.flags), []);
});

test("regression: mid-sentence mercenary wearing split unchanged", () => {
  const s = AG.splitPromptHeuristic("A muscular male mercenary wearing a bone-white skull mask. Dark tactical bodysuit with white boots and a flowing cape. Standing on an urban rooftop at night. Highly detailed comic illustration, crosshatching.");
  assert(s.appearance.includes("mercenary"), s.appearance);
  assert(s.attire.includes("skull mask"), s.attire);
  assert(s.pose.includes("Standing on an urban rooftop"), s.pose);
});

test("regression: old catalogue loads, asset.prompt byte-identical", () => {
  const cat = {
    schemaVersion: 1, revision: 100,
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0 }],
    categoryDefs: [{ id: "cat-costume", key: "costume", label: "Costume",
      folderName: "Costume", sortOrder: 0, isDefault: true }],
    characters: [{ id: "ch-bobby", universeId: "u1", name: "Bobby Drake",
      alias: "", baseDescription: "", priority: "Normal", coverAssetId: null,
      sortOrder: 0 }],
    characterCategories: [], recipes: [{ id: "r1", name: "Tensor comic" }],
    assets: [{ id: "a1", title: "Bobby — Costume", prompt: BOBBY, recipeId: "r1",
      tags: [], notes: "", hostedUrl: "", localRelativePath: "x.png",
      originalFilename: "x.png", contentHash: "h1", format: "png", width: 10,
      height: 10, fileSize: 1, favorite: false, reviewState: "unreviewed",
      importedAt: "2026-12-27T00:00:00Z", updatedAt: "2026-12-27T00:00:00Z",
      fileTrashed: false }],
    placements: [{ id: "p1", assetId: "a1", collectionType: "character",
      collectionId: "ch-bobby", categoryId: "cat-costume", isPrimary: true }],
    assetCharacters: []
  };
  AG.normalizeCatalogue(cat);
  const prop = AG.migrationProposal(cat.characters[0], cat);
  assert.strictEqual(cat.assets[0].prompt, BOBBY, "canonical prompt untouched");
  assert(!cat.characters[0].promptProfile, "proposal writes nothing");
  assert(!cat.assets[0].promptParts, "proposal writes nothing");
  assert(prop.appearance.includes("translucent blue ice"), prop.appearance);
  assert.strictEqual(prop.outfits.length, 1);
  assert(prop.outfits[0].description.includes("superhero shorts"),
    prop.outfits[0].description);
  assert.strictEqual(prop.confidence, "medium", prop.flags.join());
});

console.log("\n" + passed + " tests passed");
