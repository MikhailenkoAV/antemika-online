// Game builder: bounded content, no executable markup. Asset references bind to the game's material list.
export const STANDARD_TABS=['about','rules','print','online','materials','gallery','license'];
const fail=()=>{throw Error('GAME_BUILDER_INVALID')};
const requireOk=x=>{if(!x)fail()};
const exact=(x,ks)=>requireOk(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===ks.slice().sort().join('|'));
const text=(x,max,required=true)=>requireOk(typeof x==='string'&&x.length<=max&&(!required||!!x.trim())&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x));
const path=/^cms-assets\/[a-f0-9]{64}\.(pdf|png|jpg|webp|zip|rar|txt|mp3|ogg|wav|mp4|webm)$/;
const https=/^https:\/\/[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?(?::[0-9]{1,5})?(?:[/?#][^\s\\<>"']*)?$/;
export function validateBuilder(x){
 exact(x,['schema','order','tabs']);requireOk(x.schema===1&&Array.isArray(x.tabs)&&x.tabs.length<=24&&Array.isArray(x.order));const ids=new Set(STANDARD_TABS),names=new Set(['Об игре','Правила','Печать и сборка','Онлайн-версия','Игровые материалы','Галерея','Лицензирование'].map(s=>s.toLowerCase()));let count=0;
 for(const t of x.tabs){exact(t,['id','title','blocks']);requireOk(/^custom-[a-z0-9]{1,40}$/.test(t.id)&&!ids.has(t.id));ids.add(t.id);text(t.title,60);requireOk(!names.has(t.title.trim().toLowerCase()));names.add(t.title.trim().toLowerCase());requireOk(Array.isArray(t.blocks)&&t.blocks.length>=1&&t.blocks.length<=60);count+=t.blocks.length;
  for(const b of t.blocks){requireOk(b&&typeof b==='object');switch(b.type){
   case 'heading':case 'text':case 'note':exact(b,['type','text']);text(b.text,b.type==='heading'?140:30000);break;
   case 'list':exact(b,['type','items']);requireOk(Array.isArray(b.items)&&b.items.length>=1&&b.items.length<=100);b.items.forEach(s=>text(s,500));break;
   case 'table':exact(b,['type','rows']);requireOk(Array.isArray(b.rows)&&b.rows.length>=2&&b.rows.length<=100&&Array.isArray(b.rows[0])&&b.rows[0].length>=2&&b.rows[0].length<=8);for(const row of b.rows){requireOk(Array.isArray(row)&&row.length===b.rows[0].length);row.forEach(s=>text(s,500,false));}requireOk(b.rows[0].every(s=>s.trim()));break;
   case 'image':case 'file':exact(b,['type','path','label']);requireOk(typeof b.path==='string'&&path.test(b.path));text(b.label,180);break;
   case 'link':exact(b,['type','url','label']);text(b.url,1000);requireOk(https.test(b.url)&&!/[\x00-\x20\x7f]/.test(b.url));text(b.label,180);break;
   default:fail();
  }}
 }
 requireOk(count<=240&&JSON.stringify(x).length<=180000&&x.order.length===ids.size&&x.order[0]==='about'&&new Set(x.order).size===ids.size&&x.order.every(id=>ids.has(id)));
 return JSON.parse(JSON.stringify(x));
}
export function validateBuilderAssets(builder,materials){
 validateBuilder(builder);for(const t of builder.tabs)for(const b of t.blocks){if(b.type!=='file'&&b.type!=='image')continue;const m=(materials||[]).find(a=>a.path===b.path);requireOk(m&& (b.type==='image'?m.view===true&&['image/png','image/jpeg','image/webp'].includes(m.mimeType)&&/\.(png|jpg|webp)$/.test(b.path):m.download===true||m.view===true));}return true;
}
