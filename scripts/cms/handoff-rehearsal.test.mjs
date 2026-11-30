import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {verifyEnvelope,normalizeDisplayRows,inspectHandoff} from './handoff-rehearsal.mjs';
const requestId='12345678-1234-1234-1234-123456789abc',key='a'.repeat(64),now=Date.parse('2026-11-30T12:00Z');
const hash=v=>createHash('sha256').update(v).digest('hex');
const digest=v=>hash(JSON.stringify(v));
const rows=[['Код поля','Параметр','Значение'],['title','Название','Test'],['publish','Публикация','FALSE']];
const dataBytes=Buffer.from('abc');
const file={id:'file',name:'rules.pdf',category:'Материалы для публикации',size:3,md5:'md5:'+createHash('md5').update(dataBytes).digest('hex'),sha:hash(dataBytes),mime:'application/pdf'};
const manifest={schema:1,kind:'games',id:'passport',ownerId:'owner',planRevision:'plan',passportToken:'token',mode:'pnp',version:'1.0',author:'A',holder:'H',publisher:'P',licensor:'L',description:'D',exclusions:'None',licenses:[{id:'ant001-a-v1.0',revision:'1.0',sha:'b'.repeat(64)}],files:[file],rights:true};
const handoff={schema:1,queueRevision:requestId,due:new Date(now-1).toISOString(),queueHash:digest(manifest),manifest,publicationAuthorized:false,passportDisplayHash:digest(rows),passportRows:3};
const data={schema:1,requestId,created:new Date(now-1000).toISOString(),expires:new Date(now+3599000).toISOString(),handoff};
function envelope(d=data,k=key){const payload=Buffer.from(JSON.stringify(d)).toString('base64');return JSON.stringify({payload,mac:createHmac('sha256',k).update(payload).digest('hex')})}
const verify=(raw=envelope(),over={})=>verifyEnvelope(raw,{key,requestId,now,...over});
test('signed envelope accepted without publication authority',()=>assert.deepEqual(verify(),handoff));
test('wrong key, expiry, nonce and tampered envelope rejected',()=>{for(const opts of [{key:'b'.repeat(64)},{now:now+3600000},{requestId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'}])assert.throws(()=>verify(envelope(),opts));const e=JSON.parse(envelope());e.mac='0'.repeat(64);assert.throws(()=>verify(JSON.stringify(e)),/SIGNATURE/)});
test('even signed payload cannot grant publication or change queue hash',()=>{for(const h of [{...handoff,publicationAuthorized:true},{...handoff,queueHash:'c'.repeat(64)},{...handoff,due:new Date(now+1000).toISOString()}])assert.throws(()=>verify(envelope({...data,handoff:h})))});
test('display rows preserve blanks and refuse additional rows',()=>{assert.deepEqual(normalizeDisplayRows([['a'],['b','c']],2),[['a','',''],['b','c','']]);assert.throws(()=>normalizeDisplayRows(rows,2));});
function mock(over={}){return async(url,options)=>{const u=new URL(url);assert.equal(options.headers.Authorization,'Bearer token');assert.equal(options.redirect,'error');const json=x=>new Response(JSON.stringify(x));if(u.hostname==='sheets.googleapis.com'){if(u.pathname.includes('registry'))return json({values:[[],['ant001-a-v1.0','License','1.0','https://example.com',over.legal?'x':'b'.repeat(64),true,true]]});return json({values:u.searchParams.get('valueRenderOption')==='FORMATTED_VALUE'?(over.changed?[...rows,['extra']]:rows):[...rows.slice(0,2),['publish','Публикация',over.publish??false]]});}
 const tail=u.pathname.split('/').pop();if(tail==='files')return json({files:[{id:'handoff',name:'request-'+requestId+'.json',mimeType:'application/json',size:1000,parents:['folder']},...(over.duplicate?[{}]:[])]});
 if(tail==='handoff')return new Response(envelope());if(tail==='passport')return json({id:'passport',parents:['owner'],trashed:false,mimeType:'application/vnd.google-apps.spreadsheet'});
 if(tail==='category')return json({id:'category',name:file.category,parents:[over.owner?'other':'owner'],trashed:false,mimeType:'application/vnd.google-apps.folder'});
 if(tail==='file')return u.searchParams.get('alt')==='media'?new Response(over.bytes?'xyz':dataBytes):json({id:'file',name:file.name,parents:['category'],trashed:false,mimeType:file.mime,size:'3',md5Checksum:file.md5.slice(4)});throw Error('unexpected URL')}}
const inspect=over=>inspectHandoff({requestId,key,folder:'folder',registry:'registry',token:'token',fetcher:mock(over),now});
test('independent private file and passport verification, only counts returned',async()=>assert.deepEqual(await inspect(),{verified:true,files:1,licenses:1,publication:false}));
test('duplicate handoff, changed passport/flags/legal/owner/bytes refused',async()=>{for(const x of [{duplicate:true},{changed:true},{publish:true},{legal:true},{owner:true},{bytes:true}])await assert.rejects(inspect(x))});
