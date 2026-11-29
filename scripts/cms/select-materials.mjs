// Fail closed: only current, explicitly approved material in an enabled category.
const categoryFlags={game:{'Обложка и логотип':'publish_cover','Галерея':'publish_gallery','Материалы для публикации':'publish_materials'},news:{'Обложка':'publish_cover','Изображения':'publish_gallery','Вложения':'publish_materials'}};
export function selectMaterials({owners,materials,registry}){
 const index=(items)=>{const m=new Map();for(const x of items){if(!x.id||m.has(x.id))throw Error('Missing or duplicate ID');m.set(x.id,x);}return m;};
 const byOwner=index(owners), approvals=index(registry);
 index(materials);
 return materials.flatMap(file=>{
  const owner=byOwner.get(file.ownerId), a=approvals.get(file.id);
  if(!owner||owner.type!==file.type||owner.publish!==true||owner.passport?.publish!==true)return [];
  const flag=categoryFlags[owner.type]?.[file.category];
  if(!flag||owner.passport[flag]!==true)return [];
  if(!a||a.status!=='approved'||a.publish!==true||a.ownerId!==file.ownerId||a.type!==file.type||a.category!==file.category||!file.revision||a.revision!==file.revision||a.approvedRevision!==file.revision)return [];
  if(typeof a.view!=='boolean'||typeof a.download!=='boolean'||(!a.view&&!a.download))return [];
  return [{...file,displayName:a.displayName||file.name,order:a.order??null,view:a.view,download:a.download}];
 });
}
