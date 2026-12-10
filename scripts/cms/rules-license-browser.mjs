import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {qrRouteRecords,renderQrRoute} from '../qr-pages.mjs';
import {physicalRouteRecords,renderPhysicalRoute} from '../physical-pages.mjs';
import {game,snapshot} from './rules-license-fixture.mjs';
const qr=qrRouteRecords([game])[0],pi=physicalRouteRecords([snapshot])[0];
const pdfBytes=Buffer.from('%PDF-1.4\n%%EOF\n');let pdf=0;
const server=createServer((req,res)=>{if(req.url==='/'+qr.route){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(renderQrRoute(qr,origin));}if(req.url==='/'+pi.route){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(renderPhysicalRoute(pi,origin));}if(/^\/cms-assets\/[a-f0-9]{64}\.pdf$/.test(req.url)){pdf++;res.writeHead(200,{'content-type':'application/pdf','content-disposition':'attachment; filename="rules.pdf"'});return res.end(pdfBytes);}res.writeHead(404);res.end();});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({headless:true});
try{for(const width of [320,390,1280]){const context=await browser.newContext({viewport:{width,height:800},acceptDownloads:true});let unexpected=0;const start=pdf;
await context.route('**/*',async r=>{if(new URL(r.request().url()).origin!==new URL(origin).origin){unexpected++;return r.abort();}return r.continue();});
const page=await context.newPage();await page.goto(origin+qr.route);await page.locator('h1').waitFor();assert.equal(await page.locator('.qr-license').count(),2);assert.equal(pdf,start);assert.equal(unexpected,0);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'QR horizontal overflow '+width);assert(await page.locator('.qr-license a').first().getAttribute('href'));const d=page.waitForEvent('download');await page.getByRole('link',{name:'Скачать PDF',exact:true}).first().click();const downloaded=await d;assert.equal(await downloaded.failure(),null);assert.deepEqual(await readFile(await downloaded.path()),pdfBytes);assert.equal(pdf,start+1);
await page.goto(origin+pi.route);await page.locator('h1').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'physical horizontal overflow '+width);assert.equal(unexpected,0);assert.equal(await page.locator('dd').filter({hasText:'0+'}).count(),1);await context.close();console.log('PASS mobile/desktop width '+width+'; independent PDF access; physical 14+/0+');}}finally{await browser.close();await new Promise(r=>server.close(r));}
