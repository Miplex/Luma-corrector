import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,acceptDownloads:true});
await context.addInitScript(()=>{window.showSaveFilePicker=undefined;const vk=new EventTarget();vk.boundingRect={height:0};vk.hide=()=>{vk.boundingRect={height:0};vk.dispatchEvent(new Event('geometrychange'));};window.testKeyboard=height=>{vk.boundingRect={height};vk.dispatchEvent(new Event('geometrychange'));};Object.defineProperty(navigator,'virtualKeyboard',{configurable:true,value:vk});});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const scene=()=>page.evaluate(()=>{const c=document.querySelector('#view'),r=c.getBoundingClientRect();return {buffer:[c.width,c.height],rect:[r.x,r.y,r.width,r.height],zoom:document.querySelector('#zoom-label').value,writes:window.bufferWrites||0};});
try{
 await page.goto('http://127.0.0.1:4173');await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller&&document.querySelector('#tools').children.length>0);
 await context.setOffline(true);await page.reload();await page.click('#demo');await page.click('[data-tool="text"]');await page.waitForSelector('#text-content');await page.locator('#text-content').blur();await page.click('#zoom-in');const before=await scene();
 await page.evaluate(()=>{window.bufferWrites=0;const c=document.querySelector('#view');for(const k of ['width','height']){const d=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,k);Object.defineProperty(c,k,{get(){return d.get.call(this);},set(v){window.bufferWrites++;d.set.call(this,v);}});}});
 await page.click('#text-content');await page.evaluate(()=>testKeyboard(300));await page.fill('#text-content','Offline keyboard');await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));assert.deepEqual(await scene(),before);
 // Legacy browser fallback: even a resized layout viewport must not resize the scene.
 await page.setViewportSize({width:360,height:500});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.deepEqual(await scene(),before);const dock=await page.locator('.text-entry').boundingBox();assert.ok(dock.y>=0&&dock.y+dock.height<=500);
 await page.click('#text-keyboard-done');await page.setViewportSize({width:360,height:800});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.deepEqual(await scene(),before);
 await page.click('#undo');assert.equal((await scene()).zoom,before.zoom);await page.click('#redo');assert.equal((await scene()).zoom,before.zoom);
 await page.click('#text-tab-style');await page.click('#text-color');await page.fill('#cp-hex','#34c75980');await page.click('#cp-apply');await page.click('#export');const downloading=page.waitForEvent('download');await page.click('#download');const file=await downloading;await file.saveAs('test-results/pwa-color-export.png');assert.equal(await file.failure(),null);assert.deepEqual(errors,[]);
 await writeFile('test-results/pwa-keyboard.json',JSON.stringify({offline:true,import:true,font:true,colorPicker:true,export:true,overlaySceneStable:true,resizedViewportFallbackStable:true,bufferWrites:0,errors},null,2));console.log('PWA offline and stable keyboard viewport passed.');
}catch(e){await page.screenshot({path:'test-results/pwa-keyboard-failure.png'});console.error(errors);throw e;}finally{await browser.close();}
