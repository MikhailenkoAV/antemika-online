import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyIsolation} from './release-isolation.mjs';
const config={folder:'release-folder',denied:['editorial-root','handoff','registry'],token:'mock'};
const cap={canEdit:false,canShare:false,canAddChildren:false};
const file={id:'archive',name:'snapshot-'+'a'.repeat(64)+'.zip',parents:[config.folder],mimeType:'application/zip',capabilities:cap};
function mock(opts={}){return async(url,o)=>{assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer mock');const u=new URL(url),name=u.pathname.split('/').at(-1);if(name===config.folder)return Response.json({id:name,mimeType:'application/vnd.google-apps.folder',trashed:false,capabilities:{...cap,...opts.cap}});if(config.denied.includes(name))return new Response('',{status:opts.deniedStatus??404});return Response.json({files:opts.files??[file],...(opts.nextPageToken?{nextPageToken:'next'}:{})});};}
test('only approved folder read-only and deny all editorial roots',async()=>assert.deepEqual(await verifyIsolation({...config,fetcher:mock()}),{denied:3,isolated:true,publication:false}));
test('reject broad access, writer folder and unrelated files',async()=>{for(const opts of [{deniedStatus:200},{deniedStatus:500},{cap:{canEdit:true}},{cap:{canShare:true}},{files:[{...file,parents:['private']}]},{files:[{...file,name:'draft.json'}]},{files:[{...file,capabilities:{canEdit:true,canShare:false}}]},{nextPageToken:true}])await assert.rejects(verifyIsolation({...config,fetcher:mock(opts)}));});
test('reject omitted or repeated isolation roots and malformed ids',async()=>{for(const denied of [[],['a','b','b'],['a','b',config.folder],['a','b','../bad']])await assert.rejects(verifyIsolation({...config,denied,fetcher:mock()}));});
