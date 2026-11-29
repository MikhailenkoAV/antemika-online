// Approval is explicit and bound to the exact discovered revision.
export function approveMaterial(item, decision) {
 if (!item.id || !item.revision || item.status === 'missing') throw new Error('Material unavailable');
 if (decision.id !== item.id || decision.revision !== item.revision) throw new Error('Stale approval decision');
 for (const key of ['publish','view','download']) if (typeof decision[key] !== 'boolean') throw new Error('Explicit boolean decision required');
 if (!decision.publish && (decision.view || decision.download)) throw new Error('Publication required for public access');
 if (decision.publish && !decision.view && !decision.download) throw new Error('Select at least one access mode');
 return {...item,approvedRevision:item.revision,publish:decision.publish,view:decision.view,download:decision.download,status:'approved'};
}
export function revokeMaterial(item) {
 return {...item,approvedRevision:null,publish:false,view:false,download:false,status:item.status==='missing'?'missing':'pending'};
}
