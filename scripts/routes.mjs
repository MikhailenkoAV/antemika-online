import {mkdir,copyFile,readdir,readFile} from 'node:fs/promises';
let model;
try{model=JSON.parse(await readFile('src/generated/cms.json','utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
if(model&&(model.schemaVersion!==1||!Array.isArray(model.games)||!Array.isArray(model.news)))throw Error('Invalid CMS model');
const games=model?model.games:await Promise.all((await readdir('src/games')).filter(f=>f.endsWith('.json')).map(async f=>JSON.parse(await readFile('src/games/'+f,'utf8'))));
function slugs(entries){const s=entries.map(g=>g.slug);if(s.some(x=>typeof x!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x))||new Set(s).size!==s.length)throw Error('Invalid route slugs');return s;}
for(const route of ['games',...slugs(games).map(s=>'games/'+s),'news',...slugs(model?.news??[]).map(s=>'news/'+s),'about','online','legal']){await mkdir('dist/'+route,{recursive:true});await copyFile('dist/index.html','dist/'+route+'/index.html');}
await copyFile('dist/index.html','dist/404.html');
