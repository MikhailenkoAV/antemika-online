import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const txt='cms-assets/'+'a'.repeat(64)+'.txt', zip='cms-assets/'+'b'.repeat(64)+'.zip', img='cms-assets/'+'c'.repeat(64)+'.png';
const pdf='cms-assets/'+'d'.repeat(64)+'.pdf';
const materials=[{path:pdf,name:'PDF test',mimeType:'application/pdf',view:true,download:false,category:'Материалы для публикации'},{path:txt,name:'Read only',mimeType:'text/plain',view:true,download:false,category:'Материалы для публикации'},{path:zip,name:'Download only',mimeType:'application/zip',view:false,download:true,category:'Материалы для публикации'},{path:img,name:'Gallery image',mimeType:'image/png',view:true,download:true,category:'Галерея'}];
await mkdir('src/generated',{recursive:true});await mkdir('public/cms-assets',{recursive:true});
await writeFile('src/generated/cms.json',JSON.stringify({schemaVersion:1,games:[{type:'game',slug:'viewer-test',title:'Viewer test',summary:'Test',status:'Test',homepage:true,players:'3–5',description:'Full game description',printBlocks:[{id:'p1',editionId:'e1',formatId:'pnp',type:'table',content:[['Компонент','Бумага'],['Карты','A4']],order:1}],licenses:[{editionId:'e1',formatId:'pnp',licenseId:'ant001-a-v1.0',effectiveDate:'2026-11-23',exclusions:'отсутствуют',notice:'Test license notice',edition:{id:'e1',version:'1.0',author:'Author',copyrightHolder:'Holder',publisher:'Publisher',licensor:'Licensor'},document:{id:'ant001-a-v1.0',title:'Test license',revision:'1.0',url:'https://example.com/license.pdf',sha256:'a'.repeat(64)}}],formats:[{id:'pnp',editionId:'e1',editionVersion:'1.0',label:'Print & Play',access:'free',availability:'available',description:'PnP fixture',order:1},{id:'physical',label:'Физическое издание',access:'paid',availability:'planned',description:'',order:2}],materials:materials.map(m=>m.path!==img?{...m,formatId:'pnp',editionId:'e1',materialType:m.path===zip?'archive':'other'}:m)}],news:[]}));
const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];const stream='BT /F1 18 Tf 20 100 Td (PDF fixture) Tj ET';objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');let pdfData='%PDF-1.4\n';const offsets=[0];for(const [i,obj] of objects.entries()){offsets.push(pdfData.length);pdfData+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'}const xref=pdfData.length;pdfData+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';await writeFile('public/'+pdf,pdfData);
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
 for(const viewport of [320,375,768,1024,1280,1920].map(width=>({width,height:900}))){
  const page=await browser.newPage({viewport});
  await page.goto(url+'#print');await page.getByRole('table').waitFor();assert.equal(await page.getByRole('tab',{name:'Печать и сборка'}).getAttribute('aria-selected'),'true');await page.getByRole('tab',{name:'Печать и сборка'}).focus();await page.keyboard.press('ArrowLeft');await page.getByText('Full game description',{exact:true}).waitFor();await page.goBack();await page.getByRole('table').waitFor();await page.goto(url+'#unknown');await page.getByText('Full game description',{exact:true}).waitFor();
  await page.getByRole('heading',{name:'Print & Play — версия 1.0',exact:true}).waitFor();await page.getByText('PnP fixture',{exact:true}).waitFor();await page.getByRole('tab',{name:'Игровые материалы'}).click();await page.getByText('Test license notice',{exact:true}).waitFor();assert.ok(await page.evaluate(()=>{const n=document.querySelector('.legal-notice'),d=document.querySelector('.distribution .material-item a[download]');return !!n&&!!d&&!!(n.compareDocumentPosition(d)&Node.DOCUMENT_POSITION_FOLLOWING)}));assert.equal(await page.locator('.distribution .material-item').filter({hasText:'Download only'}).count(),1);await page.goto('http://127.0.0.1:4173/antemika-online/games/');await page.locator('.format-labels').getByText('Print & Play',{exact:true}).waitFor();await page.goto(url+'#materials');
  const read=page.locator('.material-item').filter({hasText:'Read only'});
  assert.equal(await read.getByRole('link',{name:'Скачать'}).count(),0);
  await read.getByRole('button',{name:'Просмотр',exact:true}).click();
  await page.getByText('Viewer test content',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Закрыть'}).click();
  const download=page.locator('.material-item').filter({hasText:'Download only'});
  assert.equal(await download.getByRole('button',{name:'Просмотр'}).count(),0);
  assert.equal(await download.getByRole('link',{name:'Скачать'}).count(),1);
  await page.getByRole('tab',{name:'Галерея'}).click();await page.getByRole('button',{name:'Открыть Gallery image'}).click();
  await page.locator('dialog[open] .material-full').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.getByRole('tab',{name:'Игровые материалы'}).click();await page.locator('.material-item').filter({hasText:'PDF test'}).getByRole('button',{name:'Просмотр'}).click();await page.locator('dialog canvas:not([hidden])').waitFor();await page.getByText('Текст страницы',{exact:true}).click();await page.getByText('PDF fixture',{exact:true}).waitFor();await page.keyboard.press('Escape');for(const route of ['', 'games/', 'news/', 'about/', 'online/', 'legal/']){await page.goto('http://127.0.0.1:4173/antemika-online/'+route);await page.locator('main h1').waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}await page.goto(url);await page.evaluate(()=>document.fonts.ready);for(const tab of ['Печать и сборка','Игровые материалы','Галерея','Лицензирование']){await page.getByRole('tab',{name:tab}).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'test-artifacts/'+['Печать и сборка','Игровые материалы','Галерея','Лицензирование'].indexOf(tab)+'-'+viewport.width+'.png',fullPage:true,animations:'disabled'});}await page.getByRole('tab',{name:'Об игре'}).click();await mkdir('test-artifacts',{recursive:true});await page.screenshot({path:'test-artifacts/game-'+viewport.width+'.png',fullPage:true,animations:'disabled'});await page.goto('http://127.0.0.1:4173/antemika-online/games/');await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:'test-artifacts/catalog-'+viewport.width+'.png',fullPage:true,animations:'disabled'});await page.close();
 }
}finally{await browser?.close();server.kill();}
