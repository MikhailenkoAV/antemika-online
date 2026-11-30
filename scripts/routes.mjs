import {mkdir,copyFile,readdir,readFile,writeFile} from 'node:fs/promises';
let model;
try{model=JSON.parse(await readFile('src/generated/cms.json','utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
if(model&&(model.schemaVersion!==1||!Array.isArray(model.games)||!Array.isArray(model.news)))throw Error('Invalid CMS model');
const games=model?model.games:await Promise.all((await readdir('src/games')).filter(f=>f.endsWith('.json')).map(async f=>JSON.parse(await readFile('src/games/'+f,'utf8'))));
function slugs(entries){const s=entries.map(g=>g.slug);if(s.some(x=>typeof x!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x))||new Set(s).size!==s.length)throw Error('Invalid route slugs');return s;}
for(const route of ['games',...slugs(games).map(s=>'games/'+s),'news',...slugs(model?.news??[]).map(s=>'news/'+s),'about','online','legal']){await mkdir('dist/'+route,{recursive:true});await copyFile('dist/index.html','dist/'+route+'/index.html');}
await copyFile('dist/index.html','dist/404.html');

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const origin='https://mikhailenkoav.github.io/antemika-online/';
for(const g of games){const file='dist/games/'+g.slug+'/index.html';let html=await readFile(file,'utf8');const title=esc((g.seoTitle||g.title||g.name)+' — Антемика'),desc=esc(g.seoDescription||g.summary||g.desc),url=origin+'games/'+g.slug+'/';html=html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+title+'</title>').replace(/<meta\s+name=["']description["'][^>]*>/gi,'').replace('</head>',()=>'<meta name="description" content="'+desc+'"><link rel="canonical" href="'+url+'"><meta property="og:title" content="'+title+'"><meta property="og:description" content="'+desc+'"><meta property="og:url" content="'+url+'"></head>').replace(/<div id="root"><\/div>/,()=>'<div id="root"><main><h1>'+esc(g.title||g.name)+'</h1><p>'+esc(g.summary||g.desc)+'</p><p>'+esc(g.description)+'</p></main></div>');await writeFile(file,html);}
await writeFile('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['','games/',...games.map(g=>'games/'+g.slug+'/'),'news/',...(model?.news??[]).map(n=>'news/'+n.slug+'/'),'about/','online/','legal/'].map(p=>'<url><loc>'+origin+p+'</loc></url>').join('')+'</urlset>');
