import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const native=process.env.LUMA_ANDROID==='1',adb=process.env.ADB||'/home/master/Android/Sdk/platform-tools/adb';
const run=(...args)=>execFileSync(adb,args,{encoding:'utf8',timeout:40000});
if(native){
 run('install','-r','android/app/build/outputs/apk/debug/app-debug.apk');run('shell','am','force-stop','com.luma.photocorrector');run('shell','am','start','-n','com.luma.photocorrector/.MainActivity');
 let socket;for(let i=0;i<100;i++){socket=run('shell','cat','/proc/net/unix').match(/@(webview_devtools_remote_\d+)/)?.[1];if(socket)break;await new Promise(r=>setTimeout(r,100));}assert.ok(socket);run('forward','tcp:9223','localabstract:'+socket);
}
const browser=native?await chromium.connectOverCDP('http://127.0.0.1:9223'):await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const reports=[];
try{
 for(const mode of native?['android']:['desktop','mobile']){
 const context=native?browser.contexts()[0]:await browser.newContext({viewport:mode==='desktop'?{width:1280,height:900}:{width:412,height:915},hasTouch:true,isMobile:mode!=='desktop',deviceScaleFactor:mode==='desktop'?1:2,serviceWorkers:'block'});
 const page=native?context.pages()[0]:await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 if(native)await page.reload();else await page.goto('http://127.0.0.1:4173');
 await page.waitForFunction(()=>document.querySelector('#tools')?.children.length>0);await page.click('#demo');await page.waitForSelector('#editor:not([hidden])');
 const hide=async()=>{await page.evaluate(()=>window.lumaKeyboard?.hide());if(native)await page.waitForFunction(()=>!window.__lumaKeyboard?.visible);};
 const settings=async()=>{await page.click('#more');await page.click('#settings');};
 const settle=()=>page.waitForFunction(()=>!document.documentElement.getAnimations().some(a=>a.playState==='running'));
 const geometry=async id=>{await page.locator('#'+id).evaluate(el=>el.scrollIntoView({block:'center'}));await settle();return page.locator('#'+id).evaluate(el=>{const r=el.getBoundingClientRect(),s=parseFloat(getComputedStyle(el).getPropertyValue('--slider-thumb-size')),min=el.min===''?0:+el.min,max=el.max===''?100:+el.max;return {x:r.x+s/2+(+el.value-min)/(max-min)*(r.width-s),y:r.y+r.height/2,left:r.left,width:r.width,size:s,value:+el.value,min,max,step:el.step==='any'?0:Number(el.step||1)};});};
 const value=id=>page.locator('#'+id).inputValue();
 const cdp=await context.newCDPSession(page),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1,radiusX:1,radiusY:1}]});
 await settings();await page.selectOption('#slider-sensitivity','0');await page.click('#slider-thumb-reset');await settle();assert.equal(await value('slider-thumb-size'),'22');
 const sizes=[];
 for(const size of [18,22,28,34]){
  await page.fill('#slider-thumb-size',String(size));await settle();assert.equal(await page.locator('#slider-thumb-value').textContent(),size+' px');
  await page.fill('#slider-preview','50');let g=await geometry('slider-preview');assert.equal(g.size,size);
  // Track and corners of the thumb bounding square are outside the circular hit region.
  for(const [x,y] of [[g.left+1,g.y],[g.left+g.width/3,g.y],[g.left+g.width-1,g.y],[g.x+size*.45,g.y+size*.45],[g.x+size/2+1,g.y]]){const before=await value('slider-preview');await page.mouse.click(x,y);assert.equal(await value('slider-preview'),before,'track/circle boundary ignored '+mode+' '+size);}
  await page.mouse.move(g.x+size*.2,g.y);await page.mouse.down();assert.equal(await value('slider-preview'),'50','no grab jump');await page.mouse.move(g.x+size*.2+40,g.y,{steps:5});assert.ok(+(await value('slider-preview'))>50);await page.mouse.move(g.left-40,g.y);await page.mouse.up();assert.equal(await value('slider-preview'),'0','release outside clamps');
  await page.fill('#slider-preview','50');g=await geometry('slider-preview');await touch('touchStart',g.x,g.y);assert.equal(await value('slider-preview'),'50');await touch('touchMove',g.x-40,g.y);await touch('touchEnd');assert.ok(+(await value('slider-preview'))<50,'touch drag left');
  await page.fill('#slider-preview','50');g=await geometry('slider-preview');await touch('touchStart',g.x,g.y);await touch('touchMove',g.x+1,g.y-30);await touch('touchEnd');assert.equal(await value('slider-preview'),'50','vertical gesture ignored');
  await touch('touchStart',g.x,g.y);await touch('touchMove',g.x+20,g.y);await touch('touchCancel');const cancelled=await value('slider-preview');await page.mouse.move(g.x+90,g.y);assert.equal(await value('slider-preview'),cancelled,'cancel releases');
  await page.locator('#slider-preview').focus();await page.keyboard.press('Home');assert.equal(await value('slider-preview'),'0');await page.keyboard.press('ArrowRight');assert.equal(await value('slider-preview'),'1');await page.keyboard.press('End');assert.equal(await value('slider-preview'),'100');
  await page.locator('#slider-preview').evaluate(el=>el.disabled=true);g=await geometry('slider-preview');await page.mouse.click(g.x,g.y);assert.equal(await value('slider-preview'),'100');await page.locator('#slider-preview').evaluate(el=>el.disabled=false);
  sizes.push(size);
 }
 // Live adjustment of the size setting itself must preserve a smooth drag.
 await page.fill('#slider-thumb-size','22');let g=await geometry('slider-thumb-size');await page.mouse.move(g.x,g.y);await page.mouse.down();assert.equal(await value('slider-thumb-size'),'22');await page.mouse.move(g.x+40,g.y,{steps:8});await page.mouse.up();assert.ok(+(await value('slider-thumb-size'))>22);
 await page.fill('#slider-thumb-size','28');await page.click('#close-settings');await page.waitForSelector('#settings-dialog',{state:'hidden'});await page.reload();await page.waitForFunction(()=>document.querySelector('#tools')?.children.length>0);await settings();assert.equal(await value('slider-thumb-size'),'28');await settle();assert.equal((await geometry('slider-preview')).size,28);
 await page.click('#slider-thumb-reset');await settle();await page.screenshot({path:`test-results/sliders-settings-${mode}.png`});await page.click('#close-settings');await page.waitForSelector('#settings-dialog',{state:'hidden'});await page.click('#demo');
 const checked=new Set();
 const check=async selector=>{for(const id of await page.locator(selector).evaluateAll(els=>els.map(el=>el.id))){
  const el=page.locator('#'+id);if(!await el.isVisible())continue;
  // Exercise actual pointer defaults at all three positions for every existing control.
  const old=await value(id);let g=await geometry(id);
  for(const x of [g.left+1,g.left+g.width/2,g.left+g.width-1]){if(Math.abs(x-g.x)<=g.size/2)continue;await page.mouse.click(x,g.y);assert.equal(await value(id),old,'track ignored '+id);}
  if(!await el.isDisabled()){g=await geometry(id);const dx=g.value<(g.min+g.max)/2?20:-20;await page.mouse.move(g.x,g.y);await page.mouse.down();assert.equal(await value(id),old,'no initial jump '+id);await page.mouse.move(g.x+dx,g.y,{steps:3});await page.mouse.up();assert.notEqual(await value(id),old,'drag works '+id);await el.fill(old);await el.dispatchEvent('change');}
  checked.add(id);
 }};
 for(const tool of ['light','color','heal','transform']){await page.click(`[data-tool="${tool}"]`);await check('#'+tool+'-panel input[type=range]');}
 await page.click('[data-tool="text"]');await hide();
 for(const tab of ['style','effects','transform']){await page.click('#text-tab-'+tab);await check('#text-pane-'+tab+' input[type=range]');}
 // A vertical touch on the range must scroll the actual settings panel, not edit it.
 await page.click('#text-tab-effects');await page.locator('#text-panel').evaluate(el=>el.scrollTop=0);
 let scrollRange=await geometry('text-stroke'),scrollStart=await page.locator('#text-panel').evaluate(el=>el.scrollTop),scrollValue=await value('text-stroke');
 const scrollX=scrollRange.left+scrollRange.width*.8;
 await touch('touchStart',scrollX,scrollRange.y);for(let i=1;i<=6;i++)await touch('touchMove',scrollX,scrollRange.y-i*12);await touch('touchEnd');
 await page.waitForFunction(start=>document.querySelector('#text-panel').scrollTop>start+10,scrollStart);assert.equal(await value('text-stroke'),scrollValue,'vertical track swipe scrolls without editing');
 await page.click('[data-tool="shapes"]');await page.click('[data-shape="rect"]');await check('#shape-properties input[type=range]');await page.click('#shape-color');await check('#color-picker input[type=range]');await page.click('#cp-cancel');
 await page.click('#export');await page.selectOption('#format','image/jpeg');await check('#quality-row input[type=range]');await page.click('#close-export');
 await settings();await check('#settings-dialog input[type=range]');await page.click('#slider-thumb-reset');await page.click('#close-settings');await page.waitForSelector('#settings-dialog',{state:'hidden'});
 const ids=await page.locator('input[type=range]').evaluateAll(els=>els.map(el=>el.id));assert.deepEqual([...checked].sort(),ids.sort(),'all ranges audited');assert.deepEqual(errors,[]);
 reports.push({mode,sizes,sliderCount:ids.length,ids,trackIgnored:true,circularHitArea:true,noGrabJump:true,mouse:true,touch:true,verticalGesture:true,actualPanelScroll:true,cancel:true,keyboard:true,disabled:true,persistence:true,errors});
 if(!native)await context.close();
 }
 await writeFile(`test-results/sliders-${native?'android':'browser'}.json`,JSON.stringify(reports,null,2));console.log('Slider sizes and thumb-only interaction passed:',reports.map(r=>r.mode+': '+r.sliderCount).join(', '));
}catch(e){for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:'test-results/sliders-failure.png'}).catch(()=>{});throw e;}finally{await browser.close();}
