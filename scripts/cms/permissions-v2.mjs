export const permissionHeaders=['ID файла','ID папки владельца','Категория','Редакция утверждена','Опубликовать','Просмотр','Скачивание','Название на сайте','Порядок','Назначение'];
export function joinPermissions(files,rows){
 if(permissionHeaders.some((h,i)=>rows[0]?.[i]!==h))throw Error('Invalid permissions schema');
 const decisions=new Map();
 for(const r of rows.slice(1)){
  if(!r[0]&&r.every(v=>v==null||v===''||v===false))continue;
  if(!r[0]||decisions.has(r[0]))throw Error('Missing or duplicate permission ID');
  decisions.set(r[0],r);
 }
 return files.flatMap(f=>{
  const r=decisions.get(f.id);
  if(!r||!f.revision||r[1]!==f.ownerId||r[2]!==f.category||r[3]!==f.revision||r[4]!==true)return [];
  if(typeof r[5]!=='boolean'||typeof r[6]!=='boolean'||(!r[5]&&!r[6]))return [];
  const purpose=r[9]||'';
  if(purpose==='Основная обложка'&&(!r[5]||!['Обложка и логотип','Обложка'].includes(f.category)||!['image/png','image/jpeg','image/webp'].includes(f.mimeType)))throw Error('Invalid main cover');
  return [{...f,approvedRevision:f.revision,status:'approved',publish:true,view:r[5],download:r[6],displayName:r[7]||f.name,order:r[8]??null,purpose}];
 });
}
export function validateCovers(selected){
 const seen=new Set();
 for(const f of selected.filter(f=>f.purpose==='Основная обложка')){
  if(seen.has(f.ownerId))throw Error('Duplicate main cover');
  seen.add(f.ownerId);
 }
 return selected;
}
