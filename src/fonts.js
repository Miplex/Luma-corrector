// Fonts are packaged locally: no font requests leave the app at runtime.
export const textFonts=[
 {id:'Inter',category:'sans',path:'inter',weights:'100 900',italic:true},
 {id:'Lora',category:'serif',path:'lora',weights:'400 700',italic:true},
 {id:'Playfair Display',category:'display',path:'playfairdisplay',weights:'400 900',italic:true},
 {id:'Caveat',category:'handwriting',path:'caveat',weights:'400 700',italic:false},
 {id:'Roboto Mono',category:'mono',path:'robotomono',weights:'100 700',italic:true}
];
const pending=new Map(),ready=new Set();
export function fontInfo(name){return textFonts.find(f=>f.id===name);}
export function fontCSS(layer){const family=fontInfo(layer.font)?`"Luma ${layer.font}"`:layer.font;return `${layer.italic?'italic ':''}${layer.bold?'700':'400'} ${layer.size}px ${family}`;}
export function ensureFont(layer){
 const font=fontInfo(layer.font);if(!font)return Promise.resolve();
 const italic=!!layer.italic&&font.italic,key=font.id+':'+italic;
 if(!pending.has(key))pending.set(key,(async()=>{
  try{const face=new FontFace('Luma '+font.id,`url("${new URL('../fonts/'+font.path+'/'+(italic?'italic':'regular')+'.ttf',import.meta.url).href}")`,{weight:font.weights,style:italic?'italic':'normal'});await face.load();const set=globalThis.document?.fonts||globalThis.fonts;if(!set)throw Error();set.add(face);ready.add(key);}
  catch{pending.delete(key);throw Error('error.font');}
 })());
 return pending.get(key);
}
export const ensureLayerFonts=layers=>Promise.all((layers||[]).filter(l=>l.kind==='text').map(ensureFont));
export const layerFontsReady=layers=>(layers||[]).every(l=>!fontInfo(l.font)||ready.has(l.font+':'+(!!l.italic&&fontInfo(l.font).italic)));
