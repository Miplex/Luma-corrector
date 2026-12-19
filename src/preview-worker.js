import {GpuPreview} from './gpu-preview.js';
import {adjustPixels} from './adjustments.js';
let master,gpu,gpuVariant,gpuFailed=false;const variants=new Map();
self.onmessage=({data:m})=>{
 try{
  if(m.image){master?.close();master=m.image;variants.clear();gpuVariant=null;}
  if(!master)throw Error('Preview source unavailable');
  const edge=Math.min(m.edge||1200,Math.max(master.width,master.height)),scale=edge/Math.max(master.width,master.height),w=Math.max(1,Math.round(master.width*scale)),h=Math.max(1,Math.round(master.height*scale));
  let v=variants.get(edge);
  if(!v){const canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(master,0,0,w,h);const base=ctx.getImageData(0,0,w,h).data;let opaque=true;for(let i=3;i<base.length;i+=4)if(base[i]!==255){opaque=false;break;}v={canvas,ctx,base,work:new ImageData(w,h),opaque};variants.set(edge,v);}
  let image,backend='cpu';
  if(v.opaque&&!gpuFailed)try{gpu??=new GpuPreview();if(gpuVariant!==v){gpu.source(w,h,v.base);gpuVariant=v;}image=gpu.render(m.adjustments);backend='webgl2';}catch{gpuFailed=true;}
  if(!image){v.work.data.set(v.base);adjustPixels(v.work.data,m.adjustments);v.ctx.putImageData(v.work,0,0);image=v.canvas.transferToImageBitmap();}
  self.postMessage({id:m.id,image,backend},[image]);
 }catch(e){self.postMessage({id:m.id,error:e.message});}
};
