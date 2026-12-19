import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:4173');
 const result=await page.evaluate(async()=>{
  const {exportPixels,openImage}=await import('/src/io.js'),{defaults}=await import('/src/adjustments.js'),{renderExport}=await import('/src/rendering.js');
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const encode=(c,type,quality)=>new Promise(resolve=>c.toBlob(resolve,type,quality));
  const c=canvas(80,60),ctx=c.getContext('2d');ctx.fillStyle='#326496';ctx.fillRect(0,0,40,60);
  const config={angle:0,flipX:false,flipY:false,crop:null,adjustments:{...defaults(),temperature:15},layers:[]};
  const params={image:c,w:80,h:60,config,crop:{x:-40,y:-30,w:80,h:60},ow:80,oh:60,type:'image/png',quality:.95};
  async function read(blob){const im=await createImageBitmap(blob),out=canvas(im.width,im.height),x=out.getContext('2d');x.drawImage(im,0,0);im.close();return {w:out.width,h:out.height,data:x.getImageData(0,0,out.width,out.height).data};}
  const png=await read(await exportPixels(params)),fallback=await read(await renderExport(params,canvas,encode,true));
  const equal=png.data.every((v,i)=>v===fallback.data[i]),alpha=png.data[(30*80+70)*4+3];
  const jpeg=await read(await exportPixels({...params,type:'image/jpeg'})),webp=await read(await exportPixels({...params,type:'image/webp'}));
  config.angle=90;config.adjustments=defaults();const rotated=await read(await exportPixels({...params,config,crop:{x:-30,y:-40,w:60,h:80},ow:60,oh:80}));
  // A minimal real JPEG EXIF block with orientation 6 (90° clockwise).
  const raw=new Uint8Array(await (await encode(c,'image/jpeg',.95)).arrayBuffer());
  const exif=new Uint8Array([0xff,0xe1,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,0x12,1,3,0,1,0,0,0,6,0,0,0,0,0,0,0]);
  const oriented=await openImage(new File([raw.slice(0,2),exif,raw.slice(2)],'oriented.jpg',{type:'image/jpeg'}));
  const orientation={w:oriented.width,h:oriented.height};oriented.close();
  const medium=canvas(1600,1200);medium.getContext('2d').fillRect(0,0,1600,1200);let fallbackTicks=0;const fallbackTimer=setInterval(()=>fallbackTicks++,5);await renderExport({...params,image:medium,w:1600,h:1200,crop:{x:-800,y:-600,w:1600,h:1200},ow:1600,oh:1200,config:{...config,angle:0,adjustments:{...defaults(),exposure:.2}}},canvas,encode,true);clearInterval(fallbackTimer);medium.width=medium.height=1;
  const big=canvas(8000,6000);const bctx=big.getContext('2d');bctx.fillStyle='#607080';bctx.fillRect(0,0,8000,6000);
  let ticks=0;const timer=setInterval(()=>ticks++,10),start=performance.now();
  const large=await exportPixels({image:big,w:8000,h:6000,config:{...config,angle:0,adjustments:{...defaults(),exposure:.2}},crop:{x:-4000,y:-3000,w:8000,h:6000},ow:8000,oh:6000,type:'image/jpeg',quality:.92});
  clearInterval(timer);big.width=big.height=1;const largeBitmap=await createImageBitmap(large),largeResult={width:largeBitmap.width,height:largeBitmap.height,bytes:large.size,ms:Math.round(performance.now()-start),ticks};largeBitmap.close();
  return {equal,alpha,fallbackTicks,jpegAlpha:jpeg.data[3],jpegWhite:[...jpeg.data.slice((30*80+70)*4,(30*80+70)*4+3)],webpAlpha:webp.data[(30*80+70)*4+3],rotated:{w:rotated.w,h:rotated.h},orientation,large:largeResult};
 });
 assert.ok(result.fallbackTicks>3,'fallback yields to the UI');assert.equal(result.equal,true,'fallback and worker pixels match');assert.equal(result.alpha,0);assert.equal(result.webpAlpha,0);assert.equal(result.jpegAlpha,255);assert.ok(result.jpegWhite.every(v=>v>245));assert.deepEqual(result.rotated,{w:60,h:80});assert.deepEqual(result.orientation,{w:60,h:80});assert.equal(result.large.width,8000);assert.equal(result.large.height,6000);assert.ok(result.large.ticks>10,'UI continues ticking during full-resolution export');
 await writeFile('test-results/export.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
