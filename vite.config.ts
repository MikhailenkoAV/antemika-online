import {defineConfig} from 'vite';
import {site} from './scripts/site-config.mjs';
import {editorial} from './scripts/editorial-settings.mjs';
export default defineConfig({base:site.base,define:{__ANTEMIKA_EDITORIAL__:JSON.stringify(editorial)},plugins:[{name:'antemika-public-legal-projection',enforce:'pre',transform(code,id){if(!/\/src\/generated\/cms\.json(?:\?.*)?$/.test(id.replaceAll('\\','/')))return null;const model=JSON.parse(code);for(const page of model.pages??[]){if(page.slug==='legal')delete page.body;}return JSON.stringify(model);}}]});
