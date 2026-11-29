import {loadOwners,publicOwners} from './load.mjs';
import {selectMaterials} from './select-materials.mjs';
export async function buildPublicModel({token,root,registry,fetcher=fetch}){
 if(!registry||!/^[A-Za-z0-9_-]+$/.test(registry))throw Error('Invalid registry ID');
 const found=await loadOwners({token,root,fetcher});
 const url='https://sheets.googleapis.com/v4/spreadsheets/'+registry+'/values/'+encodeURIComponent('Материалы!A1:S')+'?valueRenderOption=UNFORMATTED_VALUE';
 const r=await fetcher(url,{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)throw Error('Registry read failed');
 const rows=(await r.json()).values??[];
 const headers=['ID файла','Тип владельца','ID папки владельца','Название владельца','Имя файла','Название на сайте','Категория','Версия','MIME-тип','Размер, байт','Редакция обнаружена','Редакция утверждена','Опубликовать','Просмотр','Скачивание','Порядок','Статус','Последняя проверка','Ошибка'];
 if(headers.some((h,i)=>rows[0]?.[i]!==h))throw Error('Invalid registry schema');
 const approvals=rows.slice(1).filter(row=>row.some((v,i)=>v!=null&&v!==''&&!(i>=12&&i<=14&&v===false))).map(row=>({id:row[0],type:row[1],ownerId:row[2],displayName:row[5],category:row[6],revision:row[10],approvedRevision:row[11],publish:row[12],view:row[13],download:row[14],order:row[15],status:row[16]}));
 const selected=selectMaterials({...found,registry:approvals});
 const entries=publicOwners(found.owners);
 // Material IDs remain internal until verified asset export is implemented.
 return {model:{schemaVersion:1,games:entries.filter(x=>x.type==='game'),news:entries.filter(x=>x.type==='news')},selected,owners:found.owners.map(o=>({id:o.id,type:o.type,slug:o.passport.slug,publish:o.publish}))};
}
