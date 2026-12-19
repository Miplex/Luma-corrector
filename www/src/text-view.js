import {bindColorControl,syncColorControl} from './color-picker.js';
import {t,translateDOM,number} from './i18n.js';
import {textFonts} from './fonts.js';
import {normalizeText,colorChannels,rgbColor,normalizeColor} from './text-model.js';
const $=id=>document.getElementById(id);
const label=key=>`<span data-i18n="${key}">${t(key)}</span>`;
const button=(id,key)=>`<button type="button" id="${id}" data-i18n="${key}">${t(key)}</button>`;
const field=(id,key)=>`<label>${label(key)}<button type="button" id="text-${id}"></button></label>`;
const checkbox=(id,key)=>`<label class="effect-switch">${label(key)}<input id="text-${id}" type="checkbox"></label>`;
export const textSliders={
 style:[['size','text.size',2,2000,.1],['spacing','text.spacing',-10,60,.1],['lineHeight','text.lineHeight',.6,3,.05],['opacity','text.opacity',0,1,.01]],
 effects:[['stroke','effect.strokeWidth',0,100,.1],['shadow','effect.blur',0,200,1],['shadowOpacity','effect.shadowOpacity',0,1,.01],['shadowX','effect.offsetX',-500,500,1],['shadowY','effect.offsetY',-500,500,1],['backgroundOpacity','effect.backgroundOpacity',0,1,.01],['backgroundRadius','effect.radius',0,200,1],['backgroundPadding','effect.padding',0,200,1]],
 transform:[['x','transform.x',0,10000,.1],['y','transform.y',0,10000,.1],['scale','transform.scale',.05,20,.01],['angle','transform.angle',-180,180,.1]]
};
export class TextEditorView {
 constructor(controller,slider,onError){this.controller=controller;this.onError=onError;this.activeTab='text';
  $('text-panel').innerHTML=`<div class="panel-heading"><h2 data-i18n="text.title">${t('text.title')}</h2>${button('add-text','common.add')}</div><div id="layer-list" data-i18n-aria-label="text.layers"></div>
   <div id="text-properties" hidden><div class="text-tabs" role="tablist">${['text','font','style','effects','transform'].map(id=>`<button id="text-tab-${id}" type="button" role="tab" aria-controls="text-pane-${id}" data-tab="${id}" data-i18n="tab.${id}">${t('tab.'+id)}</button>`).join('')}</div>
   <div id="text-pane-text" role="tabpanel" aria-labelledby="text-tab-text"><div class="text-entry"><div class="text-entry-heading">${label('text.content')}<button type="button" id="text-keyboard-done" data-i18n="keyboard.done"></button></div><textarea id="text-content" rows="3" maxlength="3000" data-i18n-placeholder="text.placeholder" data-i18n-aria-label="text.content"></textarea></div></div>
   <div id="text-pane-font" role="tabpanel" aria-labelledby="text-tab-font" hidden><label>${label('font.family')}<select id="text-font">${['sans','serif','display','handwriting','mono'].map(category=>`<optgroup data-i18n-label="font.${category}" label="${t('font.'+category)}">${textFonts.filter(f=>f.category===category).map(f=>`<option value="${f.id}">${f.id}</option>`).join('')}</optgroup>`).join('')}</select></label><p id="font-preview" class="font-preview" data-i18n="font.sample"></p><p id="font-synthetic" data-i18n="font.synthetic" hidden></p>
    <div class="row text-toggles">${[['bold','B'],['italic','I'],['underline','U'],['strikethrough','S']].map(([key,glyph])=>`<button type="button" data-text-toggle="${key}" data-i18n-aria-label="text.${key}" data-i18n-title="text.${key}" aria-pressed="false"><span class="type-${key}">${glyph}</span></button>`).join('')}</div></div>
   <div id="text-pane-style" role="tabpanel" aria-labelledby="text-tab-style" hidden>
    <div id="text-sliders">${textSliders.style.map(item=>slider('text',item)).join('')}</div><label>${label('text.sizeNumber')}<input id="text-size-number" type="number" min="2" step="any"></label>
    <label>${label('text.align')}<select id="text-align">${['left','center','right'].map(key=>`<option value="${key}" data-i18n="text.${key}"></option>`).join('')}</select></label>
    <div id="palette" class="palette">${['#ffffff','#28282e','#fa7b85','#f1c9b6','#b4c6b6','#b5c9df','#e8c777'].map(color=>`<button type="button" data-color="${color}" style="background:${color}" aria-label="${t('text.paletteColor',{color})}"></button>`).join('')}</div>
    ${field('color','text.color')}<label>${label('text.hex')}<input id="text-hex" type="text" maxlength="7" spellcheck="false" inputmode="text" placeholder="#FA7B85" aria-describedby="text-color-error"></label>
    <div class="rgb-fields">${['red','green','blue'].map((key,i)=>`<label>${label('text.'+key)}<input id="text-rgb-${i}" type="number" min="0" max="255" step="1"></label>`).join('')}</div><p id="text-color-error" data-i18n="text.invalidColor" hidden></p></div>
   <div id="text-pane-effects" role="tabpanel" aria-labelledby="text-tab-effects" hidden>
    <fieldset><legend>${label('effect.stroke')}</legend>${checkbox('strokeEnabled','effect.stroke')}${field('strokeColor','effect.strokeColor')}${slider('text',textSliders.effects[0])}</fieldset>
    <fieldset><legend>${label('effect.shadow')}</legend>${checkbox('shadowEnabled','effect.shadow')}${field('shadowColor','effect.shadowColor')}${textSliders.effects.slice(1,5).map(item=>slider('text',item)).join('')}</fieldset>
    <fieldset><legend>${label('effect.background')}</legend>${checkbox('backgroundEnabled','effect.background')}${field('background','effect.backgroundColor')}${textSliders.effects.slice(5).map(item=>slider('text',item)).join('')}</fieldset></div>
   <div id="text-pane-transform" role="tabpanel" aria-labelledby="text-tab-transform" hidden>${textSliders.transform.map(item=>slider('text',item)).join('')}<div class="row">${button('text-center-x','transform.centerX')}${button('text-center-y','transform.centerY')}</div><div class="row">${['front','back','up','down'].map(key=>button('text-order-'+key,'transform.'+key)).join('')}</div></div>
   <div class="row text-layer-actions">${button('duplicate-text','common.duplicate')}${button('delete-text','common.delete')}</div></div><p data-i18n="text.help"></p>`;
  const handle=work=>Promise.resolve().then(work).catch(onError);
  $('add-text').onclick=()=>handle(()=>controller.add());
  for(const tab of document.querySelectorAll('[data-tab]'))tab.onclick=()=>{controller.editor.commit();this.activeTab=tab.dataset.tab;this.syncTabs();};
  document.querySelector('.text-tabs').onkeydown=e=>{const keys=['text','font','style','effects','transform'],i=keys.indexOf(this.activeTab);let next;if(e.key==='ArrowRight')next=keys[(i+1)%keys.length];if(e.key==='ArrowLeft')next=keys[(i+keys.length-1)%keys.length];if(e.key==='Home')next=keys[0];if(e.key==='End')next=keys.at(-1);if(next){e.preventDefault();controller.editor.commit();this.activeTab=next;this.syncTabs();$('text-tab-'+next).focus();}};
  const colorAlphas={color:'colorAlpha',strokeColor:'strokeAlpha',shadowColor:'shadowOpacity',background:'backgroundOpacity'};
  const colorLabels={color:'text.color',strokeColor:'effect.strokeColor',shadowColor:'effect.shadowColor',background:'effect.backgroundColor'};
  for(const [key,alpha] of Object.entries(colorAlphas))bindColorControl($('text-'+key),{label:colorLabels[key],get:()=>{const l=normalizeText(controller.layer||{});return {hex:l[key],a:l[alpha]};},begin:()=>{controller.editor.commit();controller.editor.begin();},change:value=>{controller.change(key,value.hex,true);controller.change(alpha,value.a,true);},commit:()=>controller.editor.commit(),cancel:()=>controller.editor.cancel()});
  $('text-keyboard-done').onclick=()=>globalThis.lumaKeyboard?.hide();
  $('text-content').oninput=()=>controller.change('text',$('text-content').value,true);$('text-content').onchange=()=>controller.editor.commit();
  $('text-font').onchange=()=>handle(async()=>{try{await controller.changeFont($('text-font').value);}finally{if(controller.layer)$('text-font').value=controller.layer.font;}});
  for(const b of document.querySelectorAll('[data-text-toggle]'))b.onclick=()=>handle(()=>controller.toggle(b.dataset.textToggle));
  for(const [id,,min,max] of Object.values(textSliders).flat()){
   const el=$('text-'+id);el.oninput=()=>controller.change(id,+el.value,true);el.onchange=()=>controller.editor.commit();
   el.closest('.adjustment').querySelector('button').onclick=()=>{if(id==='x'||id==='y'){controller.center(id);return;}const l=normalizeText({size:controller.editor.dimensions().w*.065,text:''});controller.change(id,l[id]??Math.max(0,min));};
  }
  $('text-size-number').oninput=()=>{const el=$('text-size-number');if(el.value&&el.validity.valid)controller.change('size',+el.value,true);};$('text-size-number').onchange=()=>{controller.editor.commit();this.sync();};$('text-size-number').onblur=()=>this.sync();
  for(const id of ['align']){const el=$('text-'+id);el.oninput=()=>controller.change(id,el.value,true);el.onchange=()=>controller.editor.commit();}
  for(const id of ['strokeEnabled','shadowEnabled','backgroundEnabled'])$('text-'+id).onchange=()=>{controller.change(id,$('text-'+id).checked,true);if($('text-'+id).checked&&id==='strokeEnabled'&&!controller.layer.stroke)controller.change('stroke',2,true);if($('text-'+id).checked&&id==='shadowEnabled'&&!controller.layer.shadow)controller.change('shadow',12,true);if($('text-'+id).checked&&id==='backgroundEnabled'&&!controller.layer.backgroundOpacity)controller.change('backgroundOpacity',.5,true);controller.editor.commit();};
  $('palette').onclick=e=>{const button=e.target.closest('[data-color]');if(button)controller.change('color',button.dataset.color);};
  $('text-hex').oninput=()=>{const el=$('text-hex'),valid=normalizeColor(el.value);el.setAttribute('aria-invalid',String(!valid));$('text-color-error').hidden=!!valid;if(valid)controller.change('color',valid,true);};$('text-hex').onchange=()=>controller.editor.commit();
  for(let i=0;i<3;i++){const el=$('text-rgb-'+i);el.oninput=()=>{if(!el.value||!el.validity.valid)return;controller.change('color',rgbColor([0,1,2].map(i=>+$('text-rgb-'+i).value)),true);};el.onchange=()=>controller.editor.commit();}
  $('duplicate-text').onclick=()=>controller.duplicate();$('delete-text').onclick=()=>controller.remove();
  for(const axis of ['x','y'])$('text-center-'+axis).onclick=()=>controller.center(axis);
  for(const key of ['front','back','up','down'])$('text-order-'+key).onclick=()=>controller.reorder(key);
  this.translate();this.syncTabs();
 }
 syncTabs(){for(const key of ['text','font','style','effects','transform']){$('text-pane-'+key).hidden=key!==this.activeTab;const tab=$('text-tab-'+key);tab.setAttribute('aria-selected',String(key===this.activeTab));tab.tabIndex=key===this.activeTab?0:-1;}}
 focus(){this.activeTab='text';this.syncTabs();$('text-content').focus({preventScroll:true});$('text-content').select();}
 translate(){translateDOM($('text-panel'));for(const b of $('palette').children)b.setAttribute('aria-label',t('text.paletteColor',{color:b.dataset.color}));this.sync();}
 sync(){
  const state=this.controller.editor.getState();if(!state)return;const selected=this.controller.layer,l=selected?normalizeText(selected):null;$('text-properties').hidden=!l;
  const signature=JSON.stringify([state.layers.filter(l=>l.kind==='text').map(l=>[l.id,l.text]),selected?.id,t('text.empty')]);
  if($('layer-list').dataset.signature!==signature){$('layer-list').dataset.signature=signature;$('layer-list').replaceChildren(...state.layers.filter(l=>l.kind==='text').map(l=>{const b=document.createElement('button');b.type='button';b.textContent=l.text||t('text.empty');b.setAttribute('aria-pressed',String(l.id===selected?.id));b.onclick=()=>this.controller.select(l.id);return b;}));}
  if(!l)return;
  const set=(id,value)=>{const el=$(id);if(document.activeElement!==el)el.value=value;};set('text-content',l.text);
  for(const id of ['font','align','color','strokeColor','shadowColor','background'])set('text-'+id,l[id]);
  for(const [id] of Object.values(textSliders).flat()){const el=$('text-'+id),{w,h}=this.controller.editor.dimensions();if(id==='size')el.max=Math.max(2000,w*2,l.size);if(id==='x')el.max=w;if(id==='y')el.max=h;set('text-'+id,l[id]);$('text-'+id+'-value').value=number(l[id]);}
  set('text-size-number',l.size);$('text-size-number').max=Math.max(2000,this.controller.editor.dimensions().w*2,l.size);
  for(const b of document.querySelectorAll('[data-text-toggle]'))b.setAttribute('aria-pressed',String(l[b.dataset.textToggle]));
  for(const [key,alpha] of Object.entries({color:'colorAlpha',strokeColor:'strokeAlpha',shadowColor:'shadowOpacity',background:'backgroundOpacity'}))syncColorControl($('text-'+key),l[key],l[alpha]);
  for(const key of ['strokeEnabled','shadowEnabled','backgroundEnabled'])$('text-'+key).checked=l[key];
  set('text-hex',l.color);const rgb=colorChannels(l.color);for(let i=0;i<3;i++)set('text-rgb-'+i,rgb[i]);
  if(document.activeElement!==$('text-hex')){$('text-hex').setAttribute('aria-invalid','false');$('text-color-error').hidden=true;}
  $('font-preview').style.fontFamily=`"Luma ${l.font}"`;$('font-preview').style.fontWeight=l.bold?'700':'400';$('font-preview').style.fontStyle=l.italic?'italic':'normal';$('font-synthetic').hidden=l.font!=='Caveat'||!l.italic;
 }
}
