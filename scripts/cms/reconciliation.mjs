// Private reconciliation receipts: signed only by a trusted verification controller.
import {createHmac} from 'node:crypto';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {digest,canonical} from './release-gate.mjs';
import {preparePackage} from './prepare-package.mjs';
const sha=/^[a-f0-9]{64}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const check=(x,m)=>{if(!x)throw Error(m)};
const copy=x=>JSON.parse(JSON.stringify(x));
const by=(f)=>(a,b)=>f(a)<f(b)?-1:f(a)>f(b)?1:0;
function sign(data,key){check(typeof key==='string'&&sha.test(key),'RECONCILIATION_KEY');const payload=Buffer.from(JSON.stringify(data)).toString('base64');const raw=JSON.stringify({payload,mac:createHmac('sha256',key).update(payload).digest('hex')});check(Buffer.byteLength(raw)<=192000,'RECONCILIATION_SIZE');return raw}
export function makeReconciliationReceipt({approval,model,manifest,files,runId,key,now=Date.now()}){
 check(approval.publicationAuthorized===true&&uuid.test(approval.requestId)&&uuid.test(approval.approvalId)&&approval.origin==='https://antemika-games.ru/'&&Number.isSafeInteger(runId)&&runId>0&&[approval.buildDigest,approval.candidateDigest,approval.queueHash].every(x=>sha.test(x)),'RECONCILIATION_CONTEXT');
 check(digest(manifest)===approval.candidateDigest&&manifest.candidateHash===digest(model)&&manifest.queueHash===approval.queueHash,'RECONCILIATION_MODEL');
 check(manifest.scope?.length===1&&manifest.scope[0].action==='add'&&manifest.legalChanged===false,'UNSUPPORTED_RECONCILIATION_SCOPE');
 const route=manifest.scope[0].route,match=route.match(/^(games|news)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/);check(match,'RECONCILIATION_ROUTE');
 const entries=model[match[1]].filter(e=>e.slug===match[2]);check(entries.length===1,'RECONCILIATION_ENTRY');
 const find=path=>{const hits=files.filter(f=>f.path===path);check(hits.length===1&&Number.isSafeInteger(hits[0].bytes)&&hits[0].bytes>0&&hits[0].bytes<=2*1024*1024&&sha.test(hits[0].sha256),'RECONCILIATION_PUBLIC_FILE');return hits[0]};
 return sign({schema:1,kind:'cms-reconciliation',requestId:approval.requestId,approvalId:approval.approvalId,buildDigest:approval.buildDigest,candidateDigest:approval.candidateDigest,queueHash:approval.queueHash,origin:approval.origin,runId,verifiedAt:new Date(now).toISOString(),modelHash:digest(model),route,entry:entries[0],home:find('index.html'),routeFile:find(route+'/index.html')},key);
}
// Equivalent representation only: optional empty arrays, numeric Drive size strings,
// and unordered keyed entries. Editorial text, file rights, order, dates and legal notices remain exact.
export function normalizeMirror(model){
 check(model?.schemaVersion===1&&Array.isArray(model.games)&&Array.isArray(model.news)&&Array.isArray(model.legalDocuments),'MIRROR_SCHEMA');
 const result=copy(model);
 for(const [kind,entries] of [['games',result.games],['news',result.news]]){
  check(new Set(entries.map(e=>e.slug)).size===entries.length,'MIRROR_DUPLICATE_ROUTE');
  for(const entry of entries){
   if(!entry.materials)entry.materials=[];
   check(Array.isArray(entry.materials)&&new Set(entry.materials.map(a=>a.path)).size===entry.materials.length,'MIRROR_MATERIALS');
   for(const asset of entry.materials){check((typeof asset.size==='number'||typeof asset.size==='string'&&/^\d+$/.test(asset.size))&&Number.isSafeInteger(Number(asset.size))&&Number(asset.size)>0,'MIRROR_SIZE');asset.size=Number(asset.size);}
   entry.materials.sort(by(a=>a.path));
   if(kind==='games'){
    for(const k of ['features','formats','printBlocks','licenses'])if(!entry[k])entry[k]=[];
    entry.licenses.sort(by(l=>JSON.stringify([l.editionId,l.formatId,l.licenseId])));
   }
  }
  entries.sort(by(e=>e.slug));
 }
 result.legalDocuments.sort(by(d=>d.id));return result;
}
export function compareCmsMirror({expected,actual}){const a=normalizeMirror(expected),b=normalizeMirror(actual);check(canonical(a)===canonical(b),'CMS_MIRROR_DIFFERS');return {modelHash:digest(expected),mirrorHash:digest(a),games:a.games.length,news:a.news.length};}
export async function inspectCmsMirror({expected,token,root,registry,fetcher=fetch}){
 const pack=await preparePackage({token,root,registry,fetcher});try{const actual=JSON.parse(await readFile(join(pack.dir,'cms.json'),'utf8'));return compareCmsMirror({expected,actual});}finally{await rm(pack.dir,{recursive:true,force:true})}
}
// Call only after a fresh public inventory verification and a read-only mirror build.
export function makeMirrorReceipt({approval,comparison,runId,syncHash,key,now=Date.now()}){
 check(approval.publicationAuthorized===true&&uuid.test(approval.requestId)&&uuid.test(approval.approvalId)&&Number.isSafeInteger(runId)&&runId>0&&[approval.buildDigest,comparison.modelHash,comparison.mirrorHash,syncHash].every(x=>sha.test(x)),'MIRROR_RECEIPT_CONTEXT');
 return sign({schema:1,kind:'cms-mirror',requestId:approval.requestId,approvalId:approval.approvalId,buildDigest:approval.buildDigest,runId,syncHash,modelHash:comparison.modelHash,mirrorHash:comparison.mirrorHash,verifiedAt:new Date(now).toISOString()},key);
}
export async function writePrivateResult({directory,name,receipt}){check(typeof directory==='string'&&directory.length>0&&/^(reconcile|mirror)-[a-f0-9-]{36}\.json$/.test(name),'PRIVATE_RESULT_PATH');await writeFile(join(directory,name),receipt,{flag:'wx',mode:0o600});}
