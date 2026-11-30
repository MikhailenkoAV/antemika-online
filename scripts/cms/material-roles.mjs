// Public asset roles are explicit; no inference from the filename.
const pdfRoles=['rules','cards','player_sheets','boards','reference','components','other'];
const image=/^image\/(?:png|jpeg|webp)$/;
export function allowedRoles(kind,mode,f){
 if(kind==='games'){
  if(f.category==='Обложка и логотип'&&image.test(f.mime))return ['cover'];
  if(f.category==='Галерея'&&image.test(f.mime))return ['gallery'];
  if(mode==='pnp'&&f.category==='Материалы для публикации')return f.mime==='application/zip'?['archive']:f.mime==='application/pdf'?pdfRoles:[];
 }
 if(kind==='news'&&mode==='news'){
  if(['Обложка','Изображения'].includes(f.category)&&image.test(f.mime))return ['image'];
  if(f.category==='Вложения')return f.mime==='application/pdf'?['attachment']:f.mime==='application/zip'?['archive']:[];
 }
 return [];
}
export function checkRoles(m){
 if(!Array.isArray(m.files)||m.files.some(f=>!allowedRoles(m.kind,m.mode,f).includes(f.role)))throw Error('Explicit valid material roles required');
 if(m.files.filter(f=>f.role==='cover').length>1||m.files.filter(f=>f.role==='archive').length>1&&m.mode==='pnp')throw Error('Duplicate cover or PnP archive');
 if(m.mode==='pnp'&&(m.files.filter(f=>f.role==='rules').length!==1||!m.files.some(f=>['cards','player_sheets','boards','reference','components'].includes(f.role))))throw Error('PnP requires one rules PDF and a game component');
}
