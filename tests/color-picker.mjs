import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const native=!!process.env.LUMA_CDP;
const browser=native?await chromium.connectOverCDP(process.env.LUMA_CDP):await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const context=native?browser.contexts()[0]:await browser.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,serviceWorkers:'block'}),page=native?context.pages()[0]:await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const value=selector=>page.locator(selector).evaluate(el=>({hex:el.value,a:+el.dataset.alpha}));
const range=async(id,v)=>{await page.locator(id).fill(String(v));await page.locator(id).dispatchEvent('input');};
try{
 if(native){await page.reload();await page.waitForFunction(()=>window.lumaKeyboard);await page.evaluate(()=>{localStorage.removeItem('luma-custom-colors');localStorage.removeItem('luma-recent-colors');});}else await page.goto('http://127.0.0.1:4173');await page.click('#demo');await page.waitForSelector('#editor:not([hidden])');await page.click('[data-tool="text"]');await page.fill('#text-content','Colour');await page.locator('#text-content').blur();await page.click('#text-tab-style');
 assert.equal(await page.locator('input[type="color"]').count(),0);
 const initial=await value('#text-color');await page.click('#text-color');await page.fill('#cp-hex','#ff000080');assert.deepEqual(await value('#text-color'),{hex:'#ff0000',a:128/255});await page.click('#cp-cancel');assert.deepEqual(await value('#text-color'),initial);
 await page.click('#text-color');await page.fill('#cp-hex','#0c64dc');await page.locator('#cp-hex').blur();await range('#cp-alpha',.35);await page.click('#cp-save');assert.equal(await page.locator('#cp-custom [data-color="#0c64dc59"]').count(),1);await page.click('#cp-apply');assert.deepEqual(await value('#text-color'),{hex:'#0c64dc',a:.35});
 await page.click('#undo');assert.deepEqual(await value('#text-color'),initial);await page.click('#redo');assert.deepEqual(await value('#text-color'),{hex:'#0c64dc',a:.35});
 await page.click('#text-color');assert.equal(await page.locator('#cp-recent [data-color="#0c64dc59"]').count(),1);
 for(const [i,v] of [30,80,140].entries())await page.fill('#cp-rgb-'+i,String(v));assert.equal((await value('#text-color')).hex,'#1e508c');
 for(const [i,v] of [120,100,50].entries())await page.fill('#cp-hsl-'+i,String(v));assert.equal((await value('#text-color')).hex,'#00ff00');
 await page.fill('#cp-hex','#oops');assert.equal(await page.locator('#cp-apply').isDisabled(),true);await page.fill('#cp-hex','#000000');await page.locator('#cp-hex').blur();
 await page.locator('#cp-spectrum').scrollIntoViewIfNeeded();await page.locator('#cp-spectrum').focus();const spectrum=await page.locator('#cp-spectrum').boundingBox();await page.mouse.click(spectrum.x+spectrum.width*.8,spectrum.y+spectrum.height*.25);assert.notEqual((await value('#text-color')).hex,'#000000');await range('#cp-hue',240);await page.click('#cp-apply');
 await page.click('#text-tab-effects');
 for(const [id,hex] of [['strokeColor','#ffaa00'],['shadowColor','#222244'],['background','#33cc55']]){await page.click('#text-'+id);await page.fill('#cp-hex',hex);await range('#cp-alpha',.6);await page.click('#cp-apply');assert.deepEqual(await value('#text-'+id),{hex,a:.6});}
 await page.click('[data-tool="shapes"]');await page.click('[data-shape="rect"]');await page.click('#shape-color');await page.fill('#cp-hex','#af52de');await range('#cp-alpha',.25);await page.click('#cp-apply');assert.deepEqual(await value('#shape-color'),{hex:'#af52de',a:.25});
 await page.click('[data-tool="heal"]');await page.click('#brush-color');await page.fill('#cp-hex','#007aff');await range('#cp-alpha',.7);await page.click('#cp-apply');assert.deepEqual(await value('#brush-color'),{hex:'#007aff',a:.7});
 for(const theme of ['dark','light']){await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);await page.click('#brush-color');await page.screenshot({path:`test-results/picker-${native?'android-':''}${theme}.png`,animations:'disabled'});const bounds=await page.locator('#color-picker').boundingBox();const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));assert.ok(bounds.x>=0&&bounds.x+bounds.width<=viewport.width+1);assert.ok(bounds.y>=0&&bounds.y+bounds.height<=viewport.height+1);await page.click('#cp-cancel');}
 await page.reload();await page.click('#demo');await page.click('[data-tool="heal"]');await page.click('#brush-color');assert.equal(await page.locator('#cp-custom [data-color="#0c64dc59"]').count(),1);await page.click('#cp-cancel');assert.deepEqual(errors,[]);
 await writeFile(native?'test-results/android-color-picker.json':'test-results/color-picker.json',JSON.stringify({spectrum:true,hex:true,rgb:true,hsl:true,alpha:true,previousCancel:true,history:true,recent:true,savedPersistence:true,text:true,effects:true,shape:true,brushOverlay:true,themes:['light','dark'],errors},null,2));console.log('Custom colour picker passed.');
}catch(e){await page.screenshot({path:'test-results/picker-failure.png'});console.error(errors);throw e;}finally{await browser.close();}
