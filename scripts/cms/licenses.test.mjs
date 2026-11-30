import {test} from 'node:test';
import assert from 'node:assert/strict';
import {documentHeaders,editionHeaders,licenseHeaders,parseDocuments,parseEditionLicenses,hasLicense} from './licenses.mjs';
const doc=['ant001-a-v1.0','Test license','1.0','https://example.com/archive.pdf','a'.repeat(64),true,true];
const edition=['edition-1','1.0','Author','Holder','Publisher','Licensor',true];
const license=['edition-1','pnp',doc[0],'2026-11-23','None','Notice',true];
const formats=new Map([['pnp','Print & Play'],['physical','Physical']]);
const parse=(d=doc,e=edition,l=license)=>parseEditionLicenses([editionHeaders,e],[licenseHeaders,l],parseDocuments([documentHeaders,d]),formats);
test('license scoped to edition and format',()=>{const n=parse();assert.equal(hasLicense(n,'edition-1','pnp'),true);assert.equal(hasLicense(n,'edition-2','pnp'),false);assert.equal(hasLicense(n,'edition-1','physical'),false)});
test('unpublished document, edition or assignment denies access',()=>{for(const n of [parse([...doc.slice(0,6),false]),parse(doc,[...edition.slice(0,6),false]),parse(doc,edition,[...license.slice(0,6),false])])assert.equal(n.length,0)});
test('invalid hash and incomplete rights rejected',()=>{assert.throws(()=>parseDocuments([documentHeaders,[...doc.slice(0,4),'bad',true,true]]));assert.throws(()=>parse(doc,[...edition.slice(0,5),'',true]))});
test('invalid dates and exclusions rejected',()=>{assert.throws(()=>parse(doc,edition,[...license.slice(0,3),'2026-02-30',...license.slice(4)]));assert.throws(()=>parse(doc,edition,[...license.slice(0,4),'',...license.slice(5)]))});
test('archived document remains applicable',()=>{assert.equal(parse([...doc.slice(0,5),false,true]).length,1)});

test('fan policy alone cannot authorize distribution',()=>{const d=['ant001-c-v1.0',...doc.slice(1)];assert.equal(hasLicense(parse(d,edition,[...license.slice(0,2),d[0],...license.slice(3)]),'edition-1','pnp'),false)});
test('future license is not effective',()=>{assert.equal(parse(doc,edition,[...license.slice(0,3),'2099-01-01',...license.slice(4)]).length,0)});
