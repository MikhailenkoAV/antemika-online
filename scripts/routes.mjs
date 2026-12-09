import {verifyDomainFiles} from './cms/domain-verification.mjs';
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {routeRecords,renderRoute,missingRecord,sitemap} from './seo.mjs';
let model;
try{model=JSON.parse(await readFile('src/generated/cms.json','utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
if(model&&(model.schemaVersion!==1||!Array.isArray(model.games)||!Array.isArray(model.news)))throw Error('Invalid CMS model');
const games=model?model.games:await Promise.all((await readdir('src/games')).filter(f=>f.endsWith('.json')).map(async f=>JSON.parse(await readFile('src/games/'+f,'utf8'))));
const template=await readFile('dist/index.html','utf8');
const records=routeRecords(games,model?.news??[],undefined,model?.pages??[],model?.physicalEditions??[]);
for(const record of records){
 const dir='dist/'+record.route;
 await mkdir(dir,{recursive:true});
 await writeFile(dir+'index.html',renderRoute(template,record));
}
await writeFile('dist/404.html',renderRoute(template,missingRecord,{notFound:true}));
await writeFile('dist/sitemap.xml',sitemap(records));

await verifyDomainFiles('dist');
