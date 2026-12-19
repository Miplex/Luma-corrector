import {t} from './i18n.js';
export const isNative=()=>window.Capacitor?.isNativePlatform?.()===true;
const call=(method,data={})=>window.Capacitor.nativePromise('PhotoExport',method,data);
async function stageNative(blob,filename){
  const {id}=await call('beginWrite',{filename,mime:blob.type});
  try{
    for(let at=0;at<blob.size;at+=192*1024){const bytes=new Uint8Array(await blob.slice(at,at+192*1024).arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));await call('appendWrite',{id,data:btoa(raw)});}
    return id;
  }catch(e){await call('discard',{id}).catch(()=>{});throw e;}
}
export async function saveNative(blob,filename){const id=await stageNative(blob,filename);try{await call('saveFile',{id});}finally{await call('discard',{id}).catch(()=>{});}}
export async function shareImage(blob,filename){
  if(isNative()){const id=await stageNative(blob,filename);try{await call('shareFile',{id,title:t('share.title')});}catch(e){await call('discard',{id}).catch(()=>{});throw e;}return;}
  const file=new File([blob],filename,{type:blob.type});
  if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),40000);
}
