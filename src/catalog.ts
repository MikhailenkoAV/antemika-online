import type {Material} from './materials';
import {adaptCms,type CmsModel,type LicenseNotice,type Feature,type PrintBlock,type GameLayout} from './cms-model';
export interface DistributionFormat {editionId?:string;editionVersion?:string;id:string;label:string;access:'free'|'paid'|'unspecified';availability:'available'|'planned'|'unavailable'|'unspecified';description:string;actionUrl?:string;order:number}
export interface Game {pageLayout?:GameLayout;slug:string;name:string;desc:string;symbol:string;status:string;kind:string;order?:number;homepage?:boolean;players?:string;age?:string;duration?:string;description?:string;editorialFeatures?:Feature[];printBlocks?:PrintBlock[];subtitle?:string;coverAlt?:string;seoTitle?:string;seoDescription?:string;features?:string[];gallery?:string[];rules?:string;printAndPlay?:string;online?:string;cover?:string;materials?:Material[];formats?:DistributionFormat[];editionVersion?:string;licenses?:LicenseNotice[]}
const legacyGames=Object.values(import.meta.glob<Game>('./games/*.json',{eager:true,import:'default'})).sort((a,b)=>(a.order??999)-(b.order??999)||a.name.localeCompare(b.name,'ru'));

const generated=import.meta.glob<CmsModel>('./generated/cms.json',{eager:true,import:'default'});
const model=generated['./generated/cms.json'];
const cms=model?adaptCms(model):null;
export const games=cms?cms.games:legacyGames;
export const news=cms?cms.news:[];

export const legalDocuments=model?.legalDocuments??[];

export const pages=model?.pages??[];
