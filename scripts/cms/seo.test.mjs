import {test} from 'node:test';
import assert from 'node:assert/strict';
import {routeRecords,renderRoute,brandedTitle,missingRecord,sitemap,siteOrigin} from '../seo.mjs';
const template='<html lang="ru"><head><title>Антемика</title><meta name="description" content="old"></head><body><div id="root"></div></body></html>';
const game={slug:'sample',title:'Game',summary:'Description',seoTitle:'Game — Антемика',seoDescription:'A < B & "C"',description:'<script>bad</script>'};
test('site metadata has a unique canonical URL and title for every route',()=>{
 const records=routeRecords([game],[{slug:'news',title:'News',summary:'Summary',body:'Body'}]);assert.equal(records.length,8);
 assert.equal(new Set(records.map(r=>r.title)).size,records.length);
 for(const r of records){const html=renderRoute(template,r);assert.ok(html.includes('href="'+siteOrigin+r.route+'"'));assert.equal((html.match(/name="description"/g)||[]).length,1);assert.ok(html.includes('property="og:image"'));assert.ok(html.includes('<h1>'));assert.ok(html.includes('name="robots" content="index,follow"'));}
});
test('brand suffix and unsafe metadata are handled safely',()=>{assert.equal(brandedTitle('Game — Антемика'),'Антемика — Game');assert.equal(brandedTitle('Game | Антемика'),'Антемика — Game');assert.equal(brandedTitle('Антемика — Game'),'Антемика — Game');assert.equal(brandedTitle('Антемика'),'Антемика');const html=renderRoute(template,routeRecords([game])[6]);assert.ok(html.includes('A &lt; B &amp; &quot;C&quot;'));assert.ok(!html.includes('<script>bad'));});
test('404 cannot be indexed and has no canonical',()=>{const html=renderRoute(template,missingRecord,{notFound:true});assert.ok(html.includes('noindex,follow'));assert.ok(!html.includes('rel="canonical"'));});
test('sitemap excludes unpublished routes in empty CMS',()=>{const records=routeRecords([],[]);assert.equal(records.length,6);assert.ok(!sitemap(records).includes('games/sample/'));});
test('invalid and duplicate slugs rejected',()=>{assert.throws(()=>routeRecords([{...game,slug:'../x'}]));assert.throws(()=>routeRecords([game,game]));});
test('social preview uses only approved safe cover',()=>{const path='cms-assets/'+'a'.repeat(64)+'.webp';const material={path,view:true,category:'Обложка и логотип'};assert.equal(routeRecords([{...game,materials:[material]}])[6].image,path);assert.equal(routeRecords([{...game,materials:[{...material,view:false}]}])[6].image,undefined);});

import {resolveSite,site} from '../site-config.mjs';
test('approved deployment targets have consistent base and canonical origin',()=>{assert.deepEqual(resolveSite('github'),{base:'/antemika-online/',origin:'https://mikhailenkoav.github.io/antemika-online/'});assert.deepEqual(resolveSite('custom'),{base:'/',origin:'https://antemika-games.ru/'});assert.throws(()=>resolveSite('unknown'));assert.equal(siteOrigin,site.origin);assert.equal(new URL(site.origin).pathname,site.base);});
test('publisher name precedes every page title',()=>{const records=routeRecords([game],[{slug:'news',title:'News',summary:'Summary'}]);assert.equal(records[0].title,'Антемика — независимое издательство настольных игр');assert.ok(records.every(r=>r.title.startsWith('Антемика — ')));assert.ok(missingRecord.title.startsWith('Антемика — '));});

test('legal fallback contains six approved documents, not arbitrary internal body',()=>{
 const p={slug:'legal',title:'Правовая информация',heading:'Правовая информация',description:'Условия',blocks:{intro:'Введение',docsHeading:'Документы издательства'},body:'PRIVATE_SENTINEL_DO_NOT_EXPORT'};
 const get=x=>routeRecords([],[],undefined,[x]).find(r=>r.route==='legal/');
 const r=get(p);assert.ok(!r.body.includes('PRIVATE_SENTINEL_DO_NOT_EXPORT'));assert.equal(r.body,get({...p,body:''}).body);
 const html=renderRoute(template,r);for(const id of ['publisher','license-a','license-b','license-v','privacy','analytics-consent','privacy-2-1','privacy-3'])assert.ok(html.includes('id="'+id+'"'));
 assert.ok(!html.includes('PRIVATE_SENTINEL_DO_NOT_EXPORT'));
});
