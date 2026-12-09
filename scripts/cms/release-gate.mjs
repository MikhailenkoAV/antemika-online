import {piValidateTransition,piAssets} from './physical-model.mjs';
import {qrValidateModelTransition} from './qr-model.mjs';
// Generic release gate. Preparation is not approval; only a trusted out-of-band digest authorizes a candidate.
import {createHash,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {validateBuilderAssets} from './game-builder.mjs';
import {validateGameLayout} from './game-layout.mjs';
import {validateDist} from './validate-dist.mjs';
import {routeRecords,siteOrigin} from '../seo.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const sha=/^[a-f0-9]{64}$/,commit=/^[a-f0-9]{40}$/;
const pathPattern=/^cms-assets\/([a-f0-9]{64})\.(pdf|png|jpg|webp|txt|zip|rar|mp3|ogg|wav|mp4|webm)$/;
const slug=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const order=(a,b)=>a<b?-1:a>b?1:0;
export function canonical(value){
 if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);
 if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype)return '{'+Object.keys(value).sort(order).map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
 throw Error('Unsupported value in release snapshot');
}
export const digest=value=>createHash('sha256').update(canonical(value)).digest('hex');
function exactKeys(v,keys){check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort(order).join('|')===[...keys].sort(order).join('|'),'Unexpected manifest fields')}
function equal(a,b){return canonical(a)===canonical(b)}
function describe(model){
 check(model?.schemaVersion===1&&Array.isArray(model.games)&&Array.isArray(model.news)&&Array.isArray(model.legalDocuments),'Invalid public model');
 routeRecords(model.games,model.news,undefined,model.pages??[],model.physicalEditions??[]);
 const entries=new Map(),assets=new Set(piAssets(model)),docs=new Map();
 for(const d of model.legalDocuments){
  check(typeof d.id==='string'&&d.id.length&&typeof d.sha256==='string'&&sha.test(d.sha256)&&typeof d.url==='string'&&d.url.startsWith('https://')&&!docs.has(d.id),'Invalid legal document');
  docs.set(d.id,d);
 }
 const pageSlugs=['home','games','news','about','online','legal'];
 check(Array.isArray(model.pages??[]),'Invalid fixed pages');
 for(const p of model.pages??[]){check(pageSlugs.includes(p.slug)&&typeof p.title==='string'&&typeof p.heading==='string'&&typeof p.description==='string'&&p.blocks&&typeof p.blocks==='object'&&!Array.isArray(p.blocks),'Invalid fixed page');check(p.slug==='legal'||p.body===undefined,'Unexpected legal body');}
 for(const [kind,list] of [['games',model.games],['news',model.news],['pages',model.pages??[]]]){
  for(const entry of list){
   check(typeof entry.slug==='string'&&slug.test(entry.slug)&&!entries.has(kind+'/'+entry.slug),'Invalid or duplicate release route');
   if(kind==='games'&&entry.pageLayout!==undefined){const layout=validateGameLayout(entry.pageLayout);if(layout.builder)validateBuilderAssets(layout.builder,entry.materials);}
   const key=kind+'/'+entry.slug;entries.set(key,digest(entry));const own=new Set();
   check(Array.isArray(entry.materials??[]),'Invalid materials list');
   for(const a of entry.materials??[]){
    check(typeof a.path==='string'&&pathPattern.test(a.path)&&typeof a.view==='boolean'&&typeof a.download==='boolean'&&(a.view||a.download)&&!own.has(a.path),'Invalid or duplicate material');
    check(!/\.(zip|rar)$/.test(a.path)||(!a.view&&a.download),'Archive must be download-only');
    own.add(a.path);assets.add(a.path);
   }
   for(const n of entry.licenses??[]){
    const d=docs.get(n.document?.id);
    check(d&&d.sha256===n.document.sha256&&d.url===n.document.url&&d.revision===n.document.revision,'Missing or inconsistent published license');
   }
  }
 }
 for(const slug of pageSlugs)if(!entries.has('pages/'+slug))entries.set('pages/'+slug,digest(null));
 return {modelHash:digest(model),entries,assets:[...assets].sort(order),documents:[...docs.entries()].sort((a,b)=>order(a[0],b[0])).map(([id,d])=>({id,sha256:d.sha256,url:d.url})),legalHash:digest(model.legalDocuments)};
}
function changes(before,after){
 const keys=[...new Set([...before.keys(),...after.keys()])].sort(order);
 return keys.flatMap(route=>{const a=before.get(route),b=after.get(route);return a===b?[]:[{route,action:!a?'add':!b?'remove':'update'}]});
}
function allowedChanges(list){
 check(Array.isArray(list),'Explicit changes required');
 const seen=new Set();
 return list.map(x=>{exactKeys(x,['route','action']);check(typeof x.route==='string'&&/^(?:(games|news)\/[a-z0-9]+(?:-[a-z0-9]+)*|pages\/(home|games|news|about|online|legal))$/.test(x.route)&&['add','update','remove'].includes(x.action)&&!seen.has(x.route),'Invalid change scope');seen.add(x.route);return {route:x.route,action:x.action}}).sort((a,b)=>order(a.route,b.route));
}
export function prepareRelease({baseline,candidate,scope,allowLegalChange=false,codeSha,origin,due,queueHash}){
 check(typeof codeSha==='string'&&commit.test(codeSha),'Invalid code SHA');
 check(['https://antemika-games.ru/','https://mikhailenkoav.github.io/antemika-online/'].includes(origin),'Unapproved deployment origin');
 check(typeof due==='string'&&Number.isFinite(Date.parse(due))&&new Date(due).toISOString()===due,'Invalid release time');
 check(typeof queueHash==='string'&&sha.test(queueHash),'Missing verified queue hash');
 check(typeof allowLegalChange==='boolean','Explicit legal scope required');
 qrValidateModelTransition(baseline,candidate);piValidateTransition(baseline,candidate);
 const before=describe(baseline),after=describe(candidate),actual=changes(before.entries,after.entries);
 check(equal(actual,allowedChanges(scope)),'Unexpected public catalog changes');
 const legalChanged=before.legalHash!==after.legalHash;
 check(!legalChanged||allowLegalChange,'Unexpected change to legal documents');
 check(actual.length>0||legalChanged,'No content changes');
 return {schema:1,codeSha,origin,due,queueHash,baselineHash:before.modelHash,candidateHash:after.modelHash,scope:actual,legalChanged,assets:after.assets,documents:after.documents};
}
export function approveDigest(manifest){return digest(manifest)}
export function verifyRelease({baseline,candidate,manifest,trustedDigest,codeSha,origin,now=Date.now(),queueHash}){
 exactKeys(manifest,['schema','codeSha','origin','due','queueHash','baselineHash','candidateHash','scope','legalChanged','assets','documents']);
 check(manifest.schema===1&&typeof trustedDigest==='string'&&sha.test(trustedDigest),'Missing trusted owner approval');
 check(timingSafeEqual(Buffer.from(trustedDigest,'hex'),Buffer.from(digest(manifest),'hex')),'Approval digest mismatch');
 check(Number.isFinite(now)&&now>=Date.parse(manifest.due),'Release is not due');
 check(manifest.codeSha===codeSha&&manifest.origin===origin&&manifest.queueHash===queueHash,'Wrong execution context');
 const reconstructed=prepareRelease({baseline,candidate,scope:manifest.scope,allowLegalChange:manifest.legalChanged,codeSha,origin,due:manifest.due,queueHash});
 check(equal(reconstructed,manifest),'Release snapshot changed');
 return {routes:manifest.scope.length,assets:manifest.assets.length,approved:true};
}
export async function verifyBuiltRelease({baseline,candidate,manifest,trustedDigest,codeSha,origin,now,queueHash,dir='dist'}){
 const result=verifyRelease({baseline,candidate,manifest,trustedDigest,codeSha,origin,now,queueHash});
 check(origin===siteOrigin,'Wrong build origin');
 return {...result,...await validateDist({model:candidate,dir})};
}
// Read-only CLI. It cannot publish; approval is injected by a future authenticated controller.
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,baselinePath,candidatePath,requestPath]=process.argv.slice(2);
 const json=async path=>JSON.parse(await readFile(path,'utf8'));
 const baseline=await json(baselinePath),candidate=await json(candidatePath),request=await json(requestPath);
 if(mode==='prepare'){const manifest=prepareRelease({baseline,candidate,...request});console.log(JSON.stringify({manifest,digest:approveDigest(manifest)},null,2))}
 else if(mode==='verify'){console.log(await verifyBuiltRelease({baseline,candidate,manifest:request,trustedDigest:process.env.CMS_TRUSTED_APPROVAL_DIGEST,codeSha:process.env.GITHUB_SHA,origin:siteOrigin,queueHash:process.env.CMS_VERIFIED_QUEUE_HASH}))}
 else throw Error('Unknown release gate mode');
}
