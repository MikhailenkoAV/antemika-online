// ANTEMIKA QR schema 1. Pure validator, shared by Apps Script and Node. No I/O.
const QR_CATEGORY='QR-материалы';
const QR_ORIGIN='https://antemika-games.ru/';
const QR_SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const QR_PATH=/^cms-assets\/[a-f0-9]{64}\.(pdf|png|jpg|webp|zip)$/;
function qrCheck(v,c){if(!v)throw Error('QR_'+c);}
function qrExact(v,keys){qrCheck(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===keys.slice().sort().join('|'),'SCHEMA');}
function qrString(v,max,required=false){qrCheck(typeof v==='string'&&v.length<=max&&(!required||!!v.trim())&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v),'TEXT');return v;}
function qrSlug(v){qrCheck(typeof v==='string'&&v.length<=80&&QR_SLUG.test(v),'SLUG');return v;}
function qrDate(v){qrCheck(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v,'DATE');return v;}
function qrPath(v,pdf=false){qrCheck(typeof v==='string'&&QR_PATH.test(v)&&(!pdf||v.endsWith('.pdf')),'PATH');return v;}
function qrLink(v){qrCheck(typeof v==='string'&&v.length<=2048&&/^https:\/\/[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?(?::[0-9]{1,5})?(?:[/?#][^\s\\<>"']*)?$/.test(v)&&!/[\x00-\x20\x7f]/.test(v),'URL');return v;}
function qrRevision(r){qrExact(r,['path','version','revision','date','publishedDate','stage','compatibility']);qrPath(r.path,true);qrString(r.version,80,true);qrString(r.revision,80);qrDate(r.date);qrDate(r.publishedDate);qrCheck(['test','release'].includes(r.stage),'STAGE');qrString(r.compatibility,4000);return {...r};}
function validateQr(q){
 qrCheck(q&&typeof q.enabled==='boolean'&&q.schema===1,'SCHEMA');
 qrExact(q,q.enabled?['schema','slug','aliases','enabled','title','description','rights','rules','archives','extras']:['schema','slug','aliases','enabled']);qrSlug(q.slug);qrCheck(Array.isArray(q.aliases)&&q.aliases.every(x=>typeof x==='string'&&x!==q.slug&&qrSlug(x))&&new Set(q.aliases).size===q.aliases.length,'ALIASES');
 if(!q.enabled)return {schema:1,slug:q.slug,aliases:[...q.aliases],enabled:false};
 qrString(q.title,180,true);qrString(q.description,10000);qrString(q.rights,1000,true);const rules=qrRevision(q.rules);
 qrCheck(Array.isArray(q.archives)&&Array.isArray(q.extras),'LIST');const archives=q.archives.map(qrRevision),seen=new Set();for(const r of [rules,...archives]){const k=r.version+'\n'+r.revision;qrCheck(!seen.has(k),'REVISION_DUPLICATE');seen.add(k);}qrCheck(new Set([rules,...archives].map(x=>x.path)).size===1+archives.length,'FILE_DUPLICATE');
 const extras=q.extras.map(e=>{qrExact(e,['type','title','text','path','url']);qrCheck(['memo','faq','instruction','errata','video','other'].includes(e.type),'EXTRA');qrString(e.title,180,true);qrString(e.text,30000);qrCheck(typeof e.path==='string'&&typeof e.url==='string'&&(!!e.text.trim()||!!e.path||!!e.url),'EXTRA');if(e.path)qrPath(e.path);if(e.url)qrLink(e.url);return {...e};});
 return {schema:1,slug:q.slug,aliases:[...q.aliases],enabled:true,title:q.title,description:q.description,rights:q.rights,rules,archives,extras};
}
// Private drafts may be incomplete; release validation is deliberately stricter.
function validateQrDraft(q){
 if(!q?.enabled)return validateQr(q);
 qrExact(q,['schema','slug','aliases','enabled','title','description','rights','rules','archives','extras']);qrCheck(q.schema===1&&q.enabled===true,'SCHEMA');qrSlug(q.slug);qrCheck(Array.isArray(q.aliases)&&q.aliases.every(x=>x!==q.slug&&qrSlug(x))&&new Set(q.aliases).size===q.aliases.length,'ALIASES');qrString(q.title,180);qrString(q.description,10000);qrString(q.rights,1000);
 const rev=r=>{qrExact(r,['path','version','revision','date','publishedDate','stage','compatibility']);if(r.path)qrPath(r.path,true);else qrCheck(r.path==='','PATH');qrString(r.version,80);qrString(r.revision,80);for(const d of [r.date,r.publishedDate])if(d)qrDate(d);else qrCheck(d==='','DATE');qrCheck(['test','release'].includes(r.stage),'STAGE');qrString(r.compatibility,4000);};
 rev(q.rules);qrCheck(Array.isArray(q.archives)&&Array.isArray(q.extras),'LIST');q.archives.forEach(rev);for(const e of q.extras){qrExact(e,['type','title','text','path','url']);qrCheck(['memo','faq','instruction','errata','video','other'].includes(e.type),'EXTRA');qrString(e.title,180);qrString(e.text,30000);if(e.path)qrPath(e.path);else qrCheck(e.path==='','PATH');if(e.url)qrLink(e.url);else qrCheck(e.url==='','URL');}return JSON.parse(JSON.stringify(q));
}
function qrReferences(q){return !q?.enabled?new Set():new Set([q.rules.path,...q.archives.map(x=>x.path),...q.extras.map(x=>x.path).filter(Boolean)]);}
// A published revision's identity is immutable; compatibility notes remain editorial text.
function qrSameRevision(a,b){return !!a&&!!b&&['path','version','revision','date','publishedDate','stage'].every(k=>a[k]===b[k]);}
function qrRetainsHistory(a,b){return !!a?.enabled&&!!b?.enabled&&[a.rules,...a.archives].every(r=>[b.rules,...b.archives].some(x=>qrSameRevision(r,x)));}
function qrValidateTransition(old,next){
 if(!old){if(next)validateQr(next);return;}
 qrCheck(next,'RESERVED');const a=validateQr(old),b=validateQr(next);const names=new Set([b.slug,...b.aliases]);for(const n of [a.slug,...a.aliases])qrCheck(names.has(n),'PERMANENT_URL');
 // The old printed link stays reserved. Changing the canonical slug must keep an alias.
 if(a.enabled&&b.enabled){
  // Retain every previously archived document on ordinary updates, not only the most recent predecessor.
  for(const r of a.archives)qrCheck(b.archives.some(x=>qrSameRevision(r,x)),'KEEP_ARCHIVE');
  if(a.rules.path!==b.rules.path){qrCheck(a.rules.version!==b.rules.version||a.rules.revision!==b.rules.revision,'RULES_VERSION');qrCheck(b.archives.some(x=>qrSameRevision(x,a.rules)),'KEEP_PREVIOUS');}
  else qrCheck(qrSameRevision(a.rules,b.rules),'REVISION_IDENTITY');
 }
}
function qrValidateGame(entry){
 const q=entry.pageLayout?.qr,materials=entry.materials??[],byPath=new Map(materials.map(m=>[m.path,m]));
 qrCheck(byPath.size===materials.length,'MATERIAL_DUPLICATE');if(q)validateQr(q);const refs=qrReferences(q);
 for(const a of materials.filter(m=>m.category===QR_CATEGORY)){qrCheck(q?.enabled&&refs.has(a.path)&&!a.editionId&&!a.formatId,'PRIVATE_ASSET');}
 if(!q?.enabled)return;
 for(const r of [q.rules,...q.archives]){const a=byPath.get(r.path);qrCheck(a&&a.mimeType==='application/pdf'&&a.view===true&&a.download===true,'RULES_FILE');}
 for(const e of q.extras){if(e.path){const a=byPath.get(e.path);qrCheck(a&&(a.view===true||a.download===true),'EXTRA_FILE');}}
 for(const t of entry.pageLayout?.builder?.tabs??[])for(const b of t.blocks??[])if(b.path)qrCheck(byPath.get(b.path)?.category!==QR_CATEGORY,'BUILDER_PRIVATE_ASSET');
}
function qrValidateModel(model){
 const names=new Set(),privateAssets=new Set(),publicAssets=new Set();
 for(const g of model.games??[]){qrValidateGame(g);const q=g.pageLayout?.qr;if(q)for(const s of [q.slug,...q.aliases]){qrCheck(!names.has(s),'SLUG_COLLISION');names.add(s);}for(const a of g.materials??[]){if(a.category===QR_CATEGORY){qrCheck(!privateAssets.has(a.path),'PRIVATE_ASSET_SHARED');privateAssets.add(a.path);}else publicAssets.add(a.path);}}
 for(const x of [...(model.news??[]),...(model.pages??[])])for(const a of x.materials??[]){qrCheck(a.category!==QR_CATEGORY,'PRIVATE_ASSET_OWNER');publicAssets.add(a.path);}for(const p of privateAssets)qrCheck(!publicAssets.has(p),'PRIVATE_ASSET_SHARED');return true;
}
function qrValidateModelTransition(before,after){qrValidateModel(after);for(const g of before.games??[]){const old=g.pageLayout?.qr;if(old){const next=after.games.find(x=>x.slug===g.slug);qrCheck(next,'RESERVED_GAME');qrValidateTransition(old,next.pageLayout?.qr);}}}
function qrApplyToGame(entry,old,additions=[]){
 const q=entry.pageLayout?.qr;qrValidateTransition(old?.pageLayout?.qr,q);const refs=qrReferences(q);for(const a of additions)if(a.category===QR_CATEGORY)qrCheck(q?.enabled&&refs.has(a.path),'UNSELECTED_ASSET');
 const result={...entry,materials:(entry.materials??[]).filter(a=>a.category!==QR_CATEGORY||refs.has(a.path))};qrValidateGame(result);return result;
}
function qrUrl(slug){return QR_ORIGIN+'qr/'+qrSlug(slug);}

export {QR_CATEGORY,QR_ORIGIN,validateQr,validateQrDraft,qrSameRevision,qrRetainsHistory,qrReferences,qrValidateTransition,qrValidateGame,qrValidateModel,qrValidateModelTransition,qrApplyToGame,qrUrl};
