export const documentHeaders=['license_id','title','revision','url','sha256','current','publish'];
export const editionHeaders=['edition_id','edition_version','author','copyright_holder','publisher','licensor','publish'];
export const licenseHeaders=['edition_id','format_id','license_id','effective_date','exclusions','notice','publish'];
function rows(input,headers){
 if(headers.some((h,i)=>input[0]?.[i]!==h))throw Error('Invalid legal schema');
 return input.slice(1).filter(r=>r.some(v=>v!==null&&v!==undefined&&v!==''&&v!==false));
}
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const identifier=v=>nonempty(v)&&/^[a-z0-9][a-z0-9._-]*$/.test(v);
function unique(map,id,value){if(!identifier(id)||map.has(id))throw Error('Invalid or duplicate legal ID');map.set(id,value);}
export function parseDocuments(input){
 const result=new Map();
 for(const [id,title,revision,url,sha256,current,publish] of rows(input,documentHeaders)){
 if(![title,revision,url,sha256].every(nonempty)||!/^https:\/\//.test(url)||!/^[a-f0-9]{64}$/.test(sha256)||typeof current!=='boolean'||typeof publish!=='boolean')throw Error('Invalid legal document');
 unique(result,id,{id,title,revision,url,sha256,current,publish});
 }
 return result;
}
export function parseEditionLicenses(editionRows,licenseRows,documents,formats){
 const editions=new Map(), notices=[], seen=new Set();
 for(const [id,version,author,copyrightHolder,publisher,licensor,publish] of rows(editionRows,editionHeaders)){
 if(![version,author,copyrightHolder,publisher,licensor].every(nonempty)||typeof publish!=='boolean')throw Error('Incomplete edition');
 unique(editions,id,{id,version,author,copyrightHolder,publisher,licensor,publish});
 }
 for(const [editionId,formatId,licenseId,effectiveDate,exclusions,notice,publish] of rows(licenseRows,licenseHeaders)){
 const key=JSON.stringify([editionId,formatId,licenseId]),edition=editions.get(editionId),doc=documents.get(licenseId);
 if(seen.has(key)||!edition||!formats.has(formatId)||!doc||typeof publish!=='boolean'||!nonempty(exclusions)||!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)||!Number.isFinite(Date.parse(effectiveDate))||new Date(effectiveDate).toISOString().slice(0,10)!==effectiveDate||typeof (notice??'')!=='string')throw Error('Invalid license assignment');
 seen.add(key);
 if(publish&&edition.publish&&doc.publish&&effectiveDate<=new Date().toISOString().slice(0,10))notices.push({editionId,formatId,licenseId,effectiveDate,exclusions,notice:notice??'',edition:{id:edition.id,version:edition.version,author:edition.author,copyrightHolder:edition.copyrightHolder,publisher:edition.publisher,licensor:edition.licensor},document:{id:doc.id,title:doc.title,revision:doc.revision,url:doc.url,sha256:doc.sha256}});
 }
 return notices;
}
export function hasLicense(notices,editionId,formatId){return !!editionId&&!!formatId&&notices.some(n=>n.editionId===editionId&&n.formatId===formatId&&(/^ant001-a-v/.test(n.licenseId)||(/^ant001-b-v/.test(n.licenseId)&&formatId!=='pnp')));}
