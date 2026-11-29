import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exportApprovedBinary} from './export-binary.mjs';
const bytes=Buffer.from('test asset');
const md5=createHash('md5').update(bytes).digest('hex');
const file={id:'test',revision:'md5:'+md5,mimeType:'text/plain',size:bytes.length};
const metadata={id:'test',md5Checksum:md5,mimeType:file.mimeType,size:String(bytes.length),trashed:false};
function mock({body=bytes,changed=false}={}){let checks=0;return async url=>url.includes('alt=media')?new Response(body):new Response(JSON.stringify({...metadata,...(changed&&++checks===2?{md5Checksum:'changed'}:{})}));}
test('verified binary export',async()=>{const r=await exportApprovedBinary({file,token:'test',fetcher:mock()});assert.deepEqual(r.bytes,bytes);assert.match(r.filename,/^[a-f0-9]{64}\.txt$/)});
test('reject modified bytes',async()=>assert.rejects(exportApprovedBinary({file,token:'test',fetcher:mock({body:Buffer.from('bad asset!')})})));
test('reject changed metadata after download',async()=>assert.rejects(exportApprovedBinary({file,token:'test',fetcher:mock({changed:true})})));
test('reject oversized file',async()=>assert.rejects(exportApprovedBinary({file,token:'test',maxBytes:1,fetcher:mock()})));
test('reject native revision',async()=>assert.rejects(exportApprovedBinary({file:{...file,revision:'6'},token:'test',fetcher:mock()})));
test('reject unsupported type',async()=>assert.rejects(exportApprovedBinary({file:{...file,mimeType:'text/html'},token:'test',fetcher:mock()})));
