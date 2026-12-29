"use strict";
/* Trait profile proposal import tests.
   Run: node tests/profile-proposal-import.test.js */
const fs=require("fs"),path=require("path"),vm=require("vm"),assert=require("assert");
function makeEl(id){return{id:id||"",innerHTML:"",textContent:"",value:"",checked:false,hidden:false,disabled:false,offsetHeight:0,scrollTop:0,isConnected:true,style:{setProperty(){}},classList:{_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},contains(c){return this._s.has(c)}},addEventListener(){},removeEventListener(){},setAttribute(){},getAttribute(){return null},appendChild(){},remove(){},click(){},focus(){},select(){},querySelector(){return null},querySelectorAll(){return[]},contains(){return false}};}
const elements=new Map();
const documentStub={activeElement:null,body:makeEl("body"),documentElement:makeEl("html"),
 getElementById(id){if(!elements.has(id))elements.set(id,makeEl(id));return elements.get(id);},
 querySelector(){return null},querySelectorAll(){return[]},
 createElement(tag){return makeEl(tag)},createTextNode(t){return{textContent:t}},addEventListener(){}};
documentStub.activeElement=documentStub.body;
const store=new Map();
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
const sandbox={console,document:documentStub,navigator:{},setTimeout,clearTimeout,URL,Blob,
 crypto:globalThis.crypto,isSecureContext:true,scrollTo(){},addEventListener(){},
 localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))}};
sandbox.window=sandbox;vm.createContext(sandbox);vm.runInContext(script,sandbox);
const AG=sandbox.AnansiGallery,state=AG.state;
assert(AG.validateProfileProposalCandidate,"import validation exported");
let passed=0;function test(name,fn){fn();passed++;console.log("ok - "+name);}
function traits(rows){const std=[["trait-age","Age"],["trait-skin","Skin"],["trait-face","Face"],["trait-eyes","Eyes"],["trait-hair","Hair"],["trait-build","Build"],["trait-signature","Signature"],["trait-palette","Palette"]];
 return std.map(([id,trait])=>({id,trait,short:(rows[trait]||{}).short||"",long:(rows[trait]||{}).long||(rows[trait]||{}).short||""}));}
function profile(rows,extra){return Object.assign({appearance:"",signature:"",palette:"",
 forms:[{id:"form-base",name:"Base",traits:traits(rows),appearanceProse:"",appearanceModifiedFromTraits:false}],
 outfits:[],source:"llm",confidence:"low"},extra||{});}
function char(id,name,prof){return{id,universeId:"u1",name,alias:"",baseDescription:"keep me",
 priority:"Normal",coverAssetId:null,sortOrder:0,promptProfile:prof};}
function catalogue(chars){return{schemaVersion:1,revision:7,createdAt:"2026-12-28T00:00:00Z",
 updatedAt:"2026-12-28T00:00:00Z",universes:[{id:"u1",name:"Marvel",sortOrder:0}],
 categoryDefs:[{id:"cat-costume",key:"costume",label:"Costume",folderName:"Costume",sortOrder:0,isDefault:true}],
 characters:chars,characterCategories:[],recipes:[{id:"r1",name:"Recipe",promptTemplate:{opening:"Comic art"}}],
 assets:[{id:"a1",title:"Keep asset"}],placements:[],assetCharacters:[],ensembles:[],projects:[],
 ensembleMembers:[],projectMembers:[],recentCharacterIds:[],recentEnsembleIds:[],recentProjectIds:[],
 trashedAssets:[],nearDupIgnore:[],dupNameIgnore:[],deletedRecords:[],deletedProjects:[],
 lastUndo:null,wardrobe:[],promptPresets:{poses:[],settings:[],interactions:[],compositions:[]},
 plannedGenerations:[],buildLists:[]};}

test("validation accepts candidate object and rejects malformed shapes",()=>{
 assert.strictEqual(AG.validateProfileProposalCandidate({characters:[{id:"c1",promptProfile:{}}]}).ok,true);
 assert.strictEqual(AG.validateProfileProposalCandidate({nope:[]}).ok,false);
 const dup=AG.validateProfileProposalCandidate({characters:[
  {id:"c1",promptProfile:{}},{id:"c1",promptProfile:{}},{name:"bad"}]});
 assert.strictEqual(dup.ok,true);assert.strictEqual(dup.duplicates,1);assert.strictEqual(dup.invalid,1);
});

test("preview matched unmatched OC set-aside and default selection",()=>{
 const cat=catalogue([char("c1","Canon",profile({Age:{short:"adult"}})),
  char("c2","Original",profile({Age:{short:"adult"}}))]);
 const candidate={characters:[
  {id:"c1",name:"Canon",classification:"non-oc",setAside:false,
   promptProfile:profile({Age:{short:"adult"},Skin:{short:"warm brown skin"}}),
   mergeMetadata:{conflicts:[{trait:"Skin"}]}},
  {id:"c2",name:"Original",classification:"oc",setAside:true,
   promptProfile:profile({Skin:{short:"blue skin"}}),mergeMetadata:{conflicts:[]}},
  {id:"missing",name:"Ghost",classification:"non-oc",
   promptProfile:profile({Skin:{short:"pale skin"}}),mergeMetadata:{conflicts:[]}}]};
 const preview=AG.profileProposalPreview(candidate,cat,false);
 assert.strictEqual(preview.ok,true);
 assert.strictEqual(preview.counts.matched,2);
 assert.strictEqual(preview.counts.unmatched,1);
 assert.strictEqual(preview.counts.setAside,1);
 assert.strictEqual(preview.counts.selected,1);
 assert.strictEqual(preview.counts.conflicts,1);
 assert(preview.counts.rowsFilled>=1);
 const optIn=AG.profileProposalPreview(candidate,cat,true);
 assert.strictEqual(optIn.counts.selected,2);
});

test("merge fills blanks, preserves low-confidence conflicts and hand-polished prose",()=>{
 const existing=profile({Age:{short:"adult woman, mid-30s"},Hair:{short:"black braids"}});
 existing.forms[0].appearanceProse="Hand-polished identity prose.";
 existing.forms[0].appearanceModifiedFromTraits=true;
 existing.outfits=[{id:"o1",name:"Costume",description:"existing costume",categoryId:"cat-costume",grooming:"",tags:[],source:"manual"}];
 const entry={id:"c1",name:"Canon",classification:"non-oc",
  promptProfile:profile({Age:{short:"adult woman, mid-20s"},Skin:{short:"deep brown skin"},
   Hair:{short:"black braids"}}),
  mergeMetadata:{conflicts:[]}};
 entry.promptProfile.outfits=[
  {id:"o1",name:"Costume",description:"candidate costume",categoryId:"costume",grooming:"",tags:[],source:"llm"},
  {id:"o2",name:"Dinner",description:"evening gown",categoryId:"costume",grooming:"",tags:[],source:"llm"}];
 const merged=AG.mergePromptProfileProposal(existing,entry,catalogue([]).categoryDefs);
 const rows=Object.fromEntries(merged.profile.forms[0].traits.map(r=>[r.trait,r]));
 assert.strictEqual(rows.Age.short,"adult woman, mid-30s");
 assert.strictEqual(rows.Skin.short,"deep brown skin");
 assert.strictEqual(merged.profile.forms[0].appearanceProse,"Hand-polished identity prose.");
 assert.strictEqual(merged.profile.outfits.find(o=>o.id==="o1").description,"existing costume");
 assert(merged.profile.outfits.find(o=>o.id==="o2"));
 assert.strictEqual(merged.profile.outfits.find(o=>o.id==="o2").categoryId,"cat-costume");
 assert(merged.stats.rowsSkipped>=1);
});

test("high-confidence proposal replaces differing rows and outfits",()=>{
 const existing=profile({Eyes:{short:"green eyes"}});
 existing.outfits=[{id:"o1",name:"Costume",description:"old",categoryId:"cat-costume",grooming:"",tags:[],source:"manual"}];
 const entry={id:"c1",name:"Canon",promptProfile:profile({Eyes:{short:"bright blue eyes"}},{confidence:"high"}),
  mergeMetadata:{conflicts:[],bradleyRulings:["canon eyes"]}};
 entry.promptProfile.outfits=[{id:"o1",name:"Costume",description:"new",categoryId:"cat-costume",grooming:"",tags:[],source:"manual"}];
 const merged=AG.mergePromptProfileProposal(existing,entry,catalogue([]).categoryDefs);
 assert.strictEqual(merged.profile.forms[0].traits.find(r=>r.trait==="Eyes").short,"bright blue eyes");
 assert.strictEqual(merged.profile.outfits[0].description,"new");
 assert(merged.stats.rowsReplaced>=1);
});

test("apply changes promptProfile only and skips unmatched/unselected",()=>{
 const cat=catalogue([char("c1","Canon",profile({Age:{short:"adult"}})),
  char("c2","Original",profile({Age:{short:"adult"}}))]);
 const beforeAssets=JSON.stringify(cat.assets);
 const candidate={characters:[
  {id:"c1",name:"Canon",classification:"non-oc",
   promptProfile:profile({Skin:{short:"olive skin"}}),mergeMetadata:{conflicts:[]}},
  {id:"c2",name:"Original",classification:"oc",setAside:true,
   promptProfile:profile({Skin:{short:"blue skin"}}),mergeMetadata:{conflicts:[]}},
  {id:"ghost",name:"Ghost",promptProfile:profile({Skin:{short:"pale skin"}}),mergeMetadata:{conflicts:[]}}]};
 const result=AG.applyProfileProposalImport(candidate,["c1","ghost"],cat);
 assert.strictEqual(result.applied,1);assert.strictEqual(result.unmatched,1);
 assert.strictEqual(cat.characters[0].baseDescription,"keep me");
 assert.strictEqual(JSON.stringify(cat.assets),beforeAssets);
 assert(cat.characters[0].promptProfile.forms[0].traits.some(r=>r.trait==="Skin"&&r.short==="olive skin"));
 assert(!cat.characters[1].promptProfile.forms[0].traits.some(r=>r.short==="blue skin"));
});

test("audit view exposes import panel, merge semantics, typed confirmation",()=>{
 state.cat=catalogue([char("c1","Canon",profile({Age:{short:"adult"}}))]);
 AG.normalizeCatalogue(state.cat);
 state.profileAudit={search:"",filter:"all",feedback:""};
 state.profileImport=null;
 const view=AG.profileAuditHtml();
 assert(view.includes("Import trait profile proposals"));
 assert(view.includes("promptProfile only"));
 assert(view.includes("OC / set-aside records are excluded by default"));
 assert(view.includes("profile-proposal-file"));
});

test("zero-change rows unselected, found traits named with values",()=>{
 const cat=catalogue([char("c1","Canon",profile({Age:{short:"adult"},Skin:{short:"olive skin"}}))]);
 const same={characters:[{id:"c1",name:"Canon",classification:"non-oc",
   promptProfile:profile({Age:{short:"adult"},Skin:{short:"olive skin"}}),
   mergeMetadata:{conflicts:[]}}]};
 const preview=AG.profileProposalPreview(same,cat,false);
 assert.strictEqual(preview.rows[0].changeTotal,0);
 assert.strictEqual(preview.rows[0].selected,false);
 assert(preview.rows[0].foundTraits.some(t=>t.trait==="Skin"&&t.value==="olive skin"));
});

console.log(passed+" profile proposal import tests passed");
