// Pure reconciliation. No network writes or publication.
export function reconcile(previous, discovered) {
 const old = new Map(), incoming = new Map();
 for (const [items,map] of [[previous,old],[discovered,incoming]]) {
  for (const item of items) {
   if (!item.id || map.has(item.id)) throw new Error('Missing or duplicate material ID');
   map.set(item.id,item);
  }
 }
 const result=[];
 for (const item of incoming.values()) {
  const prior=old.get(item.id);
  const same=!!prior && !!item.revision && prior.revision===item.revision && prior.ownerId===item.ownerId && prior.category===item.category;
  const approved=same && prior.approvedRevision===item.revision;
  result.push({...item,displayName:prior?.displayName??item.name,order:prior?.order??null,approvedRevision:approved?prior.approvedRevision:null,publish:approved&&prior.publish===true,view:approved&&prior.view===true,download:approved&&prior.download===true,status:approved?'approved':prior&&(!same||prior.status==='changed'||prior.status==='missing')?'changed':'pending'});
 }
 for(const prior of old.values()) if(!incoming.has(prior.id)) result.push({...prior,approvedRevision:null,publish:false,view:false,download:false,status:'missing'});
 return result;
}
export function canPublish(item,owner) {
 return !!owner && owner.id===item.ownerId && owner.publish===true && owner.materials===true && item.status==='approved' && !!item.revision && item.approvedRevision===item.revision && item.publish===true;
}
