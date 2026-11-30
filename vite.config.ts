import {defineConfig} from 'vite';
import {site} from './scripts/site-config.mjs';
import {editorial} from './scripts/editorial-settings.mjs';
export default defineConfig({base:site.base,define:{__ANTEMIKA_EDITORIAL__:JSON.stringify(editorial)}});
