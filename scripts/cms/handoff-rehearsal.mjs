// Read-only private handoff. No publication authority, no private artifacts/logs.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {allowedRoles} from './material-roles.mjs';
const sha=/^[a-f0-9]{64}$/, idPattern=/^[A-Za-z0-9_-]{1,160}$/, uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const check=(x,code)=>{if(!x)throw Error(code)};
const hash=b=>createHash('sha256').update(b).digest('hex');
const digest=v=>hash(JSON.stringify(v));
const MAX=50*1024*1024;
function exactKeys(v,keys){check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...keys].sort().join('|'),'HANDOFF_SCHEMA')}
export function verifyEnvelope(raw,{key,requestId,now=Date.now()}){
 check(typeof key==='string'&&sha.test(key)&&uuid.test(requestId),'HANDOFF_CONFIG');
 check(typeof raw==='string'&&Buffer.byteLength(raw)<=65536,'HANDOFF_SIZE');
 const envelope=JSON.parse(raw);exactKeys(envelope,['payload','mac']);
 check(typeof envelope.payload==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.payload)&&sha.test(envelope.mac),'HANDOFF_SCHEMA');
 const expected=createHmac('sha256',key).update(envelope.payload).digest();
 check(timingSafeEqual(expected,Buffer.from(envelope.mac,'hex')),'HANDOFF_SIGNATURE');
 const data=JSON.parse(Buffer.from(envelope.payload,'base64').toString('utf8'));
 exactKeys(data,['schema','requestId','created','expires','handoff']);
 const start=Date.parse(data.created),end=Date.parse(data.expires);
 check(data.schema===1&&data.requestId===requestId&&Number.isFinite(now)&&Number.isFinite(start)&&Number.isFinite(end)&&end-start===3600000&&now>=start-60000&&now<end,'HANDOFF_EXPIRED_OR_WRONG_ID');
 const h=data.handoff;
 exactKeys(h,['schema','queueRevision','due','queueHash','manifest','publicationAuthorized','passportDisplayHash','passportRows']);
 check(h.schema===1&&h.publicationAuthorized===false&&typeof h.queueRevision==='string'&&uuid.test(h.queueRevision)&&Date.parse(h.due)<=now&&sha.test(h.queueHash)&&h.queueHash===digest(h.manifest)&&sha.test(h.passportDisplayHash)&&Number.isInteger(h.passportRows)&&h.passportRows>=2&&h.passportRows<=2000,'HANDOFF_INVALID');
 const m=h.manifest;
 exactKeys(m,['schema','kind','id','ownerId','planRevision','passportToken','mode','version','author','holder','publisher','licensor','description','exclusions','licenses','files','rights']);
 check(m.schema===1&&['games','news'].includes(m.kind)&&idPattern.test(m.id)&&idPattern.test(m.ownerId)&&m.rights===true&&Array.isArray(m.files)&&m.files.length<=20&&Array.isArray(m.licenses)&&m.licenses.length<=2,'HANDOFF_MANIFEST');
 const cats=m.kind==='games'?['Обложка и логотип','Галерея','Материалы для публикации']:['Обложка','Изображения','Вложения'];
 const seen=new Set();let bytes=0;
 for(const f of m.files){exactKeys(f,['id','name','category','size','md5','sha','mime',...(Object.hasOwn(f,'role')?['role']:[])]);check(!Object.hasOwn(f,'role')||allowedRoles(m.kind,m.mode,f).includes(f.role),'HANDOFF_ROLE');check(idPattern.test(f.id)&&!seen.has(f.id)&&typeof f.name==='string'&&f.name.length>0&&cats.includes(f.category)&&Number.isInteger(f.size)&&f.size>0&&f.size<=25*1024*1024&&/^md5:[a-f0-9]{32}$/.test(f.md5)&&sha.test(f.sha),'HANDOFF_FILE');seen.add(f.id);bytes+=f.size;}
 check(bytes<=MAX,'HANDOFF_FILE_SIZE');
 for(const l of m.licenses)check(l&&['ant001-a-v1.0','ant001-c-v1.0'].includes(l.id)&&typeof l.revision==='string'&&sha.test(l.sha),'HANDOFF_LICENSE');
 return h;
}
export function normalizeDisplayRows(rows,count){check(Array.isArray(rows)&&rows.length<=count,'PASSPORT_CHANGED');return Array.from({length:count},(_,i)=>Array.from({length:3},(_,j)=>String(rows[i]?.[j]??'')));}
export async function inspectHandoffContext({requestId,key,folder,registry,token,fetcher=fetch,now=Date.now()}){
 check(uuid.test(requestId)&&idPattern.test(folder)&&idPattern.test(registry)&&typeof token==='string'&&token,'HANDOFF_CONFIG');
 async function get(url,code){const res=await fetcher(url,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(60000)});check(res.ok,code);return res;}
 const drive='https://www.googleapis.com/drive/v3/files';
 const meta=async (id,fields)=>{check(idPattern.test(id),'DRIVE_ID');return (await get(drive+'/'+id+'?'+new URLSearchParams({fields}),'DRIVE_READ')).json();};
 const rows=async(id,range,format)=>(await (await get('https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+encodeURIComponent(range)+'?'+new URLSearchParams({valueRenderOption:format}),'SHEET_READ')).json()).values??[];
 const name='request-'+requestId+'.json';
 const found=await (await get(drive+'?'+new URLSearchParams({q:"'"+folder+"' in parents and name = '"+name+"' and trashed = false",fields:'nextPageToken,files(id,name,mimeType,size,parents)',pageSize:'10'}),'HANDOFF_LOOKUP')).json();
 check(!found.nextPageToken&&found.files?.length===1,'HANDOFF_NOT_UNIQUE');
 const f=found.files[0];check(idPattern.test(f.id)&&f.name===name&&f.mimeType==='application/json'&&Number(f.size)>0&&Number(f.size)<=65536&&f.parents?.length===1&&f.parents[0]===folder,'HANDOFF_FILE_META');
 const raw=await (await get(drive+'/'+f.id+'?alt=media','HANDOFF_READ')).text();
 const h=verifyEnvelope(raw,{key,requestId,now}),m=h.manifest;
 const passport=await rows(m.id,"'Паспорт'!A1:C"+(h.passportRows+1),'FORMATTED_VALUE');
 check(digest(normalizeDisplayRows(passport,h.passportRows))===h.passportDisplayHash,'PASSPORT_CHANGED');
 const values=await rows(m.id,"'Паспорт'!A1:C"+(h.passportRows+1),'UNFORMATTED_VALUE');
 const flags=values.filter(r=>typeof r[0]==='string'&&(r[0]==='homepage'||r[0]==='online_enabled'||r[0].startsWith('publish')));
 check(flags.some(r=>r[0]==='publish')&&flags.every(r=>r[2]===false),'PASSPORT_NOT_DRAFT');
 const pmeta=await meta(m.id,'id,parents,trashed,mimeType');
 check(pmeta.trashed===false&&pmeta.mimeType==='application/vnd.google-apps.spreadsheet'&&pmeta.parents?.length===1&&pmeta.parents[0]===m.ownerId,'PASSPORT_OWNER');
 const legal=await rows(registry,"'Правовые документы'!A1:G100",'UNFORMATTED_VALUE');
 for(const l of m.licenses)check(legal.filter(r=>r[0]===l.id&&r[2]===l.revision&&r[4]===l.sha&&r[5]===true&&r[6]===true).length===1,'LICENSE_CHANGED');
 for(const file of m.files){
  const before=await meta(file.id,'id,name,parents,trashed,mimeType,size,md5Checksum');
  check(before.trashed===false&&before.name===file.name&&before.mimeType===file.mime&&Number(before.size)===file.size&&'md5:'+before.md5Checksum===file.md5&&before.parents?.length===1,'FILE_CHANGED');
  const parent=await meta(before.parents[0],'id,name,parents,trashed,mimeType');
  check(parent.trashed===false&&parent.name===file.category&&parent.mimeType==='application/vnd.google-apps.folder'&&parent.parents?.length===1&&parent.parents[0]===m.ownerId,'FILE_OWNER');
  const bytes=Buffer.from(await (await get(drive+'/'+file.id+'?alt=media','FILE_READ')).arrayBuffer());
  check(bytes.length===file.size&&hash(bytes)===file.sha&&'md5:'+createHash('md5').update(bytes).digest('hex')===file.md5,'FILE_HASH');
  const after=await meta(file.id,'id,name,parents,trashed,mimeType,size,md5Checksum');
  check(JSON.stringify(before)===JSON.stringify(after),'FILE_CHANGED');
 }
 const finalRows=await rows(m.id,"'Паспорт'!A1:C"+(h.passportRows+1),'FORMATTED_VALUE');
 check(digest(normalizeDisplayRows(finalRows,h.passportRows))===h.passportDisplayHash,'PASSPORT_CHANGED');
 const finalValues=await rows(m.id,"'Паспорт'!A1:C"+(h.passportRows+1),'UNFORMATTED_VALUE');
 check(JSON.stringify(values)===JSON.stringify(finalValues),'PASSPORT_CHANGED');
 return {handoff:h,passportRows:values};
}
export async function inspectHandoff(options){const {handoff:h}=await inspectHandoffContext(options);return {verified:true,files:h.manifest.files.length,licenses:h.manifest.licenses.length,publication:false};}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(await inspectHandoff({requestId:process.env.CMS_REQUEST_ID,key:process.env.CMS_HANDOFF_HMAC_KEY,folder:process.env.CMS_HANDOFF_FOLDER_ID,registry:process.env.CMS_REGISTRY_ID,token:process.env.CMS_ACCESS_TOKEN}));}
 catch(e){const code=typeof e.message==='string'&&/^[A-Z_]{3,60}$/.test(e.message)?e.message:'HANDOFF_CHECK_FAILED';console.error(code);process.exitCode=1;}
}
