import {test} from 'node:test';
import assert from 'node:assert/strict';
import {overlayRows,readWithRetry} from './draft-preview.mjs';
const scope={ownerId:'owner',edition:'test-1.0',licenseIds:new Set(['test-license']),files:new Map([['file',{revision:'md5:'+ 'a'.repeat(32),mimeType:'application/pdf'}],['zip',{revision:'md5:'+ 'b'.repeat(32),mimeType:'application/zip'}]])};
const row=(id,rev,owner='owner')=>[id,'game',owner,'Title','Name','Label','Материалы для публикации','','application/pdf','100',rev,'',false,false,false,1,'pending'];
test('draft overlay is immutable, only scoped file IDs are enabled and archive is download-only',()=>{
 const original=[['header'],row('file','md5:'+'a'.repeat(32)),row('zip','md5:'+'b'.repeat(32)),row('other','md5:'+'c'.repeat(32))];
 const saved=JSON.stringify(original),output=overlayRows(original,'registry',scope);
 assert.equal(JSON.stringify(original),saved);
 assert.deepEqual(output[1].slice(12,15),[true,true,true]);
 assert.deepEqual(output[2].slice(12,15),[true,false,true]);
 assert.deepEqual(output[3].slice(12,15),[false,false,false]);
});
test('draft overlay rejects stale or cross-owner revision',()=>{
 assert.throws(()=>overlayRows([['header'],row('file','wrong')],'registry',scope),/STALE_REGISTRY/);
 assert.throws(()=>overlayRows([['header'],row('file','md5:'+'a'.repeat(32),'other')],'registry',scope),/STALE_REGISTRY/);
});
test('draft overlay enables only target passport and never online or gallery',()=>{
 const input=[['header'],['publish','',false],['online_enabled','',true],['publish_gallery','',true],['publish_print_instructions','',false]];
 assert.deepEqual(overlayRows(input,'passport',scope).slice(1).map(r=>r[2]),[true,false,false,true]);
 assert.equal(overlayRows(input,'otherPassport',scope)[1][2],false);
});

test('draft metadata only enables current scoped revisions without mutating live values',()=>{const input=[['header'],['file','md5:'+'a'.repeat(32),'Description','','',false],['zip','stale','Description','','',false],['other','x','Description','','',true]];const before=JSON.stringify(input);assert.deepEqual(overlayRows(input,'metadata',scope).slice(1).map(r=>r[5]),[true,false,false]);assert.equal(JSON.stringify(input),before);});

test('read-only retry handles transient rate limits and does not retry forbidden responses',async()=>{let calls=0;const delays=[];const result=await readWithRetry(async()=>new Response('{}',{status:++calls===1?429:200}),'https://example.com',{},async ms=>delays.push(ms));assert.equal(result.status,200);assert.equal(calls,2);assert.deepEqual(delays,[2000]);calls=0;assert.equal((await readWithRetry(async()=>{calls++;return new Response('{}',{status:403})},'https://example.com',{},async()=>{})).status,403);assert.equal(calls,1);});
