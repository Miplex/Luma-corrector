import {t} from './i18n.js';
export class ResizablePanel {
 constructor(scene){
  this.scene=scene;this.mode='normal';this.height=null;this.drag=null;this.panel=document.querySelector('.panel');
  this.controls=document.createElement('div');this.controls.className='panel-resize-controls';this.controls.innerHTML='<button type="button" id="panel-handle"><i></i></button><select id="panel-mode"></select><button type="button" id="panel-normal">↺</button>';this.panel.prepend(this.controls);
  this.handle=document.getElementById('panel-handle');this.select=document.getElementById('panel-mode');this.translate();
  this.select.onchange=()=>this.setMode(this.select.value);document.getElementById('panel-normal').onclick=()=>this.setMode('normal');this.handle.ondblclick=()=>this.setMode('normal');
  this.handle.onkeydown=e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();this.setHeight(this.panel.getBoundingClientRect().height+(e.key==='ArrowUp'?32:-32));}if(e.key==='Home')this.setMode('compact');if(e.key==='End')this.setMode('full');};
  this.handle.onpointerdown=e=>{if(this.drag||!e.isPrimary||!this.mobile()||scene.visible||e.button!==0)return;e.preventDefault();this.handle.setPointerCapture(e.pointerId);this.scene.freeze(false);this.drag={id:e.pointerId,y:e.clientY,height:this.panel.getBoundingClientRect().height,limit:this.limits()};document.body.classList.add('panel-dragging');};
  this.handle.onpointermove=e=>{if(this.drag?.id!==e.pointerId)return;this.setHeight(this.drag.height+this.drag.y-e.clientY,false,null,this.drag.limit);};
  for(const event of ['pointerup','pointercancel','lostpointercapture'])this.handle.addEventListener(event,e=>{if(this.drag?.id!==e.pointerId)return;this.drag=null;document.body.classList.remove('panel-dragging');if(this.handle.hasPointerCapture(e.pointerId))this.handle.releasePointerCapture(e.pointerId);});
  window.addEventListener('luma-toolchange',()=>this.setMode('normal'));window.addEventListener('languagechange',()=>this.translate());window.addEventListener('resize',()=>{if(!scene.visible&&!scene.editable(document.activeElement)){this.normalHeight=null;this.setMode('normal',true);}});window.addEventListener('luma-keyboard-state',e=>{this.handle.disabled=this.select.disabled=document.getElementById('panel-normal').disabled=e.detail.visible;});
 }
 mobile(){return matchMedia('(max-width:780px)').matches;}
 translate(){const selected=this.mode;this.select.replaceChildren(...['compact','normal','expanded','full'].map(mode=>{const o=document.createElement('option');o.value=mode;o.textContent=t('panel.'+mode);return o;}));if(selected==='custom'){const o=document.createElement('option');o.value='custom';o.disabled=true;o.textContent=Math.round(this.height)+' px';this.select.append(o);}this.select.value=selected;this.select.setAttribute('aria-label',t('panel.height'));this.handle.setAttribute('aria-label',t('panel.resize'));this.handle.title=t('panel.resize');document.getElementById('panel-normal').setAttribute('aria-label',t('panel.reset'));}
 limits(){const header=document.querySelector('.top').getBoundingClientRect().height,max=Math.max(0,innerHeight-header-8);return {min:Math.min(190,Math.max(0,max-40)),max};}

 setMode(mode,immediate=false){
  clearTimeout(this.normalTimer);this.select.querySelector('[value=custom]')?.remove();this.mode=mode;this.select.value=mode;
  if(mode==='normal'){
   if(!immediate&&this.mobile()&&!this.scene.visible&&document.body.classList.contains('mobile-panel-resized')&&this.normalHeight){this.setHeight(this.normalHeight,true,'normal');this.normalTimer=setTimeout(()=>{if(this.mode==='normal'){document.body.classList.remove('mobile-panel-resized');this.height=null;}},200);}
   else{document.body.classList.remove('mobile-panel-resized');this.height=null;}return;
  }
  if(!this.mobile()||this.scene.visible)return;const limit=this.limits();this.setHeight(mode==='compact'?limit.min:mode==='full'?limit.max:limit.max*.76,true,mode);
 }

 setHeight(value,animate=false,mode=null,cachedLimit=null){
  if(!this.mobile()||this.scene.visible)return;const first=!document.body.classList.contains('mobile-panel-resized'),previous=first?this.panel.getBoundingClientRect().height:0;
  if(first)this.normalHeight=previous;this.scene.freeze(false);const limit=cachedLimit||this.limits();this.height=Math.max(limit.min,Math.min(limit.max,value));const root=document.documentElement;
  root.style.setProperty('--mobile-panel-height',(first&&animate?previous:this.height)+'px');document.body.classList.add('mobile-panel-resized');document.body.classList.toggle('panel-animated',animate);
  if(first&&animate){this.panel.getBoundingClientRect();root.style.setProperty('--mobile-panel-height',this.height+'px');}
  this.mode=mode||'custom';if(!mode){let o=this.select.querySelector('[value=custom]');if(!o){o=document.createElement('option');o.value='custom';o.disabled=true;this.select.append(o);}o.textContent=Math.round(this.height)+' px';}this.select.value=this.mode;this.handle.setAttribute('aria-valuetext',Math.round(this.height)+' px');
 }
}
