import {piAssets} from './physical-model.mjs';
import {physicalDigest} from '../physical-pages.mjs';
import {verificationFiles,verifyDomainFile} from './domain-verification.mjs';
// Check the built CMS package, not merely the staging model. No network or writes.
import {readFile,readdir,lstat} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {routeRecords,sitemap} from '../seo.mjs';
export async function validateDist({model,dir='dist',siteArchiveIdentity=null}){
 if(model?.schemaVersion!==1||!Array.isArray(model.games)||!Array.isArray(model.news))throw Error('Invalid staged model');
 // This exact owner-signed live archive predates the separate noindex batch page.
 // New builds and all other archives must include the complete current route set.
 const pre001=siteArchiveIdentity?.codeSha==='d066c18c8af2370c04870346c91dcf96cff156cd'&&siteArchiveIdentity?.digest==='3fed4537a410db16e0161ae6d3420704dcc29000fd35cc2f7e17be97051c02ab';
 const routes=routeRecords(model.games,model.news,undefined,model.pages??[],model.physicalEditions??[]).filter(r=>!pre001||!r.plannedPhysical),expectedRoutes=new Set([...routes.map(r=>r.route+'index.html'),'404.html']);
 const expectedAssets=new Set(piAssets(model));
 for(const entry of [...model.games,...model.news,...(model.pages??[])])for(const asset of entry.materials??[]){
  if(!/^cms-assets\/[a-f0-9]{64}\.(pdf|png|jpg|webp|txt|zip|rar|mp3|ogg|wav|mp4|webm)$/.test(asset.path)||typeof asset.view!=='boolean'||typeof asset.download!=='boolean'||(!asset.view&&!asset.download))throw Error('Invalid public asset');
  if(/\.(zip|rar)$/.test(asset.path)&&(asset.view||!asset.download))throw Error('Invalid archive access');
  expectedAssets.add(asset.path);
 }
 const actualRoutes=new Set(),actualAssets=new Set();const actualVerification=new Set();
 async function walk(path){
  for(const entry of await readdir(path,{withFileTypes:true})){
   const full=join(path,entry.name),rel=relative(dir,full).split('\\').join('/');
   if(entry.isSymbolicLink()||!entry.isDirectory()&&!entry.isFile())throw Error('Unexpected package entry');
   if(/(^|\/)(?:\.git|src|scripts|\.env[^/]*|node_modules)(\/|$)/.test(rel))throw Error('Private directory or file in package');
   if(entry.isDirectory()){await walk(full);continue;}
   if(Object.hasOwn(verificationFiles,rel)){await verifyDomainFile(dir,rel);actualVerification.add(rel);continue;}
   if(rel.endsWith('.html'))actualRoutes.add(rel);
   if(rel.startsWith('cms-assets/')){
    if(!expectedAssets.has(rel))throw Error('Unapproved asset in package');
    const digest=createHash('sha256').update(await readFile(full)).digest('hex');
    if(digest!==entry.name.split('.')[0])throw Error('Public asset checksum mismatch');
    actualAssets.add(rel);
   }
  }
 }
 if(!(await lstat(dir)).isDirectory())throw Error('Invalid distribution directory');
 await walk(dir);
 if(actualVerification.size!==0&&actualVerification.size!==Object.keys(verificationFiles).length)throw Error('Incomplete domain verification');
 if(actualRoutes.size!==expectedRoutes.size||[...expectedRoutes].some(r=>!actualRoutes.has(r)))throw Error('Unexpected or missing page route');
 if(actualAssets.size!==expectedAssets.size||[...expectedAssets].some(r=>!actualAssets.has(r)))throw Error('Missing public asset');
 for(const r of routes.filter(x=>x.noindex)){const html=await readFile(join(dir,r.route,'index.html'),'utf8');if(!html.includes('<meta name="robots" content="noindex, nofollow">')||/<script\b/i.test(html))throw Error('QR route policy mismatch');}
 for(const r of routes.filter(x=>x.physical)){const html=await readFile(join(dir,r.route,'index.html'),'utf8');if(!html.includes('<meta name="antemika-physical-digest" content="'+physicalDigest(r.physical)+'">')||/<script\b/i.test(html))throw Error('Physical snapshot page mismatch');}
 if(await readFile(join(dir,'sitemap.xml'),'utf8')!==sitemap(routes))throw Error('Invalid sitemap');
 return {routes:actualRoutes.size,assets:actualAssets.size};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const model=JSON.parse(await readFile('src/generated/cms.json','utf8'));console.log(await validateDist({model}));
}
