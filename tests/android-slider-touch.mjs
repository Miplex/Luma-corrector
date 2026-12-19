// Run after tests/sliders.mjs with LUMA_ANDROID=1 on a disposable emulator.
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const adb=process.env.ADB||'/home/master/Android/Sdk/platform-tools/adb',app='com.luma.photocorrector',run=(...args)=>execFileSync(adb,args,{encoding:'utf8',timeout:40000});
run('install','-r','android/app/build/outputs/apk/debug/app-debug.apk');run('shell','am','force-stop',app);run('shell','am','start','-n',app+'/.MainActivity');
let initialSocket;for(let i=0;i<100;i++){initialSocket=run('shell','cat','/proc/net/unix').match(/@(webview_devtools_remote_\d+)/)?.[1];if(initialSocket)break;await new Promise(r=>setTimeout(r,100));}assert.ok(initialSocket);run('forward','tcp:9223','localabstract:'+initialSocket);
let browser=await chromium.connectOverCDP('http://127.0.0.1:9223');let page=browser.contexts()[0].pages()[0];
const ready=()=>page.waitForFunction(()=>document.querySelector('#tools')?.children.length>0),open=async()=>{await page.click('#more');await page.click('#settings');};
try{
 await ready();await open();await page.fill('#slider-thumb-size','28');await page.selectOption('#slider-sensitivity','8');await page.click('#close-settings');await page.waitForSelector('#settings-dialog',{state:'hidden'});await browser.close();
 run('shell','am','force-stop',app);run('shell','am','start','-n',app+'/.MainActivity');let socket;
 for(let i=0;i<100;i++){socket=run('shell','cat','/proc/net/unix').match(/@(webview_devtools_remote_\d+)/)?.[1];if(socket)break;await new Promise(r=>setTimeout(r,100));}assert.ok(socket);run('forward','tcp:9223','localabstract:'+socket);
 browser=await chromium.connectOverCDP('http://127.0.0.1:9223');page=browser.contexts()[0].pages()[0];await ready();await open();assert.equal(await page.locator('#slider-thumb-size').inputValue(),'28','setting survives OS process restart');assert.equal(await page.locator('#slider-sensitivity').inputValue(),'8','sensitivity survives process restart');
 let tag;
 for(let i=0;i<4;i++){
  run('shell','uiautomator','dump','/sdcard/luma-slider.xml');const xml=run('shell','cat','/sdcard/luma-slider.xml'),tags=[...xml.matchAll(/<node[^>]*>/g)].map(m=>m[0]);
  const anr=tags.find(t=>t.includes('resource-id="android:id/aerr_close"'));
  if(anr){assert.ok(xml.includes("System UI isn't responding"),'Only dismiss emulator System UI ANR');const n=anr.match(/bounds="([^"]+)"/)[1].match(/\d+/g).map(Number);run('shell','input','tap',String(Math.round((n[0]+n[2])/2)),String(Math.round((n[1]+n[3])/2)));continue;}
  tag=tags.find(t=>t.includes('class="android.webkit.WebView"'));if(tag)break;
 }
 assert.ok(tag);const bounds=tag.match(/bounds="([^"]+)"/)[1].match(/\d+/g).map(Number),dpr=await page.evaluate(()=>devicePixelRatio);
 const pt=(x,y)=>[String(Math.round(bounds[0]+x*dpr)),String(Math.round(bounds[1]+y*dpr))],tap=(x,y)=>run('shell','input','tap',...pt(x,y)),swipe=(x,y,xx,yy)=>run('shell','input','swipe',...pt(x,y),...pt(xx,yy),'350');
 const values=[];
 for(const size of [18,22,28,34]){
  await page.fill('#slider-thumb-size',String(size));await page.waitForFunction(()=>!document.documentElement.getAnimations().some(a=>a.playState==='running'));await page.fill('#slider-preview','50');await page.locator('#slider-preview').scrollIntoViewIfNeeded();
  const g=await page.locator('#slider-preview').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,left:r.x,width:r.width};});
  tap(g.left+2,g.y);assert.equal(await page.locator('#slider-preview').inputValue(),'50');tap(g.left+g.width-2,g.y);assert.equal(await page.locator('#slider-preview').inputValue(),'50');
  swipe(g.x,g.y,g.x+40,g.y);const value=+(await page.locator('#slider-preview').inputValue());assert.ok(value>50,'Android OS touch drag '+size);values.push({size,value});
  await page.fill('#slider-preview','50');swipe(g.x,g.y,g.x+1,g.y-60);assert.equal(await page.locator('#slider-preview').inputValue(),'50','OS vertical swipe does not edit');
 }
 for(const padding of [0,4,8,12]){
  await page.fill('#slider-thumb-size','22');await page.selectOption('#slider-sensitivity',String(padding));await page.locator('#slider-preview').scrollIntoViewIfNeeded();await page.waitForFunction(()=>!document.documentElement.getAnimations().some(a=>a.playState==='running'));await page.fill('#slider-preview','50');
  const g=await page.locator('#slider-preview').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};}),radius=11+padding;
  tap(g.x+radius+2,g.y);assert.equal(await page.locator('#slider-preview').inputValue(),'50','OS far track ignored');swipe(g.x+radius-1,g.y,g.x+radius+39,g.y);assert.ok(+(await page.locator('#slider-preview').inputValue())>50,'OS local padding captures '+padding);values.push({size:22,padding,value:+await page.locator('#slider-preview').inputValue()});
 }
 await page.selectOption('#slider-sensitivity','4');
 await page.click('#slider-thumb-reset');await page.waitForFunction(()=>!document.documentElement.getAnimations().some(a=>a.playState==='running'));await writeFile('test-results/sliders-android-device.png',execFileSync(adb,['exec-out','screencap','-p']));await page.click('#close-settings');await page.waitForSelector('#settings-dialog',{state:'hidden'});
 await writeFile('test-results/sliders-android-touch.json',JSON.stringify({processRestart:true,sensitivityRestart:true,sensitivityPresets:[0,4,8,12],osTouch:true,trackIgnored:true,verticalGestureIgnored:true,values},null,2));console.log('Android OS touch and process restart passed.');
}finally{await browser.close();}
