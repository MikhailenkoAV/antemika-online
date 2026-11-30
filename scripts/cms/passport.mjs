import {parseContent} from './game-content.mjs';
import {parseFormats} from './formats.mjs';
// Read and validate CMS passports without publishing or writing data.
const common=['schema_version','title','slug','summary','publish','homepage','publish_cover','publish_gallery','publish_materials'];
const extra={game:['status','description','genre','players','age','duration','online_url','publish_specs','online_enabled'],news:['date','category','body','related_game']};
export function parsePassport(rows,type){
 if(!extra[type]||!Array.isArray(rows)||JSON.stringify(rows[0]?.slice(0,3))!==JSON.stringify(['Код поля','Параметр','Значение']))throw Error('Invalid passport schema');
 const optional=type==='game'?['edition_version','publish_formats','subtitle','cover_alt','seo_title','seo_description','publish_features','publish_print_instructions']:[];
 const keys=[...common,...extra[type]], data=Object.create(null);
 for(const row of rows.slice(1)){
  if(!row[0]){if(row.some(v=>v!=null&&v!==''))throw Error('Invalid passport row');continue;}
  const key=row[0];
  if(![...keys,...optional].includes(key)||Object.hasOwn(data,key))throw Error('Unknown or duplicate passport field');
  data[key]=row[2]??'';
 }
 if(keys.some(k=>!Object.hasOwn(data,k))||String(data.schema_version)!=='1')throw Error('Incomplete or unsupported passport');
 for(const k of keys.filter(k=>k==='publish'||k==='homepage'||k.startsWith('publish_')||k==='online_enabled')){
  if(typeof data[k]!=='boolean')throw Error('Invalid publication flag');
 }
 if(data.publish){
  for(const k of ['title','slug','summary',...(type==='game'?['status']:['date','category','body'])])if(typeof data[k]!=='string'||!data[k].trim())throw Error('Missing published field');
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug))throw Error('Invalid slug');
  if(type==='news'&&(!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||!Number.isFinite(Date.parse(data.date))||new Date(data.date).toISOString().slice(0,10)!==data.date))throw Error('Invalid news date');
  if(type==='news'&&data.related_game&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.related_game))throw Error('Invalid related game');
 }
 if(Object.hasOwn(data,'publish_formats')&&typeof data.publish_formats!=='boolean')throw Error('Invalid format publication flag');
 if(Object.hasOwn(data,'edition_version')&&typeof data.edition_version!=='string')throw Error('Invalid edition version');
 for(const k of ['publish_features','publish_print_instructions'])if(Object.hasOwn(data,k)&&typeof data[k]!=='boolean')throw Error('Invalid section flag');
 for(const k of ['subtitle','cover_alt','seo_title','seo_description'])if(Object.hasOwn(data,k)&&typeof data[k]!=='string')throw Error('Invalid text field');
 return data;
}
export async function readPassport({token,id,type,dictionary,fetcher=fetch}){
 if(!token||!id||!/^[A-Za-z0-9_-]+$/.test(id))throw Error('Invalid passport configuration');
 const url='https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+encodeURIComponent("'Паспорт'!A1:C100")+'?valueRenderOption=UNFORMATTED_VALUE';
 const r=await fetcher(url,{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)throw Error('Passport read failed: '+r.status);
 const data=parsePassport((await r.json()).values,type);
 if(type==='game'&&data.publish_formats===true){
 const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+encodeURIComponent("'Распространение'!A1:H100")+'?valueRenderOption=UNFORMATTED_VALUE';
 const response=await fetcher(endpoint,{headers:{Authorization:'Bearer '+token}});
 if(!response.ok)throw Error('Distribution read failed');
 data.formats=parseFormats((await response.json()).values??[],dictionary??new Map());
 }
 for(const [flag,sheet,kind] of [['publish_features','Особенности','features'],['publish_print_instructions','Печать и сборка','print']])if(type==='game'&&data.publish===true&&data[flag]===true){const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+encodeURIComponent("'"+sheet+"'!A1:"+(kind==='features'?'E':'G')+"1000")+'?valueRenderOption=UNFORMATTED_VALUE';const response=await fetcher(endpoint,{headers:{Authorization:'Bearer '+token}});if(!response.ok)throw Error('Content read failed');data[kind]=parseContent((await response.json()).values??[],kind);}
 return data;
}