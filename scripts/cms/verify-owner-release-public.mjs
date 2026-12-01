// Post-deployment verification; reports success only after every public byte matches.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {verifyPublicFiles} from './owner-release-transport.mjs';
function canonical(value){
 if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);
 if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype)return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
 throw Error('Unsupported inventory value');
}
const digest=v=>createHash('sha256').update(canonical(v)).digest('hex');
const e=process.env;
try{
 const p=join(e.RUNNER_TEMP,'release-inventory','inventory.json');assert.ok((await lstat(p)).size<=4*1048576);
 const i=JSON.parse(await readFile(p,'utf8'));
 assert.equal(i.schema,1);assert.equal(i.origin,'https://antemika-games.ru/');assert.equal(i.approvalId,e.APPROVAL_ID);assert.equal(i.requestId,e.EXPECTED_REQUEST);
 assert.match(e.EXPECTED_INVENTORY,/^[a-f0-9]{64}$/);assert.equal(i.inventoryDigest,e.EXPECTED_INVENTORY);assert.equal(digest(i.files),i.inventoryDigest);
 assert.ok(Array.isArray(i.removedRoutes));assert.match(e.EXPECTED_RECEIPT,/^[a-f0-9]{64}$/);assert.equal(digest(i),e.EXPECTED_RECEIPT);
 for(let n=0;;n++){try{const files=await verifyPublicFiles(i.files,{removedRoutes:i.removedRoutes,nonce:e.GITHUB_RUN_ID+'-'+n});console.log('CMS_PUBLIC_RELEASE_VERIFIED '+JSON.stringify({approvalId:i.approvalId,requestId:i.requestId,action:i.action,targetSnapshotDigest:i.targetSnapshotDigest,inventoryDigest:i.inventoryDigest,files,runId:Number(e.GITHUB_RUN_ID)}));break;}catch(err){if(n>=3)throw err;await new Promise(r=>setTimeout(r,15000));}}
}catch(err){console.error('PUBLIC_RELEASE_UNVERIFIED; manual investigation required; do not reconcile or retry blindly');process.exitCode=1;}
