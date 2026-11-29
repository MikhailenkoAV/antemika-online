// Read and validate CMS passports without publishing or writing data.
const common=['schema_version','title','slug','summary','publish','homepage','publish_cover','publish_gallery','publish_materials'];
const extra={game:['status','description','genre','players','age','duration','online_url','publish_specs','online_enabled'],news:['date','category','body','related_game']};
export function parsePassport(rows,type){
 if(!extra[type]||!Array.isArray(rows)||JSON.stringify(rows[0]?.slice(0,3))!==JSON.stringify(['Код поля','Параметр','Значение']))throw Error('Invalid passport schema');
 const keys=[...common,...extra[type]], data=Object.create(null);
 for(const row of rows.slice(1)){
  if(!row[0]){if(row.some(v=>v!=null&&v!==''))throw Error('Invalid passport row');continue;}
  const key=row[0];
  if(!keys.includes(key)||Object.hasOwn(data,key))throw Error('Unknown or duplicate passport field');
  data[key]=row[2]??'';
 }
 if(keys.some(k=>!Object.hasOwn(data,k))||String(data.schema_version)!=='1')throw Error('Incomplete or unsupported passport');
 for(const k of keys.filter(k=>k==='publish'||k==='homepage'||k.startsWith('publish_')||k==='online_enabled')){
  if(typeof data[k]!=='boolean')throw Error('Invalid publication flag');
 }
 if(data.publish){
  for(const k of ['title','slug','summary',...(type==='game'?['status']:['date','category','body'])])if(typeof data[k]!=='string'||!data[k].trim())throw Error('Missing published field');
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug))throw Error('Invalid slug');
 }
 return data;
}
export async function readPassport({token,id,type,fetcher=fetch}){
 if(!token||!id||!/^[A-Za-z0-9_-]+$/.test(id))throw Error('Invalid passport configuration');
 const url='https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+encodeURIComponent("'Паспорт'!A1:C100")+'?valueRenderOption=UNFORMATTED_VALUE';
 const r=await fetcher(url,{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)throw Error('Passport read failed: '+r.status);
 return parsePassport((await r.json()).values,type);
}
