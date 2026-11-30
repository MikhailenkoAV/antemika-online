import {test} from 'node:test';
import assert from 'node:assert/strict';
import {headers,parseFormats,publicFormats} from './formats.mjs';
const dictionary=new Map([['pnp','Print & Play'],['physical','Физическое издание'],['browser','Браузерная игра']]);
const pnp=['pnp','free','available','Description','',true,1];
const physical=['physical','paid','planned','','https://example.com',true,2];
test('multiple independent formats',()=>{const formats=parseFormats([headers,pnp,physical],dictionary);assert.equal(formats.length,2);assert.equal(formats[0].access,'free');assert.equal(formats[1].access,'paid');assert.equal(publicFormats({publish_formats:true,formats})[1].actionUrl,undefined)});
test('default deny and old passports',()=>{assert.deepEqual(publicFormats({}),[]);assert.deepEqual(publicFormats({formats:parseFormats([headers,pnp],dictionary)}),[])});
test('reject duplicate and unknown formats',()=>{assert.throws(()=>parseFormats([headers,pnp,pnp],dictionary));assert.throws(()=>parseFormats([headers,['unknown',...pnp.slice(1)]],dictionary))});
test('browser action requires online permission',()=>{const formats=parseFormats([headers,['browser','free','available','','https://example.com',true,1]],dictionary);assert.equal(publicFormats({publish_formats:true,formats})[0].actionUrl,undefined);assert.equal(publicFormats({publish_formats:true,formats,online_enabled:true})[0].actionUrl,'https://example.com')});

test('same format in two editions is independent',()=>{const h=[...headers,'edition_id'];const f=parseFormats([h,[...pnp,'e1'],[...pnp,'e2']],dictionary);assert.deepEqual(f.map(x=>x.editionId),['e1','e2']);assert.throws(()=>parseFormats([h,[...pnp,'e1'],[...pnp,'e1']],dictionary));});
