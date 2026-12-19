import {renderExport} from './rendering.js';
self.onmessage=async({data:m})=>{
  try{const blob=await renderExport(m,(w,h)=>new OffscreenCanvas(w,h),async(c,type,quality)=>{const b=await c.convertToBlob({type,quality});if(b.type!==type)throw Error("ui.theFormatIsNotSupported");return b;});self.postMessage({blob});}
  catch(e){self.postMessage({error:e.message});}
  finally{m.image.close();}
};
