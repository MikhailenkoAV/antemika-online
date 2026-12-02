// Bounded plain-text game sections. No HTML, arbitrary URLs or licensing overrides.
import {validateBuilder} from './game-builder.mjs';
export function validateGameLayout(x){
 const fail=()=>{throw Error('GAME_LAYOUT_INVALID')};
 if(!x||typeof x!=='object'||Array.isArray(x)||!['format|schema|sections','builder|format|schema|sections'].includes(Object.keys(x).sort().join('|'))||x.schema!==1||!['unspecified','browser','pnp','physical'].includes(x.format))fail();
 const a=x.sections;if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).sort().join('|')!=='online|print|rules')fail();
 for(const [k,v] of Object.entries(a)){if(typeof v!=='string'||v.length>(k==='rules'?20000:8000)||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v))fail();}
 if(a.print.trim()&&x.format!=='pnp')fail();
 if(a.online.trim()&&x.format!=='browser')fail();
 return {schema:1,format:x.format,sections:{rules:a.rules,print:a.print,online:a.online},...(Object.hasOwn(x,'builder')?{builder:validateBuilder(x.builder)}:{})};
}
