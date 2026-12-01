import React from 'react';

// Public counter identifier. No OAuth credentials or private CMS data are used here.
const ID=114787277;
const KEY='antemika.analytics.v1';
const publicHost=location.protocol==='https:'&&['antemika-games.ru','www.antemika-games.ru'].includes(location.hostname);
export const analyticsEnabled=import.meta.env.VITE_METRIKA_ENABLED==='true';
type Consent='accepted'|'denied'|'unset';
type Ym=((...args:unknown[])=>void)&{a?:unknown[][];l?:number};
const w=window as Window&{ym?:Ym;disableYaCounter114787277?:boolean};
let consent:Consent='unset',started=false;
function stored():Consent{try{const x=localStorage.getItem(KEY);return x==='accepted'||x==='denied'?x:'unset'}catch{return 'unset'}}
if(analyticsEnabled){consent=stored();w.disableYaCounter114787277=!publicHost||consent!=='accepted'}
function send(...args:unknown[]){if(analyticsEnabled&&consent==='accepted'&&started)try{w.ym?.(ID,...args)}catch{/* analytics must not break navigation */}}
function canonical(){return location.origin+location.pathname}
function referrer(){try{const u=new URL(document.referrer);return ['http:','https:'].includes(u.protocol)?u.origin+'/':''}catch{return ''}}
function start(){if(!analyticsEnabled||!publicHost||consent!=='accepted'||started)return;w.disableYaCounter114787277=false;
 if(!w.ym){const stub:Ym=(...args:unknown[])=>{(stub.a??=[]).push(args)};stub.l=Date.now();w.ym=stub;}
 started=true;
 send('init',{defer:true,ssr:true,webvisor:false,clickmap:false,ecommerce:false,trackLinks:false,trackHash:false,disableYtm:true,accurateTrackBounce:true});
 send('hit',canonical(),{title:document.title,referer:referrer()});
 const script=document.createElement('script');script.async=true;script.src='https://mc.yandex.ru/metrika/tag.js?id='+ID;script.dataset.antemikaMetrika='true';document.head.append(script);
}
function choice(next:Consent){consent=next;w.disableYaCounter114787277=!publicHost||next!=='accepted';try{localStorage.setItem(KEY,next)}catch{}if(next==='accepted')start();else if(started){try{w.ym?.(ID,'destruct')}catch{};started=false;document.querySelector('script[data-antemika-metrika]')?.remove();location.reload()}}
export function recordSection(game:string,section:string){if(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(game)&&['about','print','materials','gallery','license'].includes(section))send('reachGoal','game_section',{game,section})}
export function recordMaterial(kind:'view'|'download',path:string,materialType?:string){
 if(!/^cms-assets\/[a-f0-9]{64}\.(pdf|png|jpg|webp|txt|zip|mp3|ogg|wav|mp4|webm|rar)$/.test(path))return;
 const game=location.pathname.match(/\/games\/([a-z0-9-]+)\/?$/)?.[1]??'other';
 const type=materialType&&['archive','rules','cards','player_sheets','other'].includes(materialType)?materialType:'other';
 if(kind==='download')send('file',location.origin+import.meta.env.BASE_URL+path,{referer:canonical()});
 send('reachGoal',kind==='download'?'material_download':'material_view',{game,type,format:path.split('.').pop()});
}
export function AnalyticsConsent(){const [value,setValue]=React.useState<Consent>(consent),[open,setOpen]=React.useState(consent==='unset');
 React.useEffect(()=>{if(!analyticsEnabled)return;start();const update=(e:StorageEvent)=>{if(e.key===KEY){const next=stored();if(next!==consent){choice(next);setValue(next);setOpen(next==='unset')}}};window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update)},[]);
 if(!analyticsEnabled)return null;
 const select=(next:Consent)=>{choice(next);setValue(next);setOpen(false)};
 return <section className="analytics-consent" aria-label="Настройки статистики"><button type="button" className="analytics-settings" aria-expanded={open} aria-controls="analytics-choice" onClick={()=>setOpen(!open)}>Настройки статистики</button>{open&&<div id="analytics-choice"><p>С твоего согласия Яндекс Метрика помогает узнать, какие игры и материалы востребованы. Сервис обрабатывает сведения о посещении, устройстве и действиях на сайте и может использовать cookies. Запись экрана и форм не включена. Сайт доступен и без статистики. Выбор можно изменить здесь в любое время.</p><p><a href="https://yandex.ru/legal/confidential/">Политика конфиденциальности Яндекса</a></p><div className="analytics-actions"><button type="button" onClick={()=>select('accepted')}>Разрешить статистику</button><button type="button" onClick={()=>select('denied')}>Отказаться от статистики</button></div></div>}{!open&&<span className="analytics-status" role="status">{value==='accepted'?'Статистика разрешена':'Статистика отключена'}</span>}</section>
}
