import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{const p=await browser.newPage();await p.goto('http://127.0.0.1:4173');const result=await p.evaluate(async()=>{
 const {exportPixels}=await import('/src/io.js'),{defaults}=await import('/src/adjustments.js'),{newText}=await import('/src/text-model.js');
 const source=document.createElement('canvas');source.width=source.height=100;
 const alpha=async layer=>{const blob=await exportPixels({image:source,w:100,h:100,config:{angle:0,flipX:false,flipY:false,crop:null,adjustments:defaults(),layers:[layer]},crop:{x:-50,y:-50,w:100,h:100},ow:100,oh:100,type:'image/png',quality:1}),bitmap=await createImageBitmap(blob),out=document.createElement('canvas');out.width=out.height=100;const ctx=out.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();const d=ctx.getImageData(0,0,100,100).data;let max=0;for(let i=3;i<d.length;i+=4)max=Math.max(max,d[i]);return max;};
 const text={...newText(100,100,'M'),size:60};
 return {shape:await alpha({kind:'shape',shape:'rect',x:50,y:50,size:40,angle:0,opacity:.8,color:'#ff0000',colorAlpha:.25,fill:true}),text:await alpha({...text,colorAlpha:.4,opacity:.5}),stroke:await alpha({...text,colorAlpha:0,strokeEnabled:true,stroke:3,strokeColor:'#0000ff',strokeAlpha:.25}),background:await alpha({...text,colorAlpha:0,backgroundEnabled:true,backgroundOpacity:.3,backgroundRadius:10})};
 });assert.equal(result.shape,51);assert.equal(result.text,51);assert.ok(Math.abs(result.stroke-64)<=1);assert.ok(Math.abs(result.background-77)<=1);console.log('RGBA alpha preserved in exported text, stroke, background and shapes:',result);
}finally{await browser.close();}
