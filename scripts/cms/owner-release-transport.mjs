// Approved static package transport. No build from mutable CMS drafts.
// This module is independent of the public app and does not sign a release grant.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {readFile,mkdir,mkdtemp,writeFile,rm,cp} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {downloadPinnedArchive} from './archive-reader.mjs';
const origin='https://antemika-games.ru/';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hex=/^[a-f0-9]{64}$/,sha=/^[a-f0-9]{40}$/;
const check=(x,c)=>{if(!x)throw Error(c)};
const exact=(x,keys)=>check(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===keys.slice().sort().join('|'),'GRANT_SCHEMA');
const hash=b=>createHash('sha256').update(b).digest('hex');
const maxZip=25*1048576;
const prefix='ANTEMIKA-OWNER-PAGES-RELEASE-v1\n';
export function verifyGrant(raw,{key,approvalId,now=Date.now()}){
 check(typeof raw==='string'&&Buffer.byteLength(raw)<=16384&&hex.test(key)&&uuid.test(approvalId),'GRANT_CONFIG');
 const e=JSON.parse(raw);exact(e,['payload','mac']);check(typeof e.payload==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(e.payload)&&hex.test(e.mac),'GRANT_ENVELOPE');
 const bytes=Buffer.from(e.payload,'base64');check(bytes.toString('base64')===e.payload,'GRANT_ENCODING');
 check(timingSafeEqual(createHmac('sha256',key).update(prefix+e.payload).digest(),Buffer.from(e.mac,'hex')),'GRANT_SIGNATURE');
 const d=JSON.parse(bytes.toString('utf8'));exact(d,['schema','kind','action','requestId','approvalId','created','expires','origin','codeSha','current','target','reviewBuildDigest','candidateManifestDigest','publicationAuthorized']);
 check(d.schema===1&&d.kind==='owner-pages-release'&&['publish','rollback'].includes(d.action)&&uuid.test(d.requestId)&&d.requestId!==approvalId&&d.approvalId===approvalId&&d.origin===origin&&sha.test(d.codeSha)&&d.publicationAuthorized===true&&hex.test(d.reviewBuildDigest)&&hex.test(d.candidateManifestDigest),'GRANT_FIELDS');
 const start=Date.parse(d.created),end=Date.parse(d.expires);check(Number.isFinite(start)&&Number.isFinite(end)&&new Date(start).toISOString()===d.created&&new Date(end).toISOString()===d.expires&&Number.isFinite(now)&&end>start&&end-start<=900000&&now>=start-60000&&now<end,'GRANT_EXPIRED');
 for(const a of [d.current,d.target]){
  exact(a,['snapshotDigest','name','sha256','bytes']);
  check(hex.test(a.snapshotDigest)&&hex.test(a.sha256)&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=maxZip&&a.name==='snapshot-'+a.snapshotDigest+'.zip','GRANT_ARCHIVE');
 }
 check(d.current.snapshotDigest!==d.target.snapshotDigest&&d.current.sha256!==d.target.sha256,'GRANT_NO_CHANGE');
 return d;
}
async function locateReleaseFile({folder,token,name,mime,limit,fetcher=fetch}){
 check(/^[A-Za-z0-9_-]{1,160}$/.test(folder)&&typeof token==='string'&&token&&/^[A-Za-z0-9_.-]{1,180}$/.test(name),'RELEASE_CONFIG');
 const api='https://www.googleapis.com/drive/v3/files';
 const get=async u=>{const r=await fetcher(u,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(60000)});check(r.ok,'RELEASE_DRIVE');return r;};
 const q=new URLSearchParams({q:"'"+folder+"' in parents and name = '"+name+"' and trashed = false",fields:'nextPageToken,files(id,name,mimeType,size,parents,trashed)',pageSize:'10'});
 const l=await (await get(api+'?'+q)).json();check(!l.nextPageToken&&l.files?.length===1,'RELEASE_FILE_NOT_UNIQUE');
 const f=l.files[0],n=Number(f.size);check(/^[A-Za-z0-9_-]+$/.test(f.id)&&f.name===name&&f.mimeType===mime&&f.trashed===false&&f.parents?.length===1&&f.parents[0]===folder&&Number.isSafeInteger(n)&&n>0&&n<=limit,'RELEASE_FILE_META');
 return {url:api+'/'+f.id+'?alt=media',get,n};
}
export async function fetchReleaseFile(options){
 const {url,get,n}=await locateReleaseFile(options);
 const r=await get(url);let size=0;const chunks=[];for await(const b of r.body){size+=b.length;check(size<=n,'RELEASE_SIZE');chunks.push(Buffer.from(b));}
 check(size===n,'RELEASE_SIZE');return Buffer.concat(chunks);
}
export async function verifyPublicFiles(files,{fetcher=fetch,nonce='verify',removedRoutes=[]}={}){
 check(Array.isArray(files)&&files.length>0&&files.length<=5000,'PUBLIC_INVENTORY');
 const paths=new Set();let total=0;
 for(const f of files){
  check(typeof f.path==='string'&&f.path.length<=500&&f.path.split('/').every(p=>/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(p))&&!paths.has(f.path)&&Number.isSafeInteger(f.bytes)&&f.bytes>=0&&hex.test(f.sha256),'PUBLIC_FILE');
  paths.add(f.path);total+=f.bytes;check(total<=256*1048576,'PUBLIC_INVENTORY');
  const path=f.path==='index.html'?'':f.path.replace(/\/index\.html$/,'/'),url=new URL(path,origin);url.searchParams.set('cms_check',nonce);
  const r=await fetcher(url.href,{redirect:'error',cache:'no-store',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(30000)});
  check(r.status===200||(f.path==='404.html'&&r.status===404),'PUBLIC_HTTP');
  let n=0;const digest=createHash('sha256');for await(const b of r.body){n+=b.length;check(n<=f.bytes,'PUBLIC_SIZE');digest.update(b);}
  check(n===f.bytes&&digest.digest('hex')===f.sha256,'PUBLIC_HASH');
 }
 for(const route of removedRoutes){
  check(/^(games|news|qr)\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(route),'PUBLIC_REMOVED_ROUTE');
  const url=new URL(route,origin);url.searchParams.set('cms_check',nonce);
  const r=await fetcher(url.href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});check(r.status===404,'PUBLIC_ROUTE_REMAINS');
 }
 return files.length;
}
export async function unpackReleaseArchive(bytes,pin,work,kind){
 check(['current','target'].includes(kind)&&bytes.length===pin.bytes&&bytes.length<=maxZip&&hash(bytes)===pin.sha256,'RELEASE_ZIP_HASH');
 const path=join(work,kind+'.zip'),out=join(work,kind);await writeFile(path,bytes,{flag:'wx',mode:0o600});return extractVerifiedZip(path,out);
}
async function extractVerifiedZip(path,out){
 await mkdir(out);
 const py=spawnSync('python3',['-c',[
  'import pathlib,re,stat,sys,zipfile',
  'root=pathlib.Path(sys.argv[2]); seen=set(); total=0',
  'with zipfile.ZipFile(sys.argv[1]) as z:',
  ' es=z.infolist(); assert 2<len(es)<=5002',
  ' for e in es:',
  '  n=e.filename; parts=n.split("/"); assert len(n)<=550 and all(re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*",p) for p in parts)',
  '  assert n not in seen and not e.is_dir() and not e.flag_bits&1 and not stat.S_ISLNK(e.external_attr>>16)',
  '  assert n in ("manifest.json","model.json") or n.startswith("dist/")',
  '  seen.add(n); total+=e.file_size; assert total<=285212672',
  '  dest=root.joinpath(*parts); dest.parent.mkdir(parents=True,exist_ok=True)',
  '  with z.open(e) as src,dest.open("xb") as dst:',
  '   left=e.file_size',
  '   while True:',
  '    b=src.read(65536)',
  '    if not b: break',
  '    left-=len(b); assert left>=0; dst.write(b)',
  '   assert left==0',
  ' assert {"manifest.json","model.json"}<=seen'
 ].join('\n'),path,out],{stdio:'pipe',timeout:60000,env:{PATH:process.env.PATH??'/usr/bin:/bin'}});check(py.status===0,'RELEASE_ZIP');return out;
}
// The sole deployable directory is a verified static dist, not the review or private model metadata.
export function allowedReleaseCode(grant,sourceSha){return ['publish','rollback'].includes(grant.action)&&grant.codeSha===sourceSha&&sourceSha!=='1bf2285fc51b98e4b75560142d10f738254d3f7a';}
export async function prepareReleaseTransport(c){
 const raw=(await fetchReleaseFile({...c,name:'grant-'+c.approvalId+'.json',mime:'application/json',limit:16384})).toString('utf8');
 const grant=verifyGrant(raw,{key:c.key,approvalId:c.approvalId});
 check(allowedReleaseCode(grant,c.sourceSha),'RELEASE_CODE_SHA');
 const {verifyArchive}=await import(pathToFileURL(join(c.source,'scripts/cms/build-archive.mjs')).href);
 const {digest}=await import(pathToFileURL(join(c.source,'scripts/cms/release-gate.mjs')).href);
 const {piAssertRollbackSafe,piValidateTransition}=await import(pathToFileURL(join(c.source,'scripts/cms/physical-model.mjs')).href);
 const {qrValidateModelTransition}=await import(pathToFileURL(join(c.source,'scripts/cms/qr-model.mjs')).href);
 const {la150RollbackRights_}=await import('./rollback-rights.mjs');
 const {routeRecords}=await import(pathToFileURL(join(c.source,'scripts/seo.mjs')).href);
 const work=await mkdtemp(c.work+'-');
 try{
  async function receive(kind) {
    const pin=grant[kind], path=join(work,kind+'.zip');
    const {url,n}=await locateReleaseFile({...c,name:pin.name,mime:'application/zip',limit:pin.bytes});
    check(n===pin.bytes,'RELEASE_SIZE');
    await downloadPinnedArchive({url,token:c.token,pin,path,fetcher:c.fetcher});
    return extractVerifiedZip(path,join(work,kind));
  }
  const cur=await receive('current'),target=await receive('target');
  const a=await verifyArchive({archive:cur,trustedDigest:grant.current.snapshotDigest}),b=await verifyArchive({archive:target,trustedDigest:grant.target.snapshotDigest});
  check(b.manifest.codeSha===grant.codeSha&&b.manifest.approvalDigest===grant.candidateManifestDigest,'RELEASE_ARCHIVE_BINDING');
  if(grant.action==='rollback'){piAssertRollbackSafe(a.model,b.model);la150RollbackRights_(a.model,b.model);} else{qrValidateModelTransition(a.model,b.model);piValidateTransition(a.model,b.model);}
  await verifyPublicFiles(a.manifest.files,{nonce:c.approvalId,fetcher:c.publicFetcher??fetch});
  check((await fetchReleaseFile({...c,name:'grant-'+c.approvalId+'.json',mime:'application/json',limit:16384})).toString('utf8')===raw,'GRANT_CHANGED');
  verifyGrant(raw,{key:c.key,approvalId:c.approvalId}); // recheck expiry after HTTPS verification
  const routes=m=>routeRecords(m.games,m.news,undefined,m.pages??[],m.physicalEditions??[]).map(r=>r.route);
  const nextRoutes=new Set(routes(b.model));
  const removedRoutes=routes(a.model).filter(r=>!nextRoutes.has(r));
  await mkdir(c.output,{mode:0o700});
  await cp(join(target,'dist'),join(c.output,'site'),{recursive:true,errorOnExist:true,force:false});
  const inventory={schema:1,approvalId:grant.approvalId,requestId:grant.requestId,action:grant.action,origin,previousSnapshotDigest:grant.current.snapshotDigest,targetSnapshotDigest:grant.target.snapshotDigest,reviewBuildDigest:grant.reviewBuildDigest,expires:grant.expires,inventoryDigest:digest(b.manifest.files),files:b.manifest.files,removedRoutes};
  await writeFile(join(c.output,'inventory.json'),JSON.stringify(inventory),{flag:'wx'});
  return inventory;
 }catch(e){await rm(c.output,{recursive:true,force:true});throw e;}
 finally{await rm(work,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const e=process.env;
  const inventory=await prepareReleaseTransport({approvalId:e.CMS_APPROVAL_ID,key:e.CMS_DEPLOYMENT_HMAC_KEY,folder:e.CMS_RELEASE_FOLDER_ID,token:e.CMS_ACCESS_TOKEN,source:e.SOURCE_DIR,sourceSha:e.SOURCE_SHA,work:join(e.RUNNER_TEMP,'owner-release'),output:join(e.RUNNER_TEMP,'owner-release-output')});
  const {digest}=await import(pathToFileURL(join(e.SOURCE_DIR,'scripts/cms/release-gate.mjs')).href);
  const {appendFile}=await import('node:fs/promises');await appendFile(e.GITHUB_OUTPUT,'request_id='+inventory.requestId+'\nexpires='+inventory.expires+'\ninventory_digest='+inventory.inventoryDigest+'\nreceipt_digest='+digest(inventory)+'\n');
  console.log('RELEASE_TRANSPORT_PREPARED files='+inventory.files.length);
 }catch(e){console.error(/^[A-Z_]{3,80}$/.test(e.message)?e.message:'RELEASE_PREPARE_FAILED');process.exitCode=1;}
}
