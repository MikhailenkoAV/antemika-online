// Static metadata and useful fallback markup for every route, including no-JS crawlers.
import {site} from './site-config.mjs';
import {editorial,resolveEditorialSettings} from './editorial-settings.mjs';
export const siteOrigin=site.origin;
const brand='Антемика';
export const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s??'').trim();
export const brandedTitle=s=>{const t=clean(s)||brand;if(/^Антемика$/iu.test(t))return brand;const subject=t.replace(/^Антемика\s*[—–|·:]\s*/iu,'').replace(/\s*[—–|·]\s*Антемика$/iu,'').trim();return subject?brand+' — '+subject:brand};
const fixed=[
 ['','Независимое издательство настольных игр','Антемика — независимое издательство авторских настольных игр. Авторские игры, новые миры и истории за одним столом.'],
 ['games/','Наши игры','Каталог авторских настольных игр Антемики — от совместного повествования до карточных стратегий.'],
 ['news/','Новости','Новости издательства Антемика и обновления авторских настольных игр.'],
 ['about/','Об издательстве','Антемика — независимое издательство авторских настольных и настольных ролевых игр. Разработка, тестирование, редактура и выпуск.'],
 ['online/','ANTEMIKA ONLINE','Будущая браузерная платформа Антемики для совместной игры с друзьями.'],
 ['legal/','Правовая информация','Условия распространения, лицензии и правовые документы издательства Антемика.']
];
export function routeRecords(games=[],news=[],settings=editorial,pages=[]){
 const copy=resolveEditorialSettings(settings);
 const result=fixed.map(([route,heading,description])=>({route,heading:route===''?copy.homeHeading:heading,title:brandedTitle(route===''?copy.homeTitle:heading),description:route===''?copy.homeDescription:description,kind:'website'}));
 for(const p of pages){
  const r=result.find(r=>(r.route||'home/')===p.slug+'/');
  if(!r||!p.title||!p.heading||!p.description)throw Error('Invalid fixed page override');
  r.title=brandedTitle(p.title);r.heading=p.heading;r.description=p.description;r.body=[...Object.entries(p.blocks??{}).filter(([key])=>!(p.slug==='legal'&&clean(p.body)&&key==='docsHeading')).map(([,value])=>value),p.body??''].filter(Boolean).join('\n\n');
 }
 for(const [entries,prefix] of [[games,'games'],[news,'news']]){
  const seen=new Set();
  for(const entry of entries){
   if(typeof entry.slug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug)||seen.has(entry.slug))throw Error('Invalid route slugs');
   seen.add(entry.slug);
   const heading=clean(entry.title||entry.name),description=clean(entry.seoDescription||entry.summary||entry.desc);
   if(!heading||!description)throw Error('Missing route metadata');
   const cover=prefix==='games'&&entry.materials?.find(m=>m.view===true&&m.category==='Обложка и логотип'&&/^cms-assets\/[a-f0-9]{64}\.(png|jpg|webp)$/.test(m.path));
   result.push({route:prefix+'/'+entry.slug+'/',heading,title:brandedTitle(entry.seoTitle||heading),description,body:clean(entry.description||entry.body),kind:prefix==='news'?'article':'website',image:cover?.path});
  }
 }
 return result;
}
export function renderRoute(template,record,{notFound=false}={}){
 const esc=escapeHtml, title=esc(record.title), description=esc(record.description), heading=esc(record.heading);
 const url=siteOrigin+record.route;
 const image=siteOrigin+(record.image||'logo.webp');
 const meta=['<meta name="description" content="'+description+'">','<meta name="robots" content="'+(notFound?'noindex,follow':'index,follow')+'">'];
 if(!notFound)meta.push('<link rel="canonical" href="'+esc(url)+'">','<meta property="og:type" content="'+record.kind+'">','<meta property="og:locale" content="ru_RU">','<meta property="og:site_name" content="Антемика">','<meta property="og:title" content="'+title+'">','<meta property="og:description" content="'+description+'">','<meta property="og:url" content="'+esc(url)+'">','<meta property="og:image" content="'+esc(image)+'">','<meta name="twitter:card" content="summary">','<meta name="twitter:title" content="'+title+'">','<meta name="twitter:description" content="'+description+'">','<meta name="twitter:image" content="'+esc(image)+'">');
 if(!/<title>[^<]*<\/title>/.test(template)||!template.includes('<div id="root"></div>')||!template.includes('</head>'))throw Error('Invalid page template');
 return template.replace(/<title>[^<]*<\/title>/,()=>'<title>'+title+'</title>').replace(/<meta\s+name=["']description["'][^>]*>/gi,'').replace('</head>',()=>meta.join('')+'</head>').replace('<div id="root"></div>',()=>'<div id="root"><main id="content"><h1>'+heading+'</h1><p>'+description+'</p>'+(record.body?'<p>'+esc(record.body)+'</p>':'')+'<p><a href="'+siteOrigin+'">На главную</a> · <a href="'+siteOrigin+'games/">Наши игры</a> · <a href="'+siteOrigin+'news/">Новости</a></p></main></div>');
}
export const missingRecord={route:'',heading:'Страница не найдена',title:brandedTitle('Страница не найдена'),description:'Запрошенная страница не найдена. Вернитесь на главную страницу издательства.',kind:'website'};
export const sitemap=records=>'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+records.map(r=>'<url><loc>'+escapeHtml(siteOrigin+r.route)+'</loc></url>').join('')+'</urlset>';
