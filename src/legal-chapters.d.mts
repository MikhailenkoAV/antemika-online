export type Chapter={id:string;title:string;items:{id:string;text:string}[]};
export function chapters(text:string,anchor:string):Chapter[];
