// Read-only acceptance rehearsal. Never writes to Google or publishes artifacts.
import {discover} from './discover.mjs';
import {preparePackage} from './prepare-package.mjs';
import {buildPublicModel} from './public-model.mjs';
import {validateDist} from './validate-dist.mjs';
import {readFile,readdir,rm,mkdir,cp,access} from 'node:fs/promises';
import {join} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const check=(condition,code)=>{if(!condition)throw Error(code)};
const rows=(data)=>data.values??[];
const copy=(r)=>[...r];
export function overlayRows(values,kind,scope){
 const header=values[0];
 check(Array.isArray(header),'EMPTY_SHEET');
 return [header,...values.slice(1).map(original=>{
  const r=copy(original);
  if(!r[0])return r;
  if(kind==='passport'){
   if(r[0]==='publish')r[2]=true;
   else if(['homepage','publish_cover','publish_materials','publish_specs','publish_formats','publish_features','publish_print_instructions'].includes(r[0]))r[2]=true;
   else if(['publish_gallery','online_enabled'].includes(r[0]))r[2]=false;
  }else if(kind==='otherPassport'){
   if(r[0]==='publish')r[2]=false;
  }else if(kind==='registry'){
   const file=scope.files.get(r[0]);
   r[11]='';r[12]=false;r[13]=false;r[14]=false;
   if(file){
    check(r[2]===scope.ownerId&&r[10]===file.revision&&r[16]!=='missing','STALE_REGISTRY');
    r[11]=r[10];r[12]=true;r[13]=file.mimeType!=='application/zip';r[14]=file.mimeType!=='image/webp';r[16]='approved';
   }
  }else if(kind==='formats'){
   r[5]=r[0]==='pnp'&&r[7]===scope.edition;
   if(r[5])r[2]='available';
  }else if(kind==='editions')r[6]=r[0]===scope.edition;
  else if(kind==='licenses')r[6]=r[0]===scope.edition&&r[1]==='pnp'&&scope.licenseIds.has(r[2]);
  else if(kind==='documents')r[6]=scope.licenseIds.has(r[0]);
  else if(kind==='features')r[4]=true;
  else if(kind==='metadata'){const file=scope.files.get(r[0]);r[5]=!!file&&r[1]===file.revision;}
  else if(kind==='print')r[6]=r[1]===scope.edition&&r[2]==='pnp';
  return r;
 })];
}
function sheetAddress(url){const u=new URL(url);if(u.hostname!=='sheets.googleapis.com')return null;const m=u.pathname.match(/^\/v4\/spreadsheets\/([^/]+)\/values\/(.+)$/);return m?{id:m[1],range:decodeURIComponent(m[2])}:null;}
const tableName=range=>range.split('!')[0].replace(/^'|'$/g,'');
const mapKinds={'Распространение':'formats','Издания':'editions','Лицензирование':'licenses','Особенности':'features','Печать и сборка':'print'};
const getSheetURL=(id,range)=>'https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+encodeURIComponent(range)+'?valueRenderOption=UNFORMATTED_VALUE';
async function assertAbsent(path){try{await access(path);}catch(e){if(e.code==='ENOENT')return;throw e;}throw Error('OUTPUT_ALREADY_EXISTS');}
const safeEnv=()=>Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('CMS_')&&!k.includes('GOOGLE')&&!k.includes('TOKEN')));
// Read-only quota recovery; never retries a write. Injectable delay for regression tests.
export async function readWithRetry(fetcher,url,options={},delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const waits=[2000,5000,15000,30000,60000];
 for(let i=0;;i++){
  const result=await fetcher(url,options);
  if(![429,500,502,503,504].includes(result.status)||i===waits.length)return result;
  const seconds=Number(result.headers?.get('Retry-After')??0);
  await result.body?.cancel();
  await delay(Math.max(waits[i],Number.isFinite(seconds)?Math.min(seconds*1000,60000):0));
 }
}

// Real unpublished passports: enable only in memory, never export their files.
async function rehearseCatalog({token,root,registry,fetcher,found}){
 const owners=new Map(found.owners.map(o=>[o.passportId,o]));
 const cache=new Map();
 const snapshot=async(url,options)=>{if(!cache.has(url)){const response=await fetcher(url,options);if(!response.ok)return response;cache.set(url,await response.json());}return new Response(JSON.stringify(cache.get(url)),{headers:{'Content-Type':'application/json'}});};
 const baseline=await buildPublicModel({token,root,registry,fetcher:snapshot});
 check(baseline.model.games.length===0&&baseline.model.news.length===0&&baseline.selected.length===0,'LIVE_BASELINE');
 const overlay=async(url,options)=>{
  const response=await snapshot(url,options),address=sheetAddress(url);
  if(!response.ok||!address||tableName(address.range)!=='Паспорт'||!owners.has(address.id))return response;
  const data=await response.json(),owner=owners.get(address.id);
  const values=rows(data).map(row=>{
   const r=[...row];
   if(r[0]==='publish'||r[0]==='homepage')r[2]=true;
   else if(r[0]?.startsWith('publish_')||r[0]==='online_enabled')r[2]=false;
   // This is a synthetic date only in a read-only test, not a release date.
   else if(owner.type==='news'&&r[0]==='date'&&!r[2])r[2]='2026-01-01';
   return r;
  });
  return new Response(JSON.stringify({...data,values}),{headers:{'Content-Type':'application/json'}});
 };
 const draft=await buildPublicModel({token,root,registry,fetcher:overlay});
 const expectedGames=found.owners.filter(o=>o.type==='game').length,expectedNews=found.owners.filter(o=>o.type==='news').length;
 check(draft.model.games.length===expectedGames&&draft.model.news.length===expectedNews&&draft.selected.length===0,'CATALOG_REHEARSAL');
 check([...draft.model.games,...draft.model.news].every(e=>e.homepage===true),'CATALOG_HOMEPAGE');
 const withdrawn=await buildPublicModel({token,root,registry,fetcher:snapshot});
 check(withdrawn.model.games.length===0&&withdrawn.model.news.length===0&&withdrawn.selected.length===0,'CATALOG_WITHDRAWAL');
 return {catalogGames:expectedGames,catalogNews:expectedNews,catalogWithdrawn:true};
}

export async function rehearse({token,root,registry,slug='perepletenie',fetcher=fetch,browser=true}){
 let phase='discover',pack,server,chromiumBrowser,generated=false;
 const readOnly=async(url,options={})=>{
  const u=new URL(url);
  check(u.protocol==='https:'&&['sheets.googleapis.com','www.googleapis.com'].includes(u.hostname)&&(!options.method||options.method==='GET'),'NON_READ_REQUEST');
  return readWithRetry(fetcher,url,options);
 };
 async function tab(id,range){
  const res=await readOnly(getSheetURL(id,range),{headers:{Authorization:'Bearer '+token}});
  check(res.ok,'SHEET_READ');return rows(await res.json());
 }
 try{
  const found=await discover({token,root,fetcher:readOnly});check(!found.errors.length,'DISCOVERY');
  const matches=[];
  for(const owner of found.owners){
   const data=await tab(owner.passportId,"'Паспорт'!A1:C100");
   const p=Object.fromEntries(data.slice(1).filter(r=>r[0]).map(r=>[r[0],r[2]]));
   check(p.publish===false,'LIVE_PUBLICATION_FLAG');
   if(owner.type==='game'&&p.slug===slug)matches.push(owner);
  }
  check(matches.length===1,'TARGET_GAME');
  phase='catalog';const catalog=await rehearseCatalog({token,root,registry,fetcher:readOnly,found});
  const owner=matches[0];
  phase='scope';
  const formats=await tab(owner.passportId,"'Распространение'!A1:H100");
  const pnp=formats.slice(1).filter(r=>r[0]==='pnp'&&r[1]==='free');
  check(pnp.length===1&&typeof pnp[0][7]==='string'&&pnp[0][7].length,'PNP_EDITION');
  const edition=pnp[0][7];
  const bindings=await tab(registry,"'Привязки материалов'!A1:F1000");
  const bound=bindings.slice(1).filter(r=>r[1]===owner.id&&r[3]==='pnp'&&r[5]===edition);
  check(bound.length===5&&new Set(bound.map(r=>r[0])).size===5,'PNP_BINDINGS');
  const discovered=new Map(found.materials.map(f=>[f.id,f]));
  const files=new Map();
  for(const b of bound){
   const f=discovered.get(b[0]);check(f&&f.ownerId===owner.id&&f.category==='Материалы для публикации'&&f.revision===b[2]&&['application/pdf','application/zip'].includes(f.mimeType),'PNP_REVISION');
   files.set(f.id,f);
  }
  check([...files.values()].filter(f=>f.mimeType==='application/pdf').length===4&&[...files.values()].filter(f=>f.mimeType==='application/zip').length===1,'PNP_FILE_TYPES');
  const cover=found.materials.filter(f=>f.ownerId===owner.id&&f.category==='Обложка и логотип'&&f.mimeType==='image/webp'&&f.name.endsWith('-final.webp'));
  check(cover.length===1,'FINAL_COVER');files.set(cover[0].id,cover[0]);
  const licenses=await tab(owner.passportId,"'Лицензирование'!A1:G100");
  const licenseIds=new Set(licenses.slice(1).filter(r=>r[0]===edition&&r[1]==='pnp').map(r=>r[2]));
  check([...licenseIds].some(s=>s.startsWith('ant001-a-v'))&&[...licenseIds].some(s=>s.startsWith('ant001-c-v')),'LICENSE_SCOPE');
  const scope={edition,files,licenseIds,ownerId:owner.id};
  const overlay=async(url,options)=>{
   const response=await readOnly(url,options);const address=sheetAddress(url);
   if(!address||!response.ok)return response;
   const name=tableName(address.range);
   let kind;
   if(name==='Паспорт')kind=address.id===owner.passportId?'passport':'otherPassport';
   else if(address.id===owner.passportId)kind=mapKinds[name];
   else if(address.id===registry)kind={'Материалы':'registry','Правовые документы':'documents','Описания материалов':'metadata'}[name];
   if(!kind)return response;
   const data=await response.json();return new Response(JSON.stringify({...data,values:overlayRows(rows(data),kind,scope)}),{headers:{'Content-Type':'application/json'}});
  };
  phase='package';
  pack=await preparePackage({token,root,registry,fetcher:overlay});
  const raw=await readFile(join(pack.dir,'cms.json'),'utf8'),model=JSON.parse(raw);
  check(model.games.length===1&&model.news.length===0&&model.games[0].slug===slug,'MODEL_OWNER');
  const g=model.games[0];
  check(g.formats?.length===1&&g.formats[0].id==='pnp'&&g.formats[0].availability==='available'&&g.formats[0].editionId===edition,'MODEL_FORMAT');
  check(g.features?.length===4&&g.printBlocks?.length===20&&g.licenses?.length===licenseIds.size,'MODEL_CONTENT');
  const assets=await readdir(join(pack.dir,'assets'));
  check(pack.files===6&&assets.length===6&&g.materials?.length===6,'MODEL_FILES');
  check(g.materials.every(m=>typeof m.description==='string'&&m.description.trim()&&typeof m.order==='number'),'EDITORIAL_METADATA');
  const pnpMaterials=g.materials.filter(m=>m.formatId==='pnp').sort((a,b)=>a.order-b.order);
  check(pnpMaterials.length===5&&pnpMaterials[0].materialType==='archive'&&pnpMaterials.every(m=>m.version==='1.0'),'EDITORIAL_ORDER');
  check([...files.keys(),owner.id,owner.passportId,registry,root].every(id=>!raw.includes(id)),'PRIVATE_ID');
  const expected=new Set(g.materials.map(a=>a.path.slice('cms-assets/'.length)));
  check(assets.every(a=>/^[a-f0-9]{64}\.(pdf|zip|webp)$/.test(a)&&expected.has(a)),'ASSET_BOUNDARY');
  check(g.materials.filter(a=>a.mimeType==='application/zip').every(a=>a.download===true&&a.view===false),'ZIP_PERMISSION');
  phase='archive';
  const python=spawnSync('python3',['-c',[
    'import hashlib, pathlib, sys, zipfile, stat',
    'p=pathlib.Path(sys.argv[1])',
    'expected={f.stem for f in p.glob("*.pdf")}',
    'zips=list(p.glob("*.zip"))',
    'assert len(expected)==4 and len(zips)==1',
    'with zipfile.ZipFile(zips[0]) as z:',
    ' entries=z.infolist()',
    ' assert 0<len(entries)<=100 and sum(x.file_size for x in entries)<=100*1024*1024',
    ' seen=[]',
    ' for x in entries:',
    '  name=x.filename.replace(chr(92),"/")',
    '  assert not name.startswith("/") and ".." not in name.split("/") and not stat.S_ISLNK(x.external_attr>>16)',
    '  if x.is_dir(): continue',
    '  data=z.read(x)',
    '  if name.lower().endswith(".pdf"): seen.append(hashlib.sha256(data).hexdigest())',
    ' assert len(seen)==4 and set(seen)==expected',
  ].join('\n'),join(pack.dir,'assets')],{env:safeEnv(),stdio:'pipe',timeout:30000});
  check(python.status===0,'ARCHIVE_CONTENT_MISMATCH');
  let viewports=0;
  if(browser){
   phase='build';
   await assertAbsent('src/generated');await assertAbsent('public/cms-assets');await assertAbsent('dist');
   generated=true;
   await mkdir('src/generated',{recursive:true});await cp(join(pack.dir,'cms.json'),'src/generated/cms.json');
   await cp(join(pack.dir,'assets'),'public/cms-assets',{recursive:true});
   const build=spawnSync('npm',['run','build'],{env:safeEnv(),stdio:'pipe',timeout:120000});
   check(build.status===0,'DRAFT_BUILD');
   await access('dist/games/'+slug+'/index.html');
   const boundary=await validateDist({model});check(boundary.assets===6&&boundary.routes===8,'DIST_BOUNDARY');
   phase='browser';
   const {chromium}=await import('playwright');
   server=spawn('npx',['vite','preview','--host','127.0.0.1','--port','4173','--strictPort'],{env:safeEnv(),stdio:'ignore'});
   const url='http://127.0.0.1:4173/antemika-online/games/'+slug+'/';
   let ready=false;
   for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
   check(ready,'PREVIEW_SERVER');chromiumBrowser=await chromium.launch();
   for(const width of [320,375,768,1024,1280,1920]){
    const page=await chromiumBrowser.newPage({viewport:{width,height:900}});
    try{
     await page.goto(url);await page.locator('main h1').waitFor();
     check(await page.locator('link[rel=canonical]').count()===1,'CANONICAL');
     check(await page.locator('meta[name=description]').count()===1,'DESCRIPTION');
     check(await page.locator('.game-cover').evaluate(async img=>{await img.decode();return img.naturalWidth>0}),'COVER_DECODE');
     if(width<=600)check(await page.locator('.game-tabs').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'TAB_OVERFLOW');
     for(const tab of ['Печать и сборка','Игровые материалы','Лицензирование']){
      await page.getByRole('tab',{name:tab,exact:true}).click();
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'HORIZONTAL_OVERFLOW');
      if(tab==='Печать и сборка')await page.getByRole('table').first().waitFor();
      if(tab==='Игровые материалы'){
       const view=page.getByRole('button',{name:'Просмотр',exact:true}).first();
       await view.click();await page.locator('dialog canvas:not([hidden])').waitFor({timeout:30000});await page.keyboard.press('Escape');
       check(await page.locator('.material-item a[download]').count()>=5,'DOWNLOAD_LINKS');
       check(await page.locator('.material-item').first().getAttribute('class').then(c=>c?.includes('material-archive')),'ARCHIVE_FIRST');
       check(await page.locator('.material-item a[download]').evaluateAll(links=>links.every(a=>/\.(pdf|zip)$/i.test(a.getAttribute('download')||''))),'DOWNLOAD_NAMES');
      }
     }
     viewports++;
    }finally{await page.close();}
   }
  }
  return {games:1,materials:pack.files,pdf:4,archive:1,cover:1,features:g.features.length,printBlocks:g.printBlocks.length,licenses:g.licenses.length,archiveVerified:true,viewports,bytes:pack.bytes,...catalog};
 }catch(e){const known={'CMS reference read failed':'REFERENCE_READ_FAILED','Drive discovery failed: 429':'DRIVE_RATE_LIMIT','Registry read failed':'REGISTRY_READ_FAILED','Passport read failed: 429':'PASSPORT_RATE_LIMIT','Content read failed':'CONTENT_READ_FAILED','Distribution read failed':'DISTRIBUTION_READ_FAILED','CMS changed during preparation':'SNAPSHOT_CHANGED','Multiple approved covers for one owner':'MULTIPLE_COVERS','Asset metadata unavailable':'ASSET_METADATA_UNAVAILABLE','Asset download failed':'ASSET_DOWNLOAD_FAILED','Asset changed':'ASSET_CHANGED','Invalid metadata':'INVALID_METADATA','Invalid legal document':'INVALID_LEGAL_DOCUMENT','Invalid news date':'INVALID_NEWS_DATE','Invalid sitemap':'INVALID_SITEMAP','Unexpected or missing page route':'DIST_ROUTE_MISMATCH','Missing public asset':'DIST_ASSET_MISSING','Unapproved asset in package':'DIST_UNAPPROVED_ASSET','Public asset checksum mismatch':'DIST_ASSET_HASH'};const message=known[e.message]??(typeof e.message==='string'&&/^[A-Z_]{3,60}$/.test(e.message)?e.message:'VALIDATION_FAILED');throw Error(phase+': '+message);}
 finally{await chromiumBrowser?.close();server?.kill();if(pack)await rm(pack.dir,{recursive:true,force:true});if(generated)for(const path of ['src/generated','public/cms-assets','dist'])await rm(path,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(await rehearse({token:process.env.CMS_ACCESS_TOKEN,root:process.env.CMS_ROOT_ID,registry:process.env.CMS_REGISTRY_ID}));}
 catch(e){console.error('Draft rehearsal failed:',e.message);process.exitCode=1;}
}
