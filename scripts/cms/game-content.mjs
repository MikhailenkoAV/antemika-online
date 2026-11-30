const schemas={features:['feature_id','title','description','sort_order','publish'],print:['block_id','edition_id','format_id','block_type','content','sort_order','publish']};
const str=x=>typeof x==='string'&&x.trim().length>0&&x.length<=20000;
const id=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,99}$/.test(x);
const editionIdValid=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9._-]{0,99}$/.test(x);
export function parseContent(rows,kind){
 const h=schemas[kind];if(!h||JSON.stringify(rows[0])!==JSON.stringify(h))throw Error('Invalid content header');
 const seen=new Set(),out=[];
 for(const row of rows.slice(1)){if(!row.some((x,i)=>x!==''&&x!=null&&!(i===h.length-1&&x===false)))continue;
 const [key,...v]=row;const order=row[h.length-2],publish=row[h.length-1];
 if(!id(key)||seen.has(key)||typeof order!=='number'||!Number.isFinite(order)||typeof publish!=='boolean')throw Error('Invalid content row');seen.add(key);
 if(kind==='features'){if(!str(v[0])||!str(v[1]))throw Error('Invalid feature');if(publish)out.push({id:key,title:v[0],description:v[1],order});continue;}
 const [editionId,formatId,type,raw]=v;if(!editionIdValid(editionId)||formatId!=='pnp'||!str(raw))throw Error('Invalid print block');
 let content=raw;
 if(['list','ordered_list','table','link'].includes(type)){content=JSON.parse(raw);if(type==='link'){if(!str(content?.label)||typeof content.url!=='string'||!/^https:\/\//.test(content.url))throw Error('Invalid link');}else if(type==='table'){if(!Array.isArray(content)||!content.length||!Array.isArray(content[0])||!content[0].length||!content.every(r=>Array.isArray(r)&&r.length===content[0].length&&r.every(str)))throw Error('Invalid table');}else if(!Array.isArray(content)||!content.length||!content.every(str))throw Error('Invalid list');}
 else if(!['heading','paragraph','note'].includes(type))throw Error('Invalid block type');
 if(publish)out.push({id:key,editionId,formatId,type,content,order});
 }return out.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
}
