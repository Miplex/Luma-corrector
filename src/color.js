import {clamp} from './geometry.js';
export const byte=v=>Math.round(clamp(Number(v)||0,0,255));
export function parseColor(value,alpha=1){
 let hex=String(value).trim().replace(/^#/,'');if(!/^(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(hex))return null;
 if(hex.length<5)hex=[...hex].map(c=>c+c).join('');
 return {hex:'#'+hex.slice(0,6).toLowerCase(),a:hex.length===8?parseInt(hex.slice(6),16)/255:clamp(Number(alpha)||0,0,1)};
}
export const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export const rgbHex=(r,g,b)=>'#'+[r,g,b].map(v=>byte(v).toString(16).padStart(2,'0')).join('');
export const rgba=(hex,alpha=1)=>`rgba(${channels(hex).join(',')},${clamp(alpha,0,1)})`;
export const colorHex=({hex,a})=>hex+(a<1?byte(a*255).toString(16).padStart(2,'0'):'');
export function rgbToHsv(hex){const [r,g,b]=channels(hex).map(v=>v/255),max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;let h=0;if(delta){h=max===r?(g-b)/delta+(g<b?6:0):max===g?(b-r)/delta+2:(r-g)/delta+4;h*=60;}return {h,s:max?delta/max:0,v:max};}
export function hsvToHex(h,s,v){h=((h%360)+360)%360;s=clamp(s,0,1);v=clamp(v,0,1);const c=v*s,x=c*(1-Math.abs(h/60%2-1)),m=v-c,[r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return rgbHex((r+m)*255,(g+m)*255,(b+m)*255);}
export function rgbToHsl(hex){const {h,s,v}=rgbToHsv(hex),l=v*(1-s/2);return {h,s:l===0||l===1?0:(v-l)/Math.min(l,1-l),l};}
export function hslToHex(h,s,l){s=clamp(s,0,1);l=clamp(l,0,1);const v=l+s*Math.min(l,1-l);return hsvToHex(h,v?2*(1-l/v):0,v);}
export function readColors(storage,key,limit){try{const values=JSON.parse(storage?.getItem(key)||'[]');if(!Array.isArray(values))return [];return [...new Set(values.map(v=>parseColor(v)).filter(Boolean).map(colorHex))].slice(0,limit);}catch{return [];}}
export function rememberColor(colors,color,limit=12){const value=colorHex(color);return [value,...colors.filter(c=>c!==value)].slice(0,limit);}
