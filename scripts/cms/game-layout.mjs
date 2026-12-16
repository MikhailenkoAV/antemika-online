import {piValidateDrafts} from './physical-model.mjs';
import {validateQr} from './qr-model.mjs';
// Bounded plain-text game sections. No HTML, arbitrary URLs or licensing overrides.
import {validateBuilder} from './game-builder.mjs';

export function validateEditionNotice(v){
 const fail=()=>{throw Error('EDITION_NOTICE_INVALID');};
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join('|')!=='editionKey|lotKey|releaseDate|status')fail();
 if(![v.editionKey,v.lotKey].every(x=>typeof x==='string'&&x.length<=40&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x))||!['announced','released'].includes(v.status))fail();
 const d=v.releaseDate;
 if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d+'T00:00:00Z'))||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d)fail();
 return {editionKey:v.editionKey,lotKey:v.lotKey,status:v.status,releaseDate:d};
}
export function validateGameLayout(x){
 if(Buffer.byteLength(JSON.stringify(x??null),'utf8')>512*1024)throw Error('GAME_LAYOUT_INVALID');
 const notice=x&&Object.hasOwn(x,'editionNotice')?validateEditionNotice(x.editionNotice):undefined;if(notice){x={...x};delete x.editionNotice;}
 const physical=x&&Object.hasOwn(x,'physicalInfo')?piValidateDrafts(x.physicalInfo):undefined;if(physical){x={...x};delete x.physicalInfo;}
 const qr=x&&Object.hasOwn(x,'qr')?validateQr(x.qr):undefined;if(qr){x={...x};delete x.qr;}
 const fail=()=>{throw Error('GAME_LAYOUT_INVALID')};
 if(!x||typeof x!=='object'||Array.isArray(x)||!['format|schema|sections','builder|format|schema|sections'].includes(Object.keys(x).sort().join('|'))||x.schema!==1||!['unspecified','browser','pnp','physical'].includes(x.format))fail();
 const a=x.sections;if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).sort().join('|')!=='online|print|rules')fail();
 for(const [k,v] of Object.entries(a)){if(typeof v!=='string'||v.length>(k==='rules'?100000:30000)||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v))fail();}
 if(a.print.trim()&&x.format!=='pnp')fail();
 if(a.online.trim()&&x.format!=='browser')fail();
 return {schema:1,format:x.format,sections:{rules:a.rules,print:a.print,online:a.online},...(Object.hasOwn(x,'builder')?{builder:validateBuilder(x.builder)}:{}),...(qr?{qr}:{}),...(notice?{editionNotice:notice}:{}),...(physical?.length?{physicalInfo:physical}:{})};
}
