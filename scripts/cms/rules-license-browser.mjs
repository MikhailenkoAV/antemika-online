import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {qrRouteRecords,renderQrRoute} from '../qr-pages.mjs';
import {physicalRouteRecords,renderPhysicalRoute} from '../physical-pages.mjs';
import {origin,game,snapshot} from './rules-license-fixture.mjs';
const qr=qrRouteRecords([game])[0],pi=physicalRouteRecords([snapshot])[0];
const pages=new Map([[new URL(qr.route,origin).pathname,renderQrRoute(qr,origin)],[new URL(pi.route,origin).pathname,renderPhysicalRoute(pi,origin)]]);
const browser=await chromium.launch({headless:true});
try{for(const width of [320,390,1280]){const context=await browser.newContext({viewport:{width,height:800},acceptDownloads:true});let pdf=0,unexpected=0;
await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==new URL(origin).origin){unexpected++;return r.abort();}if(pages.has(u.pathname))return r.fulfill({contentType:'text/html; charset=utf-8',body:pages.get(u.pathname)});if(u.pathname.endsWith('.pdf')){pdf++;return r.fulfill({contentType:'application/pdf',body:'%PDF-1.4\n%%EOF\n'});}return r.fulfill({status:404,body:''});});
const page=await context.newPage();await page.goto(origin+qr.route);await page.locator('h1').waitFor();assert.equal(await page.locator('.qr-license').count(),2);assert.equal(pdf,0);assert.equal(unexpected,0);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await page.locator('.qr-license a').first().getAttribute('href'));const d=page.waitForEvent('download');await page.getByRole('link',{name:'Скачать PDF',exact:true}).first().click();await d;assert.equal(pdf,1);
await page.goto(origin+pi.route);await page.locator('h1').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(unexpected,0);assert.equal(await page.locator('dd').filter({hasText:'0+'}).count(),1);await context.close();console.log('PASS mobile/desktop width '+width+'; independent PDF access; physical 14+/0+');}}finally{await browser.close();}
