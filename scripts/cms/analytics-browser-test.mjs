// Isolated browser smoke test; all Metrika traffic is mocked, no real data is sent.
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {site} from '../site-config.mjs';
await new Promise((resolve,reject)=>{const p=spawn('npm',['run','build'],{stdio:'inherit',env:{...process.env,VITE_METRIKA_ENABLED:'true'}});p.on('exit',c=>c===0?resolve():reject(Error('Build failed')));p.on('error',reject)});
const server=spawn('npx',['vite','preview','--host','127.0.0.1','--port','4174','--strictPort'],{stdio:'inherit'});
let browser;
try{
 const base='http://127.0.0.1:4174'+site.base,url=base+'games/viewer-test/';
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:375,height:900}});let requests=0;
 await page.route('https://mc.yandex.ru/**',async route=>{requests++;await route.fulfill({contentType:'text/javascript',body:'window.__calls=window.ym.a||[];window.ym=(...args)=>window.__calls.push(args);'});});
 await page.goto(url);await page.getByRole('button',{name:'Отказаться от статистики'}).waitFor();assert.equal(requests,0);
 await page.getByRole('button',{name:'Отказаться от статистики'}).click();await page.reload();await page.getByText('Статистика отключена',{exact:true}).waitFor();assert.equal(requests,0);
 await page.getByRole('button',{name:'Настройки статистики'}).click();await page.getByRole('button',{name:'Разрешить статистику'}).click();await page.waitForFunction(()=>Array.isArray(window.__calls));assert.equal(requests,1);
 let calls=await page.evaluate(()=>window.__calls);assert.equal(calls.filter(x=>x[1]==='init').length,1);assert.equal(calls[0][0],114787277);assert.equal(calls[0][2].webvisor,false);assert.equal(calls[0][2].clickmap,false);assert.equal(calls[0][2].ecommerce,false);assert.equal(calls.filter(x=>x[1]==='hit').length,1);
 await page.getByRole('tab',{name:'Игровые материалы'}).click();await page.getByRole('button',{name:'Просмотр',exact:true}).first().click();await page.getByRole('button',{name:'Закрыть',exact:true}).click();
 await page.locator('a[download]').first().click();
 calls=await page.evaluate(()=>window.__calls);assert.ok(calls.some(x=>x[1]==='reachGoal'&&x[2]==='game_section'));assert.ok(calls.some(x=>x[1]==='reachGoal'&&x[2]==='material_view'));assert.ok(calls.some(x=>x[1]==='reachGoal'&&x[2]==='material_download'));assert.ok(calls.some(x=>x[1]==='file'));
 await page.getByRole('button',{name:'Настройки статистики'}).click();await page.getByRole('button',{name:'Отказаться от статистики'}).click();await page.getByText('Статистика отключена',{exact:true}).waitFor();await page.getByRole('tab',{name:'Об игре'}).click();assert.equal(requests,1);
 console.log('Analytics: opt-in, decline, reload, view/download, withdrawal — passed (mocked network)');
}finally{await browser?.close();server.kill()}
