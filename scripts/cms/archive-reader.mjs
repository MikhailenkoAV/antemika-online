import {createHash} from 'node:crypto';
import {open, rm} from 'node:fs/promises';

const partSize = 1024 * 1024;
const transient = new Set([408, 429, 500, 502, 503, 504]);
function check(ok, code) { if (!ok) throw Error(code); }

// Only retry idempotent GETs for the same provider file ID. Its signed hash and
// size bind all responses, including when a Drive revision changes mid-transfer.
export async function downloadPinnedArchive({url, token, pin, path, fetcher=fetch}) {
  check(Number.isSafeInteger(pin.bytes) && pin.bytes>0 && pin.bytes<=25*partSize &&
    /^[a-f0-9]{64}$/.test(pin.sha256), 'RELEASE_ZIP_HASH');
  const file=await open(path,'wx',0o600);
  let complete=false;
  try {
    let offset=0, interrupted=0;
    const hash=createHash('sha256');
    while(offset<pin.bytes) {
      const start=offset, end=Math.min(start+partSize,pin.bytes)-1;
      for(let attempt=0;;attempt++) {
        let response;
        try {
          response=await fetcher(url,{headers:{Authorization:'Bearer '+token, Range:'bytes='+start+'-'+end},
            redirect:'error',signal:AbortSignal.timeout(60000)});
        } catch(error) {
          if(attempt<2) continue;
          throw error;
        }
        if(transient.has(response.status) && attempt<2) {
          await response.body?.cancel();
          await new Promise(resolve=>setTimeout(resolve,250*(2**attempt)));
          continue;
        }
        // Some providers ignore Range. Stream a full response on the first request.
        const whole=response.status===200 && start===0;
        const validRange=response.status===206 &&
          response.headers.get('content-range')===`bytes ${start}-${end}/${pin.bytes}`;
        if(!whole && !validRange) {
          await response.body?.cancel();
          throw Error('RELEASE_RANGE');
        }
        const expectedEnd=whole ? pin.bytes : end+1;
        const reader=response.body.getReader();
        try {
          while(offset<expectedEnd) {
            let item;
            try { item=await reader.read(); } catch { break; }
            if(item.done) break;
            const chunk=Buffer.from(item.value);
            check(offset+chunk.length<=expectedEnd,'RELEASE_SIZE');
            let written=0;
            while(written<chunk.length) {
              const {bytesWritten}=await file.write(chunk,written,chunk.length-written,offset+written);
              check(bytesWritten>0,'RELEASE_WRITE');written+=bytesWritten;
            }
            hash.update(chunk);offset+=chunk.length;
          }
          if(offset===expectedEnd) {
            const tail=await reader.read();
            check(tail.done,'RELEASE_SIZE');
            break;
          }
          // Keep completed ranges only. On short reads with progress resume at
          // the first missing byte. An empty response has a bounded retry count.
          if(offset>start) { check(++interrupted<=6,'RELEASE_RETRY_LIMIT');break; }
          check(attempt<2,'RELEASE_SIZE');
        } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
      }
    }
    check(hash.digest('hex')===pin.sha256,'RELEASE_ZIP_HASH');
    complete=true;
  } finally {
    try { await file.close(); } finally { if(!complete) await rm(path,{force:true}); }
  }
}
