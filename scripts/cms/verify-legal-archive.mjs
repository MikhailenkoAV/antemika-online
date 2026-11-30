import {createHash} from 'node:crypto';
export async function verifyLegalArchive({token,originalId,archiveId,fetcher=fetch}){
 async function digest(id){
 if(!/^[A-Za-z0-9_-]+$/.test(id))throw Error('Invalid archive ID');
 const r=await fetcher('https://www.googleapis.com/drive/v3/files/'+id+'?alt=media',{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)throw Error('Legal PDF read failed: '+r.status);
 const bytes=Buffer.from(await r.arrayBuffer());
 if(bytes.length>25*1024*1024||bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Invalid legal PDF');
 return {size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 }
 const original=await digest(originalId),archive=await digest(archiveId);
 if(original.sha256!==archive.sha256||original.size!==archive.size)throw Error('Legal archive mismatch');
 return archive;
}
