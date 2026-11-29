import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const txt='cms-assets/'+'a'.repeat(64)+'.txt', zip='cms-assets/'+'b'.repeat(64)+'.zip', img='cms-assets/'+'c'.repeat(64)+'.png';
const materials=[{path:txt,name:'Read only',mimeType:'text/plain',view:true,download:false,category:'Материалы для публикации'},{path:zip,name:'Download only',mimeType:'application/zip',view:false,download:true,category:'Материалы для публикации'},{path:img,name:'Gallery image',mimeType:'image/png',view:true,download:true,category:'Галерея'}];
await mkdir('src/generated',{recursive:true});await mkdir('public/cms-assets',{recursive:true});
await writeFile('src/generated/cms.json',JSON.stringify({schemaVersion:1,games:[{type:'game',slug:'viewer-test',title:'Viewer test',summary:'Test',status:'Test',homepage:true,materials}],news:[]}));
await writeFile('public/'+txt,'Viewer test content');
await writeFile('public/'+zip,Buffer.from('504b0506000000000000000000000000000000000000','hex'));
await writeFile('public/'+img,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64'));
await new Promise((resolve,reject)=>{const p=spawn('npm',['run','build'],{stdio:'inherit'});p.on('exit',c=>c===0?resolve():reject(Error('Build failed')));p.on('error',reject)});
const server=spawn('npx',['vite','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit'});
let browser;
try{
 const url='http://127.0.0.1:4173/antemika-online/games/viewer-test/';
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,200));}
 browser=await chromium.launch();
 for(const viewport of [{width:1280,height:800},{width:375,height:812}]){
  const page=await browser.newPage({viewport});
  await page.goto(url);
  const read=page.locator('.material-item').filter({hasText:'Read only'});
  assert.equal(await read.getByRole('link',{name:'Скачать'}).count(),0);
  await read.getByRole('button',{name:'Просмотр',exact:true}).click();
  await page.getByText('Viewer test content',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Закрыть'}).click();
  const download=page.locator('.material-item').filter({hasText:'Download only'});
  assert.equal(await download.getByRole('button',{name:'Просмотр'}).count(),0);
  assert.equal(await download.getByRole('link',{name:'Скачать'}).count(),1);
  await page.getByRole('button',{name:'Открыть Gallery image'}).click();
  await page.locator('dialog[open] .material-full').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.close();
 }
}finally{await browser?.close();server.kill();}
