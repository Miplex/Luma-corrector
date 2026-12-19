import {catalogs} from './locales.js';
export const supportedLanguages=Object.keys(catalogs);
export function detectLanguage(languages=[]){for(const locale of languages){const code=String(locale).toLowerCase().split(/[-_]/)[0];if(supportedLanguages.includes(code))return code;/* First preferred locale decides; unsupported locales use English. */return 'en';}return 'en';}
export function initialLanguage(storage,locales){try{const saved=storage?.getItem('luma-language');if(supportedLanguages.includes(saved))return saved;}catch{}return detectLanguage(locales);}
let storage;try{storage=globalThis.localStorage;}catch{}
let language=initialLanguage(storage,globalThis.navigator?.languages||[globalThis.navigator?.language||'en']);
export const getLanguage=()=>language;
export function t(key,params={}){return (catalogs[language][key]??catalogs.en[key]??key).replace(/\{(\w+)\}/g,(m,name)=>String(params[name]?.key?t(params[name].key):params[name]??m));}
const numberFormats=new Map();
export const number=value=>{let formatter=numberFormats.get(language);if(!formatter){formatter=new Intl.NumberFormat(language,{maximumFractionDigits:2});numberFormats.set(language,formatter);}return formatter.format(value);};
export function setLanguage(next){if(!supportedLanguages.includes(next))return;language=next;try{globalThis.localStorage?.setItem('luma-language',next);}catch{}if(globalThis.document){document.documentElement.lang=next;globalThis.dispatchEvent(new CustomEvent('languagechange'));}}
export const errorKey=error=>catalogs.en[error?.message]?error.message:'error.generic';
export function setMessage(el,key,params={}){el.dataset.message=key;el.dataset.messageParams=JSON.stringify(params);el.textContent=t(key,params);}
export function translateDOM(root=document){
 document.documentElement.lang=language;
 for(const el of root.querySelectorAll('[data-i18n]'))el.textContent=t(el.dataset.i18n);
 for(const attr of ['title','aria-label','placeholder','label'])for(const el of root.querySelectorAll('[data-i18n-'+attr+']'))el.setAttribute(attr,t(el.getAttribute('data-i18n-'+attr)));
 for(const el of root.querySelectorAll('[data-message]'))el.textContent=t(el.dataset.message,JSON.parse(el.dataset.messageParams||'{}'));
}

export async function initializeLanguage(){
 let saved;try{saved=storage?.getItem('luma-language');}catch{}
 if(supportedLanguages.includes(saved)||!globalThis.Capacitor?.isNativePlatform?.())return;
 try{const result=await globalThis.Capacitor.nativePromise('PhotoExport','deviceLanguage',{});language=detectLanguage([result.locale]);}catch{}
}
