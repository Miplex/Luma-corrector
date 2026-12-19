import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const native=process.env.LUMA_ANDROID==='1',adb=process.env.ADB||'/home/master/Android/Sdk/platform-tools/adb',run=(...args)=>execFileSync(adb,args,{encoding:'utf8',timeout:40000});
if(native){run('install','-r','android/app/build/outputs/apk/debug/app-debug.apk');run('shell','am','force-stop','com.luma.photocorrector');run('shell','am','start','-n','com.luma.photocorrector/.MainActivity');let socket;for(let i=0;i<100;i++){socket=run('shell','cat','/proc/net/unix').match(/@(webview_devtools_remote_\d+)/)?.[1];if(socket)break;await new Promise(r=>setTimeout(r,100));}assert.ok(socket);run('forward','tcp:9223','localabstract:'+socket);}
const browser=native?await chromium.connectOverCDP('http://127.0.0.1:9223'):await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const reports=[];
try{
 const context=native?browser.contexts()[0]:await browser.newContext({viewport:{width:412,height:915},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:'block'}),page=native?context.pages()[0]:await context.newPage(),errors=[];
 page.on('dialog',d=>d.accept());page.on('pageerror',e=>errors.push(e.message));
 if(native)await page.reload();else{await context.addInitScript(()=>window.showSaveFilePicker=undefined);await page.goto('http://127.0.0.1:4173');}
 await page.waitForFunction(()=>document.querySelector('#tools')?.children.length>0);
 if(native)await page.evaluate(()=>{const original=Capacitor.nativePromise.bind(Capacitor);window.__exportChunks=[];Capacitor.nativePromise=(plugin,method,data)=>{if(plugin==='PhotoExport'){if(method==='beginWrite')window.__exportChunks=[];if(method==='appendWrite')window.__exportChunks.push(data.data);if(method==='saveFile')return Promise.resolve({});}return original(plugin,method,data);};});
 await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=400;c.height=300;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,400,300);g.addColorStop(0,'#204090');g.addColorStop(1,'#c07030');x.fillStyle=g;x.fillRect(0,0,400,300);x.fillStyle='#fff';x.fillRect(195,145,10,10);const blob=await new Promise(r=>c.toBlob(r)),dt=new DataTransfer();dt.items.add(new File([blob],'actions.png',{type:'image/png'}));const el=document.querySelector('#file');el.files=dt.files;el.dispatchEvent(new Event('change'));});
 await page.waitForSelector('#editor:not([hidden])');
 const hide=async()=>{await page.evaluate(()=>window.lumaKeyboard.hide());if(native)await page.waitForFunction(()=>!window.__lumaKeyboard?.visible);};
 const apply=async()=>{await page.click('#action-apply');await page.waitForSelector('.action-bar-slot',{state:'hidden'});};
 const cancel=async()=>{await page.click('#action-cancel');await page.waitForSelector('.action-bar-slot',{state:'hidden'});};
 const reset=async()=>{await page.click('#action-menu');await page.click('#action-reset');};
 const edit=async(id,value)=>{await page.locator('#'+id).fill(String(value));await page.locator('#'+id).dispatchEvent('change');};
 const enter=async tool=>{await page.click(`[data-tool="${tool}"]`);if(tool==='text'){await page.waitForSelector('#text-content');await hide();}await page.waitForSelector('#action-apply');};
 const hash=async()=>{await page.click('#export');await page.selectOption('#format','image/png');let bytes;if(native){await page.click('#download');await page.waitForSelector('#export-dialog',{state:'hidden'});bytes=Buffer.concat((await page.evaluate(()=>window.__exportChunks)).map(v=>Buffer.from(v,'base64')));}else{const pending=page.waitForEvent('download');await page.click('#download');const download=await pending;bytes=await readFile(await download.path());}return createHash('sha256').update(bytes).digest('hex');};
 await apply();const original=await hash();
 await enter('light');await edit('brightness',25);await apply();const baseline=await hash();assert.notEqual(baseline,original);
 await enter('light');await edit('contrast',50);await cancel();assert.equal(await hash(),baseline,'Cancel preserves previous confirmed light edits');
 await page.click('#undo');assert.equal(await hash(),original);await page.click('#redo');assert.equal(await hash(),baseline,'previous Undo/Redo preserved');
 await page.click('#undo');await enter('color');await edit('tint',30);await cancel();assert.equal(await hash(),original,'Cancel restores entry with pending Redo');await page.click('#redo');assert.equal(await hash(),baseline,'Cancel preserves pre-existing Redo stack');
 await enter('color');await edit('saturation',-60);await reset();assert.equal(await page.locator('#saturation').inputValue(),'0');assert.equal(await page.locator('#brightness').inputValue(),'25');await cancel();assert.equal(await hash(),baseline);
 await enter('crop');await page.click('[data-ratio="1:1"]');await page.click('#crop-rotate');await reset();await cancel();assert.equal(await hash(),baseline,'Crop Cancel/Reset');
 await enter('crop');await page.click('[data-ratio="1:1"]');await apply();const cropped=await hash();assert.notEqual(cropped,baseline);await page.click('#undo');assert.equal(await hash(),baseline);await page.click('#redo');assert.equal(await hash(),cropped);
 await enter('transform');await page.click('#right');await page.click('#flip-x');await reset();await cancel();assert.equal(await hash(),cropped,'Rotate Reset and Cancel');
 await enter('transform');await page.click('#right');await apply();const rotated=await hash();assert.notEqual(rotated,cropped);
 await enter('heal');await edit('size',24);const defect=await page.locator('#view').boundingBox();await page.mouse.click(defect.x+defect.width/2,defect.y+defect.height/2);await page.waitForFunction(()=>!document.querySelector('#action-apply').disabled);assert.notEqual(await hash(),rotated,'Healing really changes visible source pixels');await cancel();assert.equal(await hash(),rotated,'Healing Cancel restores exact source pixels');
 
 await enter('text');await page.fill('#text-content','Cancel this');await cancel();assert.equal(await page.locator('#layer-list button').count(),0);assert.equal(await hash(),rotated,'Text Cancel');
 await enter('text');await page.fill('#text-content','Keep this');await apply();const text=await hash();assert.notEqual(text,rotated);
 await enter('shapes');await page.click('[data-shape="rect"]');await page.check('#shape-fill');await reset();await cancel();assert.equal(await hash(),text,'Shapes Reset/Cancel');
 await enter('shapes');await page.click('[data-shape="circle"]');await page.check('#shape-fill');await apply();const shape=await hash();assert.notEqual(shape,text);
 await enter('filter');await page.click('[data-preset="mono"]');await cancel();assert.equal(await hash(),shape,'Filter Cancel');
 await enter('auto');await page.click('#auto-apply');await reset();await cancel();assert.equal(await hash(),shape,'Auto Reset/Cancel');
 await enter('heal');await edit('size',24);const r=await page.locator('#view').boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);await page.waitForFunction(()=>!document.querySelector('#action-apply').disabled);await cancel();assert.equal(await hash(),shape,'Healing restores original region and history');
 const layouts=native?[[1080,2400],[900,1600],[2100,2800],[2400,1080]]:[[320,480],[360,640],[412,915],[768,1024],[1024,768],[1280,900],[800,360]];
 for(const [width,height] of layouts){
  if(native){run('shell','wm','size',`${width}x${height}`);await page.waitForFunction(landscape=>landscape?innerWidth>innerHeight:innerHeight>innerWidth,width>height);}else await page.setViewportSize({width,height});
  await enter('crop');await page.waitForFunction(()=>!document.getAnimations().some(a=>a.playState==='running'));
  for(const scroll of [0,9999]){await page.locator('#crop-panel').evaluate((el,scroll)=>el.scrollTop=scroll,scroll);const bar=await page.locator('.editing-action-bar').boundingBox(),stage=await page.locator('#view').boundingBox(),view=await page.evaluate(()=>({w:innerWidth,h:innerHeight}));assert.ok(bar.x>=0&&bar.y>=0&&bar.x+bar.width<=view.w+1&&bar.y+bar.height<=view.h+1,'visible bar '+width+'x'+height);assert.ok(bar.x>=stage.x+stage.width-1||bar.y>=stage.y+stage.height-1,'bar does not cover canvas');for(const id of ['action-apply','action-cancel']){const box=await page.locator('#'+id).boundingBox();assert.ok(box.width>=48&&box.height>=48);}}
  for(const theme of ['light','dark']){await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);if(width===412||native&&width===1080)await page.screenshot({path:`test-results/action-bar-${native?'android':'browser'}-${theme}.png`,animations:'disabled'});}
  await cancel();reports.push({width,height,scroll:true,visible:true,noOverlap:true});
 }
 assert.deepEqual(errors,[]);await writeFile(`test-results/action-bar-${native?'android':'browser'}.json`,JSON.stringify({tools:['light','color','crop','transform','text','shapes','filter','auto','heal'],apply:true,cancel:true,reset:true,history:true,healingPixelRestoration:true,export:true,layouts:reports,errors},null,2));console.log('Action bar transactions and layouts passed:',native?'Android':'PWA');
}catch(e){for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:'test-results/action-bar-failure.png'}).catch(()=>{});throw e;}finally{if(native)run('shell','wm','size','reset');await browser.close();}
