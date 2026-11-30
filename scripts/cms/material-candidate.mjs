// Private new-game / news release candidate with explicitly selected binaries.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {spawnSync} from 'node:child_process';
import {inspectHandoffContext} from './handoff-rehearsal.mjs';
import {verifyArchive} from './build-archive.mjs';
import {discover} from './discover.mjs';
import {composeTextCandidate} from './text-candidate.mjs';
import {prepareRelease,approveDigest} from './release-gate.mjs';
import {checkRoles} from './material-roles.mjs';
import {exportApprovedBinary} from './export-binary.mjs';
import {siteOrigin} from '../seo.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const copy=x=>JSON.parse(JSON.stringify(x));
const hash=b=>createHash('sha256').update(b).digest('hex');
const isNested=(a,b)=>{const r=relative(resolve(a),resolve(b));return r===''||(!r.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&r!=='..'&&!isAbsolute(r));};
const extensions={'application/pdf':'pdf','application/zip':'zip','image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
function safeText(v,max){return typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v)}
export function composeMaterialCandidate({baseline,handoff,passportRows,owners,codeSha,origin=siteOrigin}){
 const m=handoff.manifest;
 check(handoff.publicationAuthorized===false&&m.rights===true,'Verified rehearsal only');
 check(['page','pnp','news'].includes(m.mode),'Unsupported release mode');
 checkRoles(m);
 const pnp=m.mode==='pnp';
 check(pnp?m.kind==='games':Array.isArray(m.licenses)&&m.licenses.length===0,'Unexpected licenses');
 const textual={...handoff,manifest:{...m,mode:pnp?'page':m.mode,files:[],licenses:[]}};
 const result=composeTextCandidate({baseline,handoff:textual,passportRows,owners,codeSha,origin});
 const candidate=result.candidate,scope=result.manifest.scope,key=m.kind==='games'?'games':'news',entry=candidate[key].at(-1);
 const editionId=entry.slug+'-'+m.version;
 if(pnp){
  check(/^[0-9]+(?:\.[0-9]+){1,3}$/.test(m.version)&&m.version.length<=40,'Invalid edition version');
  check([m.author,m.holder,m.publisher,m.licensor].every(x=>safeText(x,150))&&safeText(m.description,500)&&safeText(m.exclusions,500),'Incomplete edition');
  check(Array.isArray(m.licenses)&&m.licenses.some(l=>l.id==='ant001-a-v1.0')&&new Set(m.licenses.map(l=>l.id)).size===m.licenses.length,'Explicit open license required');
  const edition={id:editionId,version:m.version,author:m.author,copyrightHolder:m.holder,publisher:m.publisher,licensor:m.licensor};
  entry.licenses=m.licenses.map(l=>{
   check(['ant001-a-v1.0','ant001-c-v1.0'].includes(l.id),'Unsupported license');
   const d=candidate.legalDocuments.find(d=>d.id===l.id&&d.current===true&&d.revision===l.revision&&d.sha256===l.sha);
   check(d,'License not in trusted public baseline');
   return {editionId,formatId:'pnp',licenseId:l.id,effectiveDate:handoff.due.slice(0,10),exclusions:m.exclusions,notice:'Условия: '+d.title+' (редакция '+d.revision+').',edition,document:{id:d.id,title:d.title,revision:d.revision,url:d.url,sha256:d.sha256}};
  });
  entry.editionVersion=m.version;
  entry.formats=[{id:'pnp',editionId,editionVersion:m.version,label:'Print & Play',access:'free',availability:'available',description:m.description,order:1}];
 }
 const ordered=[...m.files].sort((a,b)=>Number(b.role==='archive')-Number(a.role==='archive'));
 const paths=new Set();
 entry.materials=ordered.map((f,i)=>{
  check(/^[a-f0-9]{64}$/.test(f.sha)&&extensions[f.mime]&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<=25*1024*1024&&safeText(f.name,180)&&!/[\\/:*?"<>|]/.test(f.name),'Invalid selected file');
  const path='cms-assets/'+f.sha+'.'+extensions[f.mime];
  check(!paths.has(path),'Duplicate content in edition');paths.add(path);
  const image=f.mime.startsWith('image/'),archive=f.role==='archive',bound=pnp&&!image;
  return {path,name:f.name,mimeType:f.mime,category:f.category,size:f.size,view:!archive,download:!image,description:f.name,order:i+1,...(bound?{formatId:'pnp',editionId,materialType:f.role,version:m.version}:{})};
 });
 const manifest=prepareRelease({baseline,candidate,scope,codeSha,origin,due:handoff.due,queueHash:handoff.queueHash});
 return {candidate,manifest,manifestDigest:approveDigest(manifest),publicationAuthorized:false};
}
// A complete PnP ZIP must be exactly the selected PDFs. No extraction to disk.
export function checkPnpArchive({archivePath,pdfHashes}){
 const python=spawnSync('python3',['-c',[
  'import hashlib, json, stat, sys, zipfile, re',
  'expected=json.loads(sys.argv[2])',
  'with zipfile.ZipFile(sys.argv[1]) as z:',
  ' entries=z.infolist()',
  ' assert 0<len(entries)<=100 and sum(x.file_size for x in entries)<=100*1024*1024',
  ' seen=[]; names=set()',
  ' for x in entries:',
  '  n=x.filename.replace(chr(92),"/")',
  '  assert n and not n.startswith("/") and not re.match(r"^[A-Za-z]:",n) and ".." not in n.split("/") and not stat.S_ISLNK(x.external_attr>>16) and n not in names and not x.flag_bits&1',
  '  names.add(n)',
  '  if x.is_dir(): continue',
  '  assert n.lower().endswith(".pdf")',
  '  seen.append(hashlib.sha256(z.read(x)).hexdigest())',
  ' assert sorted(seen)==sorted(expected)',
 ].join('\n'),archivePath,JSON.stringify(pdfHashes)],{stdio:'pipe',timeout:30000,env:{PATH:process.env.PATH??'/usr/bin:/bin'}});
 check(python.status===0,'ZIP content does not match approved PDFs');
}
export async function verifyLegalBytes(documents,fetcher=fetch){
 const checked=new Set();
 for(const d of documents){
  // Deliberately limited to the currently approved ANT-001 document and official Yandex endpoint.
  check(d.url==='https://disk.yandex.ru/i/EgSIO_W7vBJRvw'&&/^[a-f0-9]{64}$/.test(d.sha256),'Unsupported legal document host');
  const key=d.url+'|'+d.sha256;if(checked.has(key))continue;
  const api='https://cloud-api.yandex.net/v1/disk/public/resources/download?'+new URLSearchParams({public_key:d.url});
  const response=await fetcher(api,{signal:AbortSignal.timeout(30000),redirect:'error'});check(response.ok,'Legal document unavailable');
  const {href}=await response.json(),u=new URL(href);
  check(u.protocol==='https:'&&(/(^|\.)yandex\.net$/.test(u.hostname)||/(^|\.)yandex\.ru$/.test(u.hostname))&&!u.username&&!u.password,'Unexpected legal download host');
  const pdf=await fetcher(u.href,{signal:AbortSignal.timeout(30000),redirect:'error'});check(pdf.ok&&pdf.body,'Legal download unavailable');
  let size=0;const chunks=[];for await(const chunk of pdf.body){size+=chunk.length;check(size<=10*1024*1024,'Legal document exceeds limit');chunks.push(Buffer.from(chunk))}
  const bytes=Buffer.concat(chunks);check(bytes.subarray(0,5).toString()==='%PDF-'&&hash(bytes)===d.sha256,'Legal PDF hash mismatch');checked.add(key);
 }
}
export async function preparePrivateMaterialPackage({archive,trustedSnapshotDigest,target,codeSha,root,fetcher=fetch,legalFetcher=fetch,...handoffOptions}){
 check(!isNested(archive,target)&&!isNested(target,archive),'Candidate paths overlap');
 const base=await verifyArchive({archive,trustedDigest:trustedSnapshotDigest});
 const verified=await inspectHandoffContext({...handoffOptions,fetcher});
 const found=await discover({token:handoffOptions.token,root,fetcher});
 check(!found.errors.length,'CMS discovery validation failed');
 const prepared=composeMaterialCandidate({baseline:base.model,...verified,owners:found.owners,codeSha});
 const m=verified.handoff.manifest;
 if(m.mode==='pnp')await verifyLegalBytes(prepared.candidate.games.at(-1).licenses.map(l=>l.document),legalFetcher);
 await mkdir(target);
 try{
  const assets=join(target,'assets');await mkdir(assets);
  const selected=new Map(m.files.map(f=>['cms-assets/'+f.sha+'.'+extensions[f.mime],f]));
  for(const path of prepared.manifest.assets){
   const f=selected.get(path);let b;
   if(f){
    const discovered=found.materials.filter(x=>x.id===f.id&&x.ownerId===m.ownerId&&x.category===f.category&&x.revision===f.md5&&x.mimeType===f.mime&&Number(x.size)===f.size);
    check(discovered.length===1,'Selected file not found in draft');
    const exported=await exportApprovedBinary({file:discovered[0],token:handoffOptions.token,fetcher});
    b=exported.bytes;check('cms-assets/'+exported.filename===path&&hash(b)===f.sha,'Selected file hash changed');
    if(f.mime==='application/pdf')check(b.subarray(0,5).toString()==='%PDF-','Invalid PDF header');
   }else b=await readFile(join(archive,'dist',path));
   check(hash(b)===path.slice(11).split('.')[0],'Asset hash mismatch');
   await writeFile(join(assets,path.slice(11)),b,{flag:'wx'});
  }
  if(m.mode==='pnp'){const zip=m.files.find(f=>f.role==='archive');if(zip)checkPnpArchive({archivePath:join(assets,zip.sha+'.zip'),pdfHashes:m.files.filter(f=>f.mime==='application/pdf').map(f=>f.sha)});}
  const final=await inspectHandoffContext({...handoffOptions,fetcher});check(JSON.stringify(verified)===JSON.stringify(final),'Draft changed during candidate preparation');
  await writeFile(join(target,'cms.json'),JSON.stringify(prepared.candidate),{flag:'wx'});
  await writeFile(join(target,'manifest.json'),JSON.stringify(prepared.manifest),{flag:'wx'});
  return {candidateDigest:prepared.manifestDigest,assets:prepared.manifest.assets.length,routes:1,publication:false};
 }catch(e){await rm(target,{recursive:true,force:true});throw e;}
}
