import {test} from 'node:test';
import assert from 'node:assert/strict';
import {composeTextCandidate} from './text-candidate.mjs';
import {verifyRelease} from './release-gate.mjs';
const baseline={schemaVersion:1,legalDocuments:[],games:[{type:'game',slug:'existing',title:'Existing',summary:'Summary',status:'Released',materials:[]}],news:[]};
const flags={publish:false,homepage:false,publish_cover:false,publish_gallery:false,publish_materials:false};
const common={schema_version:1,title:'New',slug:'new',summary:'Summary',...flags};
const game={...common,status:'Planned',description:'Full description',genre:'Strategy',players:'3–5',age:'',duration:'',online_url:'',publish_specs:false,online_enabled:false};
const news={...common,date:'2026-11-30',category:'News',body:'Full text',related_game:'existing'};
const rows=v=>[['Код поля','Параметр','Значение'],...Object.entries(v).map(([k,v])=>[k,k,v])];
const origin='https://antemika-games.ru/',codeSha='a'.repeat(40),due='2026-11-30T12:00:00.000Z',queueHash='b'.repeat(64);
function make(type='game',over={}){
 const m={kind:type==='game'?'games':'news',mode:type==='game'?'page':'news',id:'passport',ownerId:'owner',rights:true,files:[],licenses:[]};
 return {baseline,handoff:{manifest:m,due,queueHash,publicationAuthorized:false},passportRows:rows(type==='game'?game:news),owners:[{id:'owner',passportId:'passport',type}],codeSha,origin,...over};
}
test('new text-only game appended without changing existing catalog or draft rows',()=>{const input=make(),before=JSON.stringify(input);const p=composeTextCandidate(input);assert.equal(JSON.stringify(input),before);assert.deepEqual(p.candidate.games[0],baseline.games[0]);assert.equal(p.candidate.games[1].slug,'new');assert.equal(p.candidate.games[1].homepage,false);assert.deepEqual(p.candidate.games[1].formats,[]);assert.equal(p.publicationAuthorized,false);assert.deepEqual(p.manifest.scope,[{route:'games/new',action:'add'}]);});
test('news can reference only already public game',()=>{const p=composeTextCandidate(make('news'));assert.equal(p.candidate.news[0].related_game,'existing');assert.throws(()=>composeTextCandidate(make('news',{passportRows:rows({...news,related_game:'private'})})),/Related game/);});
test('existing route, incorrect owner, invalid date and draft flags rejected',()=>{for(const x of [make('game',{passportRows:rows({...game,slug:'existing'})}),make('game',{owners:[]}),make('news',{passportRows:rows({...news,date:'2026-02-31'})}),make('game',{passportRows:rows({...game,publish_cover:true})}),make('game',{passportRows:rows({...game,publish:true})})])assert.throws(()=>composeTextCandidate(x));});
test('file-bearing and PnP candidates fail closed; rights and authorization boundary checked',()=>{const input=make();for(const m of [{mode:'pnp'},{files:[{}]},{licenses:[{}]},{rights:false}])assert.throws(()=>composeTextCandidate({...input,handoff:{...input.handoff,manifest:{...input.handoff.manifest,...m}}}));assert.throws(()=>composeTextCandidate({...input,handoff:{...input.handoff,publicationAuthorized:true}}));});
test('prepared digest does not bypass independent owner approval gate',()=>{const p=composeTextCandidate(make());const options={baseline,candidate:p.candidate,manifest:p.manifest,codeSha,origin,queueHash,now:Date.parse(due)};assert.throws(()=>verifyRelease(options),/trusted owner approval/);assert.equal(verifyRelease({...options,trustedDigest:p.manifestDigest}).approved,true);});
