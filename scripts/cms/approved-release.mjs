// Final approved release gate. Only the exact reviewed static site can be deployed.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {readFile,readdir,lstat,mkdir,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {digest,canonical,verifyRelease} from './release-gate.mjs';
import {verifyPreviewReceipt} from './preview-receipt.mjs';
import {validateDist} from './validate-dist.mjs';
import {makeReconciliationReceipt,writePrivateResult} from './reconciliation.mjs';
import {siteOrigin} from '../seo.mjs';
const sha=/^[a-f0-9]{64}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const check=(x,m)=>{if(!x)throw Error(m)};
const hash=b=>createHash('sha256').update(b).digest('hex');
const maxBytes=256*1024*1024;
function keys(x,list){check(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...list].sort().join('|'),'APPROVAL_SCHEMA')}
function safePath(p){return typeof p==='string'&&p.length<=500&&p.split('/').every(s=>/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s))}
function inventorySchema(files){
 check(Array.isArray(files)&&files.length>0&&files.length<=5000,'INVENTORY_SIZE');
 let total=0,last='';for(const f of files){keys(f,['path','bytes','sha256']);check(safePath(f.path)&&f.path>last&&Number.isSafeInteger(f.bytes)&&f.bytes>=0&&sha.test(f.sha256),'INVENTORY_SCHEMA');last=f.path;total+=f.bytes;check(total<=maxBytes,'INVENTORY_BYTES')}
 return files;
}
export function verifyApproval(raw,{key,approvalId,now=Date.now()}){
 check(typeof key==='string'&&sha.test(key)&&uuid.test(approvalId)&&typeof raw==='string'&&Buffer.byteLength(raw)<=16384,'APPROVAL_CONFIG');
 const e=JSON.parse(raw);keys(e,['payload','mac']);check(typeof e.payload==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(e.payload)&&sha.test(e.mac),'APPROVAL_ENVELOPE');
 check(timingSafeEqual(createHmac('sha256',key).update(e.payload).digest(),Buffer.from(e.mac,'hex')),'APPROVAL_SIGNATURE');
 const a=JSON.parse(Buffer.from(e.payload,'base64').toString('utf8'));keys(a,['schema','requestId','approvalId','queueRevision','queueHash','candidateDigest','buildDigest','archiveHash','codeSha','origin','due','created','expires','publicationAuthorized']);
 check(a.schema===1&&a.publicationAuthorized===true&&a.approvalId===approvalId&&uuid.test(a.requestId)&&uuid.test(a.queueRevision)&&a.requestId!==a.approvalId&&[a.queueHash,a.candidateDigest,a.buildDigest,a.archiveHash].every(x=>typeof x==='string'&&sha.test(x))&&/^[a-f0-9]{40}$/.test(a.codeSha)&&a.origin==='https://antemika-games.ru/','APPROVAL_FIELDS');
 const start=Date.parse(a.created),end=Date.parse(a.expires),due=Date.parse(a.due);
 check([now,start,end,due].every(Number.isFinite)&&end>start&&end-start<=900000&&due<=start&&now>=start-60000&&now<end,'APPROVAL_EXPIRED');
 return a;
}
export function matchReceipt(a,d){
 for(const k of ['requestId','queueRevision','queueHash','candidateDigest','buildDigest','codeSha','origin'])check(a[k]===d[k],'APPROVAL_PREVIEW_MISMATCH');
 check(a.archiveHash===d.archive.sha256&&Date.parse(a.expires)<=Date.parse(d.expires),'APPROVAL_ARCHIVE_MISMATCH');
}
async function bounded(res,max,exact){
 check(res.ok&&res.body,'DOWNLOAD_FAILED');let n=0;const chunks=[];for await(const chunk of res.body){n+=chunk.length;check(n<=max,'DOWNLOAD_SIZE');chunks.push(Buffer.from(chunk))}
 check(exact===undefined||n===exact,'DOWNLOAD_SIZE');return Buffer.concat(chunks);
}
export async function fetchPrivateBundle({approvalId,folder,token,approvalKey,previewKey,now=Date.now(),fetcher=fetch}){
 check(/^[A-Za-z0-9_-]{1,160}$/.test(folder)&&typeof token==='string'&&token&&approvalKey!==previewKey,'PRIVATE_CONFIG');
 const endpoint='https://www.googleapis.com/drive/v3/files',headers={Authorization:'Bearer '+token};
 const get=url=>fetcher(url,{headers,redirect:'error',signal:AbortSignal.timeout(60000)});
 async function file(name,mime,limit){
  const res=await get(endpoint+'?'+new URLSearchParams({q:"'"+folder+"' in parents and name = '"+name+"' and trashed = false",fields:'nextPageToken,files(id,name,mimeType,size,parents)',pageSize:'10'}));
  check(res.ok,'PRIVATE_LOOKUP');const list=await res.json();check(!list.nextPageToken&&list.files?.length===1,'PRIVATE_FILE_NOT_UNIQUE');const f=list.files[0],size=Number(f.size);
  check(f.name===name&&f.mimeType===mime&&/^[A-Za-z0-9_-]+$/.test(f.id)&&f.parents?.length===1&&f.parents[0]===folder&&Number.isSafeInteger(size)&&size>0&&size<=limit,'PRIVATE_FILE_META');
  return bounded(await get(endpoint+'/'+f.id+'?alt=media'),limit,size);
 }
 check(uuid.test(approvalId),'APPROVAL_ID');
 const raw=(await file('approval-'+approvalId+'.json','application/json',16384)).toString('utf8');
 const approval=verifyApproval(raw,{key:approvalKey,approvalId,now});
 const signed=(await file('preview-'+approval.requestId+'.json','application/json',16384)).toString('utf8');
 const receipt=verifyPreviewReceipt(signed,{key:previewKey,now,requestId:approval.requestId,queueRevision:approval.queueRevision,queueHash:approval.queueHash});
 matchReceipt(approval,receipt);const zip=await file(receipt.archive.name,'application/zip',25*1024*1024);
 check(zip.length===receipt.archive.bytes&&hash(zip)===receipt.archive.sha256,'ZIP_HASH');
 return {approval,receipt,zip};
}
async function inspectTree(dir){
 const files=[];let total=0;async function walk(prefix=''){for(const name of (await readdir(join(dir,prefix))).sort()){const p=prefix?prefix+'/'+name:name;check(safePath(p),'UNSAFE_PATH');const m=await lstat(join(dir,p));if(m.isDirectory())await walk(p);else{check(m.isFile()&&!m.isSymbolicLink()&&files.length<5000&&m.size<=maxBytes-total,'INVALID_SITE_FILE');const b=await readFile(join(dir,p));check(b.length===m.size,'SITE_FILE_CHANGED');total+=b.length;files.push({path:p,bytes:b.length,sha256:hash(b)})}}}await walk();return files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
export async function extractApprovedPreview({approval,receipt,zip,target,now=Date.now()}){
 matchReceipt(approval,receipt);check(siteOrigin===approval.origin,'ORIGIN_MISMATCH');check(zip.length===receipt.archive.bytes&&hash(zip)===approval.archiveHash,'ZIP_HASH');await mkdir(target);
 try{
  const path=join(target,'package.zip'),unpacked=join(target,'unpacked');await writeFile(path,zip,{flag:'wx'});await mkdir(unpacked);
  // Only regular files, bounded expanded bytes, explicit top-level names. No execution of ZIP contents.
  const extracted=spawnSync('python3',['-c',[
   'import pathlib,re,stat,sys,zipfile',
   'root=pathlib.Path(sys.argv[2]); seen=set(); total=0',
   'meta={"preview-manifest.json","baseline-manifest.json","baseline-model.json","candidate-manifest.json","candidate-model.json","READ-ME.txt"}',
   'with zipfile.ZipFile(sys.argv[1]) as z:',
   ' entries=z.infolist(); assert 0<len(entries)<=5010',
   ' for f in entries:',
   '  n=f.filename; parts=n.split("/"); assert len(n)<=550 and all(re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*",p) for p in parts)',
   '  assert n not in seen and not f.is_dir() and not f.flag_bits&1 and not stat.S_ISLNK(f.external_attr>>16)',
   '  assert n in meta or n.startswith("site/") or re.fullmatch(r"review/(page|materials)-[0-9]+-[0-9]+\\.png",n)',
   '  seen.add(n); total+=f.file_size; assert total<=268435456 and f.file_size<=268435456',
   '  p=root.joinpath(*parts); p.parent.mkdir(parents=True,exist_ok=True)',
   '  with z.open(f) as src,p.open("xb") as out:',
   '   remaining=f.file_size',
   '   while True:',
   '    data=src.read(65536)',
   '    if not data: break',
   '    remaining-=len(data); assert remaining>=0; out.write(data)',
   '   assert remaining==0',
   ' assert meta<=seen',
  ].join('\n'),path,unpacked],{stdio:'pipe',timeout:60000,env:{PATH:process.env.PATH??'/usr/bin:/bin'}});
  check(extracted.status===0,'UNSAFE_ZIP');
  async function json(name,max){const p=join(unpacked,name);check((await lstat(p)).size<=max,'METADATA_SIZE');return JSON.parse(await readFile(p,'utf8'));}
  const preview=await json('preview-manifest.json',4*1024*1024),baseline=await json('baseline-manifest.json',4*1024*1024),baselineModel=await json('baseline-model.json',16*1024*1024),candidate=await json('candidate-manifest.json',4*1024*1024),model=await json('candidate-model.json',16*1024*1024);
  keys(preview,['schema','kind','origin','codeSha','candidateDigest','baselineDigest','modelHash','files','publicationAuthorized']);
  check(preview.schema===2&&preview.kind==='private-preview'&&preview.publicationAuthorized===false&&digest(preview)===approval.buildDigest&&preview.origin===approval.origin&&preview.codeSha===approval.codeSha&&preview.candidateDigest===approval.candidateDigest&&preview.modelHash===digest(model),'BUILD_DIGEST');
  keys(baseline,['schema','kind','origin','codeSha','approvalDigest','created','modelHash','files']);
  check(baseline.schema===1&&baseline.kind==='site-build'&&baseline.origin===approval.origin&&digest(baseline)===preview.baselineDigest&&baseline.modelHash===digest(baselineModel),'BASELINE_DIGEST');
  inventorySchema(baseline.files);inventorySchema(preview.files);
  check(candidate.due===approval.due,'APPROVAL_DUE');
  verifyRelease({baseline:baselineModel,candidate:model,manifest:candidate,trustedDigest:approval.candidateDigest,codeSha:approval.codeSha,origin:approval.origin,queueHash:approval.queueHash,now});
  const dist=join(unpacked,'site');check(canonical(await inspectTree(dist))===canonical(preview.files),'SITE_INVENTORY_MISMATCH');
  await validateDist({model,dir:dist});
  return {dist,baselineFiles:baseline.files,files:preview.files,removedRoutes:candidate.scope.filter(x=>x.action==='remove').map(x=>x.route+'/'),buildDigest:approval.buildDigest,model,manifest:candidate};
 }catch(e){await rm(target,{recursive:true,force:true});throw e;}
}
// Exact bytes over authenticated HTTPS. No TLS bypass and no redirect to a different origin.
export async function verifyRemoteInventory(files,{origin=siteOrigin,fetcher=fetch,removedRoutes=[]}={}){
 check(origin==='https://antemika-games.ru/','ORIGIN_MISMATCH');inventorySchema(files);
 for(const f of files){const path=f.path.endsWith('/index.html')?f.path.slice(0,-10):f.path==='index.html'?'':f.path;const url=new URL(path,origin);const res=await fetcher(url.href,{redirect:'error',cache:'no-store',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(30000)});
  const bytes=await bounded(res,f.bytes,f.bytes);check(hash(bytes)===f.sha256,'PUBLIC_BYTES_MISMATCH');
 }
 for(const route of removedRoutes){check(/^(?:games|news)\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(route),'REMOVED_ROUTE');const r=await fetcher(new URL(route,origin).href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});check(r.status===404,'REMOVED_ROUTE_STILL_PUBLIC')}
 return {files:files.length};
}
export async function consumeApproval({approval,repo,workflowSha,token,now=Date.now(),fetcher=fetch}){
 check(now>=Date.parse(approval.created)-60000&&now<Date.parse(approval.expires),'APPROVAL_EXPIRED');
 check(repo==='MikhailenkoAV/antemika-online'&&uuid.test(approval.requestId)&&/^[a-f0-9]{40}$/.test(workflowSha)&&typeof token==='string'&&token,'CLAIM_CONFIG');
 // An atomic Git ref creation is the durable, non-retryable claim. Existing ref or network ambiguity fails closed.
 const r=await fetcher('https://api.github.com/repos/'+repo+'/git/refs',{method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},body:JSON.stringify({ref:'refs/tags/cms-release-'+approval.requestId,sha:workflowSha}),redirect:'error',signal:AbortSignal.timeout(30000)});
 check(r.status===201,'APPROVAL_ALREADY_USED_OR_CLAIM_FAILED');
 return true;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const mode=process.argv[2],target=process.argv[3];
 try{
  check(['prepare','verify'].includes(mode)&&typeof target==='string'&&target.length,'INVALID_MODE');
  const now=mode==='verify'?Number(process.env.CMS_CLAIM_TIME):Date.now();
  const bundle=await fetchPrivateBundle({approvalId:process.env.CMS_APPROVAL_ID,folder:process.env.CMS_HANDOFF_FOLDER_ID,token:process.env.CMS_ACCESS_TOKEN,approvalKey:process.env.CMS_DEPLOYMENT_HMAC_KEY,previewKey:process.env.CMS_PREVIEW_HMAC_KEY,now});
  const result=await extractApprovedPreview({...bundle,target,now});
  if(mode==='prepare'){
   await verifyRemoteInventory(result.baselineFiles);
   const claimTime=Date.now();await consumeApproval({approval:bundle.approval,repo:process.env.GITHUB_REPOSITORY,workflowSha:process.env.GITHUB_SHA,token:process.env.CMS_GITHUB_CLAIM_TOKEN,now:claimTime});
   check(process.env.GITHUB_OUTPUT,'MISSING_OUTPUT');const {appendFile}=await import('node:fs/promises');await appendFile(process.env.GITHUB_OUTPUT,'claim_time='+claimTime+'\nbuild_digest='+result.buildDigest+'\n');
   console.log({approved:true,files:result.files.length,claimed:true});
  }else{
   check(result.buildDigest===process.env.CMS_EXPECTED_BUILD_DIGEST,'WRONG_DEPLOYED_BUILD');
   for(let i=0;;i++){try{console.log(await verifyRemoteInventory(result.files,{removedRoutes:result.removedRoutes}));break}catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,15000));}}
   // A trusted controller may export the signed receipt to a private directory. Never upload as a public artifact.
   if(process.env.CMS_PRIVATE_RESULT_DIR){const receipt=makeReconciliationReceipt({approval:bundle.approval,model:result.model,manifest:result.manifest,files:result.files,runId:Number(process.env.GITHUB_RUN_ID),key:process.env.CMS_DEPLOYMENT_HMAC_KEY});await writePrivateResult({directory:process.env.CMS_PRIVATE_RESULT_DIR,name:'reconcile-'+bundle.approval.requestId+'.json',receipt});}
  }
 }catch(e){console.error(typeof e.message==='string'&&/^[A-Z_]{3,80}$/.test(e.message)?e.message:'APPROVED_RELEASE_FAILED');process.exitCode=1;}
}
