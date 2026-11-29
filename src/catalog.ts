import type {Material} from './materials';
import {adaptCms,type CmsModel} from './cms-model';
export interface Game {slug:string;name:string;desc:string;symbol:string;status:string;kind:string;order?:number;homepage?:boolean;players?:string;age?:string;duration?:string;description?:string;features?:string[];gallery?:string[];rules?:string;printAndPlay?:string;online?:string;cover?:string;materials?:Material[]}
const legacyGames=Object.values(import.meta.glob<Game>('./games/*.json',{eager:true,import:'default'})).sort((a,b)=>(a.order??999)-(b.order??999)||a.name.localeCompare(b.name,'ru'));

const generated=import.meta.glob<CmsModel>('./generated/cms.json',{eager:true,import:'default'});
const model=generated['./generated/cms.json'];
const cms=model?adaptCms(model):null;
export const games=cms?cms.games:legacyGames;
export const news=cms?cms.news:[];
