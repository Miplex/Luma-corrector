import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:1});page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4173');
 await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=600;c.height=480;c.getContext('2d').fillRect(0,0,600,480);const blob=await new Promise(r=>c.toBlob(r));const dt=new DataTransfer();dt.items.add(new File([blob],'gestures.png',{type:'image/png'}));const input=document.querySelector('#file');input.files=dt.files;input.dispatchEvent(new Event('change'));});
 await page.waitForSelector('#editor:not([hidden])');await page.click('[data-tool="text"]');await page.fill('#text-content','LUMA');await page.locator('#text-content').blur();
 const center=()=>page.evaluate(()=>{const c=document.querySelector('#view'),ctx=c.getContext('2d'),p=ctx.getImageData(0,0,c.width,c.height).data;let x=0,y=0,n=0;for(let i=0;i<p.length;i+=4){if(p[i]-p[i+1]>40&&p[i]-p[i+2]>40&&p[i+3]>200){x+=(i/4)%c.width;y+=Math.floor(i/4/c.width);n++;}}return {x:x/n,y:y/n,n};});
 await page.waitForFunction(()=>{const c=document.querySelector('#view');return c.width>10;});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const before=await center();assert.ok(before.n>10);
 const box=await page.locator('#view').boundingBox(),x=box.x+before.x,y=box.y+before.y;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+30,y+25,{steps:5});await page.mouse.up();
 await page.waitForFunction(({bx})=>{const c=document.querySelector('#view'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let x=0,n=0;for(let i=0;i<p.length;i+=4)if(p[i]-p[i+1]>40&&p[i]-p[i+2]>40){x+=(i/4)%c.width;n++;}return x/n>bx+20;},{bx:before.x});
 const moved=await center();assert.ok(moved.x>before.x+20);await page.click('#undo');
 const cdp=await page.context().newCDPSession(page);const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y,id])=>({x,y,id,radiusX:2,radiusY:2}))});
 await touch('touchStart',[[x,y,1]]);await touch('touchStart',[[x,y,1],[x+20,y,2]]);await touch('touchMove',[[x-10,y-5,1],[x+40,y+25,2]]);await touch('touchEnd',[]);
 const size=+(await page.locator('#text-scale').inputValue()),angle=+(await page.locator('#text-angle').inputValue());assert.ok(size>1,'pinch scales source layer');assert.ok(Math.abs(angle)>10,'pinch rotates source layer');
 await page.click('#undo');assert.equal(+(await page.locator('#text-scale').inputValue()),1);assert.equal(+(await page.locator('#text-angle').inputValue()),0);
 // Pointer cancel restores the entire object gesture transaction.
 await touch('touchStart',[[x,y,1]]);await touch('touchMove',[[x+50,y+30,1]]);await touch('touchCancel',[]);
 await page.click('#compare');assert.equal(await page.locator('#badge').isVisible(),true);await page.click('#compare');
 await page.locator('#compare').hover();await page.mouse.down();await page.waitForFunction(()=>!document.querySelector('#badge').hidden);await page.mouse.up();assert.equal(await page.locator('#badge').isVisible(),false);
 assert.deepEqual(errors,[]);console.log('Gesture checks passed: source-coordinate drag, two-finger scale/rotation, undo, cancellation, hold comparison.');
}finally{await browser.close();}
