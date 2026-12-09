import {piAssets} from './physical-model.mjs';
import {preparePackage} from './prepare-package.mjs';
import {mkdir,cp,rm,readFile,readdir} from 'node:fs/promises';
const {dir,files,bytes}=await preparePackage({token:process.env.CMS_ACCESS_TOKEN,root:process.env.CMS_ROOT_ID,registry:process.env.CMS_REGISTRY_ID});
try{
 const model=JSON.parse(await readFile(dir+'/cms.json','utf8'));
 const assets=await readdir(dir+'/assets');
 const expected=new Set();
 for(const entry of [...model.games,...model.news])for(const a of entry.materials??[]){
  if(!/^cms-assets\/[a-f0-9]{64}\.(pdf|png|jpg|webp|txt|zip|rar|mp3|ogg|wav|mp4|webm)$/.test(a.path)||(!a.view&&!a.download))throw Error('Invalid public asset');
  expected.add(a.path.slice(11));
 }
 for(const path of piAssets(model))expected.add(path.slice(11));
 if(assets.length!==expected.size||assets.some(a=>!expected.has(a)))throw Error('Unexpected public asset');
 await mkdir('src/generated',{recursive:true});
 await cp(dir+'/cms.json','src/generated/cms.json');
 await rm('public/cms-assets',{recursive:true,force:true});
 await cp(dir+'/assets','public/cms-assets',{recursive:true});
 console.log({games:model.games.length,news:model.news.length,files,bytes});
}finally{await rm(dir,{recursive:true,force:true});}
