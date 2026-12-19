import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
await mkdir('test-results',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:412,height:915},locale:'tr-TR',serviceWorkers:'block',acceptDownloads:true});
await context.addInitScript(()=>{window.showSaveFilePicker=undefined;});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const sample='İstanbul ç ğ ı İ ö ş ü\nПривет, мир! Hello';
const setRange=async(id,value)=>{const el=page.locator(id);await el.fill(String(value));await el.dispatchEvent('input');await el.dispatchEvent('change');};
async function language(value){await page.click('#more');await page.click('#settings');await page.selectOption('#language',value);await page.click('#close-settings');}
try{
 await page.goto('http://127.0.0.1:4173');assert.equal(await page.locator('html').getAttribute('lang'),'tr');
 await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=600;c.height=480;c.getContext('2d').fillRect(0,0,600,480);const blob=await new Promise(r=>c.toBlob(r));const dt=new DataTransfer();dt.items.add(new File([blob],'multilingual.png',{type:'image/png'}));const input=document.querySelector('#file');input.files=dt.files;input.dispatchEvent(new Event('change'));});
 await page.waitForSelector('#editor:not([hidden])');await page.click('[data-tool="text"]');await page.fill('#text-content',sample);await page.locator('#text-content').blur();assert.equal(await page.locator('#layer-list button').count(),1);
 for(const [lang,title] of [['en','Text'],['ru','Текст'],['tr','Metin']]){
  await language(lang);assert.equal(await page.locator('#tool-title').textContent(),title);assert.equal(await page.locator('#text-content').inputValue(),sample);assert.equal(await page.locator('#filename').textContent(),'multilingual.png');
  const untranslated=await page.evaluate(async()=>{const {t}=await import('/src/i18n.js');return [...document.querySelectorAll('[data-i18n]')].filter(el=>el.textContent!==t(el.dataset.i18n)).map(el=>el.dataset.i18n);});assert.deepEqual(untranslated,[]);
  await page.screenshot({path:`test-results/text-${lang}.png`});
  for(const [width,height] of [[320,640],[360,800],[768,1024],[800,360],[320,320]]){await page.setViewportSize({width,height});for(const tab of ['font','style','effects','transform','text']){await page.click('#text-tab-'+tab);const layout=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,bottom:document.querySelector('#tools').getBoundingClientRect().bottom}));assert.equal(layout.overflow,false,lang+' '+width+' '+tab);assert.ok(layout.bottom<=height+1);}}await page.setViewportSize({width:412,height:915});
 }
 await page.click('#undo');assert.equal(await page.locator('#text-content').inputValue(),'Metniniz');await page.click('#redo');assert.equal(await page.locator('#text-content').inputValue(),sample);
 await page.click('#text-tab-font');
 for(const name of ['Inter','Lora','Playfair Display','Caveat','Roboto Mono']){await page.selectOption('#text-font',name);await page.waitForFunction(name=>document.querySelector('#font-preview').style.fontFamily.includes(name),name);}
 await page.selectOption('#text-font','Caveat');await page.click('[data-text-toggle="italic"]');await page.waitForSelector('#font-synthetic:not([hidden])');
 await page.selectOption('#text-font','Inter');await page.waitForFunction(()=>document.querySelector('#font-preview').style.fontFamily.includes('Inter'));
 for(const key of ['bold','underline','strikethrough'])await page.click(`[data-text-toggle="${key}"]`);
 await page.click('#text-tab-style');await page.fill('#text-size-number','55.5');await page.locator('#text-size-number').blur();assert.equal(await page.locator('#text-size').inputValue(),'55.5');
 await setRange('#text-spacing',2.5);await setRange('#text-lineHeight',1.5);await setRange('#text-opacity',.85);await page.selectOption('#text-align','right');
 await page.fill('#text-hex','#fa7b85');await page.locator('#text-hex').blur();assert.equal(await page.locator('#text-color').evaluate(el=>el.value),'#fa7b85');
 for(const [i,v] of [12,100,220].entries()){await page.fill('#text-rgb-'+i,String(v));await page.locator('#text-rgb-'+i).blur();}assert.equal(await page.locator('#text-hex').inputValue(),'#0c64dc');
 await page.fill('#text-hex','#oops');assert.equal(await page.locator('#text-color-error').isVisible(),true);await page.fill('#text-hex','#0c64dc');await page.locator('#text-hex').blur();
 await page.click('#text-tab-effects');await page.check('#text-strokeEnabled');assert.equal(await page.locator('#text-stroke').inputValue(),'2');await page.click('#undo');assert.equal(await page.locator('#text-strokeEnabled').isChecked(),false);assert.equal(await page.locator('#text-stroke').inputValue(),'0');await page.click('#redo');
 await setRange('#text-stroke',2.5);await page.click('#text-strokeColor');await page.fill('#cp-hex','#00ffff');await page.click('#cp-apply');
 await page.check('#text-shadowEnabled');await setRange('#text-shadow',14);await setRange('#text-shadowOpacity',.4);await setRange('#text-shadowX',18);await setRange('#text-shadowY',-10);
 await page.click('#text-shadowColor');await page.fill('#cp-hex','#ff0000');await page.click('#cp-apply');
 await page.check('#text-backgroundEnabled');await setRange('#text-backgroundOpacity',.25);await setRange('#text-backgroundRadius',12);await setRange('#text-backgroundPadding',14);
 await page.click('#text-tab-transform');await setRange('#text-x',160);await setRange('#text-y',200);await setRange('#text-scale',1.2);await setRange('#text-angle',17.5);await page.click('#text-center-x');await page.click('#text-center-y');assert.equal(await page.locator('#text-x').inputValue(),'300');assert.equal(await page.locator('#text-y').inputValue(),'240');
 await page.click('#duplicate-text');assert.equal(await page.locator('#layer-list button').count(),2);await page.click('#text-order-back');await page.click('#delete-text');assert.equal(await page.locator('#layer-list button').count(),1);await page.click('#undo');assert.equal(await page.locator('#layer-list button').count(),2);
 await page.click('#add-text');await page.fill('#text-content','Second');await page.locator('#text-content').blur();assert.equal(await page.locator('#layer-list button').count(),3);
 await page.click('#text-tab-style');assert.equal(await page.locator('#text-color').evaluate(el=>el.value),'#ffffff');
 await page.click('#text-tab-transform');await page.click('#text-order-back');assert.equal(await page.locator('#layer-list button').first().textContent(),'Second');
 await page.locator('#layer-list button').filter({hasText:'İstanbul'}).first().click();await page.click('#text-tab-style');assert.equal(await page.locator('#text-color').evaluate(el=>el.value),'#0c64dc');
 await page.click('#export');const downloading=page.waitForEvent('download');await page.click('#download');const file=await downloading;await file.saveAs('test-results/text-export.png');assert.equal(await file.failure(),null);
 await language('ru');await page.reload();await page.waitForSelector('#demo');assert.equal(await page.locator('html').getAttribute('lang'),'ru');
 // Unpersisted first launch follows the preferred device/browser locale.
 for(const [locale,expected] of [['ru-RU','ru'],['en-US','en'],['de-DE','en']]){const c=await browser.newContext({locale,serviceWorkers:'block'}),p=await c.newPage();await p.goto('http://127.0.0.1:4173');await p.waitForFunction(()=>document.querySelector('#tools').children.length>0);assert.equal(await p.locator('html').getAttribute('lang'),expected);await c.close();}
 assert.deepEqual(errors,[]);await writeFile('test-results/localization.json',JSON.stringify({languages:['en','ru','tr'],persistence:true,systemDefault:true,statePreserved:true,textEffects:true,fonts:5,export:true,errors},null,2));console.log('Localization and advanced text UI passed.');
}catch(e){await page.screenshot({path:'test-results/text-failure.png'});console.error(errors);throw e;}finally{await browser.close();}
