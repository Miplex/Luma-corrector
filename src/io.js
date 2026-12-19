export async function openImage(file){
  if(!file||!(/\.(jpe?g|png|webp)$/i.test(file.name)||/^image\/(jpeg|png|webp)$/.test(file.type))) throw Error("ui.chooseAJpegPngOrWebpImage");
  if(file.size>100*1024*1024) throw Error("ui.theFileIsLargerThan100Mb");
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  if(bitmap.width*bitmap.height>48_000_000||Math.max(bitmap.width,bitmap.height)>16384){
    bitmap.close();throw Error("ui.imagesUpTo48MpAnd16384");
  }
  return bitmap;
}
export {paintImage} from './rendering.js';
import {renderExport} from './rendering.js';
export async function encode(canvas,type,quality){
  const blob=await new Promise((ok,no)=>canvas.toBlob(x=>x?ok(x):no(Error("ui.couldNotSaveTheImage")),type,quality));
  if(blob.type!==type) throw Error("ui.thisBrowserDoesNotSupportTheSelectedFormat");
  return blob;
}

export async function exportPixels(params){
  const {image}=params;
  if(typeof OffscreenCanvas==='function' && 'convertToBlob' in OffscreenCanvas.prototype){
    const renderer=new Worker(new URL('./export-worker.js',import.meta.url),{type:'module'});
    try{
      const bitmap=await createImageBitmap(image);
      return await new Promise((resolve,reject)=>{
        renderer.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.blob);
        renderer.onerror=e=>reject(Error(e.message||"ui.backgroundExportFailed"));
        renderer.postMessage({...params,image:bitmap},[bitmap]);
      });
    }finally{renderer.terminate();}
  }
  return renderExport(params,(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;},encode,true);
}
