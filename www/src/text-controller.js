import {newText,moveLayer,normalizeColor,centeredTextPosition} from './text-model.js';
import {ensureFont,fontInfo} from './fonts.js';
import {clamp} from './geometry.js';
import {t} from './i18n.js';

// State and history are supplied by the existing editor; text has no second history.
export class TextEditorController {
 constructor(editor){this.editor=editor;this.tasks=new Set();}
 track(work){const task=Promise.resolve().then(work);this.tasks.add(task);return task.finally(()=>this.tasks.delete(task));}
 async whenReady(){while(this.tasks.size)await Promise.all([...this.tasks]);}
 get layer(){return this.editor.getState()?.layers.find(l=>l.id===this.editor.getSelected()&&l.kind==='text');}
 add(){return this.track(async()=>{
  await ensureFont({font:'Inter'});if(!this.editor.enabled())return;
  this.editor.commit();const {w,h}=this.editor.dimensions(),layer=newText(w,h,t('text.default'));
  Object.assign(layer,this.editor.center());this.editor.select(layer.id);this.editor.record({...this.editor.getState(),layers:[...this.editor.getState().layers,layer]});this.editor.focus();
 });}
 changeFont(font){return this.track(async()=>{if(!fontInfo(font))return;const id=this.layer?.id;if(!id)return;await ensureFont({...this.layer,font});if(this.layer?.id===id)this.change('font',font);});}
 toggle(key){return this.track(async()=>{const l=this.layer;if(!l)return;if(key==='italic'){await ensureFont({...l,italic:!l.italic});if(this.layer?.id!==l.id)return;}this.change(key,!l[key]);});}
 change(key,value,live=false){
  const layer=this.layer;if(!layer||!this.editor.enabled())return;
  if(['color','strokeColor','shadowColor','background'].includes(key)){value=normalizeColor(value);if(!value)return;}
  const {w,h}=this.editor.dimensions(),limits={size:[2,Math.max(w*2,2000)],x:[0,w],y:[0,h],scale:[.05,20],angle:[-180,180],spacing:[-10,60],lineHeight:[.6,3],opacity:[0,1],colorAlpha:[0,1],strokeAlpha:[0,1],stroke:[0,100],shadow:[0,200],shadowOpacity:[0,1],shadowX:[-500,500],shadowY:[-500,500],backgroundOpacity:[0,1],backgroundRadius:[0,200],backgroundPadding:[0,200]};
  if(limits[key]){if(!Number.isFinite(+value))return;value=clamp(+value,...limits[key]);}
  if(!live)this.editor.commit();this.editor.begin();layer[key]=value;this.editor.redraw();if(!live)this.editor.commit();
 }
 select(id){this.editor.commit();this.editor.select(id);this.editor.redraw();}
 remove(){if(!this.layer)return;this.editor.commit();const id=this.layer.id;this.editor.select(null);this.editor.record({...this.editor.getState(),layers:this.editor.getState().layers.filter(l=>l.id!==id)});}
 duplicate(){const layer=this.layer;if(!layer)return;this.editor.commit();const {w,h}=this.editor.dimensions(),copy=structuredClone(layer);copy.id=crypto.randomUUID();copy.x=clamp(copy.x+w*.025,0,w);copy.y=clamp(copy.y+h*.025,0,h);this.editor.select(copy.id);this.editor.record({...this.editor.getState(),layers:[...this.editor.getState().layers,copy]});}
 center(axis){if(!this.layer)return;this.editor.commit();this.editor.begin();const {w,h}=this.editor.dimensions(),point=centeredTextPosition(this.layer,axis,w,h,this.editor.getState());Object.assign(this.layer,point);this.editor.redraw();this.editor.commit();}
 reorder(direction){if(!this.layer)return;this.editor.commit();this.editor.record({...this.editor.getState(),layers:moveLayer(this.editor.getState().layers,this.layer.id,direction)});}
}
