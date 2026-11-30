import {test} from 'node:test';
import assert from 'node:assert/strict';
import {signPreviewReceipt,verifyPreviewReceipt} from './preview-receipt.mjs';
const requestId='12345678-1234-1234-1234-123456789abc',queueRevision='22345678-1234-1234-1234-123456789abc',queueHash='a'.repeat(64),key='b'.repeat(64),now=Date.parse('2026-11-30T12:00Z');
const data={schema:1,requestId,queueRevision,queueHash,candidateDigest:'c'.repeat(64),buildDigest:'d'.repeat(64),codeSha:'e'.repeat(40),origin:'https://antemika-games.ru/',created:new Date(now).toISOString(),expires:new Date(now+86400000).toISOString(),archive:{name:'preview-'+requestId+'.zip',bytes:123,sha256:'f'.repeat(64)},publicationAuthorized:false};
const verify=(raw=signPreviewReceipt(data,key,now),options={})=>verifyPreviewReceipt(raw,{key,now,requestId,queueRevision,queueHash,...options});
test('signed preview receipt binds exact candidate and build without publication authority',()=>assert.deepEqual(verify(),data));
test('wrong request, queue, key or expiry rejected',()=>{for(const opts of [{key:'0'.repeat(64)},{requestId:queueRevision},{queueRevision:requestId},{queueHash:'0'.repeat(64)},{now:now+86400000}])assert.throws(()=>verify(undefined,opts))});
test('altered payload or archive and publication authority rejected',()=>{const r=JSON.parse(signPreviewReceipt(data,key,now));r.mac='0'.repeat(64);assert.throws(()=>verify(JSON.stringify(r)));for(const d of [{...data,publicationAuthorized:true},{...data,archive:{...data.archive,name:'../private.zip'}},{...data,archive:{...data.archive,bytes:26*1024*1024}},{...data,origin:'https://example.com/'}])assert.throws(()=>signPreviewReceipt(d,key,now))});
