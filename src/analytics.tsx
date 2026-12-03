import React from 'react';
import {KEY,LEGACY_KEY,readChoice,storeChoice,type Choice,type SavedChoice} from './consent-state.mjs';
import {acceptedLegal} from './legal-approval';
import './legal-hotfix.css';
const ID=114787277;
const policy=acceptedLegal();
const host=location.protocol==='https:'&&['antemika-games.ru','www.antemika-games.ru'].includes(location.hostname);
export const analyticsEnabled=import.meta.env.VITE_METRIKA_ENABLED==='true'&&policy!==null&&host;
type Ym=((...args:unknown[])=>void)&{a?:unknown[][];l?:number};
const w=window as Window&{ym?:Ym;disableYaCounter114787277?:boolean};
let saved:SavedChoice|null=null,started=false,script:HTMLScriptElement|null=null,stubRef:Ym|null=null;
const valid=()=>{try{return readChoice(localStorage,policy)}catch{return null}};
const eligible=()=>{try{return policy?.eligible()===true}catch{return false}};
w.disableYaCounter114787277=true;
if(analyticsEnabled)saved=valid();
function allowed(){const current=valid();return analyticsEnabled&&eligible()&&saved?.choice==='accepted'&&current?.choice==='accepted'&&current.at===saved.at;}
function cleanup(){
 try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&/^_ym(?:_|$)/.test(k))localStorage.removeItem(k)}localStorage.removeItem(LEGACY_KEY)}catch{}
 try{for(let i=sessionStorage.length-1;i>=0;i--){const k=sessionStorage.key(i);if(k&&/^_ym(?:_|$)/.test(k))sessionStorage.removeItem(k)}}catch{}
 try{for(const entry of document.cookie.split(';')){const name=entry.split('=')[0].trim();if(/^_ym(?:_|$)/.test(name)){for(const domain of ['', '; domain='+location.hostname,'; domain=.antemika-games.ru'])document.cookie=name+'=; Max-Age=0; path=/'+domain+'; SameSite=Lax';}}}catch{}
}
function stop(reload=false){const was=started;w.disableYaCounter114787277=true;started=false;if(stubRef?.a)stubRef.a.length=0;if(w.ym&&w.ym!==stubRef)try{w.ym(ID,'destruct')}catch{};script?.remove();script=null;stubRef=null;cleanup();if(was&&reload)location.reload()}
function send(...args:unknown[]){if(!allowed()){if(started)stop(true);return;}if(started)try{w.ym?.(ID,...args)}catch{}}
function canonical(){return location.origin+location.pathname}
function referrer(){try{const u=new URL(document.referrer);return ['http:','https:'].includes(u.protocol)?u.origin+'/':''}catch{return ''}}
function start(){if(!allowed()||started)return;w.disableYaCounter114787277=false;
 const stub:Ym=(...args:unknown[])=>{if(allowed())(stub.a??=[]).push(args)};stub.l=Date.now();stubRef=stub;w.ym=stub;started=true;
 send('init',{defer:true,ssr:true,webvisor:false,clickmap:false,ecommerce:false,trackLinks:false,trackHash:false,disableYtm:true,accurateTrackBounce:false});
 send('hit',canonical(),{title:document.title,referer:referrer()});
 script=document.createElement('script');script.async=true;script.src='https://mc.yandex.ru/metrika/tag.js?id='+ID;script.dataset.antemikaMetrika='true';script.onload=()=>{if(!allowed())stop(true)};script.onerror=()=>stop();document.head.append(script);
}
function select(choice:Choice,adultConfirmed=false){try{saved=storeChoice(localStorage,policy,choice,Date.now(),adultConfirmed)}catch{saved=null}if(choice==='accepted'&&allowed())start();else stop(true);}
// Manual download intent only. No parallel file() event; no user IDs or URL query parameters.
export function recordMaterial(kind:'view'|'download',path:string,materialType?:string){if(kind!=='download'||!/^cms-assets\/[a-f0-9]{64}\.(pdf|png|jpg|webp|txt|zip|mp3|ogg|wav|mp4|webm|rar)$/.test(path))return;const game=location.pathname.match(/\/games\/([a-z0-9-]+)\/?$/)?.[1]??'other';const type=materialType&&['archive','rules','cards','player_sheets','other'].includes(materialType)?materialType:'other';send('reachGoal','material_download',{game,type,format:path.split('.').pop()});}
// Kept for API compatibility. Section/view events intentionally disabled in the restricted profile.
export function recordSection(_game:string,_section:string){}
export function AnalyticsConsent(){const [value,setValue]=React.useState(saved),[open,setOpen]=React.useState(analyticsEnabled&&!saved),[adult,setAdult]=React.useState(false);
 React.useEffect(()=>{if(!analyticsEnabled){stop();return;}start();const update=()=>{const old=saved; saved=valid();if(saved?.choice!=='accepted'||!eligible())stop(true);else if(old?.at!==saved.at&&!started)start();setValue(saved);if(old&& !saved)setOpen(true);else if(!old&&saved)setOpen(false)};const onStorage=(e:StorageEvent)=>{if(e.key===KEY||e.key===null)update()};window.addEventListener('storage',onStorage);window.addEventListener('focus',update);const timer=window.setInterval(update,1000);return()=>{window.removeEventListener('storage',onStorage);window.removeEventListener('focus',update);clearInterval(timer)}},[]);
 const choose=(choice:Choice)=>{select(choice,adult||saved?.adultConfirmed===true);setValue(saved);setAdult(false);setOpen(false)};
 if(!analyticsEnabled)return <section className="analytics-consent" aria-label="Настройки аналитики"><button type="button" className="analytics-settings" aria-expanded={open} aria-controls="analytics-choice" onClick={()=>setOpen(!open)}>Настройки аналитики</button>{open&&<p id="analytics-choice" role="status">Необязательная веб-аналитика отключена. Сбор не ведётся до технической и правовой приёмки. <a href={import.meta.env.BASE_URL+'legal/#analytics-consent'}>Согласие на веб-аналитику</a> · <a href={import.meta.env.BASE_URL+'legal/#privacy'}>Политика обработки персональных данных</a>.</p>}</section>;
 const legal=import.meta.env.BASE_URL+'legal/';
 return <section className="analytics-consent" aria-label="Настройки аналитики"><button type="button" className="analytics-settings" aria-expanded={open} aria-controls="analytics-choice" onClick={()=>setOpen(!open)}>Настройки аналитики</button>{open&&<section id="analytics-choice" className="analytics-popup panel" aria-label="Выбор веб-аналитики"><p>Мы используем необязательную аналитику, чтобы понимать востребованность игр и материалов. Ты можешь разрешить её или отказаться.</p><p><a href={legal+'#analytics-consent'}>Согласие на веб-аналитику</a> · <a href={legal+'#privacy'}>Политика обработки персональных данных</a> · <a href={legal+'#privacy-2-1'}>Г.2.1</a> · <a href={legal+'#privacy-3'}>Г.3</a></p><p role="status">{value?.choice==='accepted'?'Аналитика разрешена':'Аналитика отключена'}</p>{policy?.requiresAdult&&value?.choice!=='accepted'&&<label className="analytics-adult"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.currentTarget.checked)}/> Мне исполнилось 18 лет, и я даю согласие самостоятельно.</label>}<div className="analytics-actions"><button type="button" disabled={!eligible()||(policy?.requiresAdult===true&&value?.choice!=='accepted'&&!adult)} onClick={()=>choose('accepted')}>Разрешить аналитику</button><button type="button" onClick={()=>choose(value?.choice==='accepted'?'revoked':'declined')}>{value?.choice==='accepted'?'Отозвать согласие':'Отказаться'}</button><button type="button" onClick={()=>setOpen(false)}>Закрыть</button></div></section>}</section>;
}
