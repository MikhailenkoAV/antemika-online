// АНТ-001 2.1: public texts approved 03.12.2026. Owner-directed 1.0.1 configuration.
// Local record and self-declared adulthood are technical safeguards, not legal certification.
import {legalTexts} from './legal-texts';
export const consentPolicy=Object.freeze({version:'ant001-k4-v1.0:'+legalTexts.find(d=>d.anchor==='analytics-consent')!.sha256,months:12,ttlMs:365*86400000,requiresAdult:true});
export type AcceptedLegal={version:string;ttlMs:number;months?:number;requiresAdult?:boolean;publisher:string;privacy:string;consent:string;eligible:()=>boolean};
export function acceptedLegal():AcceptedLegal|null{return {...consentPolicy,publisher:'/legal/#publisher',privacy:'/legal/#privacy',consent:'/legal/#analytics-consent',eligible:()=>true};}
