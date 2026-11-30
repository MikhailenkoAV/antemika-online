import {parseDocuments,parseEditionLicenses,hasLicense} from './licenses.mjs';
import {loadOwners,publicOwners} from './load.mjs';
import {selectMaterials} from './select-materials.mjs';
export async function buildPublicModel({token,root,registry,fetcher=fetch}){
 if(!registry||!/^[A-Za-z0-9_-]+$/.test(registry))throw Error('Invalid registry ID');
 async function readTab(range,sheetId=registry){
 const response=await fetcher('https://sheets.googleapis.com/v4/spreadsheets/'+sheetId+'/values/'+encodeURIComponent(range)+'?valueRenderOption=UNFORMATTED_VALUE',{headers:{Authorization:'Bearer '+token}});
 if(!response.ok)throw Error('CMS reference read failed');
 return (await response.json()).values??[];
 }
 const dictionaryRows=await readTab("'Форматы'!A1:B100");
 if(dictionaryRows[0]?.join('|')!=='format_id|label')throw Error('Invalid format dictionary');
 const dictionary=new Map();
 for(const [id,label] of dictionaryRows.slice(1)){if(!id&&!label)continue;if(typeof id!=='string'||!/^[a-z][a-z0-9_]*$/.test(id)||typeof label!=='string'||!label.trim()||dictionary.has(id))throw Error('Invalid dictionary entry');dictionary.set(id,label);}
 const found=await loadOwners({token,root,dictionary,fetcher});
 const documents=parseDocuments(await readTab("'Правовые документы'!A1:G100"));
 const legalByOwner=new Map();
 for(const owner of found.owners){
 if(owner.type!=='game'||!owner.publish||owner.passport.publish_formats!==true)continue;
 const notices=parseEditionLicenses(await readTab("'Издания'!A1:G100",owner.passportId),await readTab("'Лицензирование'!A1:G100",owner.passportId),documents,dictionary);
 legalByOwner.set(owner.id,notices);
 }
 const url='https://sheets.googleapis.com/v4/spreadsheets/'+registry+'/values/'+encodeURIComponent('Материалы!A1:S')+'?valueRenderOption=UNFORMATTED_VALUE';
 const r=await fetcher(url,{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)throw Error('Registry read failed');
 const rows=(await r.json()).values??[];
 const headers=['ID файла','Тип владельца','ID папки владельца','Название владельца','Имя файла','Название на сайте','Категория','Версия','MIME-тип','Размер, байт','Редакция обнаружена','Редакция утверждена','Опубликовать','Просмотр','Скачивание','Порядок','Статус','Последняя проверка','Ошибка'];
 if(headers.some((h,i)=>rows[0]?.[i]!==h))throw Error('Invalid registry schema');
 const approvals=rows.slice(1).filter(row=>row.some((v,i)=>v!=null&&v!==''&&!(i>=12&&i<=14&&v===false))).map(row=>({id:row[0],type:row[1],ownerId:row[2],displayName:row[5],category:row[6],revision:row[10],approvedRevision:row[11],publish:row[12],view:row[13],download:row[14],order:row[15],status:row[16]}));
 const bindingRows=await readTab("'Привязки материалов'!A1:F1000");
 if(bindingRows[0]?.slice(0,5).join('|')!=='file_id|owner_id|revision|format_id|material_type'||(bindingRows[0]?.[5]&&bindingRows[0][5]!=='edition_id'))throw Error('Invalid binding schema');
 const bindings=new Map();
 for(const [id,ownerId,revision,formatId,materialType,editionId] of bindingRows.slice(1)){
 if(!id&&!ownerId&&!revision&&!formatId&&!materialType)continue;
 if(!id||!ownerId||!revision||!dictionary.has(formatId)||!['rules','cards','player_sheets','boards','reference','components','archive','other'].includes(materialType)||bindings.has(id))throw Error('Invalid material binding');
 bindings.set(id,{ownerId,revision,formatId,materialType,editionId});
 }
 const metadataRows=await readTab("'Описания материалов'!A1:F1000").catch(()=>null);
 const metadata=new Map();
 if(metadataRows){if(metadataRows[0]?.join('|')!=='file_id|revision|description|alt_text|caption|publish')throw Error('Invalid metadata header');for(const [id,revision,description='',altText='',caption='',publish=false] of metadataRows.slice(1)){if(!id&&!revision)continue;if(typeof id!=='string'||typeof revision!=='string'||metadata.has(id)||typeof publish!=='boolean'||![description,altText,caption].every(x=>typeof x==='string'&&x.length<=10000))throw Error('Invalid metadata');metadata.set(id,{revision,description,altText,caption,publish});}}
 const selected=selectMaterials({...found,registry:approvals}).flatMap(f=>{
 const b=bindings.get(f.id);if(!b)return f.type==='game'&&f.category==='Материалы для публикации'?[]:[f];
 if(b.ownerId!==f.ownerId||b.revision!==f.revision)return [];
 const owner=found.owners.find(o=>o.id===f.ownerId);
 const format=owner?.passport?.formats?.find(x=>x.id===b.formatId&&x.editionId===b.editionId&&x.publish===true);
 if(owner?.passport?.publish_formats!==true||!format||format.availability!=='available')return [];
 const notices=legalByOwner.get(f.ownerId)??[];
 const matching=notices.filter(n=>n.formatId===b.formatId&&n.editionId===b.editionId);
 const editions=new Set(matching.map(n=>n.editionId));
 if(editions.size!==1||!hasLicense(matching,matching[0]?.editionId,b.formatId))return [];
 return [{...f,formatId:b.formatId,materialType:b.materialType,editionId:b.editionId}];
 });
 const coverOwners=new Set();for(const f of selected.filter(f=>['Обложка и логотип','Обложка'].includes(f.category)&&f.view&&['image/png','image/jpeg','image/webp'].includes(f.mimeType))){if(coverOwners.has(f.ownerId))throw Error('Multiple approved covers for one owner');coverOwners.add(f.ownerId);}
 const enriched=selected.map(f=>{const m=metadata.get(f.id);return m?.publish===true&&m.revision===f.revision?{...f,description:m.description,altText:m.altText,caption:m.caption}:f;});
 const entries=publicOwners(found.owners).map(entry=>{
 if(entry.type!=='game')return entry;
 const owner=found.owners.find(o=>o.type==='game'&&o.passport.slug===entry.slug);
 const licenses=legalByOwner.get(owner.id)??[];
 const formats=(entry.formats??[]).filter(f=>f.editionId&&hasLicense(licenses,f.editionId,f.id)).map(f=>({...f,editionVersion:licenses.find(n=>n.editionId===f.editionId)?.edition.version}));
 return {...entry,formats,printBlocks:owner.passport.publish_print_instructions===true?(owner.passport.print??[]).filter(b=>formats.some(f=>f.id===b.formatId&&f.editionId===b.editionId&&f.availability==='available')):[],licenses:licenses.filter(n=>formats.some(f=>f.editionId===n.editionId&&f.id===n.formatId))};
 });
 // Material IDs remain internal until verified asset export is implemented.
 return {model:{schemaVersion:1,legalDocuments:[...documents.values()].filter(d=>d.publish).map(({publish,...d})=>d),games:entries.filter(x=>x.type==='game'),news:entries.filter(x=>x.type==='news')},selected:enriched,owners:found.owners.map(o=>({id:o.id,type:o.type,slug:o.passport.slug,publish:o.publish}))};
}
