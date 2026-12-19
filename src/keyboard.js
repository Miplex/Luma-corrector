// The scene and the keyboard have independent geometry. Only controls move above IME.
export class EditorKeyboard {
 constructor({commit=()=>{}}={}){
  this.commit=commit;this.visible=false;this.height=0;this.snapshot=null;this.field=null;this.native=globalThis.Capacitor?.isNativePlatform?.()===true;
  this.mobile=this.native||matchMedia('(pointer:coarse)').matches;this.root=document.documentElement;
  this.actions=document.createElement('button');this.actions.id='keyboard-done';this.actions.type='button';this.actions.dataset.i18n='keyboard.done';this.actions.hidden=true;this.actions.onclick=()=>this.hide();document.body.append(this.actions);
  try{if(!this.native&&navigator.virtualKeyboard)navigator.virtualKeyboard.overlaysContent=true;}catch{}
  document.addEventListener('focusin',e=>{if(this.editable(e.target)&&this.mobile){this.freeze();this.useField(e.target);}},true);
  document.addEventListener('focusout',()=>queueMicrotask(()=>{if(!this.editable(document.activeElement)){this.commitInput();if(this.visible)this.hide(false);else this.release();}}));
  window.addEventListener('luma-keyboard',e=>this.nativeGeometry(e.detail));
  window.addEventListener('resize',()=>{if(this.snapshot&&(Math.abs(innerWidth-this.snapshot.windowWidth)>2||Math.min(devicePixelRatio||1,2)!==this.snapshot.dpr||(!this.visible&&!this.editable(document.activeElement)&&Math.abs(innerHeight-this.snapshot.windowHeight)>80))){this.hide();this.resetScene();}this.measure();});
  window.visualViewport?.addEventListener('resize',()=>this.measure());window.visualViewport?.addEventListener('scroll',()=>this.measure());
  navigator.virtualKeyboard?.addEventListener('geometrychange',()=>this.measure());
  screen.orientation?.addEventListener('change',()=>{this.hide();this.resetScene();});
  this.measure();if(window.__lumaKeyboard)this.nativeGeometry(window.__lumaKeyboard);
 }
 editable(el){return el instanceof HTMLElement&&(el.matches('textarea,input:not([type=range]):not([type=checkbox]):not([type=file]):not([type=hidden]):not([type=button])')||el.isContentEditable);}
 freeze(session=true){
  if(document.querySelector('#editor')?.hidden)return;if(this.snapshot){if(session)document.body.classList.add('keyboard-session');return;}
  const editor=document.querySelector('#editor'),workspace=document.querySelector('.workspace'),rect=workspace.getBoundingClientRect(),panel=document.querySelector('.panel').getBoundingClientRect(),editorRect=editor.getBoundingClientRect(),side=panel.x>=rect.right-1;
  this.snapshot={windowWidth:innerWidth,windowHeight:innerHeight,dpr:Math.min(devicePixelRatio||1,2)};
  const props={'--scene-workspace-left':rect.x+'px','--scene-workspace-top':rect.y+'px','--scene-panel-area':side?'1 / 2':'2 / 1','--scene-header-height':document.querySelector('.top').getBoundingClientRect().height+'px','--scene-editor-height':editorRect.height+'px','--scene-columns':side?`${rect.width}px ${panel.width}px`:`${editorRect.width}px`,'--scene-rows':side?`${rect.height}px`:`${rect.height}px ${panel.height}px`,'--scene-workspace-width':rect.width+'px','--scene-workspace-height':rect.height+'px','--scene-workspace-rows':['.filebar','#stage','.viewbar'].map(selector=>document.querySelector(selector).getBoundingClientRect().height+'px').join(' ')};
  for(const [name,value] of Object.entries(props))this.root.style.setProperty(name,value);
  for(const [selector,key] of [['.filebar','filebar'],['.viewbar','viewbar']]){const css=getComputedStyle(document.querySelector(selector));this.root.style.setProperty('--scene-'+key+'-padding',css.padding);this.root.style.setProperty('--scene-'+key+'-visibility',css.visibility);}
  document.body.classList.add('scene-stable');if(session)document.body.classList.add('keyboard-session');
 }
 useField(field){
  this.field?.closest('label')?.classList.remove('keyboard-field');this.field=field;
  const text=field.id==='text-content';document.body.classList.toggle('keyboard-text',text);
  if(!text&&!field.closest('dialog'))field.closest('label')?.classList.add('keyboard-field');
  this.actions.hidden=!this.visible||text||!!field.closest('dialog');
 }
 nativeGeometry(detail){if(!this.native)return;this.setGeometry(!!detail.visible,Math.max(0,+detail.height||0));}
 measure(){
  const vv=window.visualViewport,baseline=this.snapshot?.windowHeight??innerHeight;
  this.root.style.setProperty('--editor-header-height',document.querySelector('.top').getBoundingClientRect().height+'px');
  if(!this.snapshot)this.root.style.setProperty('--app-height',innerHeight+'px');
  if(!this.native){const vk=navigator.virtualKeyboard?.boundingRect,occlusion=vk?.height||Math.max(0,baseline-(vv?.height??innerHeight)-(vv?.offsetTop??0));this.setGeometry(occlusion>100,occlusion>100?occlusion:0);}
  else{this.root.style.setProperty('--visible-height',Math.max(0,baseline-this.height)+'px');this.root.style.setProperty('--keyboard-height',Math.max(0,this.height-Math.max(0,baseline-innerHeight))+'px');}
  this.root.style.setProperty('--visual-top',Math.max(0,vv?.offsetTop??0)+'px');
 }
 setGeometry(visible,height){
  const baseline=this.snapshot?.windowHeight??innerHeight;
  this.visible=visible;this.height=visible?height:0;
  this.root.style.setProperty('--keyboard-height',Math.max(0,this.height-Math.max(0,baseline-innerHeight))+'px');this.root.style.setProperty('--visible-height',Math.max(0,baseline-this.height)+'px');
  document.body.classList.toggle('keyboard-open',visible);
  if(visible){this.freeze();if(this.editable(document.activeElement)){this.useField(document.activeElement);const field=document.activeElement;if(field.closest('dialog'))requestAnimationFrame(()=>field.scrollIntoView({block:'nearest'}));}}else{this.actions.hidden=true;if(!this.editable(document.activeElement))this.release();}
  window.dispatchEvent(new CustomEvent('luma-keyboard-state',{detail:{visible,height:this.height}}));
 }
 commitInput(){if(!document.querySelector('#color-picker[open]'))this.commit();}
 async hide(blur=true){
  if(blur&&this.editable(document.activeElement))document.activeElement.blur();this.commitInput();
  try{if(this.native)await Capacitor.nativePromise('EditorKeyboard','hide',{});else navigator.virtualKeyboard?.hide();}catch{}
  if(!this.visible)this.release();
 }
 release(){
  if(this.visible)return;this.field?.closest('label')?.classList.remove('keyboard-field');this.field=null;document.body.classList.remove('keyboard-session','keyboard-text');this.actions.hidden=true;this.root.style.setProperty('--app-height',(this.snapshot?.windowHeight??innerHeight)+'px');
 }
 resetScene(){this.snapshot=null;this.visible=false;this.height=0;this.release();document.body.classList.remove('scene-stable','keyboard-open');this.root.style.setProperty('--keyboard-height','0px');}
 get dpr(){return this.snapshot?.dpr??Math.min(devicePixelRatio||1,2);}
}
