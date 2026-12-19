import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
await mkdir('test-results',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true,locale:'ru-RU',serviceWorkers:'block'});
await context.addInitScript(()=>{window.showSaveFilePicker=undefined;});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.accept());
try{
 await page.goto('http://127.0.0.1:4173');await page.click('#demo');await page.waitForSelector('#editor:not([hidden])');
 await page.waitForFunction(()=>!document.querySelector('#export').disabled);await page.screenshot({path:'test-results/desktop.png'});
 assert.equal(await page.locator('#tool-title').textContent(),'Свет');
 // Critical integration: real colour pixels, shared pipeline, export and decoding.
 const check=await page.evaluate(async()=>{
  const {exportPixels}=await import('/src/io.js');const {defaults}=await import('/src/adjustments.js');
  const c=document.createElement('canvas');c.width=80;c.height=60;const x=c.getContext('2d');x.fillStyle='rgb(50,100,150)';x.fillRect(0,0,80,60);
  const config={angle:0,flipX:false,flipY:false,crop:null,adjustments:{...defaults(),exposure:1},layers:[{id:'text',kind:'text',text:'Luma',x:40,y:30,size:14,angle:0,font:'sans-serif',bold:true,italic:false,underline:true,align:'center',spacing:0,lineHeight:1.25,color:'#ffffff',opacity:1,stroke:0,strokeColor:'#000000',shadow:0,background:'#000000',backgroundOpacity:0}]};
  const blob=await exportPixels({image:c,w:80,h:60,config,crop:{x:-40,y:-30,w:80,h:60},ow:80,oh:60,type:'image/png',quality:1});
  const im=await createImageBitmap(blob);const out=document.createElement('canvas');out.width=80;out.height=60;const ctx=out.getContext('2d');ctx.drawImage(im,0,0);im.close();const data=ctx.getImageData(0,0,80,60).data;
  let white=0;for(let i=0;i<data.length;i+=4)if(data[i]>220&&data[i+1]>220&&data[i+2]>220)white++;
  return {type:blob.type,width:out.width,height:out.height,pixel:[...data.slice(0,4)],white};
 });assert.equal(check.type,'image/png');assert.equal(check.width,80);assert.ok(check.pixel[0]>50);assert.ok(check.white>10,'text included in exported pixels');
 await page.locator('#exposure').fill('1');await page.locator('#exposure').dispatchEvent('input');await page.locator('#exposure').dispatchEvent('change');
 await page.click('#undo');assert.equal(await page.locator('#exposure').inputValue(),'0');await page.click('#redo');assert.equal(await page.locator('#exposure').inputValue(),'1');
 await page.click('[data-tool="auto"]');await page.click('#auto-apply');await page.click('[data-tool="filter"]');await page.click('[data-preset="mono"]');assert.equal(await page.locator('#saturation').inputValue(),'-100');await page.click('[data-tool="color"]');await page.click('[data-reset-group="color"]');assert.equal(await page.locator('#saturation').inputValue(),'0');await page.locator('#saturation').fill('-30');await page.locator('#saturation').dispatchEvent('input');await page.locator('#saturation').dispatchEvent('change');
 await page.click('[data-tool="text"]');await page.fill('#text-content','Luma\nСвет и цвет');await page.locator('#text-content').blur();
 await page.click('#duplicate-text');assert.equal(await page.locator('#layer-list button').count(),2);await page.click('#delete-text');assert.equal(await page.locator('#layer-list button').count(),1);await page.click('#undo');assert.equal(await page.locator('#layer-list button').count(),2);
 await page.click('[data-tool="shapes"]');await page.click('[data-shape="circle"]');assert.equal(await page.locator('#shape-properties').isVisible(),true);await page.locator('#shape-fill').check();await page.click('#delete-shape');await page.click('[data-tool="crop"]');await page.click('[data-ratio="1:1"]');await page.click('#action-apply');
 await page.click('[data-tool="transform"]');await page.click('#right');await page.click('#flip-x');
 await page.click('#compare');assert.equal(await page.locator('#badge').isVisible(),true);await page.click('#compare');assert.equal(await page.locator('#badge').isVisible(),false);
 await page.click('#compare');await page.mouse.move(5,5);await page.click('#compare');
 await page.click('#export');await page.selectOption('#format','image/png');
 const downloadPromise=page.waitForEvent('download');await page.click('#download');const download=await downloadPromise;await download.saveAs('test-results/result.png');assert.equal(await download.failure(),null);
 await page.setInputFiles('#file','test-results/result.png');await page.waitForFunction(()=>document.querySelector('#filename').textContent==='result.png');
 // Retouch must complete through the actual healing worker.
 await page.click('[data-tool="heal"]');await page.locator('#size').fill('12');
 const box=await page.locator('#view').boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
 await page.waitForFunction(()=>!document.querySelector('#undo').disabled,{timeout:35000});
 assert.match(await page.locator('#status').textContent(),/восстановлен|Изменений нет/);
 const layouts=[];
 for(const [width,height] of [[320,320],[320,640],[360,800],[412,915],[768,1024],[1024,768],[800,360]]){
  await page.setViewportSize({width,height});await page.click('[data-tool="light"]');
  const layout=await page.evaluate(()=>{const nav=document.querySelector('#tools').getBoundingClientRect(),stage=document.querySelector('#stage').getBoundingClientRect(),top=document.querySelector('.top').getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth,navBottom:nav.bottom,height:innerHeight,stageHeight:stage.height,topWidth:top.width};});
  assert.ok(!layout.overflow,`${width} no page overflow`);assert.ok(layout.navBottom<=height+1,`${width} bottom tools fit`);assert.ok(layout.stageHeight>50,`${width} preview remains visible`);layouts.push({width,height,...layout});
  await page.screenshot({path:`test-results/layout-${width}x${height}.png`});
 }
 assert.deepEqual(errors,[]);await writeFile('test-results/browser.json',JSON.stringify({export:check,layouts,errors},null,2));console.log('Browser integration passed: colour, text, crop, rotate, healing, history, comparison, PNG export/reopen, 7 layouts.');
}catch(e){await page.screenshot({path:'test-results/failure.png'});console.error('Page errors:',errors,'Export:',await page.locator('#export-status').textContent());throw e;}finally{await browser.close();}
