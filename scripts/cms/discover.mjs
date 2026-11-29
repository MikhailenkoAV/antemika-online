// ANTEMIKA CMS discovery: read-only, no publication or credential persistence.
import { pathToFileURL } from 'node:url';
export async function discover({token,root,fetcher=fetch}) {
 if(!token||!root) throw new Error('CMS access token and root ID required');
 const fields='nextPageToken,files(id,name,mimeType,version,md5Checksum,modifiedTime,size,trashed)';
 const folder='application/vnd.google-apps.folder';
 async function children(id){
  if(!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('Invalid folder ID');
  const all=[]; let page;
  do {
   const q=new URLSearchParams({q:"'"+id+"' in parents and trashed = false",fields,pageSize:'100'});
   if(page)q.set('pageToken',page);
   const r=await fetcher('https://www.googleapis.com/drive/v3/files?'+q,{headers:{Authorization:'Bearer '+token}});
   if(!r.ok)throw new Error('Drive discovery failed: '+r.status);
   const data=await r.json(); if(!Array.isArray(data.files))throw new Error('Invalid Drive response');
   all.push(...data.files);page=data.nextPageToken;
  }while(page);
  return all;
 }
 const result={owners:[],materials:[],errors:[]};
 const roots=await children(root);
 for(const [name,type] of [['02. Игры','game'],['03. Новости','news']]){
  const matches=roots.filter(f=>f.name===name&&f.mimeType===folder);
  if(matches.length!==1)throw new Error('Missing or ambiguous section: '+name);
  for(const owner of (await children(matches[0].id)).filter(f=>f.mimeType===folder)){
   const entries=await children(owner.id);
   const passports=entries.filter(f=>f.name===(type==='game'?'Паспорт игры':'Паспорт новости')&&f.mimeType==='application/vnd.google-apps.spreadsheet');
   if(passports.length!==1)result.errors.push({ownerId:owner.id,reason:'Missing or ambiguous passport'});
   result.owners.push({id:owner.id,name:owner.name,type,passportId:passports.length===1?passports[0].id:null,publish:false});
   const allowed=type==='game'?['Обложка и логотип','Галерея','Материалы для публикации']:['Обложка','Изображения','Вложения'];
   const seen=new Set();
   async function walk(id,category){
    if(seen.has(id))return;seen.add(id);
    for(const f of await children(id)){
     if(f.name==='Рабочие материалы')continue;
     if(f.mimeType===folder)await walk(f.id,category);
     else if(f.mimeType!=='application/vnd.google-apps.shortcut')result.materials.push({id:f.id,ownerId:owner.id,ownerName:owner.name,type,name:f.name,category,mimeType:f.mimeType,size:f.size??null,revision:f.md5Checksum&&f.version?f.version+':'+f.md5Checksum:f.version??null,approvedRevision:null,publish:false,view:false,download:false});
    }
   }
   for(const category of allowed){
    const dirs=entries.filter(f=>f.name===category&&f.mimeType===folder);
    if(dirs.length>1){result.errors.push({ownerId:owner.id,reason:'Ambiguous category: '+category});continue;}
    if(dirs.length===1)await walk(dirs[0].id,category);
   }
  }
 }
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=await discover({token:process.env.CMS_ACCESS_TOKEN,root:process.env.CMS_ROOT_ID});
 // Only counts: never expose private filenames in CI logs.
 console.log(JSON.stringify({owners:result.owners.length,materials:result.materials.length,errors:result.errors.length}));
}
