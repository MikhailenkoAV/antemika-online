// No DOM/network dependencies. An approved policy is required; legacy plain strings are invalid.
export const KEY='antemika.analytics.v2';
export const LEGACY_KEY='antemika.analytics.v1';
export const states=['accepted','declined','revoked'];
export function expiry(policy,at){if(policy.months===12){const d=new Date(at),y=d.getUTCFullYear()+1,m=d.getUTCMonth(),day=Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate());d.setUTCDate(1);d.setUTCFullYear(y);d.setUTCMonth(m);d.setUTCDate(day);return d.getTime();}return at+policy.ttlMs;}
export function readChoice(storage,policy,now=Date.now()){
 if(!policy||typeof policy.version!=='string'||!policy.version||!Number.isSafeInteger(policy.ttlMs)||policy.ttlMs<=0)return null;
 try{const x=JSON.parse(storage.getItem(KEY));if(!x||!states.includes(x.choice)||x.version!==policy.version||!Number.isSafeInteger(x.at)||!Number.isSafeInteger(x.expires)||x.at>now||x.at<0||x.expires!==expiry(policy,x.at)||now>=x.expires||(policy.requiresAdult&&x.choice==='accepted'&&x.adultConfirmed!==true))return null;return x;}catch{return null;}
}
export function storeChoice(storage,policy,choice,now=Date.now(),adultConfirmed=false){
 if(!states.includes(choice)||!policy||(policy.requiresAdult&&choice==='accepted'&&adultConfirmed!==true))return null;
 const x={choice,version:policy.version,at:now,expires:expiry(policy,now),...(policy.requiresAdult&&choice==='accepted'?{adultConfirmed:true}:{})};
 try{storage.setItem(KEY,JSON.stringify(x));storage.removeItem(LEGACY_KEY);const y=readChoice(storage,policy,now);return y&&y.choice===choice&&y.at===now?y:null;}catch{return null;}
}
