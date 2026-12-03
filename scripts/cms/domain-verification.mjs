// Only owner-provided, pinned domain verification documents. No network or tracking.
import {createHash} from 'node:crypto';
import {readFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
export const verificationFiles=Object.freeze({"google7bf388eacb2d1d1d.html":"eb3dd0fcdd72a669f1320b9298dd827457927a41316a91656f23ac8f765dc1bc","yandex_cb95c274d7059b12.html":"a821303d9d9d4dab804fec106f7e344347e0bfcf23d06798697183fd0b73a691"});
export async function verifyDomainFile(dir,name){if(!Object.hasOwn(verificationFiles,name))throw Error('Unknown verification file');const p=join(dir,name),m=await lstat(p);if(!m.isFile()||m.isSymbolicLink()||createHash('sha256').update(await readFile(p)).digest('hex')!==verificationFiles[name])throw Error('Invalid domain verification file: '+name);}
export async function verifyDomainFiles(dir){for(const name of Object.keys(verificationFiles))await verifyDomainFile(dir,name);}
