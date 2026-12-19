import {rgba} from './color.js';
import {textBox,drawTextLayer} from './text-renderer.js';
export {newText} from './text-model.js';
export {textMetrics} from './text-renderer.js';
export function drawLayers(ctx,layers=[]){
  for(const l of layers){
    ctx.save();ctx.translate(l.x,l.y);ctx.rotate(l.angle*Math.PI/180);ctx.globalAlpha=l.opacity;
    if(l.kind==='shape'){
      ctx.fillStyle=rgba(l.color,l.colorAlpha??1);ctx.strokeStyle=rgba(l.color,l.colorAlpha??1);ctx.lineWidth=Math.max(1,l.size*.035);ctx.beginPath();
      if(l.shape==='circle')ctx.ellipse(0,0,l.size/2,l.size/2,0,0,Math.PI*2);
      else if(l.shape==='line'){ctx.moveTo(-l.size/2,0);ctx.lineTo(l.size/2,0);}
      else ctx.rect(-l.size/2,-l.size/2,l.size,l.size);
      if(l.shape==='line'||!l.fill)ctx.stroke();else ctx.fill();
    }else{ctx.restore();drawTextLayer(ctx,l);continue;}
    ctx.restore();
  }
}
export function layerBox(ctx,l){return l.kind==='shape'?{w:l.size,h:l.shape==='line'?Math.max(24,l.size*.1):l.size}:textBox(ctx,l);}
export function hitLayer(ctx,l,p){const a=-l.angle*Math.PI/180,dx=p.x-l.x,dy=p.y-l.y, x=dx*Math.cos(a)-dy*Math.sin(a),y=dx*Math.sin(a)+dy*Math.cos(a),b=layerBox(ctx,l);return Math.abs(x)<=b.w/2+l.size*.15&&Math.abs(y)<=b.h/2+l.size*.15;}
