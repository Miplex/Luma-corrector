import {t,translateDOM,number} from './i18n.js';
import {parseColor,colorHex,channels,rgbHex,rgba,rgbToHsv,hsvToHex,rgbToHsl,hslToHex,readColors,rememberColor} from './color.js';
const popular=[['black','#000000'],['white','#ffffff'],['red','#ff3b30'],['orange','#ff9500'],['yellow','#ffcc00'],['green','#34c759'],['blue','#007aff'],['purple','#af52de'],['pink','#fa7b85'],['gray','#8e8e93']];
const tr=key=>`<span data-i18n="${key}">${t(key)}</span>`;
let singleton;
export class ColorPicker {
 constructor(){
  this.dialog=document.createElement('dialog');this.dialog.id='color-picker';this.dialog.className='color-picker';this.dialog.setAttribute('aria-labelledby','cp-title');
  this.dialog.innerHTML=`<div class="cp-header"><h2 id="cp-title" data-i18n="colors.title"></h2><button type="button" id="cp-close" data-i18n-aria-label="common.close">×</button></div><div class="cp-body">
   <div class="cp-previews"><button type="button" id="cp-previous"><i></i>${tr('colors.previous')}</button><div id="cp-current"><i></i>${tr('colors.current')}<output></output></div></div>
   <div id="cp-spectrum" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" data-i18n-aria-label="colors.spectrum"><span id="cp-marker"></span></div>
   <label>${tr('colors.hue')}<output id="cp-hue-value"></output><input id="cp-hue" class="cp-hue" type="range" min="0" max="360" step="1" data-i18n-aria-label="colors.hue"></label>
   <label>${tr('text.opacity')}<output id="cp-alpha-value"></output><input id="cp-alpha" class="cp-alpha" type="range" min="0" max="1" step=".01" data-i18n-aria-label="text.opacity"></label>
   <div class="cp-entry"><label>${tr('text.hex')}<input id="cp-hex" type="text" maxlength="9" spellcheck="false" placeholder="#FA7B85" aria-describedby="cp-error"></label><button type="button" id="cp-save" data-i18n="colors.save"></button></div><p id="cp-error" data-i18n="colors.invalid" hidden></p>
   <fieldset><legend>RGB</legend><div class="cp-numbers">${['red','green','blue'].map((key,i)=>`<label>${tr('text.'+key)}<input id="cp-rgb-${i}" type="number" min="0" max="255" step="1"></label>`).join('')}</div></fieldset>
   <fieldset><legend>HSL</legend><div class="cp-numbers">${[['hue',360],['saturation',100],['lightness',100]].map(([key,max],i)=>`<label>${tr('colors.'+key)}<input id="cp-hsl-${i}" type="number" min="0" max="${max}" step=".1"></label>`).join('')}</div></fieldset>
   <section><h3 data-i18n="colors.palette"></h3><div class="cp-swatches" id="cp-popular"></div></section><section id="cp-recent-section"><h3 data-i18n="colors.recent"></h3><div class="cp-swatches" id="cp-recent"></div></section><section id="cp-custom-section"><h3 data-i18n="colors.custom"></h3><div class="cp-swatches" id="cp-custom"></div></section>
  </div><div class="cp-footer"><button type="button" id="cp-keyboard-done" data-i18n="keyboard.done" hidden></button><button type="button" id="cp-cancel" data-i18n="ui.cancel"></button><button type="button" class="primary" id="cp-apply" data-i18n="ui.apply"></button></div>`;
  document.body.append(this.dialog);this.$=id=>this.dialog.querySelector('#'+id);
  try{this.storage=globalThis.localStorage;}catch{}
  this.recent=readColors(this.storage,'luma-recent-colors',12);this.custom=readColors(this.storage,'luma-custom-colors',24);
  this.$('cp-close').onclick=this.$('cp-cancel').onclick=()=>this.finish(false);this.$('cp-apply').onclick=()=>this.finish(true);
  this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.finish(false);});
  this.$('cp-previous').onclick=()=>this.set(this.previous);
  const spectrum=this.$('cp-spectrum');
  const point=e=>{const r=spectrum.getBoundingClientRect();this.hsv.s=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));this.hsv.v=1-Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));this.fromHsv();};
  spectrum.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();spectrum.focus({preventScroll:true});spectrum.setPointerCapture(e.pointerId);point(e);};spectrum.onpointermove=e=>{if(spectrum.hasPointerCapture(e.pointerId))point(e);};
  spectrum.onkeydown=e=>{const step=e.shiftKey?.1:.01;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft')this.hsv.s=Math.max(0,this.hsv.s-step);if(e.key==='ArrowRight')this.hsv.s=Math.min(1,this.hsv.s+step);if(e.key==='ArrowUp')this.hsv.v=Math.min(1,this.hsv.v+step);if(e.key==='ArrowDown')this.hsv.v=Math.max(0,this.hsv.v-step);this.fromHsv();}};
  this.$('cp-hue').oninput=()=>{this.hsv.h=+this.$('cp-hue').value;this.fromHsv();};this.$('cp-alpha').oninput=()=>{this.value.a=+this.$('cp-alpha').value;this.emit();};
  this.$('cp-hex').oninput=()=>{const el=this.$('cp-hex'),value=parseColor(el.value,this.value.a);el.setAttribute('aria-invalid',String(!value));this.$('cp-error').hidden=!!value;this.$('cp-apply').disabled=!value;if(value)this.set(value);};
  for(let i=0;i<3;i++){
   this.$('cp-rgb-'+i).oninput=()=>{const values=[0,1,2].map(i=>this.$('cp-rgb-'+i));if(values.some(el=>!el.value||!el.validity.valid))return;this.set({hex:rgbHex(...values.map(el=>+el.value)),a:this.value.a});};
   this.$('cp-hsl-'+i).oninput=()=>{const values=[0,1,2].map(i=>this.$('cp-hsl-'+i));if(values.some(el=>!el.value||!el.validity.valid))return;this.set({hex:hslToHex(+values[0].value,+values[1].value/100,+values[2].value/100),a:this.value.a});};
  }
  this.$('cp-save').onclick=()=>{this.custom=rememberColor(this.custom,this.value,24);this.persist('luma-custom-colors',this.custom);this.swatches();this.render();};
  this.$('cp-keyboard-done').onclick=()=>{document.activeElement?.blur();globalThis.lumaKeyboard?.hide();};
  globalThis.addEventListener('languagechange',()=>{this.translate();if(this.value)this.render();});
  globalThis.addEventListener('luma-keyboard-state',e=>{this.$('cp-keyboard-done').hidden=!e.detail.visible;});
  this.translate();
 }
 translate(){translateDOM(this.dialog);this.swatches();}
 persist(key,value){try{this.storage?.setItem(key,JSON.stringify(value));}catch{}}
 swatches(){
  const fill=(id,colors)=>{this.$(id).replaceChildren(...colors.map(([key,color])=>{const value=parseColor(color),button=document.createElement('button');button.type='button';button.className='cp-swatch';button.style.setProperty('--swatch',rgba(value.hex,value.a));button.setAttribute('aria-label',key?t('colors.'+key):t('text.paletteColor',{color}));button.dataset.color=color;button.onclick=()=>{this.$('cp-hex').blur();this.set(value);};return button;}));};
  fill('cp-popular',popular);fill('cp-recent',this.recent.map(c=>[null,c]));fill('cp-custom',this.custom.map(c=>[null,c]));this.$('cp-recent-section').hidden=!this.recent.length;this.$('cp-custom-section').hidden=!this.custom.length;
 }
 open(options){if(this.dialog.open)this.finish(false);this.options=options;this.previous={...options.value};this.value={...options.value};this.hsv=rgbToHsv(this.value.hex);this.$('cp-error').hidden=true;this.$('cp-hex').setAttribute('aria-invalid','false');this.$('cp-apply').disabled=false;this.translate();this.render();this.dialog.showModal();this.dialog.querySelector('.cp-body').scrollTop=0;this.$('cp-spectrum').focus({preventScroll:true});requestAnimationFrame(()=>{if(this.dialog.open&&document.activeElement===this.$('cp-spectrum'))this.dialog.querySelector('.cp-body').scrollTop=0;});}
 set(value){this.value={...value};const hsv=rgbToHsv(value.hex);if(hsv.s>0)this.hsv.h=hsv.h;this.hsv.s=hsv.s;this.hsv.v=hsv.v;this.emit();}
 fromHsv(){this.value.hex=hsvToHex(this.hsv.h,this.hsv.s,this.hsv.v);this.emit();}
 emit(){this.$('cp-hex').setAttribute('aria-invalid','false');this.$('cp-error').hidden=true;this.$('cp-apply').disabled=false;this.options?.onChange({...this.value});this.render();}
 render(){
  const set=(id,value)=>{const el=this.$(id);if(document.activeElement!==el)el.value=value;};
  this.$('cp-spectrum').style.setProperty('--hue',hsvToHex(this.hsv.h,1,1));this.$('cp-marker').style.left=this.hsv.s*100+'%';this.$('cp-marker').style.top=(1-this.hsv.v)*100+'%';
  this.$('cp-spectrum').setAttribute('aria-valuenow',String(Math.round(this.hsv.s*100)));this.$('cp-spectrum').setAttribute('aria-valuetext',t('colors.spectrumValue',{s:Math.round(this.hsv.s*100),v:Math.round(this.hsv.v*100)}));
  this.$('cp-current').querySelector('i').style.setProperty('--swatch',rgba(this.value.hex,this.value.a));this.$('cp-current').querySelector('output').value=colorHex(this.value).toUpperCase();this.$('cp-previous').querySelector('i').style.setProperty('--swatch',rgba(this.previous.hex,this.previous.a));
  set('cp-hue',this.hsv.h);set('cp-alpha',this.value.a);this.$('cp-hue-value').value=number(this.hsv.h)+'°';this.$('cp-alpha-value').value=number(this.value.a*100)+'%';this.$('cp-alpha').style.setProperty('--opaque',this.value.hex);
  if(this.$('cp-hex').getAttribute('aria-invalid')!=='true')set('cp-hex',colorHex(this.value));channels(this.value.hex).forEach((v,i)=>set('cp-rgb-'+i,v));const hsl=rgbToHsl(this.value.hex);[hsl.h,hsl.s*100,hsl.l*100].forEach((v,i)=>set('cp-hsl-'+i,Math.round(v*10)/10));
  this.$('cp-save').disabled=this.$('cp-hex').getAttribute('aria-invalid')==='true'||this.custom.includes(colorHex(this.value));
 }
 finish(apply){if(!this.dialog.open)return;document.activeElement?.blur();globalThis.lumaKeyboard?.hide();if(apply){this.recent=rememberColor(this.recent,this.value);this.persist('luma-recent-colors',this.recent);this.options.onCommit?.({...this.value});}else this.options.onCancel?.();this.dialog.close();this.options=null;}
}
export const getColorPicker=()=>singleton??=new ColorPicker();
export function syncColorControl(button,hex,alpha=1){button.value=hex;button.dataset.alpha=String(alpha);button.style.setProperty('--swatch',rgba(hex,alpha));button.setAttribute('aria-label',t('colors.open',{label:t(button.dataset.colorLabel),color:colorHex({hex,a:alpha})}));}
export function bindColorControl(button,options){
 button.type='button';button.classList.add('color-control');button.dataset.colorLabel=options.label;button.setAttribute('aria-haspopup','dialog');
 button.onclick=()=>{const value=options.get();options.begin?.();getColorPicker().open({value,onChange:options.change,onCommit:options.commit,onCancel:options.cancel});};
 const value=options.get();syncColorControl(button,value.hex,value.a);
}
