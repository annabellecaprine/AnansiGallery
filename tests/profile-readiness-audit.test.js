"use strict";
/* Profile readiness audit tests (Bradley Dec 28, 2026).
   Deterministic anchors, age risk, builder warnings, export.
   Run: node tests/profile-readiness-audit.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

function makeEl(id) {
  return {
    id: id || "", innerHTML: "", textContent: "", value: "", checked: false,
    hidden: false, disabled: false, offsetHeight: 0, scrollTop: 0,
    isConnected: true, style: { setProperty() {} },
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; },
    appendChild() {}, remove() {}, click() {}, focus() {}, select() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    contains() { return false; }
  };
}
const elements = new Map();
const documentStub = {
  activeElement: null, body: makeEl("body"),
  documentElement: makeEl("html"),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement(tag) { return makeEl(tag); },
  createTextNode(t) { return { textContent: t }; },
  addEventListener() {}
};
documentStub.activeElement = documentStub.body;
const store = new Map();
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox = {
  console, document: documentStub, navigator: {},
  setTimeout, clearTimeout, URL, Blob, crypto: globalThis.crypto,
  isSecureContext: true, scrollTo() {}, addEventListener() {},
  localStorage: {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const AG = sandbox.AnansiGallery;
assert(AG, "AnansiGallery debug handle exposed");
const state = AG.state;


function char(id,name,profile){
  const c={id,universeId:"u1",name,alias:"",baseDescription:"",
    priority:"Normal",coverAssetId:null,sortOrder:0};
  if(profile)c.promptProfile=profile;
  return c;}
function catalogue(chars){
  return {schemaVersion:1,revision:1,createdAt:"2026-12-28T00:00:00Z",
    updatedAt:"2026-12-28T00:00:00Z",
    universes:[{id:"u1",name:"Marvel",sortOrder:0}],
    categoryDefs:[{id:"cat-costume",key:"costume",label:"Costume",
      folderName:"Costume",sortOrder:0,isDefault:true}],
    characters:chars,characterCategories:[],
    recipes:[{id:"r1",name:"Recipe",promptTemplate:{opening:"Comic art"}}],
    assets:[],placements:[],assetCharacters:[],ensembles:[],projects:[],
    ensembleMembers:[],projectMembers:[],recentCharacterIds:[],
    recentEnsembleIds:[],recentProjectIds:[],trashedAssets:[],
    nearDupIgnore:[],dupNameIgnore:[],deletedRecords:[],deletedProjects:[],
    lastUndo:null,wardrobe:[],promptPresets:{poses:[],settings:[],
    interactions:[],compositions:[]},plannedGenerations:[],buildLists:[]};}
const complete={appearance:"adult woman in her mid-30s, mature facial structure, strong jaw and cheekbones, deep brown skin, long black braided hair, amber eyes, tall athletic build",
  signature:"gold star earring and red headband",palette:"red, gold, and black",
  outfits:[{id:"o1",name:"Costume",description:"red costume",categoryId:"cat-costume",grooming:"",tags:[],source:"manual",default:true}]};
let passed=0;
function test(name,fn){fn();passed++;console.log("ok - "+name);}
function check(row,key){return row.checks.find(c=>c.key===key);}

test("complete adult profile is ready with all anchors",()=>{
  const row=AG.auditCharacterProfile(char("c1","Ready Rita",complete),catalogue([]));
  assert.strictEqual(row.status,"ready");
  assert.strictEqual(row.score,row.total);
  assert.strictEqual(row.ageRisk,false);
  assert(check(row,"age").message.includes("Explicit adult"));
});

test("missing age face and skin anchors are flagged with evidence",()=>{
  const row=AG.auditCharacterProfile(char("c2","Vague Vera",
    {appearance:"woman with long hair and blue eyes, slender build",
     signature:"",palette:"",outfits:[]}),catalogue([]));
  assert.strictEqual(row.status,"needs");
  assert.strictEqual(check(row,"age").status,"weak");
  assert(check(row,"age").message.includes("may still render too young"));
  assert.strictEqual(check(row,"face").status,"missing");
  assert.strictEqual(check(row,"skin").status,"missing");
  assert(check(row,"skin").message.includes("default the character white"));
  assert(check(row,"face").evidence.includes("Face trait row empty"));
});

test("youthful wording without adult anchor is strong age risk",()=>{
  const row=AG.auditCharacterProfile(char("c3","Young Yara",
    {appearance:"young girl, youthful face, pale skin, short black hair, green eyes, petite build",
     signature:"pink shades",palette:"pink and yellow",outfits:[]}),catalogue([]));
  assert.strictEqual(check(row,"age").status,"missing");
  assert(check(row,"age").message.includes("high risk of rendering too young"));
  assert.strictEqual(row.ageRisk,true);
});

test("adult anchor passes even beside youthful wording as weak conflict",()=>{
  const p=Object.assign({},complete,{appearance:"adult young woman, mid-20s, mature jaw and cheekbones, warm brown skin, black hair, brown eyes, athletic build"});
  const row=AG.auditCharacterProfile(char("c4","Jubilee Fixed",p),catalogue([]));
  assert.strictEqual(check(row,"age").status,"weak");
  assert(check(row,"age").evidence.includes("adult"));
  assert(check(row,"age").evidence.includes("young"));
});

test("missing profile is its own status and never auto-edits",()=>{
  const c=char("c5","No Profile Ned");
  const row=AG.auditCharacterProfile(c,catalogue([]));
  assert.strictEqual(row.status,"missing");
  assert.strictEqual(c.promptProfile,undefined);
});

test("audit counts, sorting, view, builder warnings, and export",()=>{
  state.cat=catalogue([
    char("c-ready","Ready Rita",complete),
    char("c-young","Young Yara",{appearance:"young woman, black hair, pink shades",
      signature:"pink shades",palette:"pink",outfits:[]}),
    char("c-none","No Profile Ned")]);
  AG.normalizeCatalogue(state.cat);
  const audit=AG.profileReadinessAudit();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(audit.counts)),
    {ready:1,needs:1,missing:1,total:3,ageRisk:2});
  assert.strictEqual(audit.rows[0].status,"missing");
  state.profileAudit={search:"young",filter:"needs",feedback:""};
  const view=AG.profileAuditHtml();
  assert(view.includes("Profile readiness audit"));
  assert(view.includes("Young Yara"));
  assert(!view.includes("Ready Rita ("));
  assert(view.includes("Copy audit list (Markdown)"));
  assert(view.includes("Fields searched: Base form · Age trait row / legacy appearance / legacy signature / legacy palette"));
  const md=AG.profileAuditExportText();
  assert(md.includes("# Profile readiness audit"));
  assert(md.includes("Age-anchor risk: 2"));
  assert(md.includes("No profile was auto-edited"));
  assert(md.includes("Young Yara"));
  state.builder={mode:"single",characterId:"c-young",search:"",recipeId:"r1",
    outfitKey:"__none__",customOutfit:"",categoryId:"",pose:"",setting:"",
    posePresetId:"",settingPresetId:"",posePresetName:"",settingPresetName:"",
    feedback:"",composition:"",compositionPresetId:"",compositionPresetName:"",
    interaction:"",interactionPresetId:"",interactionPresetName:"",
    presetUniverseId:"",ensembleId:"",ensembleMembers:[],addCharacterId:"",
    ensembleBulkOutfit:"",propProjectId:"",propSubject:"",propDetails:"",
    propText:"",propSetting:"",polishBrief:"",polishStatus:"",
    polishProposal:null,polishBusy:false};
  const single=AG.promptBuilderHtml();
  assert(single.includes("Needs anchors"));
  assert(single.includes("may render too young")||single.includes("rendering too young"));
  state.builder.mode="ensemble";
  state.builder.ensembleMembers=[{characterId:"c-young",outfitKey:"__none__",
    customOutfit:"black tuxedo",pose:"arms crossed",position:"left",depth:"foreground"}];
  const ensemble=AG.promptBuilderHtml();
  assert(ensemble.includes("Profile readiness"));
  assert(ensemble.includes("Young Yara"));
  assert(ensemble.includes("Needs anchors"));
  const sidebar=AG.sidebarHtml();
  assert(sidebar.includes("Profile readiness"));
  assert(sidebar.includes("2 to review"));
});

function traitProfile(rows){
  const defs=[["trait-age","Age"],["trait-skin","Skin"],["trait-face","Face"],
    ["trait-eyes","Eyes"],["trait-hair","Hair"],["trait-build","Build"],
    ["trait-signature","Signature"],["trait-palette","Palette"]];
  return {appearance:"",signature:"",palette:"",outfits:[],
    forms:[{id:"form-base",name:"Base",appearanceProse:"",
      traits:defs.map(([id,trait])=>({id,trait,
        short:rows[trait]||"",long:rows[trait]||""}))}]};}
test("species/form N/A: Yondu fin, Krypto dog, Lockheed, Groot, Hank",()=>{
  const yondu=AG.auditCharacterProfile(char("y","Yondu Udonta",traitProfile(
    {Age:"adult man",Skin:"blue-skinned",Face:"recognizable facial features",
     Eyes:"intense red eyes",Build:"muscular",
     Signature:"tall metallic red cranial fin",Palette:"blue, red"})),catalogue([]));
  assert.strictEqual(check(yondu,"hair").status,"na");
  assert.strictEqual(yondu.status,"ready");
  const krypto=AG.auditCharacterProfile(char("k","Krypto",traitProfile(
    {Age:"adult dog",Skin:"pristine white fur",Face:"muzzle",
     Eyes:"expressive dark eyes",Build:"four-legged canine physique",
     Palette:"red, gold"})),catalogue([]));
  assert.strictEqual(check(krypto,"hair").status,"na");
  assert.strictEqual(check(krypto,"signature").status,"optional");
  assert.strictEqual(krypto.status,"ready");
  for(const [name,rows] of [
    ["Lockheed",{Age:"adult dragon",Skin:"violet scales",Face:"muzzle",
      Eyes:"golden eyes",Build:"small dragon proportions",Palette:"violet"}],
    ["Groot",{Age:"mature adult",Skin:"living wood bark",
      Face:"head features branching wooden growths",Eyes:"amber eyes",
      Build:"towering humanoid tree",Palette:"green, amber"}],
    ["Hank McCoy",{Age:"adult",Skin:"cobalt-blue fur",
      Face:"blue-furred cheekbones and fangs",Eyes:"yellow eyes, glasses",
      Build:"powerfully built muscular",Signature:"swept-back blue fur tufts",
      Palette:"blue, yellow"}]]){
    const row=AG.auditCharacterProfile(char(name,name,traitProfile(rows)),catalogue([]));
    assert.strictEqual(row.status,"ready",name+" gaps "+row.gaps);}});
test("synthetic, bald, masked, robot profiles do not false-flag",()=>{
  for(const [name,rows] of [
    ["Vision",{Age:"adult synthezoid",Skin:"crimson synthetic skin",
      Face:"sculpted angular facial features",Eyes:"pale blue eyes",
      Hair:"hairless head",Build:"tall slender humanoid",Palette:"green, gold"}],
    ["Bald Bob",{Age:"adult man",Skin:"warm brown skin",Face:"strong jaw",
      Eyes:"brown eyes",Hair:"bald",Build:"stocky muscular",Palette:"black"}],
    ["Scott Summers",{Age:"adult man",Skin:"fair skin",Face:"strong jawline",
      Eyes:"brown eyes behind crimson eye coverage",Hair:"short brown hair",
      Build:"tall athletic",Signature:"crimson glasses / visor",Palette:"blue, red"}],
    ["Robot Rita",{Age:"adult android",Skin:"brushed steel metallic body",
      Face:"smooth metal face plate",Eyes:"glowing blue optical sensors",
      Hair:"n/a",Build:"humanoid robot proportions",Palette:"silver, blue"}]]){
    const row=AG.auditCharacterProfile(char(name,name,traitProfile(rows)),catalogue([]));
    assert.strictEqual(row.status,"ready",name+" gaps "+row.gaps);}});
test("signature/palette genuinely none never blocks; young adult passes",()=>{
  const row=AG.auditCharacterProfile(char("n","Normal Nora",traitProfile(
    {Age:"young adult woman",Skin:"olive skin",Face:"defined cheekbones",
     Eyes:"hazel eyes",Hair:"long dark hair",Build:"athletic build"})),catalogue([]));
  assert.strictEqual(check(row,"age").status,"pass");
  assert.strictEqual(check(row,"signature").status,"optional");
  assert(["optional","weak"].includes(check(row,"palette").status));
  assert.strictEqual(row.status,"ready");});
test("normal human incomplete still flags true gaps",()=>{
  const row=AG.auditCharacterProfile(char("i","Incomplete Ivy",traitProfile(
    {Age:"adult woman",Hair:"long hair"})),catalogue([]));
  assert.strictEqual(row.status,"needs");
  for(const k of ["skin","face","eyes","build"])assert(row.gaps.includes(k),k);});

console.log(passed+" profile readiness audit tests passed");
