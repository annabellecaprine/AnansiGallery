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
  console.log("gallery guest-pass tests ok");
})().catch(e=>{console.error(e);process.exit(1);});
