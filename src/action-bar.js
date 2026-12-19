import {icon} from './icons.js';
import {t} from './i18n.js';
// One bar, with a reserved panel slot. IME moves only the bar into the existing header.
export class EditingActionBar {
 constructor({apply,cancel,reset}){
  this.slot=document.createElement('div');this.slot.className='action-bar-slot';
  this.bar=document.createElement('div');this.bar.className='editing-action-bar';this.bar.setAttribute('role','toolbar');this.bar.setAttribute('aria-label',t('action.title'));
  this.bar.innerHTML=`<button type="button" id="action-cancel">${icon('close')}</button><button type="button" id="action-menu" aria-haspopup="menu" aria-expanded="false"><span id="action-title"></span>${icon('chevronDown')}</button><button type="button" id="action-apply">${icon('check')}</button>`;
  this.slot.append(this.bar);document.querySelector('.panel').prepend(this.slot);
  this.controls=document.createElement('div');this.controls.className='action-settings';this.controls.setAttribute('role','menu');this.controls.innerHTML='<button type="button" id="action-reset" role="menuitem"></button>';this.bar.append(this.controls);this.menuOpen=false;
  this.host=document.createElement('div');this.host.className='action-bar-host';document.querySelector('.top').append(this.host);
  this.$=id=>document.getElementById(id);this.$('action-apply').onclick=apply;this.$('action-cancel').onclick=cancel;this.$('action-reset').onclick=()=>{this.menuOpen=false;this.controls.hidden=true;this.$('action-menu').setAttribute('aria-expanded','false');reset();};
  this.$('action-menu').onclick=()=>{this.menuOpen=!this.menuOpen;this.controls.hidden=!this.menuOpen;this.$('action-menu').setAttribute('aria-expanded',String(this.menuOpen));};
  document.addEventListener('click',e=>{if(!this.bar.contains(e.target)){this.menuOpen=false;this.controls.hidden=true;this.$('action-menu').setAttribute('aria-expanded','false');}});
  window.addEventListener('luma-keyboard-state',e=>this.place(e.detail.visible));this.keyboard=false;this.active=false;
 }
 place(visible=this.keyboard){this.keyboard=visible;const inHeader=visible&&this.active;document.body.classList.toggle('action-in-header',inHeader);const parent=inHeader?this.host:this.slot;if(this.bar.parentElement!==parent)parent.append(this.bar);}
 sync({active,title,disabled}){
  this.active=active;if(!active)this.menuOpen=false;this.$('action-menu').setAttribute('aria-expanded',String(this.menuOpen));this.slot.hidden=!active;this.controls.hidden=!active||!this.menuOpen;this.bar.hidden=!active;
  this.$('action-title').textContent=title;this.bar.setAttribute('aria-label',t('action.title'));
  for(const [id,key] of [['action-cancel','ui.cancel'],['action-apply','ui.apply']]){this.$(id).setAttribute('aria-label',t(key));this.$(id).title=t(key);this.$(id).disabled=disabled;}
  this.$('action-reset').textContent=t('action.reset');this.$('action-reset').disabled=disabled;this.$('action-menu').disabled=disabled;this.place();
 }
}
