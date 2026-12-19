import {rgba} from './color.js';
import {fontCSS} from './fonts.js';
import {normalizeText} from './text-model.js';
const graphemes=text=>typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)].map(s=>s.segment):Array.from(text);
export function textMetrics(ctx,layer){
 const l=normalizeText(layer);ctx.font=fontCSS(l);ctx.textAlign='left';
 const native='letterSpacing' in ctx;if(native)ctx.letterSpacing=l.spacing+'px';
 const lines=l.text.split('\n'),widths=lines.map(text=>Math.max(0,ctx.measureText(text).width+(native?0:Math.max(0,graphemes(text).length-1)*l.spacing)));
 return {lines,widths,w:Math.max(l.size,...widths),h:Math.max(1,lines.length)*l.size*l.lineHeight,native};
}
function roundedRect(ctx,x,y,w,h,r){r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
export function drawTextLayer(ctx,layer){
 const l=normalizeText(layer),m=textMetrics(ctx,l),pad=l.backgroundEnabled?l.backgroundPadding:0;
 ctx.save();ctx.translate(l.x,l.y);ctx.rotate(l.angle*Math.PI/180);ctx.scale(l.scale,l.scale);ctx.globalAlpha=l.opacity;
 if(l.backgroundEnabled){ctx.fillStyle=l.background;ctx.globalAlpha=l.opacity*l.backgroundOpacity;roundedRect(ctx,-m.w/2-pad,-m.h/2-pad,m.w+pad*2,m.h+pad*2,l.backgroundRadius);ctx.fill();ctx.globalAlpha=l.opacity;}
 ctx.font=fontCSS(l);if(m.native)ctx.letterSpacing=l.spacing+'px';ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle=rgba(l.color,l.colorAlpha);ctx.strokeStyle=rgba(l.strokeColor,l.strokeAlpha);ctx.lineWidth=l.stroke*2;ctx.lineJoin='round';
 if(l.shadowEnabled){const t=ctx.getTransform(),rgb=l.shadowColor.match(/\w\w/g).map(c=>parseInt(c,16));ctx.shadowColor=`rgba(${rgb.join(',')},${l.shadowOpacity})`;ctx.shadowBlur=l.shadow*Math.hypot(t.a,t.b);ctx.shadowOffsetX=t.a*l.shadowX+t.c*l.shadowY;ctx.shadowOffsetY=t.b*l.shadowX+t.d*l.shadowY;}
 m.lines.forEach((line,i)=>{
  let x=l.align==='left'?-m.w/2:l.align==='right'?m.w/2-m.widths[i]:-m.widths[i]/2;const y=-m.h/2+(i+.5)*l.size*l.lineHeight,start=x;
  if(m.native||!l.spacing){if(l.strokeEnabled&&l.stroke)ctx.strokeText(line,x,y);ctx.fillText(line,x,y);}
  else for(const char of graphemes(line)){if(l.strokeEnabled&&l.stroke)ctx.strokeText(char,x,y);ctx.fillText(char,x,y);x+=ctx.measureText(char).width+l.spacing;}
  if(l.underline)ctx.fillRect(start,y+l.size*.48,m.widths[i],Math.max(1,l.size*.045));
  if(l.strikethrough)ctx.fillRect(start,y-l.size*.03,m.widths[i],Math.max(1,l.size*.045));
 });ctx.restore();
}
export function textBox(ctx,layer){const l=normalizeText(layer),m=textMetrics(ctx,l),pad=l.backgroundEnabled?l.backgroundPadding:0,stroke=l.strokeEnabled?l.stroke:0;return {w:(m.w+2*(pad+stroke))*l.scale,h:(m.h+2*(pad+stroke))*l.scale};}
