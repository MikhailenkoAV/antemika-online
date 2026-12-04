// АНТ-001 2.1: public texts approved 03.12.2026. 1.0.2: no age collection; consent text/version unchanged.
// A local choice is not independent proof of legal capacity or representative authorization.
import {legalTexts} from './legal-texts';
export const consentPolicy=Object.freeze({version:'ant001-k4-v1.0:'+legalTexts.find(d=>d.anchor==='analytics-consent')!.sha256,months:12,ttlMs:365*86400000});
export type AcceptedLegal={version:string;ttlMs:number;months?:number;publisher:string;privacy:string;consent:string;eligible:()=>boolean};
export function acceptedLegal():AcceptedLegal|null{return {...consentPolicy,publisher:'/legal/#publisher',privacy:'/legal/#privacy',consent:'/legal/#analytics-consent',eligible:()=>true};}
