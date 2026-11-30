export const headers=['format_id','access_type','availability','description','action_url','publish','sort_order'];
export function parseFormats(rows,dictionary){
 if(!rows.length)return [];
 if(headers.some((h,i)=>rows[0]?.[i]!==h)||(rows[0]?.[7]&&rows[0][7]!=='edition_id'))throw Error('Invalid distribution schema');
 const seen=new Set();
 return rows.slice(1).filter(r=>r.some(v=>v!==''&&v!=null&&v!==false)).map(r=>{
 const [id,access,availability,rawDescription,rawUrl,publish,rawOrder,editionId]=r;
 const key=JSON.stringify([editionId??'',id]);
 if(editionId!=null&&editionId!==''&&!/^[a-z0-9][a-z0-9._-]*$/.test(editionId))throw Error('Invalid format edition');
 const description=rawDescription??'',actionUrl=rawUrl??'',order=rawOrder==null||rawOrder===''?0:rawOrder;
 if(!dictionary.has(id)||seen.has(key))throw Error('Unknown or duplicate format');
 seen.add(key);
 if(!['free','paid','unspecified'].includes(access)||!['available','planned','unavailable','unspecified'].includes(availability)||typeof publish!=='boolean'||typeof description!=='string'||typeof actionUrl!=='string'||!Number.isFinite(order))throw Error('Invalid format values');
 if(actionUrl&&(!/^https:\/\//i.test(actionUrl)||new URL(actionUrl).protocol!=='https:'))throw Error('Invalid format URL');
 return {id,...(editionId?{editionId}:{}),label:dictionary.get(id),access,availability,description,actionUrl,publish,order};
 }).sort((a,b)=>a.order-b.order);
}
export function publicFormats(p){
 if(p.publish_formats!==true)return [];
 return (p.formats??[]).filter(f=>f.publish===true).map(({publish,actionUrl,...f})=>({...f,...(f.availability==='available'&&f.id!=='pnp'&&(f.id!=='browser'||p.online_enabled===true)&&actionUrl?{actionUrl}:{})}));
}
