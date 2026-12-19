import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:4173');
 const result=await page.evaluate(async()=>{
  const {textFonts,ensureLayerFonts}=await import('/src/fonts.js'),{newText}=await import('/src/text-model.js'),{renderExport,paintImage,paintLayers}=await import('/src/rendering.js'),{exportPixels}=await import('/src/io.js'),{defaults}=await import('/src/adjustments.js');
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;},encode=(c,type,quality)=>new Promise(r=>c.toBlob(r,type,quality)),source=canvas(600,480);const sourceCtx=source.getContext('2d');sourceCtx.fillStyle='#333333';sourceCtx.fillRect(0,0,600,480);
  const read=async blob=>{const bitmap=await createImageBitmap(blob),c=canvas(600,480),x=c.getContext('2d');x.drawImage(bitmap,0,0);bitmap.close();return x.getImageData(0,0,600,480).data;};
  const results=[];
  for(const font of textFonts)for(const italic of [false,true]){
   const layer={...newText(600,480,'İstanbul çğ ıİ öşü\nПривет, мир! Hello'),font:font.id,size:32,bold:true,italic,underline:true,strikethrough:true,spacing:1.5,lineHeight:1.4,opacity:.8,color:'#2bd4ec',align:'center',x:300,y:240,scale:1.15,angle:13,strokeEnabled:true,stroke:1.5,strokeColor:'#fff3cc',shadowEnabled:true,shadow:12,shadowColor:'#ff0077',shadowOpacity:.6,shadowX:14,shadowY:-9,backgroundEnabled:true,background:'#274029',backgroundOpacity:.5,backgroundRadius:16,backgroundPadding:14};
   const config={angle:0,flipX:false,flipY:false,crop:null,adjustments:defaults(),layers:[layer]},params={image:source,w:600,h:480,config,crop:{x:-300,y:-240,w:600,h:480},ow:600,oh:480,type:'image/png',quality:1};
   const worker=await read(await exportPixels(params)),main=await read(await renderExport(params,canvas,encode,true));
   let mismatch=0,maxDelta=0,changed=0;for(let i=0;i<main.length;i++){if(worker[i]!==main[i])mismatch++;maxDelta=Math.max(maxDelta,Math.abs(worker[i]-main[i]));if(i%4!==3&&main[i]!==51)changed++;}
   // Render the same scene as the app preview at half scale, then compare a reduced export.
   await ensureLayerFonts(config.layers);const preview=canvas(300,240),ctx=preview.getContext('2d');ctx.scale(.5,.5);ctx.translate(300,240);ctx.save();paintImage(ctx,source,600,480,config);ctx.restore();paintLayers(ctx,600,480,config);
   const exported=await exportPixels(params),bitmap=await createImageBitmap(exported),reduced=canvas(300,240),rctx=reduced.getContext('2d');rctx.drawImage(bitmap,0,0,300,240);bitmap.close();const p=ctx.getImageData(0,0,300,240).data,r=rctx.getImageData(0,0,300,240).data;let diff=0;for(let i=0;i<p.length;i++)diff+=Math.abs(p[i]-r[i]);
   results.push({font:font.id,italic,mismatch,maxDelta,changed,previewMeanDelta:diff/p.length});
  }
  return results;
 });
 for(const r of result){assert.ok(r.changed>1000,r.font+' rendered');assert.ok(r.maxDelta<=2,r.font+' worker pixels');assert.ok(r.mismatch<600*480*.03,r.font+' worker and main match');assert.ok(r.previewMeanDelta<3,r.font+' scaled preview matches export');}
 await writeFile('test-results/text-rendering.json',JSON.stringify(result,null,2));console.log('Ten font/style combinations passed worker/main and preview/export comparison.');
}finally{await browser.close();}
