import { discover } from './discover.mjs';
import { reconcile } from './reconcile.mjs';
import { approveMaterial, revokeMaterial } from './approval.mjs';
const headers=['ID файла','Тип владельца','ID папки владельца','Название владельца','Имя файла','Название на сайте','Категория','Версия','MIME-тип','Размер, байт','Редакция обнаружена','Редакция утверждена','Опубликовать','Просмотр','Скачивание','Порядок','Статус','Последняя проверка','Ошибка'];
export async function syncRegistry({token,root,registry,fetcher=fetch,write=false}){
 if(!token||!root||!registry||!/^[A-Za-z0-9_-]+$/.test(registry))throw new Error('Missing or invalid CMS configuration');
 const url='https://sheets.googleapis.com/v4/spreadsheets/'+registry+'/values/'+encodeURIComponent('Материалы!A1:S');
 async function request(method,body){
  const r=await fetcher(url+(method==='PUT'?'?valueInputOption=RAW':'?valueRenderOption=UNFORMATTED_VALUE'),{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok)throw new Error('Registry API error: '+r.status);
  return r.json();
 }
 const snapshot=await request('GET');
 const rows=snapshot.values??[];
 if(headers.some((h,i)=>rows[0]?.[i]!==h))throw new Error('Unexpected registry schema');
 const previous=rows.slice(1).filter(r=>r.some((v,i)=>v!==''&&v!=null&&!(i>=12&&i<=14&&v===false))).map(r=>({id:r[0],type:r[1],ownerId:r[2],ownerName:r[3],name:r[4],displayName:r[5],category:r[6],version:r[7],mimeType:r[8],size:r[9],revision:r[10],approvedRevision:r[11],publish:r[12]===true,view:r[13]===true,download:r[14]===true,order:r[15],status:r[16]}));
 const found=await discover({token,root,fetcher});
 if(found.errors.length)throw new Error('Discovery validation failed; registry unchanged');
 const priorById=new Map(previous.map(x=>[x.id,x]));
 const next=reconcile(previous,found.materials).map(item=>{
  const prior=priorById.get(item.id);
  if(!prior || item.status==='missing' || !item.revision || prior.revision!==item.revision || prior.ownerId!==item.ownerId || prior.category!==item.category) return item;
  if(!prior.publish) return {...revokeMaterial(item),status:item.status==='changed'?'changed':'pending'};
  if(prior.approvedRevision!==item.revision) return {...revokeMaterial(item),status:item.status==='changed'?'changed':'pending'};
  return approveMaterial(item,{id:item.id,revision:prior.approvedRevision,publish:prior.publish,view:prior.view,download:prior.download});
 });
 const values=[headers,...next.map(x=>[x.id,x.type,x.ownerId,x.ownerName,x.name,x.displayName,x.category,x.version,x.mimeType,x.size,x.revision,x.approvedRevision,x.publish,x.view,x.download,x.order,x.status,new Date().toISOString(),''].map(v=>v??''))];
 if(write){
  const current=await request('GET');
  if(JSON.stringify(current.values)!==JSON.stringify(snapshot.values))throw new Error('Registry changed during sync; retry');
  await request('PUT',{values});
 }
 return {owners:found.owners.length,materials:next.length,written:write};
}
