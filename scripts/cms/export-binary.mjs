import {createHash} from 'node:crypto';
const binaryTypes=new Map([['application/pdf','pdf'],['image/png','png'],['image/jpeg','jpg'],['image/webp','webp'],['text/plain','txt'],['application/zip','zip'],['application/vnd.rar','rar'],['audio/mpeg','mp3'],['audio/ogg','ogg'],['audio/wav','wav'],['video/mp4','mp4'],['video/webm','webm']]);
export async function exportApprovedBinary({file,token,fetcher=fetch,maxBytes=25*1024*1024}){
 if(!token||!file.id||!/^[A-Za-z0-9_-]+$/.test(file.id)||!/^md5:[a-f0-9]{32}$/i.test(file.revision??''))throw Error('Unsupported or unverified binary revision');
 const ext=binaryTypes.get(file.mimeType);
 if(!ext)throw Error('Unsupported asset type');
 const size=Number(file.size);
 if(!Number.isSafeInteger(size)||size<0||size>maxBytes)throw Error('Invalid asset size');
 const url='https://www.googleapis.com/drive/v3/files/'+file.id;
 const headers={Authorization:'Bearer '+token};
 async function verify(){
  const r=await fetcher(url+'?fields=id,md5Checksum,mimeType,size,trashed',{headers});
  if(!r.ok)throw Error('Asset metadata unavailable');
  const m=await r.json();
  if(m.id!==file.id||m.trashed!==false||'md5:'+m.md5Checksum!==file.revision||m.mimeType!==file.mimeType||Number(m.size)!==size)throw Error('Asset changed');
 }
 await verify();
 const r=await fetcher(url+'?alt=media',{headers});
 if(!r.ok||!r.body)throw Error('Asset download failed');
 const chunks=[];let total=0;
 for await(const chunk of r.body){total+=chunk.length;if(total>size||total>maxBytes)throw Error('Asset exceeds approved size');chunks.push(Buffer.from(chunk));}
 const bytes=Buffer.concat(chunks);
 if(bytes.length!==size||'md5:'+createHash('md5').update(bytes).digest('hex')!==file.revision)throw Error('Asset checksum mismatch');
 await verify();
 return {bytes,filename:createHash('sha256').update(bytes).digest('hex')+'.'+ext};
}
