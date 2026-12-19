// Run against a booted disposable emulator after npm run build:android.
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT;
const adb=process.env.ADB||(sdk?sdk+'/platform-tools/adb':'adb');
const run=(...args)=>execFileSync(adb,args,{encoding:'utf8',timeout:40000});
const app='com.luma.photocorrector';
run('install','-r','android/app/build/outputs/apk/debug/app-debug.apk');run('shell','am','force-stop',app);run('shell','am','start','-n',app+'/.MainActivity');
let socket;
for(let i=0;i<100;i++){const text=run('shell','cat','/proc/net/unix');socket=text.match(/@(webview_devtools_remote_\d+)/)?.[1];if(socket)break;await new Promise(r=>setTimeout(r,100));}
assert.ok(socket);run('forward','tcp:9223','localabstract:'+socket);
const browser=await chromium.connectOverCDP('http://127.0.0.1:9223');const page=browser.contexts()[0].pages()[0];page.on('dialog',d=>d.accept());
try{
 await page.waitForSelector('#demo');await page.waitForFunction(()=>document.querySelector('#tools').children.length>0);await page.waitForLoadState('networkidle');const basename='android-'+Date.now();await page.evaluate(async name=>{const blob=await (await fetch('/demo.jpg')).blob(),dt=new DataTransfer();dt.items.add(new File([blob],name+'.jpg',{type:'image/jpeg'}));const input=document.querySelector('#file');input.files=dt.files;input.dispatchEvent(new Event('change'));},basename);await page.waitForSelector('#editor:not([hidden])');
 assert.equal(await page.evaluate(()=>Capacitor.isNativePlatform()),true);
 await page.click('[data-tool="text"]');await page.fill('#text-content','İstanbul Привет · Luma');await page.locator('#text-content').blur();
 // Explicitly dismiss the IME before exporting.
 run('shell','input','keyevent','111');
 for(const lang of ['ru','en','tr']){await page.click('#more');await page.click('#settings');await page.selectOption('#language',lang);await page.click('#close-settings');assert.equal(await page.locator('html').getAttribute('lang'),lang);assert.equal(await page.locator('#text-content').inputValue(),'İstanbul Привет · Luma');}
 await page.click('#text-tab-font');await page.selectOption('#text-font','Lora');await page.waitForFunction(()=>document.querySelector('#font-preview').style.fontFamily.includes('Lora'));
 await page.screenshot({path:'test-results/android-text-tr.png'});
 await page.click('#export');await page.click('#download');
 let xml='',nodes=[];
 for(let i=0;i<8;i++){
  run('shell','uiautomator','dump','/sdcard/luma-window.xml');xml=run('shell','cat','/sdcard/luma-window.xml');
  nodes=[...xml.matchAll(/<node\b[^>]*>/g)].map(m=>Object.fromEntries([...m[0].matchAll(/([\w-]+)="([^"]*)"/g)].map(a=>[a[1],a[2]])));
  const anr=nodes.find(n=>n['resource-id']==='android:id/aerr_wait');if(anr){tap(anr);continue;}
  if(nodes.some(n=>/Save|SAVE|Сохранить/i.test(n.text)))break;
 }
 function tap(node){const nums=node.bounds.match(/\d+/g).map(Number);run('shell','input','tap',String(Math.round((nums[0]+nums[2])/2)),String(Math.round((nums[1]+nums[3])/2)));}
 const save=nodes.find(n=>n.clickable==='true'&&/^(save|сохранить)$/i.test(n.text));assert.ok(save,'Android document picker shown: '+nodes.map(n=>n.text).filter(Boolean).join(', '));tap(save);
 await page.waitForFunction(()=>!document.querySelector('#export-dialog').open,{timeout:15000});
 const files=run('shell','ls','/sdcard/Download');assert.ok(files.includes(basename+'-luma.png'));
 const filename=basename+'-luma.png';run('pull','/sdcard/Download/'+filename,'test-results/android-export.png');
 await page.screenshot({path:'test-results/android-webview.png'});
 // Orientation changes keep photo and independent layers alive.
 run('shell','settings','put','system','accelerometer_rotation','0');run('shell','settings','put','system','user_rotation','1');
 await page.waitForFunction(()=>innerWidth>innerHeight,{timeout:10000});
 assert.equal(await page.locator('#layer-list button').count(),1);await page.screenshot({path:'test-results/android-landscape.png'});
 run('shell','settings','put','system','user_rotation','0');
 await page.reload();await page.waitForFunction(()=>document.querySelector('#tools').children.length>0);assert.equal(await page.locator('html').getAttribute('lang'),'tr');
 await writeFile('test-results/android.json',JSON.stringify({nativeSave:true,exportFilename:filename,orientation:true,textPreserved:true,languages:['ru','en','tr'],languagePersisted:true,font:'Lora'},null,2));console.log('Android passed: text, native save picker, exported PNG, orientation and layer preservation.');
}finally{await browser.close();}
