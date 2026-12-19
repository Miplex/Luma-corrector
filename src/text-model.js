/**
 * TextStyle: font, size, colour, weight, italic, decorations, alignment and spacing.
 * TextEffects: independently enabled stroke, shadow and rounded background.
 * TextTransform: source-image x/y, uniform scale and angle in degrees.
 * TextLayer: stable id + content + these flat properties. The flat representation
 * preserves compatibility with the original editor state and shared history.
 */
import {clamp,pose,bounds} from './geometry.js';
export const textStyleDefaults={font:'Inter',bold:false,italic:false,underline:false,strikethrough:false,align:'center',spacing:0,lineHeight:1.25,color:'#ffffff',colorAlpha:1,opacity:1};
export const textEffectDefaults={strokeEnabled:false,strokeAlpha:1,stroke:0,strokeColor:'#242428',shadowEnabled:false,shadow:0,shadowColor:'#000000',shadowOpacity:.5,shadowX:0,shadowY:4,backgroundEnabled:false,background:'#ffffff',backgroundOpacity:0,backgroundRadius:0,backgroundPadding:8};
export const textTransformDefaults={angle:0,scale:1};
export function newText(w,h,text=''){return {id:crypto.randomUUID(),kind:'text',text,x:w/2,y:h/2,size:Math.max(16,w*.065),...textStyleDefaults,...textEffectDefaults,...textTransformDefaults};}
// Old layers remain valid; their existing effects retain their appearance.
export function normalizeText(l){return {...textStyleDefaults,...textEffectDefaults,...textTransformDefaults,...l,strokeEnabled:l.strokeEnabled??l.stroke>0,shadowEnabled:l.shadowEnabled??l.shadow>0,backgroundEnabled:l.backgroundEnabled??l.backgroundOpacity>0};}
export function normalizeColor(value){const s=String(value).trim();if(/^#[\da-f]{6}$/i.test(s))return s.toLowerCase();if(/^#[\da-f]{3}$/i.test(s))return '#'+[...s.slice(1)].map(c=>c+c).join('').toLowerCase();return null;}
export const colorChannels=color=>[1,3,5].map(at=>parseInt(color.slice(at,at+2),16));
export const rgbColor=values=>'#'+values.map(v=>Math.round(clamp(Number(v)||0,0,255)).toString(16).padStart(2,'0')).join('');
export function moveLayer(layers,id,direction){const result=[...layers],index=result.findIndex(l=>l.id===id);if(index<0)return result;const [l]=result.splice(index,1),to=direction==='front'?result.length:direction==='back'?0:clamp(index+(direction==='up'?1:-1),0,result.length);result.splice(to,0,l);return result;}

// Centre against the visible photo axes even when the photo is rotated or flipped.
export function centeredTextPosition(layer,axis,w,h,state){
 const frame=state.crop??bounds(w,h,state),point=pose(layer,w,h,state);
 point[axis]=frame[axis]+(axis==='x'?frame.w:frame.h)/2;
 return pose(point,w,h,state,true);
}
