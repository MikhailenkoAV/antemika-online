// Private candidate for a NEW text-only game or news entry, never deploys.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rm,lstat} from 'node:fs/promises';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parsePassport} from './passport.mjs';
import {publicOwners} from './load.mjs';
import {discover} from './discover.mjs';
import {inspectHandoffContext} from './handoff-rehearsal.mjs';
import {verifyArchive} from './build-archive.mjs';
import {prepareRelease,approveDigest} from './release-gate.mjs';
import {siteOrigin} from '../seo.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const copy=x=>JSON.parse(JSON.stringify(x));
const checksum=x=>createHash('sha256').update(x).digest('hex');
const isNested=(a,b)=>{const r=relative(resolve(a),resolve(b));return r===''||(!r.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&r!=='..'&&!isAbsolute(r));};
export function composeTextCandidate({baseline,handoff,passportRows,owners,codeSha,origin=siteOrigin}){
 const m=handoff?.manifest;
 check(handoff?.publicationAuthorized===false&&m?.rights===true,'Verified rehearsal only');
 check(Array.isArray(m.files)&&m.files.length===0&&Array.isArray(m.licenses)&&m.licenses.length===0,'Text-only candidate requires no files or licenses');
 const type=m.kind==='games'&&m.mode==='page'?'game':m.kind==='news'&&m.mode==='news'?'news':null;
 check(type,'Unsupported candidate mode');
 check(Array.isArray(owners)&&owners.filter(o=>o.id===m.ownerId&&o.passportId===m.id&&o.type===type).length===1,'Draft owner not in CMS');
 const before=parsePassport(passportRows,type);
 check(Object.entries(before).filter(([k])=>k==='homepage'||k==='online_enabled'||k.startsWith('publish')).every(([,v])=>v===false),'Draft publication flag enabled');
 const flags=new Set(['publish','homepage','online_enabled']);
 const after=parsePassport(passportRows.map(r=>flags.has(r[0])||String(r[0]).startsWith('publish_')?[r[0],r[1],r[0]==='publish']:r),type);
 check(typeof after.slug==='string'&&after.slug.length<=80,'Invalid slug');
 for(const [k,max] of Object.entries({title:150,summary:600,description:16000,body:16000,status:120,category:120,related_game:80,subtitle:180,seo_title:150,seo_description:300,cover_alt:200})){
  if(Object.hasOwn(after,k))check(typeof after[k]==='string'&&after[k].length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(after[k]),'Invalid editorial field');
 }
 check(type==='game'?after.description.trim():after.body.trim(),'Missing full text');
 const candidate=copy(baseline),key=type==='game'?'games':'news';
 check(Array.isArray(candidate[key])&&!candidate[key].some(e=>e.slug===after.slug),'Existing route requires separate update flow');
 if(type==='news'&&after.related_game)check(candidate.games.some(g=>g.slug===after.related_game),'Related game is not public');
 const entries=copy(publicOwners([{type,publish:true,passport:after}]));
 check(entries.length===1,'Invalid candidate entry');
 const entry=entries[0];
 if(type==='game'){entry.formats=[];entry.printBlocks=[];entry.licenses=[];}
 candidate[key].push(entry);
 const manifest=prepareRelease({baseline,candidate,scope:[{route:key+'/'+entry.slug,action:'add'}],codeSha,origin,due:handoff.due,queueHash:handoff.queueHash});
 return {candidate,manifest,manifestDigest:approveDigest(manifest),publicationAuthorized:false};
}
export async function preparePrivateTextPackage({archive,trustedSnapshotDigest,target,codeSha,root,fetcher=fetch,...handoffOptions}){
 check(!isNested(archive,target)&&!isNested(target,archive),'Candidate paths overlap');
 const base=await verifyArchive({archive,trustedDigest:trustedSnapshotDigest});
 const verified=await inspectHandoffContext({...handoffOptions,fetcher});
 const found=await discover({token:handoffOptions.token,root,fetcher});
 check(!found.errors.length,'CMS discovery validation failed');
 const prepared=composeTextCandidate({baseline:base.model,...verified,owners:found.owners,codeSha});
 // Check private source again after discovery, before any file is copied.
 const final=await inspectHandoffContext({...handoffOptions,fetcher});
 check(JSON.stringify(verified)===JSON.stringify(final),'Draft changed during candidate preparation');
 await mkdir(target);
 try{
  const assets=join(target,'assets');await mkdir(assets);
  for(const path of prepared.manifest.assets){
   const b=Buffer.from(await readFile(join(archive,'dist',path))),name=path.slice('cms-assets/'.length);
   check(checksum(b)===name.split('.')[0],'Baseline asset changed');
   await writeFile(join(assets,name),b,{flag:'wx'});
  }
  await writeFile(join(target,'cms.json'),JSON.stringify(prepared.candidate),{flag:'wx'});
  await writeFile(join(target,'manifest.json'),JSON.stringify(prepared.manifest),{flag:'wx'});
  // This is a digest for later explicit approval, not authorization.
  return {candidateDigest:prepared.manifestDigest,assets:prepared.manifest.assets.length,routes:1,publication:false};
 }catch(e){await rm(target,{recursive:true,force:true});throw e;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const result=await preparePrivateTextPackage({archive:process.argv[2],target:process.argv[3],trustedSnapshotDigest:process.env.CMS_TRUSTED_SNAPSHOT_DIGEST,codeSha:process.env.GITHUB_SHA,root:process.env.CMS_ROOT_ID,requestId:process.env.CMS_REQUEST_ID,key:process.env.CMS_HANDOFF_HMAC_KEY,folder:process.env.CMS_HANDOFF_FOLDER_ID,registry:process.env.CMS_REGISTRY_ID,token:process.env.CMS_ACCESS_TOKEN});
  console.log({assets:result.assets,routes:result.routes,publication:false});
 }catch{console.error('PRIVATE_CANDIDATE_PREPARATION_FAILED');process.exitCode=1;}
}
