// Receipt authenticates a private preview, not a deployment authorization.
import {createHmac,timingSafeEqual} from 'node:crypto';
const hex=/^[a-f0-9]{64}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const check=(x,m)=>{if(!x)throw Error(m)};
export function validatePreviewReceipt(d,{now=Date.now(),requestId,queueRevision,queueHash}={}){
 check(d&&Object.keys(d).sort().join('|')==='archive|buildDigest|candidateDigest|codeSha|created|expires|origin|publicationAuthorized|queueHash|queueRevision|requestId|schema','PREVIEW_SCHEMA');
 check(d.schema===1&&d.publicationAuthorized===false&&uuid.test(d.requestId)&&uuid.test(d.queueRevision)&&[d.queueHash,d.candidateDigest,d.buildDigest].every(x=>typeof x==='string'&&hex.test(x))&&/^[a-f0-9]{40}$/.test(d.codeSha),'PREVIEW_FIELDS');
 check(['https://antemika-games.ru/','https://mikhailenkoav.github.io/antemika-online/'].includes(d.origin),'PREVIEW_ORIGIN');
 const a=Date.parse(d.created),b=Date.parse(d.expires);check(Number.isFinite(now)&&Number.isFinite(a)&&Number.isFinite(b)&&b-a===86400000&&now>=a-60000&&now<b,'PREVIEW_EXPIRED');
 check((requestId===undefined||d.requestId===requestId)&&(queueRevision===undefined||d.queueRevision===queueRevision)&&(queueHash===undefined||d.queueHash===queueHash),'PREVIEW_WRONG_QUEUE');
 const f=d.archive;check(f&&Object.keys(f).sort().join('|')==='bytes|name|sha256'&&f.name==='preview-'+d.requestId+'.zip'&&Number.isSafeInteger(f.bytes)&&f.bytes>0&&f.bytes<=25*1024*1024&&hex.test(f.sha256),'PREVIEW_ARCHIVE');
 return d;
}
export function signPreviewReceipt(d,key,now=Date.now()){check(typeof key==='string'&&hex.test(key),'PREVIEW_KEY');validatePreviewReceipt(d,{now});const payload=Buffer.from(JSON.stringify(d)).toString('base64');return JSON.stringify({payload,mac:createHmac('sha256',key).update(payload).digest('hex')});}
export function verifyPreviewReceipt(raw,{key,...options}){check(typeof key==='string'&&hex.test(key)&&typeof raw==='string'&&Buffer.byteLength(raw)<=16384,'PREVIEW_KEY_OR_SIZE');const e=JSON.parse(raw);check(e&&Object.keys(e).sort().join('|')==='mac|payload'&&typeof e.payload==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(e.payload)&&hex.test(e.mac),'PREVIEW_ENVELOPE');check(timingSafeEqual(createHmac('sha256',key).update(e.payload).digest(),Buffer.from(e.mac,'hex')),'PREVIEW_SIGNATURE');return validatePreviewReceipt(JSON.parse(Buffer.from(e.payload,'base64').toString('utf8')),options);}
