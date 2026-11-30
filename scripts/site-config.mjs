// One deployment target for Vite assets, canonical URLs, sitemap and smoke tests.
const targets=Object.freeze({
 github:Object.freeze({base:'/antemika-online/',origin:'https://mikhailenkoav.github.io/antemika-online/'}),
 custom:Object.freeze({base:'/',origin:'https://antemika-games.ru/'})
});
export function resolveSite(target='github'){
 if(!Object.hasOwn(targets,target))throw Error('Unknown ANTEMIKA_SITE target');
 return targets[target];
}
export const site=resolveSite(process.env.ANTEMIKA_SITE||'github');
