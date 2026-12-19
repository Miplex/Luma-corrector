import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {textFonts} from '../src/fonts.js';
const required='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюяÇçĞğIıİiÖöŞşÜü';
// Read the actual Unicode cmap rather than assuming coverage from a family name.
function glyphLookup(buffer){
 let cmap;for(let i=0;i<buffer.readUInt16BE(4);i++){const at=12+i*16;if(buffer.toString('ascii',at,at+4)==='cmap')cmap=buffer.readUInt32BE(at+8);}assert.ok(cmap);
 const lookups=[];for(let i=0;i<buffer.readUInt16BE(cmap+2);i++){
  const at=cmap+buffer.readUInt32BE(cmap+4+i*8+4),format=buffer.readUInt16BE(at);
  if(format===12){const n=buffer.readUInt32BE(at+12);lookups.push(cp=>{for(let i=0;i<n;i++){const a=at+16+i*12,start=buffer.readUInt32BE(a),end=buffer.readUInt32BE(a+4);if(cp>=start&&cp<=end)return buffer.readUInt32BE(a+8)+cp-start;}return 0;});}
  if(format===4){const n=buffer.readUInt16BE(at+6)/2,end=at+14,start=end+n*2+2,delta=start+n*2,range=delta+n*2;lookups.push(cp=>{for(let i=0;i<n;i++){if(cp<buffer.readUInt16BE(start+i*2)||cp>buffer.readUInt16BE(end+i*2))continue;const d=buffer.readInt16BE(delta+i*2),r=buffer.readUInt16BE(range+i*2);if(!r)return (cp+d)&65535;const p=range+i*2+r+(cp-buffer.readUInt16BE(start+i*2))*2,glyph=buffer.readUInt16BE(p);return glyph?(glyph+d)&65535:0;}return 0;});}
 }
 return cp=>lookups.some(lookup=>lookup(cp)>0);
}
for(const f of textFonts)for(const style of f.italic?['regular','italic']:['regular'])test(`${f.id} ${style}: Cyrillic, Latin, Turkish and license`,async()=>{
 const file=new URL(`../fonts/${f.path}/${style}.ttf`,import.meta.url),hasGlyph=glyphLookup(await readFile(file));assert.deepEqual([...required].filter(c=>!hasGlyph(c.codePointAt(0))),[]);assert.match(await readFile(new URL(`../fonts/${f.path}/license.txt`,import.meta.url),'utf8'),/SIL OPEN FONT LICENSE/i);
});
