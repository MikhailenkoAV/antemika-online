// Private offline preview: no deployment, no upload, no public artifact.
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,rm,readFile,writeFile,readdir,lstat,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {verifyArchive} from './build-archive.mjs';
import {prepareRelease,approveDigest,digest,canonical} from './release-gate.mjs';
import {validateDist} from './validate-dist.mjs';
import {routeRecords,siteOrigin} from '../seo.mjs';
import {site} from '../site-config.mjs';
import {signPreviewReceipt} from './preview-receipt.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const hash=b=>createHash('sha256').update(b).digest('hex');
const nested=(a,b)=>{const r=relative(resolve(a),resolve(b));return r===''||(!r.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&r!=='..'&&!isAbsolute(r));};
const mime={html:'text/html; charset=utf-8',js:'application/javascript',mjs:'application/javascript',css:'text/css',json:'application/json',pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',webp:'image/webp',woff2:'font/woff2',woff:'font/woff',svg:'image/svg+xml',xml:'application/xml',zip:'application/zip'};
const env=()=>({PATH:process.env.PATH??'/usr/bin:/bin',HOME:process.env.HOME??tmpdir(),ANTEMIKA_SITE:site.base==='/'?'custom':'github',VITE_METRIKA_ENABLED:'true',CI:'true'});
async function inventory(dir){const result=[];let total=0;async function walk(prefix=''){for(const name of (await readdir(join(dir,prefix))).sort()){check(/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(name),'Unsafe preview path');const p=prefix?prefix+'/'+name:name,m=await lstat(join(dir,p));if(m.isDirectory())await walk(p);else{check(m.isFile()&&result.length<5000&&m.size<=256*1024*1024-total,'Invalid preview entry');const bytes=await readFile(join(dir,p));check(bytes.length===m.size,'Changed preview file');total+=bytes.length;result.push({path:p,bytes:bytes.length,sha256:hash(bytes)})}}}await walk();return result.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)}
async function browserReview(dist,model,scope,review){
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');check(u.pathname.startsWith(site.base),'Bad base');let p=decodeURIComponent(u.pathname.slice(site.base.length));check(!p.split('/').some(s=>s==='..'||s==='.')&&!p.includes('\\'),'Bad path');if(!p||p.endsWith('/'))p+='index.html';const path=join(dist,p);check(nested(dist,path),'Bad path');const b=await readFile(path);res.writeHead(200,{'Content-Type':mime[p.split('.').at(-1)]??'application/octet-stream','Cache-Control':'no-store'});res.end(b)}catch{res.writeHead(404);res.end('Not found')}});
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
 let browser;
 try{
  const {chromium}=await import('playwright');browser=await chromium.launch();
  const origin='http://127.0.0.1:'+server.address().port,base=origin+site.base;
  const routes=routeRecords(model.games,model.news,undefined,model.pages??[],model.physicalEditions??[]);let pages=0,shots=0;
  for(const width of [375,1280]){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   try{
    for(const record of routes){const response=await page.goto(base+record.route);check(response?.status()===200,'Preview route missing');if(record.qrRedirect){await page.waitForURL(base+'qr/'+record.qrRedirect+'/');check(await page.locator('meta[name=robots]').getAttribute('content')==='noindex, nofollow','QR alias policy');pages++;continue;}await page.locator('main h1').waitFor();check(await page.title()===record.title,'Preview title mismatch');check(await page.locator('link[rel=canonical]').getAttribute('href')===siteOrigin+record.route,'Preview canonical mismatch');check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Preview horizontal overflow');pages++;
     if(record.physical||record.qr||!record.route||scope.some(x=>(x.route.startsWith('pages/')?(x.route==='pages/home'?'':x.route.slice(6)+'/'):x.route+'/')===record.route&&x.action!=='remove')){
      await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:join(review,'page-'+shots+'-'+width+'.png'),fullPage:true,animations:'disabled'});shots++;
      const tab=page.getByRole('tab',{name:'Игровые материалы',exact:true});if(await tab.count()){await tab.click();check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Preview materials overflow');await page.screenshot({path:join(review,'materials-'+shots+'-'+width+'.png'),fullPage:true,animations:'disabled'});shots++;}
     }
    }
    check(!errors.length,'Preview browser errors');
   }finally{await page.close()}
  }
  return {pages,shots};
 }finally{await browser?.close();await new Promise(ok=>server.close(ok))}
}
export async function buildPrivatePreview({archive,trustedSnapshotDigest,candidateDir,output,requestId,queueRevision,key,source=process.cwd(),now=Date.now()}){
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
 check(uuid.test(requestId)&&uuid.test(queueRevision)&&typeof key==='string'&&/^[a-f0-9]{64}$/.test(key),'Invalid preview configuration');
 for(const path of [archive,candidateDir,source])check(!nested(path,output)&&!nested(output,path),'Preview output overlaps source');
 const base=await verifyArchive({archive,trustedDigest:trustedSnapshotDigest});
 const candidate=JSON.parse(await readFile(join(candidateDir,'cms.json'),'utf8')),manifest=JSON.parse(await readFile(join(candidateDir,'manifest.json'),'utf8'));
 const git=spawnSync('git',['rev-parse','HEAD'],{cwd:source,encoding:'utf8'});check(git.status===0&&git.stdout.trim()===manifest.codeSha,'Wrong preview code revision');
 const rebuilt=prepareRelease({baseline:base.model,candidate,scope:manifest.scope,allowLegalChange:manifest.legalChanged,codeSha:manifest.codeSha,origin:siteOrigin,due:manifest.due,queueHash:manifest.queueHash});
 check(canonical(rebuilt)===canonical(manifest)&&Date.parse(manifest.due)<=now,'Candidate manifest changed or not due');
 const work=await mkdtemp(join(tmpdir(),'antemika-private-preview-'));let created=false;
 try{
  // Export only committed source. Ignore generated/untracked worktree files and local edits.
  const sourcePaths=['src','public','scripts','index.html','package.json','tsconfig.json','vite.config.ts'];
  const tree=spawnSync('git',['ls-tree','-r',manifest.codeSha,'--',...sourcePaths],{cwd:source,encoding:'utf8',maxBuffer:4*1024*1024});
  check(tree.status===0&&tree.stdout.split('\n').filter(Boolean).every(line=>/^100(?:644|755) blob /.test(line)),'Unsupported committed source entry');
  const tar=join(work,'source.tar'),exported=spawnSync('git',['archive','--format=tar','--output='+tar,manifest.codeSha,'--',...sourcePaths],{cwd:source,env:env(),stdio:'pipe',timeout:60000});
  check(exported.status===0,'Committed source export failed');
  const extracted=spawnSync('tar',['-xf',tar,'-C',work],{env:env(),stdio:'pipe',timeout:60000});check(extracted.status===0,'Source extraction failed');
  await rm(tar);await rm(join(work,'src/generated'),{recursive:true,force:true});await rm(join(work,'public/cms-assets'),{recursive:true,force:true});
  await symlink(join(source,'node_modules'),join(work,'node_modules'),'dir');
  await mkdir(join(work,'src/generated'),{recursive:true});await writeFile(join(work,'src/generated/cms.json'),JSON.stringify(candidate));
  const names=await readdir(join(candidateDir,'assets'));check(names.length===manifest.assets.length&&manifest.assets.every(p=>names.includes(p.slice(11))),'Unexpected candidate assets');
  await mkdir(join(work,'public/cms-assets'),{recursive:true});
  for(const path of manifest.assets){const name=path.slice(11),p=join(candidateDir,'assets',name),m=await lstat(p);check(m.isFile()&&!m.isSymbolicLink()&&m.size<=25*1024*1024,'Invalid candidate asset');const b=await readFile(p);check(hash(b)===name.split('.')[0],'Candidate asset changed');await writeFile(join(work,'public/cms-assets',name),b)}
  const built=spawnSync('npm',['run','build'],{cwd:work,env:env(),stdio:'pipe',timeout:120000,maxBuffer:4*1024*1024});check(built.status===0,'Private build failed');
  const dist=join(work,'dist');await validateDist({model:candidate,dir:dist});const files=await inventory(dist);
  const review=join(work,'review');await mkdir(review);const checked=await browserReview(dist,candidate,manifest.scope,review);check(canonical(files)===canonical(await inventory(dist)),'Preview changed during review');
  const preview={schema:2,kind:'private-preview',origin:siteOrigin,codeSha:manifest.codeSha,candidateDigest:approveDigest(manifest),baselineDigest:trustedSnapshotDigest,modelHash:digest(candidate),files,publicationAuthorized:false};
  const buildDigest=digest(preview);await writeFile(join(work,'preview-manifest.json'),JSON.stringify(preview));
  for(const [name,value] of [['baseline-manifest.json',base.manifest],['baseline-model.json',base.model],['candidate-manifest.json',manifest],['candidate-model.json',candidate]])await writeFile(join(work,name),JSON.stringify(value));
  await writeFile(join(work,'READ-ME.txt'),'PRIVATE PREVIEW. Do not share or upload publicly.\nOpen review/*.png to inspect the screenshots. To view the full static site, start python3 -m http.server 8765 --bind 127.0.0.1 --directory site and open http://127.0.0.1:8765'+site.base+'\nPreview only; no publication is authorized.\n');
  await mkdir(output);created=true;const name='preview-'+requestId+'.zip';check(/^[a-f0-9-]{36}$/.test(requestId),'Invalid request ID');
  const zip=join(output,name);
  const zipped=spawnSync('python3',['-c',[
   'import pathlib, sys, zipfile',
   'root=pathlib.Path(sys.argv[1]); dest=sys.argv[2]; base=sys.argv[3].strip("/")',
   'with zipfile.ZipFile(dest,"x",compression=zipfile.ZIP_DEFLATED) as z:',
   ' for f in sorted((root/"dist").rglob("*")):',
   '  if f.is_file(): z.write(f,"site/"+(base+"/" if base else "")+f.relative_to(root/"dist").as_posix())',
   ' for f in sorted((root/"review").glob("*.png")): z.write(f,"review/"+f.name)',
   ' for name in ["preview-manifest.json","baseline-manifest.json","baseline-model.json","candidate-manifest.json","candidate-model.json","READ-ME.txt"]: z.write(root/name,name)',
  ].join('\n'),work,zip,site.base],{env:env(),stdio:'pipe',timeout:60000});check(zipped.status===0,'Preview ZIP failed');
  const size=(await lstat(zip)).size;check(size>0&&size<=25*1024*1024,'Preview ZIP exceeds limit');const bytes=await readFile(zip);
  const receipt={schema:1,requestId,queueRevision,queueHash:manifest.queueHash,candidateDigest:preview.candidateDigest,buildDigest,codeSha:manifest.codeSha,origin:siteOrigin,created:new Date(now).toISOString(),expires:new Date(now+86400000).toISOString(),archive:{name,bytes:size,sha256:hash(bytes)},publicationAuthorized:false};
  await writeFile(join(output,'preview-'+requestId+'.json'),signPreviewReceipt(receipt,key,now),{flag:'wx'});
  return {...checked,files:files.length,publication:false};
 }catch(e){if(created)await rm(output,{recursive:true,force:true});throw e}finally{await rm(work,{recursive:true,force:true})}
}
