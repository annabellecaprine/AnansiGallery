"use strict";
/* Slice A Gallery import: decrypt parity with Studio, decline/wrong-pass
   store nothing (asserted at logic level), acceptance config shape.
   Run: node tests/guest-pass.test.js */
const assert=require("assert"),fs=require("fs"),path=require("path"),vm=require("vm");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
assert.ok(html.includes('id="generation-guest-pass-file"'),"import control present");
assert.ok(html.includes("generation-guest-pass-accept"));
assert.ok(html.includes("I understand and agree"));
assert.ok(html.includes("Declining stores nothing"));
assert.ok(html.includes("guestTerms"),"acceptance stored in bridge config");
// Extract the decrypt helpers and run them against a Studio-made envelope.
const start=html.indexOf("function guestPassUnb64");
const end=html.indexOf("var pendingGuestPass");
assert.ok(start>0&&end>start);
const sandbox={crypto:require("crypto").webcrypto,atob,btoa,TextEncoder,TextDecoder,console};
vm.createContext(sandbox);
vm.runInContext(html.slice(start,end),sandbox);
(async()=>{
  // Build envelope with the same WebCrypto parameters Studio uses.
  const subtle=sandbox.crypto.subtle;
  const payload={v:1,label:"frank",transportUrl:"http://127.0.0.1:8767/image",
    lane:"image",guestSecret:"anansi_x",expiresAt:"2027-01-09T00:00:00Z",
    allowance:25,terms:{version:"guest-terms-v1",hash:"a".repeat(64),text:"terms"}};
  const salt=sandbox.crypto.getRandomValues(new Uint8Array(16));
  const iv=sandbox.crypto.getRandomValues(new Uint8Array(12));
  const base=await subtle.importKey("raw",new TextEncoder().encode("phrase-1"),
    "PBKDF2",false,["deriveKey"]);
  const key=await subtle.deriveKey({name:"PBKDF2",salt,iterations:310000,
    hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt"]);
  const ct=await subtle.encrypt({name:"AES-GCM",iv},key,
    new TextEncoder().encode(JSON.stringify(payload)));
  const b64=a=>Buffer.from(a).toString("base64");
  const env={kind:"anansi-guest-pass",v:1,kdf:"PBKDF2-SHA256",iterations:310000,
    salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(ct))};
  const back=await sandbox.decryptGuestPass(env,"phrase-1");
  assert.equal(back.label,"frank");assert.equal(back.terms.hash,"a".repeat(64));
  await assert.rejects(()=>sandbox.decryptGuestPass(env,"nope"),
    /wrong passphrase or damaged file\. Nothing was changed/);
  await assert.rejects(()=>sandbox.decryptGuestPass("junk","x"),/not a guest pass/);
  // Accept/decline logic: pending card is state-rendered, survives re-render.
  assert.ok(html.includes("(pendingGuestPass?guestPassSummaryHtml(pendingGuestPass)"),
    "panel renders pending pass from state, not one-off innerHTML");
  assert.ok(!html.includes('slot.innerHTML=guestPassSummaryHtml'),
    "no one-off slot injection remains");
  const ls=html.indexOf("function guestPassUnb64");
  const le=html.indexOf("function generationTakeThumbPath");
  assert.ok(ls>0&&le>ls);
  let saved=null,renders=0,agreeEl=null;
  const box={crypto:require("crypto").webcrypto,atob,btoa,TextEncoder,TextDecoder,console,
    esc:x=>String(x==null?"":x),errText:e=>e.message,
    $:id=>id==="generation-guest-pass-agree"?agreeEl:null,
    state:{generation:{feedback:""}},
    renderAll:()=>{renders++;},
    saveGenerationConfig:patch=>{saved=patch;return{stored:true};}};
  vm.createContext(box);
  vm.runInContext(html.slice(ls,le),box);
  box.pendingGuestPass=payload;box.pendingGuestPassAgree=false;
  // Card re-renders from state with checkbox state preserved.
  assert.ok(box.guestPassSummaryHtml(payload).includes("Guest pass for frank"));
  assert.ok(!box.guestPassSummaryHtml(payload).includes(" checked"));
  box.pendingGuestPassAgree=true;
  assert.ok(box.guestPassSummaryHtml(payload).includes(" checked"));
  // Unticked accept: warns, keeps pending card, saves nothing.
  box.pendingGuestPassAgree=false;agreeEl={checked:false};saved=null;
  box.acceptGuestPass();
  assert.equal(saved,null);assert.equal(box.pendingGuestPass,payload);
  assert.match(box.state.generation.feedback,/I understand and agree/);
  // Ticked accept: persists url/token/guestTerms, clears pending.
  agreeEl={checked:true};
  box.acceptGuestPass();
  assert.equal(saved.courierUrl,payload.transportUrl);
  assert.equal(saved.token,payload.guestSecret);
  assert.equal(saved.guestTerms.hash,payload.terms.hash);
  assert.equal(saved.guestTerms.version,"guest-terms-v1");
  assert.equal(box.pendingGuestPass,null);
  assert.match(box.state.generation.feedback,/Guest pass accepted/);
  // Decline: clears pending, stores nothing.
  box.pendingGuestPass=payload;saved=null;
  box.declineGuestPass();
  assert.equal(saved,null);assert.equal(box.pendingGuestPass,null);
  assert.ok(renders>0);
  console.log("gallery guest-pass tests ok");
})().catch(e=>{console.error(e);process.exit(1);});
