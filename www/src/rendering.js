import {ensureLayerFonts} from './fonts.js';
import {adjustPixels} from './adjustments.js';
import {drawLayers} from './layers.js';
export function paintImage(ctx,image,w,h,s){
  ctx.rotate(s.angle*Math.PI/180);ctx.scale(s.flipX?-1:1,s.flipY?-1:1);ctx.drawImage(image,-w/2,-h/2,w,h);
}
export function paintLayers(ctx,w,h,s){ctx.save();ctx.rotate(s.angle*Math.PI/180);ctx.scale(s.flipX?-1:1,s.flipY?-1:1);ctx.translate(-w/2,-h/2);drawLayers(ctx,s.layers);ctx.restore();}
function correctedSurface(image,w,h,makeCanvas){const canvas=makeCanvas(w,h),ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx){canvas.width=canvas.height=1;throw Error("ui.notEnoughMemoryToProcessTheImage");}ctx.drawImage(image,0,0,w,h);return {canvas,ctx};}
function correctBand(ctx,w,h,y,adjustments){const data=ctx.getImageData(0,y,w,Math.min(128,h-y));adjustPixels(data.data,adjustments);ctx.putImageData(data,0,y);}
export function correctedCanvas(image,w,h,adjustments,makeCanvas){
  const {canvas,ctx}=correctedSurface(image,w,h,makeCanvas);
  try{for(let y=0;y<h;y+=128)correctBand(ctx,w,h,y,adjustments);return canvas;}
  catch(e){canvas.width=canvas.height=1;throw e;}
}
// Older WebViews without OffscreenCanvas yield between small bands during export.
export async function correctedCanvasCooperative(image,w,h,adjustments,makeCanvas){
  const {canvas,ctx}=correctedSurface(image,w,h,makeCanvas);
  try{for(let y=0;y<h;y+=128){correctBand(ctx,w,h,y,adjustments);await new Promise(resolve=>setTimeout(resolve,0));}return canvas;}
  catch(e){canvas.width=canvas.height=1;throw e;}
}
export async function renderExport(m,makeCanvas,encode,cooperative=false){
  const {image,w,h,config,crop,ow,oh,type,quality}=m;
  const changed=Object.values(config.adjustments||{}).some(v=>v!==0);let corrected=image,out;
  try{
    await ensureLayerFonts(config.layers);
    if(changed)corrected=await (cooperative?correctedCanvasCooperative:correctedCanvas)(image,w,h,config.adjustments,makeCanvas);
    out=makeCanvas(ow,oh);const c=out.getContext('2d');if(!c)throw Error("ui.notEnoughMemoryToExport");
    if(type==='image/jpeg'){c.fillStyle='#fff';c.fillRect(0,0,ow,oh);}
    c.imageSmoothingQuality='high';c.scale(ow/crop.w,oh/crop.h);c.translate(-crop.x,-crop.y);
    c.save();paintImage(c,corrected,w,h,config);c.restore();paintLayers(c,w,h,config);
    return await encode(out,type,quality);
  }finally{if(changed&&corrected!==image)corrected.width=corrected.height=1;if(out)out.width=out.height=1;}
}
