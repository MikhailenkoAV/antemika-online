// Synthetic full build in isolated workspace; no real Drive files or publishing.
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash,createHmac} from 'node:crypto';
import {verifyApproval,extractApprovedPreview,verifyRemoteInventory} from './approved-release.mjs';
import assert from 'node:assert/strict';
import {archiveBuild} from './build-archive.mjs';
import {prepareRelease} from './release-gate.mjs';
import {buildPrivatePreview} from './private-preview.mjs';
import {verifyPreviewReceipt} from './preview-receipt.mjs';
import {routeRecords,sitemap,siteOrigin} from '../seo.mjs';
const root=await mkdtemp(join(tmpdir(),'antemika-preview-smoke-'));
try{
 const dist=join(root,'baseline'),archive=join(root,'archive'),candidateDir=join(root,'candidate'),output=join(root,'preview');
 await mkdir(dist);const baseline={schemaVersion:1,legalDocuments:[],games:[],news:[]};
 for(const r of routeRecords()) {const p=join(dist,r.route,'index.html');await mkdir(dirname(p),{recursive:true});await writeFile(p,'<html>Fixture</html>')}
 await writeFile(join(dist,'404.html'),'Not found');await writeFile(join(dist,'sitemap.xml'),sitemap(routeRecords()));
 const codeSha=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).stdout.trim();
 const a=await archiveBuild({dist,archive,model:baseline,codeSha,approvalDigest:'a'.repeat(64)});
 const candidate={...baseline,games:[{type:'game',slug:'private-test',title:'Private fixture',summary:'Fixture summary',description:'Fixture description',status:'Draft',homepage:false,materials:[]}]};
 const queueHash='b'.repeat(64),key='c'.repeat(64),requestId='12345678-1234-1234-1234-123456789abc',queueRevision='22345678-1234-1234-1234-123456789abc',now=Date.now();
 const manifest=prepareRelease({baseline,candidate,scope:[{route:'games/private-test',action:'add'}],codeSha,origin:siteOrigin,due:new Date(now-1).toISOString(),queueHash});
 await mkdir(join(candidateDir,'assets'),{recursive:true});await writeFile(join(candidateDir,'cms.json'),JSON.stringify(candidate));await writeFile(join(candidateDir,'manifest.json'),JSON.stringify(manifest));
 const result=await buildPrivatePreview({archive,trustedSnapshotDigest:a.trustedDigest,candidateDir,output,requestId,queueRevision,key,now});
 assert.equal(result.publication,false);assert.equal(result.pages,14);assert.ok(result.shots>=4);
 const receipt=verifyPreviewReceipt(await readFile(join(output,'preview-'+requestId+'.json'),'utf8'),{key,now,requestId,queueRevision,queueHash});
 const zip=await readFile(join(output,receipt.archive.name));assert.equal(zip.length,receipt.archive.bytes);assert.equal(createHash('sha256').update(zip).digest('hex'),receipt.archive.sha256);
 if(siteOrigin==='https://antemika-games.ru/'){
 const approvalId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',approvalKey='e'.repeat(64),approvalData={schema:1,requestId,approvalId,queueRevision,queueHash,candidateDigest:receipt.candidateDigest,buildDigest:receipt.buildDigest,archiveHash:receipt.archive.sha256,codeSha,origin:siteOrigin,due:manifest.due,created:new Date(now).toISOString(),expires:new Date(now+900000).toISOString(),publicationAuthorized:true};
 const payload=Buffer.from(JSON.stringify(approvalData)).toString('base64'),signed=JSON.stringify({payload,mac:createHmac('sha256',approvalKey).update(payload).digest('hex')});const approval=verifyApproval(signed,{key:approvalKey,approvalId,now});const extracted=await extractApprovedPreview({approval,receipt,zip,target:join(root,'approved'),now});assert.equal(extracted.buildDigest,receipt.buildDigest);
 await verifyRemoteInventory(extracted.files,{origin:siteOrigin,fetcher:async url=>{let p=new URL(url).pathname.slice(1);if(!p||p.endsWith('/'))p+='index.html';return new Response(await readFile(join(extracted.dist,p)))}});await assert.rejects(extractApprovedPreview({approval,receipt,zip:Buffer.concat([zip,Buffer.from('tamper')]),target:join(root,'bad'),now}));console.log('Approved release rehearsal: exact ZIP extracted and all public bytes verified using local mock; no deploy');}
 console.log('Private preview smoke: '+result.pages+' route checks, '+result.shots+' screenshots, signed archive — no publication');
}finally{await rm(root,{recursive:true,force:true})}
