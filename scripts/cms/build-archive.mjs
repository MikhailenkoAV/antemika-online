// Local immutable package snapshot. Does not publish or upload files.
import {createHash,timingSafeEqual} from 'node:crypto';
import {mkdir,readFile,writeFile,readdir,lstat,rm} from 'node:fs/promises';
import {join,resolve,dirname,relative,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateDist} from './validate-dist.mjs';
import {digest} from './release-gate.mjs';
import {siteOrigin} from '../seo.mjs';
const sha=/^[a-f0-9]{64}$/,commit=/^[a-f0-9]{40}$/;
const check=(x,m)=>{if(!x)throw Error(m)};
const hash=b=>createHash('sha256').update(b).digest('hex');
const maxBytes=256*1024*1024,maxFiles=5000;
const sorted=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
const safePath=p=>typeof p==='string'&&p.length<=500&&!isAbsolute(p)&&p.split('/').every(s=>/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s)&&s!=='.'&&s!=='..');
const contains=(a,b)=>{const r=relative(resolve(a),resolve(b));return r===''||(!r.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&r!=='..'&&!isAbsolute(r));};
function separate(a,b){check(!contains(a,b)&&!contains(b,a),'Snapshot paths overlap')}
async function inventory(dir){
 check((await lstat(dir)).isDirectory(),'Invalid snapshot directory');
 const out=[];let total=0;
 async function walk(prefix=''){
  for(const entry of await readdir(join(dir,prefix),{withFileTypes:true})){
   const path=prefix?prefix+'/'+entry.name:entry.name;check(safePath(path),'Unsafe package path');
   const full=join(dir,path),meta=await lstat(full);
   if(meta.isDirectory()){await walk(path);continue;}
   check(meta.isFile()&&!meta.isSymbolicLink(),'Unsupported snapshot entry');
   check(out.length<maxFiles&&meta.size<=maxBytes-total,'Snapshot exceeds limit');
   const bytes=await readFile(full);check(bytes.length===meta.size,'File changed while reading');
   total+=bytes.length;check(total<=maxBytes,'Snapshot exceeds limit');out.push({path,bytes:bytes.length,sha256:hash(bytes)});
  }
 }
 await walk();return out.sort(sorted);
}
function identical(a,b){return digest(a)===digest(b)}
async function copyPinned(from,to,files){
 for(const f of files){check(safePath(f.path),'Unsafe package path');const full=join(from,f.path),meta=await lstat(full);check(meta.isFile()&&!meta.isSymbolicLink()&&meta.size===f.bytes,'Source changed');const b=await readFile(full);check(b.length===f.bytes&&hash(b)===f.sha256,'Source checksum changed');const dest=join(to,f.path);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,b,{flag:'wx'});}
}
function validateManifest(m){
 check(m&&m.schema===1&&m.kind==='site-build'&&m.origin===siteOrigin&&commit.test(m.codeSha)&&sha.test(m.approvalDigest)&&sha.test(m.modelHash)&&typeof m.created==='string'&&Number.isFinite(Date.parse(m.created)),'Invalid snapshot metadata');
 check(Array.isArray(m.files)&&m.files.length>0&&m.files.length<=maxFiles,'Invalid snapshot inventory');
 let total=0;const paths=new Set();for(const f of m.files){check(safePath(f.path)&&!paths.has(f.path)&&Number.isSafeInteger(f.bytes)&&f.bytes>=0&&sha.test(f.sha256),'Invalid snapshot file');paths.add(f.path);total+=f.bytes;check(total<=maxBytes,'Snapshot exceeds limit');}
 check(identical(m.files,[...m.files].sort(sorted)),'Unsorted inventory');
}
export async function archiveBuild({dist='dist',archive,model,codeSha,approvalDigest,now=new Date()}){
 separate(dist,archive);check(commit.test(codeSha)&&sha.test(approvalDigest),'Missing release provenance');
 await validateDist({model,dir:dist});const files=await inventory(dist);
 const manifest={schema:1,kind:'site-build',origin:siteOrigin,codeSha,approvalDigest,created:now.toISOString(),modelHash:digest(model),files};validateManifest(manifest);
 await mkdir(archive);try{
  const tree=join(archive,'dist');await mkdir(tree);await copyPinned(dist,tree,files);
  check(identical(await inventory(tree),files)&&identical(await inventory(dist),files),'Package changed during archiving');
  await validateDist({model,dir:tree});
  await writeFile(join(archive,'model.json'),JSON.stringify(model),{flag:'wx'});
  await writeFile(join(archive,'manifest.json'),JSON.stringify(manifest),{flag:'wx'});
  const trustedDigest=digest(manifest);await verifyArchive({archive,trustedDigest});return {trustedDigest,files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0)};
 }catch(e){await rm(archive,{recursive:true,force:true});throw e;}
}
async function smallJson(path,max){const m=await lstat(path);check(m.isFile()&&!m.isSymbolicLink()&&m.size<=max,'Invalid archive metadata file');return JSON.parse(await readFile(path,'utf8'));}
export async function verifyArchive({archive,trustedDigest}){
 check(typeof trustedDigest==='string'&&sha.test(trustedDigest),'Trusted snapshot digest required');
 check((await lstat(archive)).isDirectory(),'Invalid archive');
 check(identical((await readdir(archive)).sort(),['dist','manifest.json','model.json']),'Unexpected archive contents');
 const manifest=await smallJson(join(archive,'manifest.json'),4*1024*1024);
 check(timingSafeEqual(Buffer.from(trustedDigest,'hex'),Buffer.from(digest(manifest),'hex')),'Snapshot manifest digest mismatch');validateManifest(manifest);
 const model=await smallJson(join(archive,'model.json'),16*1024*1024);check(digest(model)===manifest.modelHash,'Snapshot model digest mismatch');
 check(identical(await inventory(join(archive,'dist')),manifest.files),'Snapshot inventory mismatch');await validateDist({model,dir:join(archive,'dist'),siteArchiveIdentity:{codeSha:manifest.codeSha,digest:trustedDigest}});
 return {manifest,model};
}
export async function restoreBuild({archive,target,trustedDigest}){
 separate(archive,target);const {manifest,model}=await verifyArchive({archive,trustedDigest});
 await mkdir(target);try{await copyPinned(join(archive,'dist'),target,manifest.files);check(identical(await inventory(target),manifest.files),'Restored inventory mismatch');await validateDist({model,dir:target});return {files:manifest.files.length,origin:manifest.origin,codeSha:manifest.codeSha,publication:false};}catch(e){await rm(target,{recursive:true,force:true});throw e;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,archive,other]=process.argv.slice(2);
 if(mode==='save'){const model=JSON.parse(await readFile('src/generated/cms.json','utf8'));console.log(await archiveBuild({dist:other||'dist',archive,model,codeSha:process.env.GITHUB_SHA,approvalDigest:process.env.CMS_TRUSTED_APPROVAL_DIGEST}));}
 else if(mode==='verify'){const x=await verifyArchive({archive,trustedDigest:process.env.CMS_TRUSTED_SNAPSHOT_DIGEST});console.log({files:x.manifest.files.length,verified:true,publication:false});}
 else if(mode==='restore')console.log(await restoreBuild({archive,target:other,trustedDigest:process.env.CMS_TRUSTED_SNAPSHOT_DIGEST}));
 else throw Error('Unknown archive command');
}
