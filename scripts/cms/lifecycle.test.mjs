import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,rm,mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {syncRegistry} from './registry.mjs';
import {preparePackage} from './prepare-package.mjs';
import {buildPublicModel} from './public-model.mjs';
import {parsePassport} from './passport.mjs';
import {validateDist} from './validate-dist.mjs';
import {routeRecords,sitemap} from '../seo.mjs';
const folder=(id,name)=>({id,name,mimeType:'application/vnd.google-apps.folder'});
const sheet=(id,name)=>({id,name,mimeType:'application/vnd.google-apps.spreadsheet'});
const md5=b=>createHash('md5').update(b).digest('hex');
const sha=b=>createHash('sha256').update(b).digest('hex');
const binary=(id,name,bytes,mimeType='text/plain')=>({id,name,mimeType,md5Checksum:md5(bytes),size:String(bytes.length),trashed:false});
const passRows=o=>[['Код поля','Параметр','Значение'],...Object.entries(o).map(([k,v])=>[k,k,v])];
const common={schema_version:'1',title:'Game',slug:'test-game',summary:'Summary',publish:false,homepage:false,publish_cover:false,publish_gallery:false,publish_materials:false};
const game={...common,status:'Draft',description:'Description',genre:'Strategy',players:'3–5',age:'',duration:'',online_url:'',publish_specs:false,online_enabled:false,publish_formats:false,edition_version:'1.0'};
const news={...common,title:'News',slug:'test-news',date:'2026-01-01',category:'News',body:'Body',related_game:'test-game'};
const headers=['ID файла','Тип владельца','ID папки владельца','Название владельца','Имя файла','Название на сайте','Категория','Версия','MIME-тип','Размер, байт','Редакция обнаружена','Редакция утверждена','Опубликовать','Просмотр','Скачивание','Порядок','Статус','Последняя проверка','Ошибка'];
function fixture(){
 const initial=Buffer.from('first revision'), updated=Buffer.from('second revision');
 const state={game:{...game},news:{...news},registry:[headers],bytes:initial,files:[],coverFiles:[],newsFiles:[],addGame:false,addNews:false,bind:'',format:true,legal:true,downloads:[],writes:0,conflict:false};
 const dirs=()=>({root:[folder('games','02. Игры'),folder('news','03. Новости')],games:state.addGame?[folder('owner','Game')]:[],news:state.addNews?[folder('newsowner','News')]:[],owner:[sheet('gamepass','Паспорт игры'),folder('materials','Материалы для публикации'),folder('covers','Обложка и логотип'),folder('work','Рабочие материалы')],newsowner:[sheet('newspass','Паспорт новости'),folder('newsfiles','Вложения')],materials:state.files,covers:state.coverFiles,newsfiles:state.newsFiles,work:[binary('private_work','private-work.txt',initial)]});
 const json=x=>new Response(JSON.stringify(x));
 const fetcher=async(raw,opts={})=>{
  const u=new URL(raw);
  if(u.hostname==='sheets.googleapis.com'){
   const range=decodeURIComponent(u.pathname.split('/values/')[1]??''),id=u.pathname.split('/')[3];
   if(range==='Материалы!A1:S'){
    if(opts.method==='PUT'){state.registry=JSON.parse(opts.body).values;state.writes++;return json({updatedRows:state.registry.length});}
    if(state.conflict&&opts.method==='GET'){state.reads=(state.reads??0)+1;if(state.reads===2)state.registry[0]=[...headers,'concurrent change'];}
    return json({values:state.registry});
   }
   if(range==="'Паспорт'!A1:C100")return json({values:passRows(id==='gamepass'?state.game:state.news)});
   if(range==="'Форматы'!A1:B100")return json({values:[['format_id','label'],['pnp','Print & Play']]});
   if(range==="'Распространение'!A1:H100")return json({values:[['format_id','access_type','availability','description','action_url','publish','sort_order','edition_id'],['pnp','free','available','','',state.format,1,'e1']]});
   if(range==="'Издания'!A1:G100")return json({values:[['edition_id','edition_version','author','copyright_holder','publisher','licensor','publish'],['e1','1.0','A','H','P','L',true]]});
   if(range==="'Лицензирование'!A1:G100")return json({values:[['edition_id','format_id','license_id','effective_date','exclusions','notice','publish'],['e1','pnp','ant001-a-v1.0','2026-01-01','None','',state.legal]]});
   if(range==="'Правовые документы'!A1:G100")return json({values:[['license_id','title','revision','url','sha256','current','publish'],['ant001-a-v1.0','Test','1.0','https://example.com/license.pdf','a'.repeat(64),true,true]]});
   if(range==="'Привязки материалов'!A1:F1000")return json({values:[['file_id','owner_id','revision','format_id','material_type','edition_id'],...(state.bind?[['asset','owner',state.bind,'pnp','rules','e1']]:[])]});
   if(range==="'Описания материалов'!A1:F1000")return json({values:[['file_id','revision','description','alt_text','caption','publish'],...(state.bind?[['asset',state.bind,'Description','','',true]]:[])]});
   throw Error('Unexpected sheet '+range);
  }
  assert.equal(u.hostname,'www.googleapis.com');assert.ok(!opts.method||opts.method==='GET');
  if(u.searchParams.has('q'))return json({files:dirs()[u.searchParams.get('q').split("'")[1]]??[]});
  const id=u.pathname.split('/').pop(),file=[...state.files,...state.coverFiles,...state.newsFiles].find(f=>f.id===id);
  if(!file)throw Error('Unexpected asset');
  if(u.searchParams.get('alt')==='media'){state.downloads.push(id);return new Response(state.bytes);}
  return json(file);
 };
 const config={token:'synthetic-test',root:'root',registry:'registry',fetcher};
 const sync=(write=true)=>syncRegistry({...config,write});
 const model=()=>buildPublicModel(config);
 const pack=async()=>{const p=await preparePackage(config);try{return {model:JSON.parse(await readFile(join(p.dir,'cms.json'),'utf8')),assets:await readdir(join(p.dir,'assets')),files:p.files};}finally{await rm(p.dir,{recursive:true,force:true});}};
 const row=id=>state.registry.find(r=>r[0]===id);
 const approve=id=>{const r=row(id);r[11]=r[10];r[12]=true;r[13]=true;r[14]=false;};
 const addFile=bytes=>{state.bytes=bytes;state.files=[binary('asset','rules.txt',bytes)];};
 return {state,initial,updated,sync,model,pack,row,approve,addFile};
}
test('lifecycle: new games and news remain private until their own approval, then disappear on withdrawal',async()=>{
 const f=fixture();f.state.addGame=f.state.addNews=true;
 let p=await f.pack();assert.equal(p.model.games.length,0);assert.equal(p.model.news.length,0);
 f.state.game.publish=true;f.state.news.publish=true;f.state.news.homepage=true;
 p=await f.pack();assert.deepEqual(p.model.games.map(x=>x.slug),['test-game']);assert.deepEqual(p.model.news.map(x=>x.slug),['test-news']);assert.equal(p.model.news[0].related_game,'test-game');assert.equal(p.model.news[0].homepage,true);
 f.state.game.publish=false;p=await f.pack();assert.equal(p.model.games.length,0);assert.equal(p.model.news.length,1);
 f.state.news.publish=false;p=await f.pack();assert.equal(p.model.news.length,0);assert.equal(p.assets.length,0);
});
test('lifecycle: approve, update, reapprove, revoke, remove, restore original bytes without inherited approval',async()=>{
 const f=fixture();f.state.addGame=true;f.state.game={...f.state.game,publish:true,publish_materials:true,publish_formats:true};
 f.addFile(f.initial);f.state.bind='md5:'+md5(f.initial);
 await f.sync(false);assert.equal(f.state.writes,0);await f.sync();assert.equal(f.row('asset')[16],'pending');assert.equal((await f.pack()).files,0);
 f.approve('asset');await f.sync();assert.equal(f.row('asset')[16],'approved');let p=await f.pack();assert.deepEqual(p.assets,[sha(f.initial)+'.txt']);assert.equal(p.model.games[0].materials[0].description,'Description');
 f.addFile(f.updated);assert.equal((await f.pack()).files,0);await f.sync();assert.equal(f.row('asset')[16],'changed');assert.equal(f.row('asset')[12],false);await f.sync();assert.equal(f.row('asset')[16],'changed');
 f.approve('asset');await f.sync();assert.equal((await f.pack()).files,0,'stale binding must block approved bytes');
 f.state.bind='md5:'+md5(f.updated);p=await f.pack();assert.deepEqual(p.assets,[sha(f.updated)+'.txt']);
 f.row('asset')[12]=false;await f.sync();assert.equal(f.row('asset')[11],'');assert.equal((await f.pack()).files,0);
 f.state.files=[];await f.sync();assert.equal(f.row('asset')[16],'missing');
 f.addFile(f.initial);f.state.bind='md5:'+md5(f.initial);await f.sync();assert.equal(f.row('asset')[16],'changed');assert.equal((await f.pack()).files,0);
 f.approve('asset');await f.sync();p=await f.pack();assert.deepEqual(p.assets,[sha(f.initial)+'.txt']);assert.equal(p.model.games[0].materials[0].version,'1.0');assert.ok(!JSON.stringify(p.model).includes('private_work'));
});
test('lifecycle: owner, category, availability and license independently block otherwise approved files',async()=>{
 const f=fixture();f.state.addGame=true;f.state.game={...f.state.game,publish:true,publish_materials:true,publish_formats:true};f.addFile(f.initial);f.state.bind='md5:'+md5(f.initial);await f.sync();f.approve('asset');await f.sync();
 assert.equal((await f.pack()).files,1);
 for(const key of ['publish','publish_materials','publish_formats']){f.state.game[key]=false;assert.equal((await f.pack()).files,0,key);f.state.game[key]=true;}
 f.state.format=false;assert.equal((await f.pack()).files,0);f.state.format=true;f.state.legal=false;assert.equal((await f.pack()).files,0);f.state.legal=true;assert.equal((await f.pack()).files,1);
});
test('lifecycle: news attachments require independent approval, working files never discovered',async()=>{
 const f=fixture();f.state.addGame=f.state.addNews=true;f.state.news={...f.state.news,publish:true,publish_materials:true};f.state.newsFiles=[binary('attachment','news.txt',f.initial)];
 await f.sync();assert.equal(f.row('private_work'),undefined);assert.equal((await f.pack()).files,0);f.approve('attachment');await f.sync();const p=await f.pack();assert.equal(p.model.news[0].materials.length,1);assert.equal(p.model.games.length,0);f.state.news.publish_materials=false;assert.equal((await f.pack()).files,0);
});
test('lifecycle: changed registry snapshot cancels write',async()=>{const f=fixture();f.state.addGame=true;f.addFile(f.initial);f.state.conflict=true;await assert.rejects(f.sync(),/Registry changed/);assert.equal(f.state.writes,0);});
test('lifecycle: duplicate approved covers cannot silently choose one',async()=>{const f=fixture();f.state.addGame=true;f.state.game={...f.state.game,publish:true,publish_cover:true};f.state.coverFiles=[binary('cover1','one.webp',f.initial,'image/webp'),binary('cover2','two.webp',f.initial,'image/webp')];await f.sync();f.approve('cover1');f.approve('cover2');await f.sync();await assert.rejects(f.model(),/Multiple approved covers/);});
test('news publication date and related game route are validated',()=>{assert.equal(parsePassport(passRows({...news,publish:true}),'news').date,'2026-01-01');for(const date of ['2026-02-30','30.11.2026',''])assert.throws(()=>parsePassport(passRows({...news,publish:true,date}),'news'));assert.throws(()=>parsePassport(passRows({...news,publish:true,related_game:'../hidden'}),'news'));});
test('dist validator: exact route and asset boundaries, stale routes and corrupted files are rejected',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cms-dist-test-')),bytes=Buffer.from('allowed bytes'),asset='cms-assets/'+sha(bytes)+'.txt',model={schemaVersion:1,games:[{slug:'test-game',title:'Game',summary:'Summary',materials:[{path:asset,view:true,download:false}]}],news:[{slug:'test-news',title:'News',summary:'Summary'}]};
 try{
  const routes=routeRecords(model.games,model.news);for(const r of routes){await mkdir(join(dir,r.route),{recursive:true});await writeFile(join(dir,r.route,'index.html'),'test');}await writeFile(join(dir,'404.html'),'404');await writeFile(join(dir,'sitemap.xml'),sitemap(routes));await mkdir(join(dir,'cms-assets'));await writeFile(join(dir,asset),bytes);
  assert.deepEqual(await validateDist({model,dir}),{routes:9,assets:1});
  await writeFile(join(dir,'cms-assets','private.txt'),'hidden');await assert.rejects(validateDist({model,dir}),/Unapproved asset/);await rm(join(dir,'cms-assets','private.txt'));
  await writeFile(join(dir,asset),'altered');await assert.rejects(validateDist({model,dir}),/checksum/);await writeFile(join(dir,asset),bytes);
  await mkdir(join(dir,'games','old'));await writeFile(join(dir,'games','old','index.html'),'stale');await assert.rejects(validateDist({model,dir}),/page route/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
