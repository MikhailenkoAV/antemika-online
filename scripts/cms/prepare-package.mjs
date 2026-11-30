import {buildPublicModel} from './public-model.mjs';
import {exportApprovedBinary} from './export-binary.mjs';
import {mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
export async function preparePackage({token,root,registry,fetcher=fetch}){
 const initial=await buildPublicModel({token,root,registry,fetcher});
 const dir=await mkdtemp(join(tmpdir(),'antemika-cms-'));
 try{
  await mkdir(join(dir,'assets'));
  const manifest=[];let total=0;
  for(const file of initial.selected){
   if(['application/zip','application/vnd.rar'].includes(file.mimeType)&&(!file.download||file.view))throw Error('Archives require download-only permission');
   const asset=await exportApprovedBinary({file,token,fetcher});
   total+=asset.bytes.length;
   if(total>100*1024*1024)throw Error('Package exceeds size limit');
   await writeFile(join(dir,'assets',asset.filename),asset.bytes);
   manifest.push({file,asset:{path:'cms-assets/'+asset.filename,name:file.displayName,mimeType:file.mimeType,view:file.view,download:file.download}});
  }
  const final=await buildPublicModel({token,root,registry,fetcher});
  const signature=x=>JSON.stringify({model:x.model,owners:[...x.owners].sort((a,b)=>a.id.localeCompare(b.id)),selected:[...x.selected].sort((a,b)=>a.id.localeCompare(b.id))});
  if(signature(initial)!==signature(final))throw Error('CMS changed during preparation');
  // Resolve ownership privately; never expose Drive identifiers.
  const owners=new Map(final.owners.map(o=>[o.id,o]));
  for(const {file,asset} of manifest){
   const owner=owners.get(file.ownerId);
   if(!owner||owner.publish!==true)throw Error('Owner unavailable');
   const entry=(owner.type==='game'?final.model.games:final.model.news).find(e=>e.slug===owner.slug);
   if(!entry)throw Error('Owner not in public model');
   (entry.materials??=[]).push({...asset,category:file.category,size:file.size,...(typeof file.order==='number'&&Number.isFinite(file.order)?{order:file.order}:{}),...(file.description?{description:file.description}:{}),...(file.altText?{altText:file.altText}:{}),...(file.caption?{caption:file.caption}:{}),...(file.formatId?{formatId:file.formatId,materialType:file.materialType,editionId:file.editionId,version:entry.formats?.find(f=>f.id===file.formatId&&f.editionId===file.editionId)?.editionVersion}:{})});
  }
  await writeFile(join(dir,'cms.json'),JSON.stringify(final.model));
  return {dir,files:manifest.length,bytes:total};
 }catch(e){await rm(dir,{recursive:true,force:true});throw e;}
}
