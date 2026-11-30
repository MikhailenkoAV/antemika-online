import {publicFormats} from './formats.mjs';
import {discover} from './discover.mjs';
import {readPassport} from './passport.mjs';

export async function loadOwners({token,root,dictionary,fetcher=fetch}){
 const found=await discover({token,root,fetcher});
 if(found.errors.length)throw Error('CMS discovery validation failed');
 const owners=[], slugs=new Set();
 for(const owner of found.owners){
  const passport=await readPassport({token,id:owner.passportId,type:owner.type,dictionary,fetcher});
  if(passport.publish){
   const key=owner.type+':'+passport.slug;
   if(slugs.has(key))throw Error('Duplicate published slug');
   slugs.add(key);
  }
  owners.push({...owner,passport,publish:passport.publish});
 }
 return {owners,materials:found.materials};
}
// Only explicitly approved fields enter the public model.
export function publicOwners(owners){
 return owners.filter(o=>o.publish===true&&o.passport.publish===true).map(({type,passport:p})=>{
  const base={type,slug:p.slug,title:p.title,summary:p.summary,homepage:p.homepage===true};
  if(type==='game')return {...base,status:p.status,description:p.description||'',features:p.publish_features===true?p.features:undefined,subtitle:p.subtitle||'',coverAlt:p.cover_alt||'',seoTitle:p.seo_title||'',seoDescription:p.seo_description||'',formats:publicFormats(p),...(p.publish_formats===true&&p.edition_version?{editionVersion:p.edition_version}:{}),...(p.publish_specs===true?{genre:p.genre,players:p.players,age:p.age,duration:p.duration,editionVersion:p.edition_version||''}:{} )};
  return {...base,date:p.date,category:p.category,body:p.body,related_game:p.related_game||''};
 });
}
