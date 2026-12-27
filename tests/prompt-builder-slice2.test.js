"use strict";
/* Prompt Builder slice 2 (Bradley Dec 27, 2026): heuristic migration
   splitter + character-by-character review queue. asset.prompt canonical,
   never altered. Run: node tests/prompt-builder-slice2.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

/* ---------- fake File System Access (for gated-save tests) ---------- */
class FakeFile extends Blob {
  constructor(parts, name) { super(parts); this.name = name; }
}
function notFound(name) { const e = new Error(name); e.name = "NotFoundError"; return e; }
class FileHandle {
  constructor(parent, name, blob) { this.kind = "file"; this.parent = parent; this.name = name; this.blob = blob; }
  async getFile() { return this.blob; }
  async createWritable() {
    let pending = null;
    return { write: async (d) => { pending = new FakeFile([d], this.name); },
             close: async () => { this.blob = pending; } };
  }
}
class DirHandle {
  constructor(name) { this.kind = "directory"; this.name = name; this.children = new Map(); }
  async getDirectoryHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) { if (!opts || !opts.create) throw notFound(name);
      h = new DirHandle(name); this.children.set(name, h); }
    return h;
  }
  async getFileHandle(name, opts) {
    let h = this.children.get(name);
    if (!h) { if (!opts || !opts.create) throw notFound(name);
      h = new FileHandle(this, name, new FakeFile([], name)); this.children.set(name, h); }
    return h;
  }
  async removeEntry(name) { if (!this.children.delete(name)) throw notFound(name); }
  values() { const e = Array.from(this.children.values()); let i = 0;
    return { next: async () => i < e.length ? { done: false, value: e[i++] } : { done: true } }; }
  async queryPermission() { return "granted"; }
  async requestPermission() { return "granted"; }
}
async function writePath(root, rel, content) {
  const parts = rel.split("/"); let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
  const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
  const w = await fh.createWritable(); await w.write(content); await w.close();
}
async function readPath(root, rel) {
  const parts = rel.split("/"); let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
  return (await (await dir.getFileHandle(parts[parts.length - 1])).getFile()).text();
}

/* ---------- minimal DOM ---------- */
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
const state = AG.state;
const plain = x => JSON.parse(JSON.stringify(x));

function catalogue(extra) {
  return Object.assign({
    schemaVersion: 1, revision: 1735,
    createdAt: "2026-12-27T00:00:00Z", updatedAt: "2026-12-27T00:00:00Z",
    universes: [{ id: "u1", name: "Marvel", sortOrder: 0 }],
    categoryDefs: [
      { id: "cat-costume", key: "costume", label: "Costume", folderName: "Costume", sortOrder: 0, isDefault: true },
      { id: "cat-casual", key: "casual", label: "Casual", folderName: "Casual", sortOrder: 2, isDefault: true },
      { id: "cat-dinner", key: "dinner", label: "Dinner", folderName: "Dinner", sortOrder: 3, isDefault: true }],
    characters: [{ id: "ch1", universeId: "u1", name: "Kitty Pryde", alias: "",
      baseDescription: "", priority: "Normal", coverAssetId: null, sortOrder: 0 }],
    characterCategories: [],
    recipes: [{ id: "r1", name: "Tensor comic" }],
    assets: [{ id: "a1", title: "Kitty — Costume", prompt: "CONFIRMED PROMPT",
      recipeId: "r1", tags: [], notes: "", hostedUrl: "",
      localRelativePath: "x.png", originalFilename: "x.png", contentHash: "h1",
      format: "png", width: 10, height: 10, fileSize: 1, favorite: false,
      reviewState: "unreviewed", importedAt: "2026-12-27T00:00:00Z",
      updatedAt: "2026-12-27T00:00:00Z", fileTrashed: false }],
    placements: [], assetCharacters: [],
    ensembles: [{ id: "e1", name: "X-Men", universeId: "u1", description: "",
      coverAssetId: null, sortOrder: 0 }],
    projects: [],
    ensembleMembers: [{ ensembleId: "e1", characterId: "ch1", sortOrder: 0 }],
    projectMembers: [], recentCharacterIds: [], recentEnsembleIds: [],
    recentProjectIds: [], trashedAssets: [], nearDupIgnore: [], dupNameIgnore: [],
    deletedRecords: [], deletedProjects: [], lastUndo: null,
    wardrobe: []
  }, extra || {});
}
function shared(id, name, scope, extra) {
  return Object.assign({ id, name, description: name + " description",
    categoryId: null, grooming: "", tags: [], source: "manual", scope,
    ensembleIds: [], universeIds: [] }, extra || {});
}
function resetUi() {
  state.outfitExpanded = {}; state.wardrobeExpanded = {};
  state.applicableExpanded = {};
  state.wardrobeUi = { query: "", scope: "all", categoryId: "all", layout: "list" };
  state.outfitFilter = "all";
}

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log("ok - " + name); }
const tick = () => new Promise(r => setTimeout(r, 15));
async function waitFor(fn, what) {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await tick(); }
  throw new Error("timed out waiting for " + what);
}


const PROMPT_DICK="A handsome adult male acrobatic vigilante in his late twenties with a lean gymnast physique, bright blue eyes, and thick tousled jet-black hair. Wearing a streamlined fitted black tactical bodysuit with a brilliant electric-blue bird emblem across his chest. A small angular black domino mask surrounds his eyes. Black gloves and lightweight combat boots. No cape, no hood, no bulky armor. Perched casually on the edge of a metropolitan rooftop at night, one foot raised on the parapet, wearing a charming grin. Blue moonlight and warm city lights. Highly detailed American superhero comic book illustration, bold variable-weight ink lines, intricate crosshatching, rich saturated colors, dramatic directional lighting.";
const PROMPT_DICK2="A handsome adult male acrobatic vigilante in his late twenties with a lean gymnast physique, bright blue eyes, and thick tousled jet-black hair. Wearing a tailored charcoal dinner suit with a crisp white shirt and black bow tie. Standing casually on the rooftop terrace of a modern coastal skyscraper, one hand resting on his hip. Ocean horizon and golden sunset behind him. Highly detailed American superhero comic book illustration, bold ink lines, intricate crosshatching.";
function asset(id,title,prompt){return {id,title,prompt,recipeId:"r1",tags:[],notes:"",
  hostedUrl:"",localRelativePath:id+".png",originalFilename:id+".png",contentHash:"h"+id,
  format:"png",width:10,height:10,fileSize:1,favorite:false,reviewState:"unreviewed",
  importedAt:"2026-12-27T00:00:00Z",updatedAt:"2026-12-27T00:00:00Z",fileTrashed:false};}
function migCatalogue(){
  const c=catalogue();
  c.characters=[
    {id:"ch-dick",universeId:"u1",name:"Dick Grayson",alias:"",baseDescription:"",
     priority:"Normal",coverAssetId:null,sortOrder:0},
    {id:"ch-amy",universeId:"u1",name:"Amy NoPrompt",alias:"",baseDescription:"",
     priority:"Normal",coverAssetId:null,sortOrder:1},
    {id:"ch-zed",universeId:"u1",name:"Zed Odd",alias:"",baseDescription:"",
     priority:"Normal",coverAssetId:null,sortOrder:2}];
  c.assets=[asset("a1","Dick — Costume",PROMPT_DICK),
            asset("a2","Dick — Dinner",PROMPT_DICK2),
            asset("a3","Zed — Costume","GPT"),
            asset("a4","Amy — Costume","")];
  c.placements=[
    {id:"p1",assetId:"a1",collectionType:"character",collectionId:"ch-dick",categoryId:"cat-costume",isPrimary:true},
    {id:"p2",assetId:"a2",collectionType:"character",collectionId:"ch-dick",categoryId:"cat-dinner",isPrimary:true},
    {id:"p3",assetId:"a3",collectionType:"character",collectionId:"ch-zed",categoryId:"cat-costume",isPrimary:true},
    {id:"p4",assetId:"a4",collectionType:"character",collectionId:"ch-amy",categoryId:"cat-costume",isPrimary:true}];
  return c;}

(async () => {
  await test("splitter: real-structure prompt splits appearance/attire/pose/setting/style", () => {
    const s=AG.splitPromptHeuristic(PROMPT_DICK);
    assert(s.appearance.includes("bright blue eyes"), s.appearance);
    assert(s.attire.includes("black tactical bodysuit"), s.attire);
    assert(s.attire.includes("domino mask"), "attire continuation: "+s.attire);
    assert(s.attire.includes("No cape"), s.attire);
    assert(!/^wearing/i.test(s.attire), "Wearing stripped");
    assert(s.pose.includes("Perched casually"), s.pose);
    assert(s.style.includes("crosshatching"), s.style);
    assert(!s.pose.includes("crosshatching") && !s.setting.includes("crosshatching"));
    assert.strictEqual(s.confidence,"high", JSON.stringify(s.flags));
  });
  await test("splitter: opening style prefix and costume-noun attire (rev1735 shape)", () => {
    const s=AG.splitPromptHeuristic("American superhero comic illustration of a beautiful adult woman with long copper-red hair and vivid green eyes. Classic blue and gold superhero costume, fitted bodysuit with blue gloves and boots. Standing confidently in an elegant mansion interior. Highly detailed hand-inked artwork, intricate crosshatching.");
    assert(s.appearance.includes("copper-red hair"), s.appearance);
    assert(s.attire.includes("superhero costume"), s.attire);
    assert(s.pose.includes("Standing confidently"), s.pose);
    assert.strictEqual(s.confidence,"high", s.flags.join());
    const s2=AG.splitPromptHeuristic("A muscular male mercenary wearing a bone-white skull mask. Dark tactical bodysuit with white boots and a flowing cape. Standing on an urban rooftop at night. Highly detailed comic illustration, crosshatching.");
    assert(s2.appearance.includes("mercenary"), s2.appearance);
    assert(s2.attire.includes("skull mask"), s2.attire);
  });
  await test("splitter: low-confidence flags for markerless/short prompts", () => {
    const s=AG.splitPromptHeuristic("GPT");
    assert.strictEqual(s.confidence,"low");
    assert(s.flags.some(f=>f.includes("Wearing")), s.flags.join());
    const s2=AG.splitPromptHeuristic("A tall woman with red hair. Standing in a garden smiling.");
    assert(s2.confidence!=="high");
    assert(s2.flags.length>0);
  });
  await test("proposal: consensus appearance, deduped named outfits per category", () => {
    state.cat=migCatalogue(); AG.normalizeCatalogue(state.cat);
    const prop=AG.migrationProposal(state.cat.characters[0],state.cat);
    assert(prop.appearance.includes("jet-black hair"));
    assert.strictEqual(prop.appearanceVariants,1);
    assert.strictEqual(prop.outfits.length,2);
    assert.deepStrictEqual(plain(prop.outfits.map(o=>o.name)),
      ["Costume outfit","Dinner outfit"]);
    assert(prop.outfits.every(o=>o.source==="migrated"));
    assert.strictEqual(prop.confidence,"high", prop.flags.join());
  });
  await test("proposal: America Chavez placeholder cannot outvote real prompt", () => {
    state.cat=migCatalogue();
    const americaPrompt="American superhero comic illustration of a powerful athletic young adult Latina woman with warm medium-brown skin, dark brown eyes, thick shoulder-length dark brown hair and strong expressive eyebrows. Wearing a cropped blue denim jacket over a fitted navy-blue shirt featuring a large white five-pointed star across the chest, red and white striped accents, fitted dark denim jeans and red high-top sneakers. Confident, independent expression with a slightly defiant smile, one hand resting on her hip. Subtle glowing blue star-shaped dimensional energy in the background. Standing inside a modern superhero headquarters. Single character portrait, three-quarter body composition. Highly detailed hand-inked American superhero comic artwork, bold variable-weight outlines, intricate crosshatching, rich saturated colors, dramatic directional lighting and natural adult anatomy.";
    state.cat.characters.push({id:"ch-america",universeId:"u1",
      name:"America Chavez",alias:"",baseDescription:"",priority:"Normal",
      coverAssetId:null,sortOrder:3});
    state.cat.assets.push(
      asset("a-america-placeholder","America — placeholder","GPT"),
      asset("a-america-real","America — Costume",americaPrompt));
    state.cat.placements.push(
      {id:"p-america-placeholder",assetId:"a-america-placeholder",
       collectionType:"character",collectionId:"ch-america",
       categoryId:"cat-costume",isPrimary:true},
      {id:"p-america-real",assetId:"a-america-real",
       collectionType:"character",collectionId:"ch-america",
       categoryId:"cat-costume",isPrimary:true});
    AG.normalizeCatalogue(state.cat);
    const america=state.cat.characters.find(c=>c.id==="ch-america");
    const prop=AG.migrationProposal(america,state.cat);
    assert(prop.appearance.includes("Latina woman"), prop.appearance);
    assert.notStrictEqual(prop.appearance,"GPT");
    assert.strictEqual(prop.appearanceVariants,1,
      "placeholder is not an appearance variant");
    assert.strictEqual(prop.placeholderCount,1);
    assert.strictEqual(prop.realRows.length,1);
    assert.strictEqual(prop.outfits.length,1);
    assert(prop.outfits[0].description.includes("denim jacket"));
    assert.strictEqual(prop.confidence,"high", prop.flags.join("; "));
    assert(!prop.flags.some(f=>f.includes("appearance variants")), prop.flags.join());
    assert(!prop.flags.some(f=>f.includes("no attire")), prop.flags.join());
    /* Even a placeholder saved by an earlier buggy review must not
       prefill over the real consensus in the review UI. */
    america.promptProfile={appearance:"GPT",signature:"",palette:"",outfits:[]};
    state.migrationExpanded={}; state.migrationCharacterId="ch-america";
    const h=AG.migrationHtml();
    assert(h.includes("America Chavez"));
    assert(h.includes("Latina woman"), "real appearance in review field");
    assert(!h.includes(">GPT</textarea>"), "GPT not proposed as Appearance");
    assert(h.includes("Placeholder prompt ignored"));
    assert(h.includes("Per-image pose / setting (1)"));
    assert.strictEqual(h.split("data-migration-asset").length-1,1,
      "only the real asset gets a pose/setting proposal");
    assert.strictEqual(h.split("data-migration-placeholder").length-1,1);
  });
  await test("proposal: placeholder-only character has blank appearance, low confidence", () => {
    state.cat=migCatalogue(); AG.normalizeCatalogue(state.cat);
    const zed=state.cat.characters.find(c=>c.id==="ch-zed");
    const prop=AG.migrationProposal(zed,state.cat);
    assert.strictEqual(prop.appearance,"");
    assert.strictEqual(prop.appearanceVariants,0);
    assert.strictEqual(prop.outfits.length,0);
    assert.strictEqual(prop.realRows.length,0);
    assert.strictEqual(prop.placeholderCount,1);
    assert.strictEqual(prop.confidence,"low");
    assert(prop.flags.some(f=>f.includes("placeholder")), prop.flags.join());
    assert.strictEqual(AG.migrationPromptIsPlaceholder("Unknown"),true);
    assert.strictEqual(AG.migrationPromptIsPlaceholder("Wearing a red dress."),true);
    assert.strictEqual(AG.migrationPromptIsPlaceholder(PROMPT_DICK),false);
  });
  await test("proposal: consensus majority, then confidence/longest on ties", () => {
    state.cat=migCatalogue();
    const medium="A tall adult woman with long silver hair and violet eyes. Wearing a black evening gown with silver embroidery.";
    const medium2="A tall adult woman with long silver hair and violet eyes. Wearing a tailored white business suit with a violet blouse.";
    state.cat.characters.push(
      {id:"ch-tie",universeId:"u1",name:"Tie Case",alias:"",
       baseDescription:"",priority:"Normal",coverAssetId:null,sortOrder:3},
      {id:"ch-majority",universeId:"u1",name:"Majority Case",alias:"",
       baseDescription:"",priority:"Normal",coverAssetId:null,sortOrder:4});
    state.cat.assets.push(
      asset("a-tie-medium","Tie — Dinner",medium),
      asset("a-tie-high","Tie — Costume",PROMPT_DICK),
      asset("a-majority-1","Majority — Dinner",medium),
      asset("a-majority-2","Majority — Casual",medium2),
      asset("a-majority-high","Majority — Costume",PROMPT_DICK));
    state.cat.placements.push(
      {id:"p-tie-1",assetId:"a-tie-medium",collectionType:"character",
       collectionId:"ch-tie",categoryId:"cat-dinner",isPrimary:true},
      {id:"p-tie-2",assetId:"a-tie-high",collectionType:"character",
       collectionId:"ch-tie",categoryId:"cat-costume",isPrimary:true},
      {id:"p-majority-1",assetId:"a-majority-1",collectionType:"character",
       collectionId:"ch-majority",categoryId:"cat-dinner",isPrimary:true},
      {id:"p-majority-2",assetId:"a-majority-2",collectionType:"character",
       collectionId:"ch-majority",categoryId:"cat-casual",isPrimary:true},
      {id:"p-majority-3",assetId:"a-majority-high",collectionType:"character",
       collectionId:"ch-majority",categoryId:"cat-costume",isPrimary:true});
    AG.normalizeCatalogue(state.cat);
    const tie=AG.migrationProposal(
      state.cat.characters.find(c=>c.id==="ch-tie"),state.cat);
    assert(tie.appearance.includes("jet-black hair"),
      "1-1 tie prefers high-confidence appearance: "+tie.appearance);
    assert.strictEqual(tie.appearanceVariants,2);
    const majority=AG.migrationProposal(
      state.cat.characters.find(c=>c.id==="ch-majority"),state.cat);
    assert(majority.appearance.includes("silver hair"),
      "majority appearance still wins: "+majority.appearance);
    assert.strictEqual(majority.appearanceVariants,2);
  });
  await test("queue/progress: only prompted primary characters eligible", () => {
    state.cat=migCatalogue(); AG.normalizeCatalogue(state.cat);
    const q=AG.migrationQueue(state.cat);
    assert.deepStrictEqual(plain(q.map(e=>e.character.name)),
      ["Dick Grayson","Zed Odd"]);
    const prog=AG.migrationProgress(state.cat);
    assert.strictEqual(prog.eligible,2); assert.strictEqual(prog.remaining,2);
    assert.strictEqual(prog.totalCharacters,3);
  });
  await test("review UI: one character, collapsed cards, progress, accept/skip", () => {
    state.cat=migCatalogue(); AG.normalizeCatalogue(state.cat);
    state.migrationExpanded={}; state.migrationCharacterId=null;
    const h=AG.migrationHtml();
    assert(h.includes("Dick Grayson"), "first pending character");
    assert(h.includes("Progress: 0/2 reviewed"));
    assert(h.includes("asset.prompt is canonical"));
    assert(h.includes("data-migration-outfit") && h.includes("hidden"),
      "outfit cards collapsed by default");
    assert(h.includes("migration-accept") && h.includes("migration-skip"));
    assert(h.includes("High confidence"));
    const sb=AG.sidebarHtml();
    assert(sb.includes("Prompt migration") && sb.includes("2 to review"), sb.slice(0,400));
  });
  await test("accept: writes profile/outfits/promptParts, prompt canonical intact", () => {
    state.cat=migCatalogue(); AG.normalizeCatalogue(state.cat);
    const before=state.cat.assets.map(a=>a.prompt);
    const prop=AG.migrationProposal(state.cat.characters[0],state.cat);
    AG.applyMigrationAccept("ch-dick",{appearance:prop.appearance,signature:"blue bird emblem",
      palette:"black and electric blue",outfits:prop.outfits,
      assets:prop.rows.map(r=>({assetId:r.asset.id,categoryId:r.categoryId,
        pose:r.split.pose,setting:r.split.setting}))},"2026-12-27T12:00:00Z");
    const ch=state.cat.characters[0];
    assert(ch.promptProfile.appearance.includes("jet-black"));
    assert.strictEqual(ch.promptProfile.outfits.length,2);
    assert.strictEqual(ch.promptProfile.source,"migrated");
    assert(state.cat.assets[0].promptParts.pose.includes("Perched"));
    assert.strictEqual(state.cat.assets[0].promptParts.assembledFrom.characterId,"ch-dick");
    assert.deepStrictEqual(state.cat.assets.map(a=>a.prompt),before,
      "canonical prompts byte-identical");
    assert.strictEqual(state.cat.promptMigration.reviewed["ch-dick"].status,"accepted");
    const prog=AG.migrationProgress(state.cat);
    assert.strictEqual(prog.accepted,1); assert.strictEqual(prog.remaining,1);
    /* resume: next pending is Zed */
    state.migrationCharacterId=null;
    assert(AG.migrationHtml().includes("Zed Odd"));
    assert(AG.migrationHtml().includes("Low confidence"));
  });
  await test("skip: leaves character untouched, progress persists through normalize", () => {
    state.cat=migCatalogue(); AG.normalizeCatalogue(state.cat);
    AG.applyMigrationSkip("ch-dick","2026-12-27T12:00:00Z");
    assert(!state.cat.characters[0].promptProfile);
    assert(!state.cat.assets[0].promptParts);
    const round=plain(state.cat);
    AG.normalizeCatalogue(round);
    assert.strictEqual(round.promptMigration.reviewed["ch-dick"].status,"skipped");
    assert.strictEqual(AG.migrationProgress(round).skipped,1);
    /* malformed migration state dropped, never bricks */
    const bad=plain(state.cat); bad.promptMigration={reviewed:{"ch-dick":{status:"bogus"},x:42}};
    AG.normalizeCatalogue(bad);
    assert.deepStrictEqual(plain(bad.promptMigration),{reviewed:{}});
    const old=plain(state.cat); delete old.promptMigration;
    AG.normalizeCatalogue(old);
    assert.deepStrictEqual(plain(old.promptMigration),{reviewed:{}});
  });
  await test("accept merges with existing profile without duplicating outfits", () => {
    state.cat=migCatalogue(); AG.normalizeCatalogue(state.cat);
    state.cat.characters[0].promptProfile={appearance:"Existing appearance",
      signature:"",palette:"",outfits:[{id:"own1",name:"Costume outfit",
      description:"existing suit",categoryId:"cat-costume",grooming:"",tags:[],
      source:"manual"}]};
    AG.normalizeCatalogue(state.cat);
    const h=AG.migrationHtml();
    assert(h.includes("already has a prompt profile"));
    assert(h.includes("Existing appearance"), "existing identity prefilled");
    const prop=AG.migrationProposal(state.cat.characters[0],state.cat);
    AG.applyMigrationAccept("ch-dick",{appearance:"Existing appearance",signature:"",
      palette:"",outfits:prop.outfits,assets:[]});
    const outfits=state.cat.characters[0].promptProfile.outfits;
    assert.strictEqual(outfits.length,3, JSON.stringify(outfits.map(o=>o.name)));
    /* re-accept same proposal: no duplicates */
    AG.applyMigrationAccept("ch-dick",{appearance:"Existing appearance",signature:"",
      palette:"",outfits:prop.outfits,assets:[]});
    assert.strictEqual(state.cat.characters[0].promptProfile.outfits.length,3);
  });
  await test("gated accept via fake FS persists; canonical prompt survives save/load", async () => {
    const root=new DirHandle("lib");
    state.cat=migCatalogue(); AG.normalizeCatalogue(state.cat);
    state.root=root;
    await writePath(root,".anansigallery/catalogue.json",JSON.stringify(state.cat));
    const prop=AG.migrationProposal(state.cat.characters[0],state.cat);
    await AG.actions["migration-accept"]({getAttribute:()=>"ch-dick"});
    /* collectMigrationValues reads empty DOM in harness, so accept writes
       reviewed mark; verify gated save persisted and prompt intact */
    await waitFor(async()=>{
      const t=await readPath(root,".anansigallery/catalogue.json");
      return t.includes('"accepted"');},"gated save");
    const saved=JSON.parse(await readPath(root,".anansigallery/catalogue.json"));
    assert.strictEqual(saved.assets[0].prompt,PROMPT_DICK);
    assert.strictEqual(saved.promptMigration.reviewed["ch-dick"].status,"accepted");
  });
  console.log("\n"+passed+" tests passed");
})().catch(e=>{console.error(e);process.exit(1);});
