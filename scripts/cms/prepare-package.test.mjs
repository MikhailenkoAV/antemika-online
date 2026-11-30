import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePackage} from './prepare-package.mjs';
import {readFile,readdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const bytes=Buffer.from('approved test');
const hash=createHash('md5').update(bytes).digest('hex');
const folder='application/vnd.google-apps.folder';
const f=(id,name)=>({id,name,mimeType:folder});
const passport={schema_version:'1',title:'Test',slug:'test',summary:'Test',status:'Draft',description:'',genre:'',players:'',age:'',duration:'',online_url:'',publish:true,homepage:true,publish_cover:false,publish_gallery:false,publish_materials:true,publish_specs:false,online_enabled:false,publish_formats:true,edition_version:'1.0'};
const asset={id:'asset',name:'test.txt',mimeType:'text/plain',md5Checksum:hash,size:String(bytes.length),trashed:false};
const hidden={...asset,id:'hidden',name:'private.txt'};
const headers=['ID файла','Тип владельца','ID папки владельца','Название владельца','Имя файла','Название на сайте','Категория','Версия','MIME-тип','Размер, байт','Редакция обнаружена','Редакция утверждена','Опубликовать','Просмотр','Скачивание','Порядок','Статус','Последняя проверка','Ошибка'];
function mock({approved=true,changed=false,boundEdition='e1'}={}){
 const downloads=[];let reads=0;
 const dirs={root:[f('games','02. Игры'),f('news','03. Новости')],games:[f('owner','Test')],news:[],owner:[{id:'passport',name:'Паспорт игры',mimeType:'application/vnd.google-apps.spreadsheet'},f('materials','Материалы для публикации'),f('work','Рабочие материалы')],materials:[asset,hidden],work:[{...hidden,id:'workfile'}]};
 const fetcher=async raw=>{
  const u=new URL(raw);const json=x=>new Response(JSON.stringify(x));
  if(u.hostname==='sheets.googleapis.com'){
   const range=decodeURIComponent(u.pathname.split('/values/')[1]??'');
   if(range==="'Распространение'!A1:H100")return json({values:[['format_id','access_type','availability','description','action_url','publish','sort_order','edition_id'],['pnp','free','available','','',true,1,'e1']]});
   if(range==="'Издания'!A1:G100")return json({values:[['edition_id','edition_version','author','copyright_holder','publisher','licensor','publish'],['e1','1.0','A','H','P','L',true]]});
   if(range==="'Лицензирование'!A1:G100")return json({values:[['edition_id','format_id','license_id','effective_date','exclusions','notice','publish'],['e1','pnp','ant001-a-v1.0','2026-11-23','None','',true]]});
   if(range==="'Правовые документы'!A1:G100")return json({values:[['license_id','title','revision','url','sha256','current','publish'],['ant001-a-v1.0','Test','1.0','https://example.com/test.pdf','a'.repeat(64),true,true]]});
   if(u.pathname.includes('/passport/'))return json({values:[['Код поля','Параметр','Значение'],...Object.entries(passport).map(([k,v])=>[k,k,v])]});
   if(range==="'Форматы'!A1:B100")return json({values:[['format_id','label'],['pnp','Print & Play']]});
   if(range==="'Привязки материалов'!A1:F1000")return json({values:[['file_id','owner_id','revision','format_id','material_type','edition_id'],['asset','owner','md5:'+hash,'pnp','rules',boundEdition]]});
   if(range!=='Материалы!A1:S')throw Error('Unexpected sheet range: '+range);
   reads++;
   return json({values:[headers,['asset','game','owner','Test','test.txt','Test','Материалы для публикации','',asset.mimeType,asset.size,'md5:'+hash,'md5:'+hash,approved&&!(changed&&reads>1),true,false,1,'approved']]});
  }
  if(u.searchParams.has('q')){const id=u.searchParams.get('q').split("'")[1];return json({files:dirs[id]??[]});}
  if(u.pathname.endsWith('/asset')){
   if(u.searchParams.get('alt')==='media'){downloads.push('asset');return new Response(bytes);}
   return json(asset);
  }
  throw Error('Unexpected request');
 };
 return {fetcher,downloads};
}
test('package contains only approved asset and no private identifiers',async()=>{
 const m=mock();const p=await preparePackage({token:'test',root:'root',registry:'registry',fetcher:m.fetcher});
 try{const model=JSON.parse(await readFile(p.dir+'/cms.json','utf8'));assert.equal(p.files,1);assert.equal(model.games[0].materials.length,1);assert.equal((await readdir(p.dir+'/assets')).length,1);assert.deepEqual(m.downloads,['asset']);assert.equal(model.games[0].materials[0].id,undefined);assert.equal(model.games[0].materials[0].ownerId,undefined);}finally{await rm(p.dir,{recursive:true,force:true});}
});
test('unapproved asset never downloaded',async()=>{const m=mock({approved:false});const p=await preparePackage({token:'test',root:'root',registry:'registry',fetcher:m.fetcher});try{assert.equal(p.files,0);assert.deepEqual(m.downloads,[]);}finally{await rm(p.dir,{recursive:true,force:true});}});
test('revocation during package preparation aborts',async()=>{const m=mock({changed:true});await assert.rejects(preparePackage({token:'test',root:'root',registry:'registry',fetcher:m.fetcher}),/CMS changed/);});

test('wrong edition never exported',async()=>{const m=mock({boundEdition:'e2'});const p=await preparePackage({token:'test',root:'root',registry:'registry',fetcher:m.fetcher});try{assert.equal(p.files,0);assert.deepEqual(m.downloads,[]);}finally{await rm(p.dir,{recursive:true,force:true});}});
