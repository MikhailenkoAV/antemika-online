// Keep exact paragraph content; headings only become separate navigation targets.
export function chapters(text,anchor){
 const out=[];let ch={id:anchor+'-intro',title:'Текст документа',items:[]};let count=0;
 function flush(){if(ch.items.length||ch.title!=='Текст документа')out.push(ch);}
 for(const para of text.trim().split(/\r?\n\s*\r?\n/)){
  const m=para.match(/^([АБВГ])\.(\d+(?:\.\d+)*)\.\s*(.*)/s);
  const isHeading=m&&m[2].indexOf('.')<0&&m[1]!=='Б'&&para.length<160;
  if(isHeading){flush();ch={id:anchor+'-'+m[2],title:para,items:[]};}
  else ch.items.push({id:m?anchor+'-'+m[2].replace(/\./g,'-'):anchor+'-text-'+count++,text:para});
 }
 flush();return out;
}
