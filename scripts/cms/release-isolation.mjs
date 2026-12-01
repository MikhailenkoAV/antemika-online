// Read-only release identity isolation check. Never lists or logs draft contents.
const id=/^[A-Za-z0-9_-]{1,160}$/;
const check=(x,c)=>{if(!x)throw Error(c)};
export async function verifyIsolation({folder,denied,token,fetcher=fetch}){
 check(id.test(folder||'')&&Array.isArray(denied)&&denied.length>=3&&denied.length<=20&&new Set(denied).size===denied.length&&denied.every(x=>id.test(x)&&x!==folder)&&typeof token==='string'&&token,'RELEASE_ISOLATION_CONFIG');
 const api='https://www.googleapis.com/drive/v3/files',opts={headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)};
 const r=await fetcher(api+'/'+folder+'?fields=id,mimeType,trashed,capabilities(canEdit,canShare,canAddChildren)',opts);check(r.ok,'RELEASE_FOLDER_UNAVAILABLE');const f=await r.json();check(f.id===folder&&f.mimeType==='application/vnd.google-apps.folder'&&f.trashed===false&&f.capabilities?.canEdit===false&&f.capabilities?.canShare===false&&f.capabilities?.canAddChildren===false,'RELEASE_FOLDER_NOT_READONLY');
 for(const x of denied){const n=await fetcher(api+'/'+x+'?fields=id',opts);check(n.status===403||n.status===404,'RELEASE_IDENTITY_TOO_BROAD');}
 const q=new URLSearchParams({q:'trashed = false',fields:'nextPageToken,files(id,name,parents,mimeType,capabilities(canEdit,canShare))',pageSize:'100'});
 const ls=await fetcher(api+'?'+q,opts);check(ls.ok,'RELEASE_LIST_FAILED');const list=await ls.json();check(!list.nextPageToken&&Array.isArray(list.files)&&list.files.length<=100,'RELEASE_IDENTITY_TOO_BROAD');
 for(const a of list.files){
  if(a.id===folder)continue;
  check(a.parents?.length===1&&a.parents[0]===folder&&a.capabilities?.canEdit===false&&a.capabilities?.canShare===false,'RELEASE_IDENTITY_TOO_BROAD');
  check((a.mimeType==='application/zip'&&/^snapshot-[a-f0-9]{64}\.zip$/.test(a.name))||(a.mimeType==='application/json'&&/^grant-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/.test(a.name)),'RELEASE_FOLDER_CONTENT');
 }
 return {denied:denied.length,isolated:true,publication:false};
}
