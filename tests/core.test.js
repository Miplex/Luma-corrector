import test from 'node:test';
import assert from 'node:assert/strict';
import {pose,bounds,centered,adjust,dimensions} from '../src/geometry.js';
import {History} from '../src/history.js';
import {adjustPixels,defaults,groups,autoAdjustments} from '../src/adjustments.js';
import {heal,rasterMask,strokeRegion} from '../src/heal.js';
import {hitLayer} from '../src/layers.js';

test('image coordinates survive rotation and reflection',()=>{
  for(const angle of [0,45,90,180,270,-31.7])for(const flipX of [false,true])for(const flipY of [false,true]){
    const s={angle,flipX,flipY},p={x:183,y:19},q=pose(p,640,480,s),back=pose(q,640,480,s,true);
    assert.ok(Math.abs(back.x-p.x)<1e-9&&Math.abs(back.y-p.y)<1e-9);
  }
});
test('quarter rotations preserve precise dimensions',()=>{assert.equal(bounds(640,480,{angle:90}).w,480);assert.equal(bounds(640,480,{angle:270}).h,640);});
test('aspect crop remains inside transformed bounds',()=>{const b={x:-320,y:-240,w:640,h:480};for(const a of [1,3/2,4/3,16/9,2/3,3/4])for(const edge of ['lt','rb','l','b']){const c=adjust(centered(b,a),b,edge,-200,400,a);assert.ok(Math.abs(c.w/c.h-a)<1e-9);assert.ok(c.x>=b.x-1e-9&&c.y>=b.y-1e-9&&c.x+c.w<=b.x+b.w+1e-9&&c.y+c.h<=b.y+b.h+1e-9);}});
test('export validates extreme dimensions',()=>{assert.deepEqual(dimensions({w:4000,h:3000},4000),[4000,3000]);assert.throws(()=>dimensions({w:1,h:100},16384));});
test('history branches and accounts for undo memory',()=>{const h=new History(15),step=n=>({n,bytes:8});h.add(step(1));h.add(step(2));assert.equal(h.done.length,1);assert.equal(h.bytes,8);assert.ok(h.truncated);let value;h.undo((s,f)=>value=f?s.n:0);assert.equal(value,0);assert.equal(h.bytes,8);h.redo((s)=>value=s.n);assert.equal(value,2);h.undo(()=>{});h.add(step(3));assert.equal(h.redoStack.length,0);assert.equal(h.bytes,8);});
test('neutral adjustments are lossless, alpha remains exact',()=>{const p=new Uint8ClampedArray([40,80,130,127,0,0,0,0]);assert.deepEqual(adjustPixels(p.slice(),defaults()),p);const c=adjustPixels(p.slice(),{exposure:1});assert.ok(c[0]>p[0]);assert.equal(c[3],127);assert.equal(c[7],0);});
test('every Light and Color parameter changes pixels',()=>{const p=new Uint8ClampedArray([80,130,180,255,200,160,90,180]);for(const list of Object.values(groups))for(const [id] of list){assert.notDeepEqual(adjustPixels(p.slice(),{[id]:id==='exposure'?1:55}),p,id);}});
test('saturation -100 produces neutral grayscale',()=>{const p=adjustPixels(new Uint8ClampedArray([40,160,210,255]),{saturation:-100});assert.equal(p[0],p[1]);assert.equal(p[1],p[2]);});
test('retouch replaces isolated defect while preserving outside pixels',()=>{const w=25,h=25,data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4)data.set([90,120,150,255],i);data.set([255,0,0,255],(12*w+12)*4);const p=heal({data,w,h,points:[{x:12.5,y:12.5}],radius:3,hardness:1,feather:0,mode:'smooth'});const n=((12-p.y)*p.w+12-p.x)*4;assert.deepEqual([...p.after.slice(n,n+4)],[90,120,150,255]);assert.deepEqual([...data.slice((12*w+12)*4,(12*w+12)*4+4)],[255,0,0,255]);});
test('healing refuses an entire masked image',()=>assert.throws(()=>heal({data:new Uint8ClampedArray(4*4*4),w:4,h:4,points:[{x:2,y:2}],radius:100})));
test('stroke bounds and masks are clipped to source coordinates',()=>{assert.deepEqual(strokeRegion([{x:0,y:0}],5,10,10),{x:0,y:0,w:6,h:6});const m=rasterMask([{x:0,y:0},{x:9,y:9}],2,10,10);assert.ok(m[0]>=0&&m[99]>=0&&m[9]<0);});
test('object hit testing respects source rotation',()=>{const l={kind:'shape',size:100,x:300,y:200,angle:45};assert.ok(hitLayer({},l,{x:300,y:200}));assert.ok(!hitLayer({},l,{x:450,y:350}));});

test('arbitrary rotation bounds contain all four source corners',()=>{for(const angle of [1,13,33.4,45,89.9]){const s={angle},b=bounds(641,479,s);for(const x of [0,641])for(const y of [0,479]){const p=pose({x,y},641,479,s);assert.ok(p.x>=b.x-1e-6&&p.y>=b.y-1e-6&&p.x<=b.x+b.w+1e-6&&p.y<=b.y+b.h+1e-6);}}});
test('Auto adapts to dark and bright images, ignores transparent pixels',()=>{const dark=autoAdjustments(new Uint8ClampedArray([30,30,30,255])),bright=autoAdjustments(new Uint8ClampedArray([240,240,240,255]));assert.ok(dark.exposure>0&&bright.exposure<0);assert.deepEqual(autoAdjustments(new Uint8ClampedArray([20,40,80,0])),defaults());});
