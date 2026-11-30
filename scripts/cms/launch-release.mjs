// v0.15.0 release allow-list. Only public, approved content hashes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateDist} from './validate-dist.mjs';
import {siteOrigin} from '../seo.mjs';
export const launchRequest='v0.15.5 — custom domain antemika-games.ru — unchanged approved release';
export const files=[
 ['81bbb57ce1464dbf687c4406226295c0397c54fa0cac03dda96adf8402c8a857.webp',true,false],
 ['f96b569f5c296004f787941e6bf667126b258a26cd697595c009f712d96f15cf.zip',false,true,'archive'],
 ['10ea208f4aa96c6e1248fb2ae32f40dbbe7d7050b33bbf16aa6791f09e11196e.pdf',true,true,'rules'],
 ['2b95895c283547c46929cbeef0c2d9d819c1dde6f0ceecabcdb794a051759143.pdf',true,true,'other'],
 ['6483b8809bb5841d8705e9303fb2e106b54be40dae61888dfe2b8ee159d690ff.pdf',true,true,'cards'],
 ['f6fe6431fe9527e667e7069c26e773b190294b8c8c79be4be2316755bf50cfa2.pdf',true,true,'player_sheets']
];
export const legalHash='f0ed48c3aecf0218a66fb7a003825cd8654d7fc5c28b59843cd5fa1ed15f8b65';
const slug='perepletenie',newsSlug='perepletenie-edition-1-0';
export function verifyRelease(model){
 assert.equal(model.schemaVersion,1);assert.equal(model.games.length,1);assert.equal(model.news.length,1);
 const g=model.games[0],n=model.news[0];
 assert.equal(g.slug,slug);assert.equal(g.homepage,true);assert.equal(g.players,'3–5');assert.equal(g.editionVersion,'1.0');
 assert.equal(n.slug,newsSlug);assert.equal(n.date,'2026-11-30');assert.equal(n.homepage,true);assert.equal(n.related_game,slug);assert.equal((n.materials??[]).length,0);
 assert.equal(g.formats.length,1);const f=g.formats[0];assert.equal(f.id,'pnp');assert.equal(f.access,'free');assert.equal(f.availability,'available');assert.equal(f.editionId,'perepletenie-1.0');assert.equal(f.editionVersion,'1.0');
 assert.equal(g.features.length,4);assert.equal(g.printBlocks.length,20);
 assert.deepEqual(g.licenses.map(l=>l.licenseId).sort(),['ant001-a-v1.0','ant001-c-v1.0']);
 assert.ok(g.licenses.every(l=>l.document.sha256===legalHash&&l.document.url==='https://disk.yandex.ru/i/EgSIO_W7vBJRvw'&&l.effectiveDate==='2026-11-23'));
 assert.deepEqual(model.legalDocuments.map(d=>d.id).sort(),['ant001-a-v1.0','ant001-c-v1.0','ant001-v1.0']);
 assert.ok(model.legalDocuments.every(d=>d.sha256===legalHash&&d.url==='https://disk.yandex.ru/i/EgSIO_W7vBJRvw'));
 assert.equal(g.materials.length,files.length);
 for(const [name,view,download,type] of files){const m=g.materials.find(x=>x.path==='cms-assets/'+name);assert.ok(m,'Missing approved asset');assert.equal(m.view,view);assert.equal(m.download,download);assert.ok(m.description?.trim());if(type){assert.equal(m.materialType,type);assert.equal(m.version,'1.0');assert.equal(m.editionId,'perepletenie-1.0');}else assert.equal(m.category,'Обложка и логотип');}
 assert.equal([...g.materials].sort((a,b)=>a.order-b.order).filter(m=>m.formatId==='pnp')[0].materialType,'archive');
 return {games:1,news:1,assets:6,licenses:2};
}
const hash=b=>createHash('sha256').update(b).digest('hex');
async function request(url){const r=await fetch(url,{signal:AbortSignal.timeout(30000),cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return r;}
async function publicLegal(){const api='https://cloud-api.yandex.net/v1/disk/public/resources/download?'+new URLSearchParams({public_key:'https://disk.yandex.ru/i/EgSIO_W7vBJRvw'});const json=await (await request(api)).json();const b=Buffer.from(await (await request(json.href)).arrayBuffer());assert.equal(b.length,330249);assert.equal(hash(b),legalHash);console.log('Public ANT-001: SHA-256 confirmed');}
async function publicSite(){
 for(let attempt=0;attempt<12;attempt++){
  try{
   const get=path=>request(siteOrigin+path+'?release=0155-'+attempt);
   for(const path of ['','games/','news/','about/','online/','legal/','games/'+slug+'/','news/'+newsSlug+'/']){const html=await (await get(path)).text();assert.ok(html.includes('<link rel="canonical" href="'+siteOrigin+path+'">'),'Unexpected canonical URL');assert.match(html,/<title>Антемика — /);if(path==='games/'+slug+'/')assert.ok(html.includes('Переплетение'));if(path==='news/'+newsSlug+'/')assert.ok(html.includes('вышло издание 1.0'));}
   const home=await (await get('')).text();assert.ok(home.includes('favicon-48.png'));const icon=Buffer.from(await (await get('favicon-48.png')).arrayBuffer());assert.equal(hash(icon),'0d457124d528bafc0c38da328f379191495c1ae49875b799fae2acb92448b961');const map=await (await get('sitemap.xml')).text();assert.ok(map.includes('games/'+slug+'/')&&map.includes('news/'+newsSlug+'/'));assert.ok(!/pravo-na-oshibku|chudo-na-zakaz|test-news/.test(map));
   for(const [name] of files){const b=Buffer.from(await (await get('cms-assets/'+name)).arrayBuffer());assert.equal(hash(b),name.split('.')[0]);}
   for(const path of ['games/pravo-na-oshibku/','games/chudo-na-zakaz/']){const response=await fetch(siteOrigin+path+'?release=0155-'+attempt,{signal:AbortSignal.timeout(30000),cache:'no-store'});assert.equal(response.status,404);}
   await publicLegal();
   if(siteOrigin==='https://antemika-games.ru/'){
    for(const address of ['https://www.antemika-games.ru/','https://mikhailenkoav.github.io/antemika-online/','https://mikhailenkoav.github.io/antemika-online/games/'+slug+'/']){
     const response=await request(address+'?release=0155-'+attempt);const final=new URL(response.url);
     assert.equal(final.origin,'https://antemika-games.ru');assert.equal(final.pathname,address.includes('/games/')?'/games/'+slug+'/':'/');
    }
   }
   console.log({publicRoutes:8,verifiedAssets:6,privateRoutes:2,legalVerified:true,origin:siteOrigin,redirectsVerified:siteOrigin==='https://antemika-games.ru/'});return;
  }catch(e){if(attempt===11)throw e;await new Promise(r=>setTimeout(r,5000));}
 }
}
if(process.argv[2]==='--public')await publicSite();
else if(process.argv[2]==='--preflight'){
 assert.equal((await readFile('scripts/cms/publish-request.txt','utf8')).trim(),launchRequest);
 const model=JSON.parse(await readFile('src/generated/cms.json','utf8'));console.log(verifyRelease(model));console.log(await validateDist({model}));assert.equal(hash(await readFile('dist/favicon-48.png')),'0d457124d528bafc0c38da328f379191495c1ae49875b799fae2acb92448b961');assert.ok((await readFile('dist/index.html','utf8')).includes('favicon-48.png'));await publicLegal();
}
