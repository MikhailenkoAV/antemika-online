import {mkdir,copyFile} from 'node:fs/promises'; for(const route of ['games','games/perepletenie','games/pravo-na-oshibku','games/chudo-na-zakaz','news','about','online','legal']){await mkdir('dist/'+route,{recursive:true});await copyFile('dist/index.html','dist/'+route+'/index.html');}
await copyFile('dist/index.html','dist/404.html');
