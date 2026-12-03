export type Choice='accepted'|'declined'|'revoked';
export type Policy={version:string;ttlMs:number;months?:number;requiresAdult?:boolean};
export type SavedChoice={choice:Choice;version:string;at:number;expires:number;adultConfirmed?:boolean};
export const KEY:string;export const LEGACY_KEY:string;
export const states:Choice[];
export function readChoice(storage:Storage,policy:Policy|null,now?:number):SavedChoice|null;
export function storeChoice(storage:Storage,policy:Policy|null,choice:Choice,now?:number,adultConfirmed?:boolean):SavedChoice|null;
export function expiry(policy:Policy,at:number):number;
