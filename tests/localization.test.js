import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogs} from '../src/locales.js';
import {detectLanguage,initialLanguage,setLanguage,t} from '../src/i18n.js';
import {pose} from '../src/geometry.js';
import {newText,normalizeText,normalizeColor,rgbColor,moveLayer,centeredTextPosition} from '../src/text-model.js';

test('language catalogs have identical keys and interpolation parameters',()=>{const keys=Object.keys(catalogs.en).sort();for(const language of ['ru','tr']){assert.deepEqual(Object.keys(catalogs[language]).sort(),keys);for(const key of keys){assert.ok(catalogs[language][key]);assert.deepEqual([...catalogs[language][key].matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort(),[...catalogs.en[key].matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort(),key);}}});
test('first launch uses system language and unsupported locales use English',()=>{for(const [locale,expected] of [['ru-RU','ru'],['tr-TR','tr'],['tr_TR','tr'],['en-GB','en'],['de-DE','en']])assert.equal(detectLanguage([locale]),expected);assert.equal(detectLanguage([]),'en');});
test('manual language overrides later system changes; storage errors are safe',()=>{assert.equal(initialLanguage({getItem:()=> 'tr'},['ru-RU']),'tr');assert.equal(initialLanguage({getItem:()=> 'invalid'},['ru']),'ru');assert.equal(initialLanguage({getItem:()=>{throw Error();}},['tr']),'tr');});
test('translations interpolate without changing user text',()=>{setLanguage('tr');assert.equal(t('status.export',{w:600,h:480}),'Dışa aktarıldı: 600 × 480 px');setLanguage('en');});
test('text model has independent IDs, transforms, effects, and legacy compatibility',()=>{const a=newText(600,480,'İstanbul Привет'),b=newText(600,480,'Hello');assert.notEqual(a.id,b.id);assert.equal(a.x,300);assert.equal(a.scale,1);assert.equal(a.shadowEnabled,false);assert.equal(normalizeText({stroke:3,shadow:12,backgroundOpacity:.4}).strokeEnabled,true);assert.equal(a.text,'İstanbul Привет');});
test('HEX/RGB colours validate and round-trip',()=>{assert.equal(normalizeColor('#Fa7B85'),'#fa7b85');assert.equal(normalizeColor('#abc'),'#aabbcc');assert.equal(normalizeColor('red'),null);assert.equal(rgbColor([250,123,133]),'#fa7b85');assert.equal(rgbColor([-10,400,128]),'#00ff80');});
test('layer ordering preserves independent object state',()=>{const layers=[{id:'a'},{id:'b'},{id:'c'}];assert.deepEqual(moveLayer(layers,'a','front').map(l=>l.id),['b','c','a']);assert.deepEqual(moveLayer(layers,'b','back').map(l=>l.id),['b','a','c']);assert.deepEqual(moveLayer(layers,'b','up').map(l=>l.id),['a','c','b']);assert.deepEqual(layers.map(l=>l.id),['a','b','c']);});

test('text centring follows rotated and flipped visible photo axes',()=>{for(const angle of [0,37,90,180,270])for(const flipX of [true,false]){const state={angle,flipX,flipY:false,crop:{x:-120,y:-80,w:240,h:160}},layer={x:400,y:300},before=pose(layer,600,480,state);for(const axis of ['x','y']){const point=centeredTextPosition(layer,axis,600,480,state),after=pose(point,600,480,state),other=axis==='x'?'y':'x';assert.ok(Math.abs(after[axis])<1e-8);assert.ok(Math.abs(after[other]-before[other])<1e-8);}}});
