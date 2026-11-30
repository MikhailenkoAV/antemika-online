// Public editorial text only. Preview builds are opt-in; production uses the original defaults.
export const defaults=Object.freeze({
 homeHeading:'Независимое издательство настольных игр',
 homeTagline:'Авторские игры, новые миры и истории за одним столом',
 homeTitle:'независимое издательство настольных игр',
 homeDescription:'Антемика — независимое издательство авторских настольных игр. Авторские игры, новые миры и истории за одним столом.',
 onlineTeaser:'Будущая платформа для совместной игры в браузере',
 footerText:'Независимое издательство авторских настольных игр',
 vkUrl:'https://vk.ru/antemica_games'
});
const limits={homeHeading:100,homeTagline:180,homeTitle:100,homeDescription:250,onlineTeaser:180,footerText:180,vkUrl:150};
export function resolveEditorialSettings(raw=defaults){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).sort().join('|')!==Object.keys(defaults).sort().join('|'))throw Error('Invalid editorial settings schema');
 const value={};
 for(const [key,max] of Object.entries(limits)){const x=raw[key];if(typeof x!=='string'||!x.trim()||x.length>max||/[\u0000-\u001f\u007f<>]/.test(x))throw Error('Invalid editorial setting: '+key);value[key]=x.trim()}
 if(!/^https:\/\/(?:vk\.ru|vk\.com)\/[A-Za-z0-9_.-]+\/?$/.test(value.vkUrl))throw Error('Invalid community URL');
 return Object.freeze(value);
}
export const editorial=resolveEditorialSettings(process.env.ANTEMIKA_EDITORIAL_PREVIEW_JSON===undefined?defaults:JSON.parse(process.env.ANTEMIKA_EDITORIAL_PREVIEW_JSON));
