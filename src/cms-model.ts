import type {Material} from './materials';
import type {Game,DistributionFormat} from './catalog';
export interface LegalDocument {id:string;title:string;revision:string;url:string;sha256:string;current?:boolean}
export interface LicenseNotice {editionId:string;formatId:string;licenseId:string;effectiveDate:string;exclusions:string;notice:string;edition:{id:string;version:string;author:string;copyrightHolder:string;publisher:string;licensor:string};document:LegalDocument}
export interface PrintBlock {id:string;editionId:string;formatId:string;type:string;content:string|string[]|string[][]|{label:string;url:string};order:number}
export interface Feature {id:string;title:string;description:string;order:number}
export type BuilderBlock = {type:'heading'|'text'|'note';text:string}|{type:'list';items:string[]}|{type:'table';rows:string[][]}|{type:'image'|'file';path:string;label:string}|{type:'link';url:string;label:string};
export interface BuilderTab {id:string;title:string;blocks:BuilderBlock[]}
export interface GameBuilder {schema:1;order:string[];tabs:BuilderTab[]}
export interface GameLayout {physicalInfo?:{editionId:string;editionKey:string;lotKey:string;physicalRevision:string;batch:string}[];builder?:GameBuilder;schema:1;format:'unspecified'|'browser'|'pnp'|'physical';sections:{rules:string;print:string;online:string};}
export interface CmsGame {pageLayout?:GameLayout;type:'game';slug:string;title:string;summary:string;status:string;homepage:boolean;description?:string;features?:Feature[];printBlocks?:PrintBlock[];subtitle?:string;coverAlt?:string;seoTitle?:string;seoDescription?:string;genre?:string;players?:string;age?:string;duration?:string;materials?:Material[];formats?:DistributionFormat[];editionVersion?:string;licenses?:LicenseNotice[]}
export interface CmsNews {type:'news';slug:string;title:string;summary:string;homepage:boolean;date:string;category:string;body:string;related_game?:string;materials?:Material[]}
export interface CmsPage {slug:string;title:string;heading:string;description:string;blocks:Record<string,string>;body?:string;materials?:Material[]}
export interface CmsModel {pages?:CmsPage[];schemaVersion:1;games:CmsGame[];news:CmsNews[];legalDocuments?:LegalDocument[]}
export function adaptCms(model:CmsModel):{games:Game[];news:CmsNews[]} {
 if(model.schemaVersion!==1||!Array.isArray(model.games)||!Array.isArray(model.news))throw new Error('Unsupported CMS model');
 for(const entries of [model.games,model.news]){
  const slugs=new Set<string>();
  for(const entry of entries){
   if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug)||slugs.has(entry.slug))throw new Error('Invalid CMS route');
   slugs.add(entry.slug);
  }
 }
 return {games:model.games.map(g=>({pageLayout:g.pageLayout,slug:g.slug,name:g.title,desc:g.summary,status:g.status,kind:g.genre||'',symbol:'◇',description:g.description,editorialFeatures:g.features,printBlocks:g.printBlocks,subtitle:g.subtitle,coverAlt:g.coverAlt,seoTitle:g.seoTitle,seoDescription:g.seoDescription,players:g.players,age:g.age,duration:g.duration,homepage:g.homepage,materials:g.materials?.filter(m=>m.category!=='QR-материалы'),formats:g.formats,editionVersion:g.editionVersion,licenses:g.licenses})),news:[...model.news].sort((a,b)=>b.date.localeCompare(a.date))};
}
