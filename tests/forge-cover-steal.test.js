"use strict";
/* Forge cover steal tests. Run: node tests/forge-cover-steal.test.js */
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
 atob:s=>Buffer.from(s,"base64").toString("binary"),
 localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))}};
sandbox.window=sandbox;vm.createContext(sandbox);vm.runInContext(script,sandbox);
const AG=sandbox.AnansiGallery;
let passed=0;function test(name,fn){fn();passed++;console.log("ok - "+name);}
const png="data:image/png;base64,"+Buffer.from([137,80,78,71]).toString("base64");
const cat={assets:[{id:"a1",title:"Existing",contentHash:"hash-existing"}],
 characters:[{id:"c1",name:"Damian Wayne"},{id:"c2",name:"Damian Wayne"}],
 projects:[{id:"p1",name:"Wayne Gala"}]};

test("dataUrl decode accepts image, rejects invalid/non-image",()=>{
 const d=AG.decodeForgeCoverDataUrl(png);
 assert.strictEqual(d.mime,"image/png");assert.strictEqual(d.ext,"png");
 assert.strictEqual(d.bytes.length,4);
 assert.strictEqual(AG.decodeForgeCoverDataUrl("data:text/html;base64,PGI+"),null);
 assert.strictEqual(AG.decodeForgeCoverDataUrl("not a data url"),null);
 assert.strictEqual(AG.decodeForgeCoverDataUrl(""),null);
});
test("suggested match: project, ambiguous character, orphan",()=>{
 const proj=AG.forgeCoverSuggestedMatch({id:"fp1"},[{id:"fp1",name:"Wayne Gala"}],[],cat);
 assert.strictEqual(proj.ownerKind,"project");
 assert.strictEqual(proj.suggested,"Project: Wayne Gala");
 const amb=AG.forgeCoverSuggestedMatch({id:"Damian Wayne"},[],[{name:"Damian Wayne"}],cat);
 assert.strictEqual(amb.ownerKind,"character-name");assert.strictEqual(amb.ambiguous,true);
 const orph=AG.forgeCoverSuggestedMatch({id:"ghost"},[],[],cat);
 assert.strictEqual(orph.ownerKind,"orphan");
});
test("plan dedupe already invalid orphan counts, all import to inbox",()=>{
 const plan=AG.planForgeCoverSteal([
  {coverId:"p1",valid:true,hash:"h1",ownerKind:"project",ambiguous:false},
  {coverId:"p2",valid:true,hash:"h1",ownerKind:"project",ambiguous:false},
  {coverId:"p3",valid:true,hash:"hash-existing",ownerKind:"project",ambiguous:false},
  {coverId:"ghost",valid:true,hash:"h2",ownerKind:"orphan",ambiguous:false},
  {coverId:"bad",valid:false,hash:"",ownerKind:"orphan",ambiguous:false}],cat);
 assert.deepStrictEqual(JSON.parse(JSON.stringify(plan.counts)),
  {found:5,import:2,duplicate:1,already:1,invalid:1,orphan:2,ambiguous:0});
 assert.strictEqual(plan.entries[3].status,"import"); /* orphan still imported */
});
test("provenance normalization keeps forge-cover only",()=>{
 const p=AG.normalizeForgeCoverProvenance({source:"forge-cover",coverId:"x",
  ownerKind:"project",ownerName:"Gala",sha256:"abc",suggestedMatch:"Project: Gala",stolenAt:"t"});
 assert.strictEqual(p.coverId,"x");assert.strictEqual(p.sha256,"abc");
 assert.strictEqual(AG.normalizeForgeCoverProvenance({source:"other"}),null);
 assert.strictEqual(AG.normalizeForgeCoverProvenance(null),null);
});
test("steal UI present, typed STEAL, inbox ruling, no auto-assign wording",()=>{
 const h=AG.forgeCoverStealHtml();
 assert(h.includes("Steal covers from Forge"));
 assert(h.includes("Inbox"));
 assert(h.includes("nothing is auto-assigned"));
 assert(html.includes('indexedDB.open("anansi-forge")'));
 assert(!html.includes('indexedDB.open("anansi-forge",'));
 assert(html.includes('"readonly"'));
 assert(html.includes("forge-steal-confirm"));
 assert(html.includes('collectionType:"inbox"'));
});

test("references builder provenance assigned unassigned already duplicate",()=>{
 const catalogue={assets:[
  {id:"a9",path:"_Inbox/cover.png",contentHash:"h9",forgeCoverProvenance:{source:"forge-cover",coverId:"p9",ownerKind:"project",ownerName:"Gala",sha256:"h9",suggestedMatch:"Project: Gala",stolenAt:"t"}},
  {id:"a10",path:"x.png",contentHash:"h10"},
  {id:"a11",path:"y.png",contentHash:"h11"}],
  characters:[{id:"c9",name:"Damian",coverAssetId:"a9"}],projects:[],ensembles:[]};
 const data=AG.buildCoverReferences(catalogue,[
  {status:"already",coverId:"p10",hash:"h10",ownerKind:"project",ownerName:"Old",suggested:"Project: Old"},
  {status:"already",coverId:"p9",hash:"h9",ownerKind:"project",ownerName:"Gala",suggested:"Project: Gala"}], "2026-12-28T00:00:00Z");
 assert.strictEqual(data.schema,"anansi-cover-references");assert.strictEqual(data.version,1);
 assert.strictEqual(data.references.length,2);
 assert.strictEqual(data.references[0].assigned.name,"Damian");
 assert.strictEqual(data.references[1].assigned,null);
 assert.strictEqual(data.references[1].source,"already-in-gallery-preview");
 assert.deepStrictEqual(JSON.parse(JSON.stringify(data.notes.duplicateCoverIds)),["p9"]);
 assert(AG.forgeCoverStealHtml().includes("Download references.json"));
});

test("references skip deleted trashed stolen covers no dangling",()=>{
 const prov={source:"forge-cover",coverId:"trash1",ownerKind:"orphan",ownerName:"x",sha256:"ht",suggestedMatch:"",stolenAt:"t"};
 const data=AG.buildCoverReferences({assets:[
  {id:"at",path:"_Trash/x.png",contentHash:"ht",fileTrashed:true,forgeCoverProvenance:prov},
  {id:"ad",path:"y.png",contentHash:"hd",forgeCoverProvenance:Object.assign({},prov,{coverId:"trash2",sha256:"hd"})}],
  characters:[],projects:[],ensembles:[],trashedAssets:[{assetId:"ad",contentHash:"hd"}]},[],"t");
 assert.strictEqual(data.references.length,0);
 assert.strictEqual(data.notes.skippedDeletedOrTrashed,2);
});
console.log(passed+" passed");
