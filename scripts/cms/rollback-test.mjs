// Build snapshot and restore rehearsal. No remote writes or deployment.
import {createHash} from 'node:crypto';
import {readdir,readFile,cp,mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
async function manifest(dir,root=dir){
 const files=[];
 for(const item of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,item.name);
  if(item.isDirectory())files.push(...await manifest(path,root));
  else if(item.isFile())files.push([relative(root,path),createHash('sha256').update(await readFile(path)).digest('hex')]);
  else throw Error('Unsupported snapshot entry');
 }
 return files.sort((a,b)=>a[0].localeCompare(b[0]));
}
const temp=await mkdtemp(join(tmpdir(),'antemika-rollback-'));
try{
 const before=await manifest('dist');assert.ok(before.some(([p])=>p==='index.html'));assert.ok(before.some(([p])=>p==='sitemap.xml'));
 await cp('dist',join(temp,'backup'),{recursive:true,errorOnExist:true});
 await writeFile(join(temp,'manifest.json'),JSON.stringify(before));
 await mkdir(join(temp,'restore'));await writeFile(join(temp,'restore','index.html'),'broken candidate');
 await rm(join(temp,'restore'),{recursive:true});
 await cp(join(temp,'backup'),join(temp,'restore'),{recursive:true});
 const after=await manifest(join(temp,'restore'));
 assert.deepEqual(after,JSON.parse(await readFile(join(temp,'manifest.json'),'utf8')));
 assert.deepEqual(await manifest('dist'),before);
 console.log('Rollback rehearsal verified '+before.length+' files by SHA-256; original dist unchanged.');
}finally{await rm(temp,{recursive:true,force:true});}
