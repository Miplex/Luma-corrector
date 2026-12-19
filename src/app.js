import {Motion} from './motion.js';
import {ResizablePanel} from './panel.js';
import {EditingActionBar} from './action-bar.js';
import {initializeSliders} from './sliders.js';
import {EditorKeyboard} from './keyboard.js';
import {bindColorControl,syncColorControl} from './color-picker.js';
import {rgba,parseColor} from './color.js';
import {t,initializeLanguage,translateDOM,getLanguage,setLanguage,setMessage,errorKey,number} from './i18n.js';
import {TextEditorController} from './text-controller.js';
import {TextEditorView} from './text-view.js';
import {ensureLayerFonts,layerFontsReady} from './fonts.js';
import {clamp,pose,bounds,centered,adjust,dimensions} from './geometry.js';
import {History} from './history.js';
import {openImage,paintImage,exportPixels} from './io.js';
import {strokeRegion} from './heal.js';
import {defaults,groups,presets,autoAdjustments} from './adjustments.js';
import {paintLayers,correctedCanvasCooperative} from './rendering.js';
import {layerBox,hitLayer} from './layers.js';
import {icon} from './icons.js';
import {saveNative,shareImage,isNative} from './native.js';

await initializeLanguage();
const sliderControls=await initializeSliders();
// Android's native container already clears the bars/cutout; do not apply WebView env insets twice.
if(isNative())for(const side of ['top','right','bottom','left'])document.documentElement.style.setProperty('--safe-area-'+side,'0px');
const $=id=>document.getElementById(id);
const canvas=$('view'),ctx=canvas.getContext('2d',{desynchronized:true,willReadFrequently:false});
let source=null, current=null, pixels=null, w=0,h=0, name='', config, draft=null;
let actionBar=null,session=null,finishing=false,panel=null,sliderHeld=false;
const motion=new Motion();let animatedView=null,angleStart=null,interactivePreview=false,interactiveEdge=384,slowPreviewFrames=0,previewEpoch=0,previewKey='',previewSourceEpoch=-1,previewBase=null;
let keyboard=null,brushColor='#fa7b85',brushAlpha=.42;
try{const value=parseColor(localStorage.getItem('luma-brush-overlay')||'#fa7b856b');if(value){brushColor=value.hex;brushAlpha=value.a;}}catch{}
let textController=null,textView=null,fontPreviewPending=false,lastNavTool=null;
let selected=null,editBefore=null,preview=null,previewWorker=null,previewDirty=true,previewRunning=false,previewVersion=0;
let tool='light', fit=1, zoom=1, pan={x:0,y:0}, hover=null, compare=false, space=false, busy=false, loading=false;
let gesture=null, paint=0, worker=null, resumeCamera=null;
const points=new Map(), history=new History();
const copy=s=>structuredClone(s);
const base=()=>({angle:0,flipX:false,flipY:false,crop:null,adjustments:defaults(),layers:[]});
const effective=()=>compare?base():animatedView?{...config,angle:animatedView.angle,crop:animatedView.crop}:config;
const viewCamera=()=>animatedView||{fit,zoom,pan};
const output=()=>config.crop??bounds(w,h,config);
const stageBox=()=>draft&&!compare?bounds(w,h,effective()):effective().crop??bounds(w,h,effective());
const ratio=()=>{const r=$('ratio').value;if(r==='original')return w/h;const [a,b]=r.split(':').map(Number);return b?a/b:0;};
const msg=(key,params={})=>setMessage($('status'),key,params);
const tip=()=>msg(tool==='heal'?"ui.brushOverTheBlemish":tool==='crop'?"ui.dragTheCropFrameOrItsEdges":tool==='pan'?"ui.dragTheImageToExplore":tool==='transform'?"ui.rotateOrFlipYourPhoto":"ui.adjustYourPhotoHoldCompareToViewThe");
function queue(){if(!paint)paint=requestAnimationFrame(render);}
function screen(x,y){
  const b=stageBox(), camera=viewCamera(),z=camera.fit*camera.zoom;
  return {x:canvas.clientWidth/2+camera.pan.x+(x-b.x-b.w/2)*z,y:canvas.clientHeight/2+camera.pan.y+(y-b.y-b.h/2)*z};
}
function world(p){
  const b=stageBox(),camera=viewCamera(),z=camera.fit*camera.zoom;
  return {x:(p.x-canvas.clientWidth/2-camera.pan.x)/z+b.x+b.w/2,y:(p.y-canvas.clientHeight/2-camera.pan.y)/z+b.y+b.h/2};
}
function toImage(p){return pose(world(p),w,h,config,true);}
function viewport(){
  if(!source)return;
  const b=draft&&!compare?bounds(w,h,config):compare?bounds(w,h,base()):output();fit=Math.min(Math.max(1,canvas.clientWidth-26)/b.w,Math.max(1,canvas.clientHeight-26)/b.h,1);
  let maxX=(stageBox().w*fit*zoom+canvas.clientWidth)*.5-26,maxY=(stageBox().h*fit*zoom+canvas.clientHeight)*.5-26;
  pan.x=clamp(pan.x,-Math.max(0,maxX),Math.max(0,maxX));pan.y=clamp(pan.y,-Math.max(0,maxY),Math.max(0,maxY)); queue();
  $('zoom-label').value=Math.round(fit*zoom*100)+'%';
}
function fitView(){zoom=1;pan={x:0,y:0};hover=null;viewport();}
function scaleAt(p,factor,anchor=world(p)){
  zoom=clamp(zoom*factor,.45,Math.max(8,4/fit));
  const at=screen(anchor.x,anchor.y); pan.x+=p.x-at.x; pan.y+=p.y-at.y;
  viewport();
}
function checker(x,y,width,height){
  const cw=Math.max(1,canvas.clientWidth),ch=Math.max(1,canvas.clientHeight);
  if(!checker.cache||checker.cache.w!==cw||checker.cache.h!==ch){
    checker.cache?.image.close?.();
    if(!checker.tile){const tile=document.createElement('canvas');tile.width=tile.height=24;const t=tile.getContext('2d');t.fillStyle='#e7e7ea';t.fillRect(0,0,24,24);t.fillStyle='#f5f5f6';t.fillRect(0,0,12,12);t.fillRect(12,12,12,12);checker.tile=tile;}
    const background=typeof OffscreenCanvas==='function'?new OffscreenCanvas(cw,ch):Object.assign(document.createElement('canvas'),{width:cw,height:ch});
    const c=background.getContext('2d',{alpha:false});c.fillStyle=c.createPattern(checker.tile,'repeat');c.fillRect(0,0,cw,ch);
    checker.cache={w:cw,h:ch,image:background.transferToImageBitmap?background.transferToImageBitmap():background};
  }
  ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();ctx.drawImage(checker.cache.image,0,0);ctx.restore();
}

function render(){
  paint=0;if(source&&!layerFontsReady(config.layers)&&!fontPreviewPending){fontPreviewPending=true;ensureLayerFonts(config.layers).then(queue).catch(e=>msg(errorKey(e))).finally(()=>fontPreviewPending=false);}
  if(previewDirty&&!previewRunning&&source)refreshPreview();if(!source||!canvas.clientWidth||!canvas.clientHeight)return;
  const d=keyboard?.dpr??Math.min(window.devicePixelRatio||1,2),cw=canvas.clientWidth,ch=canvas.clientHeight;
  if(canvas.width!==Math.round(cw*d)||canvas.height!==Math.round(ch*d)){canvas.width=Math.round(cw*d);canvas.height=Math.round(ch*d);}
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,cw,ch);
  const b=stageBox(), p=screen(b.x,b.y), o=screen(0,0),camera=viewCamera(),z=camera.fit*camera.zoom;
  checker(p.x,p.y,b.w*z,b.h*z);
  ctx.save();ctx.beginPath();ctx.rect(p.x,p.y,b.w*z,b.h*z);ctx.clip();
  ctx.translate(o.x,o.y);ctx.scale(z,z);ctx.imageSmoothingQuality='high';ctx.save();paintImage(ctx,compare?source:(preview||current),w,h,effective());ctx.restore();
  if(!compare){paintLayers(ctx,w,h,effective());const l=config.layers.find(l=>l.id===selected);if(l&&['text','shapes'].includes(tool)){ctx.save();ctx.rotate(config.angle*Math.PI/180);ctx.scale(config.flipX?-1:1,config.flipY?-1:1);ctx.translate(l.x-w/2,l.y-h/2);ctx.rotate(l.angle*Math.PI/180);const box=layerBox(ctx,l);ctx.strokeStyle='#fa7b85';ctx.lineWidth=1/z;ctx.setLineDash([4/z,3/z]);ctx.strokeRect(-box.w/2-l.size*.15,-box.h/2-l.size*.15,box.w+l.size*.3,box.h+l.size*.3);ctx.restore();}}ctx.restore();
  if(draft&&!compare){
    const t=screen(draft.x,draft.y),x=t.x,y=t.y,ww=draft.w*z,hh=draft.h*z;
    ctx.fillStyle='#0009'; ctx.beginPath();ctx.rect(0,0,cw,ch);ctx.rect(x,y,ww,hh);ctx.fill('evenodd');
    ctx.strokeStyle='#fff9';ctx.lineWidth=1;ctx.beginPath();for(const n of [1/3,2/3]){ctx.moveTo(x+ww*n,y);ctx.lineTo(x+ww*n,y+hh);ctx.moveTo(x,y+hh*n);ctx.lineTo(x+ww,y+hh*n);}ctx.stroke();
    ctx.strokeStyle='#fa7b85';ctx.lineWidth=2;ctx.strokeRect(x,y,ww,hh);
    ctx.fillStyle='#fa7b85';for(const [i,j] of [[0,0],[.5,0],[1,0],[0,.5],[1,.5],[0,1],[.5,1],[1,1]])ctx.fillRect(x+ww*i-3,y+hh*j-3,6,6);
  }
  if(gesture?.kind==='stroke'){
    ctx.save();ctx.beginPath();ctx.rect(p.x,p.y,b.w*z,b.h*z);ctx.clip();
    const path=gesture.visible;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=rgba(brushColor,brushAlpha);ctx.lineWidth=+$('size').value*z;
    ctx.beginPath();ctx.moveTo(path[0].x,path[0].y);if(path.length===1)ctx.lineTo(path[0].x+.05,path[0].y);else for(const v of path.slice(1))ctx.lineTo(v.x,v.y);ctx.stroke();ctx.restore();
  }
  if(hover&&tool==='heal'&&!busy&&!space&&!compare){
    ctx.beginPath();ctx.arc(hover.x,hover.y,Math.max(2,+$('size').value*z/2),0,2*Math.PI);
    ctx.strokeStyle='#171717';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle=rgba(brushColor,Math.max(.65,brushAlpha));ctx.lineWidth=1.2;ctx.stroke();
  }
  if(draft)$('crop-size').textContent=Math.round(draft.w)+' × '+Math.round(draft.h)+' px';
}
function update(){
  actionBar?.sync({active:!!source&&!!session,title:source?t(toolNames[tool]):'',disabled:busy||loading||!!gesture||finishing||sliderHeld});
  for(const id of ['back','open','export','reset','compare','left','right','flip-x','flip-y','angle','crop-apply','crop-reset','crop-cancel','ratio'])
    $(id).disabled=busy||loading||sliderHeld;
  $('undo').disabled=busy||loading||sliderHeld||!history.done.length;
  $('redo').disabled=busy||loading||sliderHeld||!history.redoStack.length;
  for(const el of $('tools').querySelectorAll('button')) {el.disabled=busy||loading||finishing||sliderHeld;el.setAttribute('aria-pressed',String(tool===el.dataset.tool));}
  for(const kind of toolKinds)$(kind+'-panel').hidden=tool!==kind;
  if(source&&lastNavTool!==tool){lastNavTool=tool;if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$(tool+'-panel').animate([{opacity:.4,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:120});document.querySelector(`[data-tool="${tool}"]`)?.scrollIntoView({block:'nearest',inline:'center'});}
  $('compare').setAttribute('aria-pressed',String(compare));$('badge').hidden=!compare;
  for(const el of document.querySelectorAll('.tool input,.tool button,.tool select,.tool textarea'))el.disabled=busy||loading;
  $('tool-title').textContent=source?t(toolNames[tool]):'Luma';
  $('back').hidden=!source;$('share').disabled=!source||busy||loading;syncProperties();syncAngle();
  canvas.style.cursor=busy?'progress':(space||tool==='pan'||compare)?'grab':tool==='transform'?'default':'crosshair';
}
function showEdit(show){
  if(!show)keyboard?.resetScene();
  $('welcome').hidden=show;$('editor').hidden=!show;$('export').hidden=!show;document.querySelector('.edit-tools').hidden=!show;
}
async function load(file){
  if(busy||loading||!file)return;stopMotion();angleStart=null;
  if(source&&(history.done.length||history.truncated)&&!confirm(t("ui.openAnotherPhotoAndDiscardTheCurrentEdits")))return;
  loading=true;update();
  try{
    const img=await openImage(file);
    const layer=document.createElement('canvas'); layer.width=img.width;layer.height=img.height;
    const layerCtx=layer.getContext('2d',{willReadFrequently:true});
    try{layerCtx.drawImage(img,0,0);layerCtx.getImageData(0,0,1,1);}catch(e){img.close();layer.width=1;throw e;}
    if(source)source.close();if(current)current.width=current.height=1;
    keyboard?.resetScene();source=img; current=layer;pixels=layerCtx;w=img.width;h=img.height;name=file.name;
    session=null;config=base();draft=null;tool='light';selected=null;editBefore=null;history.clear();compare=false;resumeCamera=null;hover=null;preview?.close?.();preview=null;invalidatePreview(true);
    $('filename').textContent=name;$('original-size').textContent=w+' × '+h+' px';
    showEdit(true);tip();fitView();startSession();window.dispatchEvent(new CustomEvent('luma-toolchange',{detail:{tool}}));
  }catch(e){if(source)msg(errorKey(e));else alert(t(errorKey(e)));}
  finally{loading=false;update();}
}
function exitCompare(){
  if(!compare)return;
  compare=false;
  if(resumeCamera){zoom=resumeCamera.zoom;pan=resumeCamera.pan;resumeCamera=null;}
}
function select(kind){
  stopMotion();angleStart=null;
  if(gesture)return;commitEdit();session=null;exitCompare();const hadCrop=!!draft;tool=kind;draft=kind==='crop'?{...output()}:null;$('ratio').value='0';startSession();
  window.dispatchEvent(new CustomEvent('luma-toolchange',{detail:{tool}}));update();tip();if(hadCrop||draft)fitView();else viewport();
}
function startSession(){
 if(!source||tool==='pan')return;
 session={tool,state:copy(config),selected,camera:{zoom,pan:{...pan}},done:[...history.done],redo:[...history.redoStack],bytes:history.bytes,truncated:history.truncated,paint:[],brushOverlay:{hex:brushColor,a:brushAlpha},brush:['size','hardness','opacity','feather'].map(id=>$(id).value)};
}
function restoreSession(){
 if(!session)return;const saved=session;session=null;exitCompare();
 for(const entry of [...saved.paint].reverse())put(entry.patch,entry.payload);
 config=copy(saved.state);selected=saved.selected;editBefore=null;
 if(brushColor!==saved.brushOverlay.hex||brushAlpha!==saved.brushOverlay.a){brushColor=saved.brushOverlay.hex;brushAlpha=saved.brushOverlay.a;try{localStorage.setItem('luma-brush-overlay',brushColor+Math.round(brushAlpha*255).toString(16).padStart(2,'0'));}catch{}}
 history.done=[...saved.done];history.redoStack=[...saved.redo];history.bytes=saved.bytes;history.truncated=saved.truncated;
 ['size','hardness','opacity','feather'].forEach((id,i)=>{$(id).value=saved.brush[i];$(id).dispatchEvent(new Event('input'));});
 zoom=saved.camera.zoom;pan={...saved.camera.pan};draft=null;invalidatePreview(true);viewport();return saved;
}
async function finishSession(apply){
 stopMotion();angleStart=null;
 if(!session||busy||loading||gesture||finishing)return;
 const active=session,cropped=apply&&tool==='crop';finishing=true;update();
 try{
  await textController.whenReady();await keyboard?.hide();if(session!==active)return;
  if(apply){exitCompare();commitEdit();if(cropped)$('crop-apply').onclick();session=null;}
  else restoreSession();
  selected=null;draft=null;tool='pan';tip();if(cropped)fitView();else viewport();queue();
 }finally{finishing=false;update();}
}
async function resetSession(){
 const from=config?viewSnapshot():null;stopMotion();
 if(!session||busy||loading||gesture||finishing)return;
 const active=session;await textController.whenReady();if(session!==active||finishing)return;
 commitEdit();
 if(tool==='crop'){restoreSession();startSession();$('crop-reset').onclick();fitView();update();return;}
 if(tool==='light'||tool==='color'){const a={...config.adjustments};for(const [id] of groups[tool])a[id]=0;record({...config,adjustments:a});return;}
 // Restore the entry state for objects, geometry, filters, Auto and healing patches.
 const saved=restoreSession();if(!saved)return;startSession();if(tool==='text')textView?.sync();update();if(tool==='transform'&&from)animateView(from);queue();
}
function put(patch,payload){if(session)session.paint.push({patch,payload:payload===patch.after?patch.before:patch.after});pixels.putImageData(new ImageData(payload,patch.w,patch.h),patch.x,patch.y);}
function applyHistory(step,forward){stopMotion();angleStart=null;
  if(step.type==='paint')put(step,forward?step.after:step.before);
  else{const geometry=s=>JSON.stringify([s.angle,s.flipX,s.flipY,s.crop]),previous=geometry(config);config=copy(forward?step.after:step.before);if(tool==='crop')draft={...output()};if(previous!==geometry(config))fitView();}
  invalidatePreview(step.type==='paint');update();queue();
}
function record(next){
  exitCompare();
  if(JSON.stringify(config)===JSON.stringify(next))return;
  const before=copy(config),adjustmentsChanged=JSON.stringify(config.adjustments)!==JSON.stringify(next.adjustments);config=copy(next);history.add({type:'geometry',before,after:copy(next),bytes:JSON.stringify([before,next]).length*2}); if(adjustmentsChanged)invalidatePreview();update(); viewport();
}
function poseChange(state,delta){
 const next={...state,...delta};
 if(state.crop){const r=state.crop,b=bounds(w,h,next),n=(next.angle-state.angle)*Math.PI/180,cx=r.x+r.w/2,cy=r.y+r.h/2;let nx=cx*Math.cos(n)-cy*Math.sin(n),ny=cx*Math.sin(n)+cy*Math.cos(n);if(next.flipX!==state.flipX||next.flipY!==state.flipY){const original=pose({x:cx,y:cy},w,h,state,true),q=pose(original,w,h,next);nx=q.x;ny=q.y;}const bw=Math.min(b.w,Math.abs(Math.cos(n))*r.w+Math.abs(Math.sin(n))*r.h),bh=Math.min(b.h,Math.abs(Math.sin(n))*r.w+Math.abs(Math.cos(n))*r.h);next.crop={x:clamp(nx-bw/2,b.x,b.x+b.w-bw),y:clamp(ny-bh/2,b.y,b.y+b.h-bh),w:bw,h:bh};}
 return next;
}
function stopMotion(){motion.cancel('view');animatedView=null;delete canvas.dataset.animating;}
function viewSnapshot(){if(animatedView)return structuredClone(animatedView);return {angle:config.angle,crop:config.crop?{...config.crop}:null,fit,zoom,pan:{...pan}};}
function animateView(from){canvas.dataset.animating='true';const to=viewSnapshot(),startCrop=from.crop||bounds(w,h,{...config,angle:from.angle}),endCrop=to.crop||bounds(w,h,config);animatedView=structuredClone(from);motion.tween('view',[0],[1],([t])=>{if(t>=1){animatedView=null;delete canvas.dataset.animating;queue();return;}const mix=(a,b)=>a+(b-a)*t;animatedView={angle:mix(from.angle,to.angle),fit:mix(from.fit,to.fit),zoom:mix(from.zoom,to.zoom),pan:{x:mix(from.pan.x,to.pan.x),y:mix(from.pan.y,to.pan.y)},crop:(from.crop||to.crop)?Object.fromEntries(['x','y','w','h'].map(k=>[k,mix(startCrop[k],endCrop[k])])):null};queue();},Math.min(320,150+Math.abs(to.angle-from.angle)*.55));}
function changePose(delta){
  if(busy)return;commitEdit();
  exitCompare();
  const from=viewSnapshot();stopMotion();record(poseChange(config,delta));fitView();if(tool==='transform'&&delta.angle!==undefined)animateView(from);
}
async function finishStroke(trace){
  if(!trace.length||busy)return;
  const r=+$('size').value/2, box=strokeRegion(trace,r,w,h,Math.ceil(Math.max(27,r*2+12)));
  if(!box.w||!box.h)return;
  if(box.w*box.h>2_500_000){msg("ui.theStrokeIsTooLongSplitItInto");return;}
  busy=true;update();msg("ui.healingTheArea");queue();
  try{
    await new Promise(requestAnimationFrame);
    const input=pixels.getImageData(box.x,box.y,box.w,box.h).data;
    if(!worker)worker=new Worker(new URL('./heal-worker.js',import.meta.url),{type:'module'});
    const patch=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{worker.terminate();worker=null;reject(Error("ui.processingTookTooLongTryAShorterStroke"));},30000);
      worker.onmessage=({data})=>{clearTimeout(timeout);data.error?reject(Error(data.error)):resolve(data.patch);};
      worker.onerror=e=>{clearTimeout(timeout);worker.terminate();worker=null;reject(Error(e.message||"ui.couldNotStartProcessing"));};
      worker.postMessage({data:input,w:box.w,h:box.h,points:trace.map(p=>({x:p.x-box.x,y:p.y-box.y})),radius:r,hardness:+$('hardness').value/100,opacity:+$('opacity').value/100,feather:+$('feather').value/100,mode:$('method').value},[input.buffer]);
    });
    if(patch&&patch.before.some((v,i)=>v!==patch.after[i])){
      patch.x+=box.x;patch.y+=box.y;put(patch,patch.after);invalidatePreview(true);
      history.add({...patch,type:'paint',bytes:patch.before.byteLength+patch.after.byteLength});
      msg(patch.method==='texture'?'status.texture':'status.healed',{history:history.truncated?{key:"ui.olderStepsExceededTheHistoryLimit"}:''});
    } else msg("ui.noChanges");
  }catch(e){msg(errorKey(e));}
  finally{busy=false;update();queue();}
}
function local(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
function hit(p){
  const t=screen(draft.x,draft.y),b=screen(draft.x+draft.w,draft.y+draft.h);
  const dl=Math.abs(p.x-t.x),dr=Math.abs(p.x-b.x),dt=Math.abs(p.y-t.y),db=Math.abs(p.y-b.y);
  if(p.x<t.x-20||p.x>b.x+20||p.y<t.y-20||p.y>b.y+20)return 'none';
  let key='';
  if(Math.min(dl,dr)<19)key+=dl<dr?'l':'r';
  if(Math.min(dt,db)<19)key+=dt<db?'t':'b';
  return key||'move';
}
function pinch(){
  const [a,b]=points.values();const p={x:(a.x+b.x)/2,y:(a.y+b.y)/2};return {p,d:Math.max(5,Math.hypot(a.x-b.x,a.y-b.y)),a:Math.atan2(b.y-a.y,b.x-a.x)};
}
function start(e){
  if(!source||e.button===2)return;
  e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);const p=local(e);points.set(e.pointerId,p);
  if(points.size===2){
    if(gesture?.kind==='crop')draft=gesture.start;
    const {p,d,a}=pinch();
    if(gesture?.kind==='layer'){const l=config.layers.find(l=>l.id===selected);gesture={kind:'layerpinch',before:gesture.before,start:{...l},p:toImage(p),d,a};}
    else gesture={kind:'pinch',d,anchor:world(p)};hover=null;queue();return;
  }
  if(points.size>1)return;
  if(space||e.button===1||tool==='pan'||compare||busy){gesture={kind:'pan',last:p};return;}
  if(tool==='crop'&&draft){const edge=hit(p);if(edge!=='none')gesture={kind:'crop',edge,p,start:{...draft}};return;}
  if(['text','shapes','light','color','filter','auto'].includes(tool)){
    commitEdit();const q=toImage(p),l=[...config.layers].reverse().find(l=>hitLayer(ctx,l,q));selected=l?.id??null;
    if(l){tool=l.kind==='shape'?'shapes':'text';gesture={kind:'layer',before:copy(config),p:q,start:{...l}};}update();queue();return;
  }
  if(tool==='heal'){
    const q=toImage(p),worldP=world(p),b=output();
    if(q.x<0||q.y<0||q.x>=w||q.y>=h||worldP.x<b.x||worldP.y<b.y||worldP.x>b.x+b.w||worldP.y>b.y+b.h)return;
    gesture={kind:'stroke',visible:[p],trace:[q]};queue();
  }
}
function move(e){
  if(!source)return;
  const p=local(e);hover=e.pointerType==='touch'?null:p;
  if(points.has(e.pointerId))points.set(e.pointerId,p);
  if(gesture?.kind==='layerpinch'&&points.size>=2){const sample=pinch(),q=toImage(sample.p),l=config.layers.find(l=>l.id===selected);Object.assign(l,{...(l.kind==='text'?{scale:clamp((gesture.start.scale??1)*sample.d/gesture.d,.05,20)}:{size:clamp(gesture.start.size*sample.d/gesture.d,2,w*2)}),angle:gesture.start.angle+(sample.a-gesture.a)*180/Math.PI*(config.flipX!==config.flipY?-1:1),x:clamp(gesture.start.x+q.x-gesture.p.x,0,w),y:clamp(gesture.start.y+q.y-gesture.p.y,0,h)});syncProperties();queue();return;}
  if(gesture?.kind==='pinch'&&points.size>=2){const sample=pinch();scaleAt(sample.p,sample.d/gesture.d,gesture.anchor);gesture.d=sample.d;return;}
  if(!gesture||!points.has(e.pointerId)){queue();return;}
  if(gesture.kind==='layer'){const q=toImage(p),l=config.layers.find(l=>l.id===selected);l.x=clamp(gesture.start.x+q.x-gesture.p.x,0,w);l.y=clamp(gesture.start.y+q.y-gesture.p.y,0,h);}
  else if(gesture.kind==='pan'){pan.x+=p.x-gesture.last.x;pan.y+=p.y-gesture.last.y;gesture.last=p;viewport();}
  else if(gesture.kind==='crop'){
    const {edge,p:origin,start}=gesture; draft=adjust(start,bounds(w,h,config),edge,(p.x-origin.x)/(zoom*fit),(p.y-origin.y)/(zoom*fit),ratio());
  }else if(gesture.kind==='stroke'){
    const events=e.getCoalescedEvents?.()||[];
    for(const event of events.length?events:[e]){
      const v=local(event),previous=gesture.visible.at(-1);
      if(Math.hypot(v.x-previous.x,v.y-previous.y)<.4)continue;
      const q=toImage(v);
      // Limit to canvas bounds without admitting a path to an unrelated region.
      q.x=clamp(q.x,-240,w+240);q.y=clamp(q.y,-240,h+240);
      gesture.trace.push(q);gesture.visible.push(v);
    }
  }
  queue();
}
function end(e,cancel){
  if(!points.has(e.pointerId))return;
  if(cancel&&['layer','layerpinch'].includes(gesture?.kind)){config=gesture.before;gesture=null;points.clear();update();queue();return;}
  points.delete(e.pointerId);
  const g=gesture;
  if(g?.kind==='layerpinch'&&points.size===1){const l=config.layers.find(l=>l.id===selected);gesture={kind:'layer',before:g.before,start:{...l},p:toImage([...points.values()][0])};return;}
  if(g?.kind==='pinch'&&points.size===1){gesture={kind:'pan',last:[...points.values()][0]};return;}
  if(points.size)return;
  gesture=null;if(g?.kind==='crop'&&cancel)draft=g.start;
  if(['layer','layerpinch'].includes(g?.kind)){if(cancel)config=g.before;else commitSnapshot(g.before);update();}
  if(g?.kind==='stroke'&&!cancel)finishStroke(g.trace);
  if(e.pointerType==='touch')hover=null;
  queue();
}
canvas.onpointerdown=e=>{stopMotion();start(e);};canvas.onpointermove=move;
canvas.onpointerup=e=>end(e,false);canvas.onpointercancel=e=>end(e,true);
canvas.onlostpointercapture=e=>end(e,true);
canvas.onpointerleave=()=>{hover=null;queue();};
canvas.addEventListener('wheel',e=>{stopMotion();if(!source||gesture)return;e.preventDefault();scaleAt(local(e),Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1),-350,350)/500));},{passive:false});
new ResizeObserver(viewport).observe($('stage'));
window.addEventListener('resize',()=>{stopMotion();viewport();});
window.addEventListener('blur',()=>{space=false;update();});
$('open').onclick=$('drop').onclick=()=>$('file').click();
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';load(f);};
for(const target of [$('welcome'),$('editor')]){
  target.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();};
  target.ondrop=e=>{e.preventDefault();load(e.dataTransfer.files[0]);};
}
$('demo').onclick=async()=>{
  if(loading||busy)return;
  try{const r=await fetch(new URL('../demo.jpg',import.meta.url));if(!r.ok)throw Error("ui.theExampleIsUnavailable");await load(new File([await r.blob()],'demo.jpg',{type:'image/jpeg'}));}
  catch(e){alert(t(errorKey(e)));}
};
$('back').onclick=()=>{
  if(!source||busy)return;
  if((history.done.length||history.truncated)&&!confirm(t("ui.closeThePhotoAndDiscardUnsavedEdits")))return;
  session=null;source.close();source=null;preview?.close?.();preview=null;previewVersion++;current.width=current.height=1;current=pixels=null;history.clear();canvas.width=canvas.height=1;showEdit(false);update();
};
$('tools').onclick=async e=>{const b=e.target.closest('[data-tool]');if(b&&!busy&&!loading&&!finishing){await textController.whenReady();select(b.dataset.tool);if(b.dataset.tool==='text')textController.add().catch(e=>msg(errorKey(e)));}};
$('undo').onclick=()=>{if(busy||loading||!source)return;commitEdit();exitCompare();history.undo(applyHistory);update();viewport();msg("ui.actionUndone");};
$('redo').onclick=()=>{if(busy||loading||!source)return;commitEdit();exitCompare();history.redo(applyHistory);update();viewport();msg("ui.actionRedone");};
function toggleCompare(){
  stopMotion();
  commitEdit();
  if(compare){exitCompare();viewport();tip();}
  else{resumeCamera={zoom,pan:{...pan}};compare=true;fitView();msg("ui.originalPhotoWithoutEdits");}
  update();if(!motion.reduced.matches)canvas.animate([{opacity:.7},{opacity:1}],{duration:120});
}
let compareHeld=false,compareTimer;
$('compare').onpointerdown=e=>{if(!source||busy)return;compareHeld=false;$('compare').setPointerCapture(e.pointerId);compareTimer=setTimeout(()=>{compareHeld=true;if(!compare)toggleCompare();},220);};
$('compare').onpointerup=()=>{clearTimeout(compareTimer);if(compareHeld&&compare)toggleCompare();};
$('compare').onpointercancel=()=>{clearTimeout(compareTimer);if(compareHeld&&compare)toggleCompare();};
$('compare').onclick=()=>{if(!compareHeld)toggleCompare();compareHeld=false;};
$('reset').onclick=()=>{
  if(!source||busy||(!history.done.length&&!history.truncated))return;
  if(!confirm(t("ui.restoreTheOriginalAndClearHistory")))return;
  session=null;exitCompare();config=base();pixels.clearRect(0,0,w,h);pixels.drawImage(source,0,0);history.clear();selected=null;invalidatePreview(true);select(tool);
};
$('ratio').onchange=()=>{draft=centered(bounds(w,h,config),ratio());queue();};
$('crop-reset').onclick=()=>{$('ratio').value='0';draft={...bounds(w,h,config)};queue();};
$('crop-cancel').onclick=()=>finishSession(false);
$('crop-apply').onclick=()=>{
  if(!draft)return;
  const b=bounds(w,h,config), full=['x','y','w','h'].every(k=>Math.abs(draft[k]-b[k])<1e-5);
  record({...config,crop:full?null:{...draft}});draft=null;msg("ui.cropApplied");
};
$('half-turn').onclick=()=>changePose({angle:config.angle+180});
$('three-turn').onclick=()=>changePose({angle:config.angle+270});
$('crop-rotate').onclick=()=>{changePose({angle:config.angle+90});draft={...output()};fitView();};
$('left').onclick=()=>changePose({angle:config.angle-90});
$('right').onclick=()=>changePose({angle:config.angle+90});
$('flip-x').onclick=()=>changePose({flipX:!config.flipX});
$('flip-y').onclick=()=>changePose({flipY:!config.flipY});
function straightAngle(angle){let v=((angle%90)+90)%90;if(v>45)v-=90;return v;}
function syncAngle(){const angle=config?.angle??0;let v=straightAngle(angle);$('angle').value=String(v);$('angle-value').value=Number(v.toFixed(1))+'°';}
$('angle').oninput=()=>{stopMotion();if(!angleStart){commitEdit();angleStart=copy(config);beginEdit();}const part=+$('angle').value,quarter=angleStart.angle-straightAngle(angleStart.angle);const next=poseChange(angleStart,{angle:quarter+part});config={...config,angle:next.angle,crop:next.crop};$('angle-value').value=number(part)+'°';viewport();queue();};
$('angle').onchange=()=>{commitEdit();angleStart=null;syncAngle();};
for(const id of ['left','right','flip-x','flip-y','undo','redo','reset','file','demo'])$(id).addEventListener('click',syncAngle);
for(const id of ['size','hardness','opacity','feather','quality']){
  const set=()=>{$(id+'-value').value=$(id).value+(id==='size'?' px':'%');if(id!=='quality'&&(hover||gesture?.kind==='stroke'))queue();};
  $(id).oninput=set;set();
}
$('fit').onclick=()=>{const from=viewSnapshot();stopMotion();fitView();animateView(from);};
for(const [id,f] of [['zoom-in',1.25],['zoom-out',.8]])$(id).onclick=()=>{const from=viewSnapshot();stopMotion();scaleAt({x:canvas.clientWidth/2,y:canvas.clientHeight/2},f);animateView(from);};
try{document.documentElement.dataset.theme=localStorage.getItem('luma-theme')??'light';}catch{}
$('theme').onclick=()=>{const el=document.documentElement;el.dataset.theme=el.dataset.theme==='light'?'dark':'light';try{localStorage.setItem('luma-theme',el.dataset.theme);}catch{}};
window.addEventListener('keydown',e=>{
  if(!source||(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))||document.querySelector('dialog[open]'))return;
  if(e.code==='Space'&&e.target===canvas){e.preventDefault();space=true;update();}
  if(busy)return;
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
    e.preventDefault();const btn=(e.shiftKey||e.key.toLowerCase()==='y')?$('redo'):$('undo');if(!btn.disabled)btn.click();
  }
  if(draft&&e.target===canvas){
    if(e.key==='Escape'){$('crop-cancel').click();e.preventDefault();}
    if(e.key==='Enter'){$('crop-apply').click();e.preventDefault();}
    const dir={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]}[e.key];
    if(dir){e.preventDefault();const n=e.shiftKey?10:1;draft=adjust(draft,bounds(w,h,config),e.altKey?'rb':'move',dir[0]*n,dir[1]*n,ratio());queue();}
  }
});
window.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;update();}});
function sizeText(){
  try{const [ow,oh]=dimensions(output(),$('export-width').value);delete $('out-size').dataset.message;$('out-size').textContent=ow+' × '+oh+' px';$('download').disabled=false;}
  catch(e){setMessage($('out-size'),errorKey(e));$('download').disabled=true;}
  $('quality-row').hidden=$('format').value==='image/png';
}
$('close-export').onclick=()=>$('export-dialog').close();
$('export').onclick=()=>{commitEdit();if(draft){msg("ui.applyOrCancelTheCropBeforeExporting");return;}$('export-width').value=Math.round(output().w);delete $('export-status').dataset.message;$('export-status').textContent='';sizeText();$('export-dialog').showModal();};
$('export-width').oninput=$('format').onchange=sizeText;
let exporting=false;
$('download').onclick=async()=>{
  if(exporting)return;exporting=true;$('download').disabled=true;setMessage($('export-status'),"ui.saving");
  const type=$('format').value, ext=type==='image/jpeg'?'jpg':type.split('/')[1],
    filename=name.replace(/\.[^.]*$/,'').slice(0,130)+'-luma.'+ext;
  let target;
  try{
    if(!isNative()&&typeof showSaveFilePicker==='function'){
      try {target=await showSaveFilePicker({suggestedName:filename,types:[{description:ext.toUpperCase(),accept:{[type]:['.'+ext]}}]});}
      catch(e){if(e.name!=='SecurityError')throw e;}
    }
    if(target?.name===name)throw Error("ui.chooseADifferentNameToKeepTheOriginal");
    await textController.whenReady();
    const crop=output(), [ow,oh]=dimensions(crop,$('export-width').value), q=+$('quality').value/100;
    busy=true;update();const blob=await exportPixels({image:current,w,h,config,crop,ow,oh,type,quality:q});
    if(target){const out=await target.createWritable();await out.write(blob);await out.close();}
    else if(isNative())await saveNative(blob,filename);
    else {const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),40000);}
    $('export-dialog').close();msg('status.export',{w:ow,h:oh});
  }catch(e){setMessage($('export-status'),e.name==='AbortError'?'error.cancelled':errorKey(e));}
  finally{exporting=false;busy=false;update();$('download').disabled=false;}
};
if('serviceWorker' in navigator&&!isNative()&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});

function schedulePreview(){queueMicrotask(()=>{if(previewDirty&&!previewRunning&&source)refreshPreview();});}
function invalidatePreview(pixelChange=false){if(pixelChange)previewEpoch++;previewDirty=true;previewVersion++;schedulePreview();if(pixelChange||!preview)queue();}
async function refreshPreview(){
 previewDirty=false;previewRunning=true;const version=previewVersion,epoch=previewEpoch,adjustments={...config.adjustments},edge=interactivePreview?interactiveEdge:1200,key=epoch+':'+edge;
 try{
  const useWorker=typeof OffscreenCanvas==='function'&&'transferToImageBitmap' in OffscreenCanvas.prototype;let bitmap;
  if(previewSourceEpoch!==epoch||(useWorker&&!previewWorker)){const scale=Math.min(1,1200/Math.max(w,h)),bw=Math.max(1,Math.round(w*scale)),bh=Math.max(1,Math.round(h*scale));bitmap=await createImageBitmap(current,{resizeWidth:bw,resizeHeight:bh,resizeQuality:'high'});}
  let result;const renderStarted=performance.now(),cached=!bitmap;
  if(useWorker){
   if(!previewWorker){previewWorker=new Worker(new URL('./preview-worker.js',import.meta.url),{type:'module'});if(!bitmap){previewKey='';throw Error('Preview source unavailable');}}
   result=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{previewWorker.terminate();previewWorker=null;previewKey='';previewSourceEpoch=-1;reject(Error('ui.previewProcessingTimedOut'));},15000);previewWorker.onmessage=({data})=>{clearTimeout(timer);if(data.backend)canvas.dataset.previewBackend=data.backend;data.error?reject(Error(data.error)):resolve(data.image);};previewWorker.onerror=e=>{clearTimeout(timer);previewWorker.terminate();previewWorker=null;previewKey='';previewSourceEpoch=-1;reject(Error(e.message));};previewWorker.postMessage({id:version,image:bitmap,edge,adjustments},bitmap?[bitmap]:[]);});
  }else{
   if(bitmap){previewBase?.close();previewBase=bitmap;}const scale=Math.min(1,edge/Math.max(previewBase.width,previewBase.height));const c=await correctedCanvasCooperative(previewBase,Math.max(1,Math.round(previewBase.width*scale)),Math.max(1,Math.round(previewBase.height*scale)),adjustments,(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;});result=await createImageBitmap(c);c.width=c.height=1;
  }
  if(interactivePreview&&cached&&performance.now()-renderStarted>18&&++slowPreviewFrames>=2&&interactiveEdge>256){interactiveEdge=256;previewDirty=true;}
  previewKey=key;previewSourceEpoch=epoch;if(epoch===previewEpoch&&source){preview?.close?.();preview=result;}else result.close();
 }catch(e){if(epoch===previewEpoch)msg(errorKey(e));}finally{previewRunning=false;if(previewDirty&&source)refreshPreview();queue();}
}
window.addEventListener('luma-slider-frame',()=>{if(paint){cancelAnimationFrame(paint);render();}});
document.addEventListener('focusin',e=>{if(keyboard?.editable(e.target)||e.target.matches?.('input[type=range]'))stopMotion();},true);
window.addEventListener('luma-slider-state',e=>{sliderHeld=e.detail.active;update();if(Object.values(groups).flat().some(([id])=>id===e.detail.id)){interactivePreview=e.detail.active;if(interactivePreview){interactiveEdge=384;slowPreviewFrames=0;}previewDirty=true;schedulePreview();}});

function commitSnapshot(before){if(JSON.stringify(before)===JSON.stringify(config))return;const after=copy(config);history.add({type:'state',before,after,bytes:JSON.stringify([before,after]).length*2});update();queue();}
function beginEdit(){if(!editBefore)editBefore=copy(config);if(compare){exitCompare();update();viewport();}}
function cancelEdit(){if(!editBefore)return;config=copy(editBefore);editBefore=null;syncProperties();update();queue();}
function commitEdit(){if(!editBefore)return;const before=editBefore;editBefore=null;commitSnapshot(before);}
const toolNames={auto:"ui.auto",filter:"ui.filters",light:"ui.light",color:"ui.colour",crop:"ui.crop",heal:"ui.retouch",text:"ui.text",shapes:"ui.shapes",transform:"ui.rotate",pan:"ui.hand"};
const toolKinds=Object.keys(toolNames);
const presetLabels=["ui.original3", "ui.soft", "ui.warm", "ui.film", "ui.mono", "ui.cool"];
const shapeSliders=[['size',"ui.sizePx",2,2000,1],['angle',"ui.rotation",-180,180,1],['opacity',"ui.opacity",0,1,.01]];
function slider(prefix,[id,key,min,max,step]){return `<div class="adjustment"><label for="${prefix}-${id}"><span data-i18n="${key}">${t(key)}</span><output id="${prefix}-${id}-value"></output></label><input data-label-key="${key}" aria-label="${t(key)}" id="${prefix}-${id}" type="range" min="${min}" max="${max}" step="${step}" value="${Math.max(min,0)}"><button type="button" class="param-reset" data-param="${id}" data-reset-label="${key}" aria-label="${t('reset.parameter',{label:t(key)})}" title="${t('common.reset')}">↺</button></div>`;}
function syncProperties(){
 syncColorControl($('brush-color'),brushColor,brushAlpha);
 if(!config)return;
 for(const list of Object.values(groups))for(const [id] of list){if(document.activeElement!==$(id))$(id).value=config.adjustments[id];$(id+'-value').value=number(config.adjustments[id]);}
 textView?.sync();const l=config.layers.find(l=>l.id===selected&&l.kind==='shape');$('shape-properties').hidden=!l;if(!l)return;
 for(const [id] of shapeSliders){const el=$('shape-'+id);if(id==='size')el.max=Math.max(w*2,l.size,2000);if(document.activeElement!==el)el.value=l[id];$('shape-'+id+'-value').value=number(l[id]);}
 syncColorControl($('shape-color'),l.color,l.colorAlpha??1);$('shape-fill').checked=l.fill;
}
function localizeUI(){
 translateDOM();$('language').value=getLanguage();
 for(const [id,key] of Object.entries(toolNames))document.querySelector(`[data-tool="${id}"] span`).textContent=t(key);
 for(const el of document.querySelectorAll('[data-label-key]'))el.setAttribute('aria-label',t(el.dataset.labelKey));
 for(const el of document.querySelectorAll('[data-reset-label]')){el.setAttribute('aria-label',t('reset.parameter',{label:t(el.dataset.resetLabel)}));el.title=t('common.reset');}
 for(const [index,button] of [...$('presets').children].entries())button.textContent=t(presetLabels[index]);
 for(const button of $('ratios').children){const option=[...$('ratio').options].find(o=>o.value===button.dataset.ratio);button.lastChild.textContent=option.textContent;}
 textView?.translate();update();
}
function setupUI(){
  for(const [id,key] of Object.entries({back:'back',undo:'undo',redo:'redo',compare:'compare',export:'save',more:'more'}))$(id).innerHTML=icon(key);
  $('tools').innerHTML=toolKinds.map(key=>`<button data-tool="${key}" aria-pressed="false">${icon(key)}<span>${t(toolNames[key])}</span></button>`).join('');
  for(const [group,list] of Object.entries(groups)){
    $(group+'-controls').innerHTML=list.map(item=>slider('adjust',item).replaceAll('adjust-','')).join('');
    for(const [id] of list){$(id).oninput=()=>{beginEdit();config.adjustments[id]=+$(id).value;invalidatePreview();syncProperties();};$(id).onchange=commitEdit;$(id).closest('.adjustment').querySelector('button').onclick=()=>{commitEdit();record({...config,adjustments:{...config.adjustments,[id]:0}});};}
  }
  for(const b of document.querySelectorAll('[data-reset-group]'))b.onclick=()=>{commitEdit();const a={...config.adjustments};for(const [id] of groups[b.dataset.resetGroup])a[id]=0;record({...config,adjustments:a});};
  $('presets').innerHTML=Object.keys(presets).map((id,i)=>`<button data-preset="${id}">${t(presetLabels[i])}</button>`).join('');
  $('presets').onclick=e=>{const b=e.target.closest('[data-preset]');if(b){commitEdit();record({...config,adjustments:{...defaults(),...presets[b.dataset.preset]}});}};
  $('auto-apply').onclick=()=>{commitEdit();const c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(current,0,0,96,96);const adjustments=autoAdjustments(x.getImageData(0,0,96,96).data);c.width=c.height=1;record({...config,adjustments});msg("ui.lightAndColourAdjustedToThePhotoS");};
  $('ratios').innerHTML=[...$('ratio').options].map(o=>`<button data-ratio="${o.value}"><span class="ratio-icon" style="${o.value.includes(':')?'aspect-ratio:'+o.value.replace(':','/')+';height:auto':''}"></span>${o.textContent}</button>`).join('');
  $('ratios').onclick=e=>{const b=e.target.closest('[data-ratio]');if(b){$('ratio').value=b.dataset.ratio;$('ratio').onchange();for(const x of $('ratios').children)x.setAttribute('aria-pressed',String(x===b));}};
  $('more').onclick=()=>{$('more-menu').hidden=!$('more-menu').hidden;$('more').setAttribute('aria-expanded',String(!$('more-menu').hidden));};
  document.addEventListener('click',e=>{if(!e.target.closest('.top')){$('more-menu').hidden=true;$('more').setAttribute('aria-expanded','false');}});
  const imageCenter=()=>{const box=output();return pose({x:box.x+box.w/2,y:box.y+box.h/2},w,h,config,true);};
  textController=new TextEditorController({getState:()=>config,getSelected:()=>selected,select:id=>{selected=id;},dimensions:()=>({w,h}),center:imageCenter,enabled:()=>!!source&&!busy&&!loading,begin:beginEdit,commit:commitEdit,cancel:cancelEdit,record,redraw:()=>{syncProperties();queue();},focus:()=>textView.focus()});
  textView=new TextEditorView(textController,slider,e=>msg(errorKey(e)));
  const addShape=shape=>{commitEdit();selected=shape.id;record({...config,layers:[...config.layers,shape]});};
  for(const b of document.querySelectorAll('[data-shape]'))b.onclick=()=>addShape({id:crypto.randomUUID(),kind:'shape',shape:b.dataset.shape,...imageCenter(),colorAlpha:1,size:w*.25,angle:0,opacity:1,color:'#fa7b85',fill:false});
  const changeShape=(key,value,live=false)=>{const l=config.layers.find(l=>l.id===selected&&l.kind==='shape');if(!l)return;if(!live)commitEdit();beginEdit();l[key]=value;queue();syncProperties();if(!live)commitEdit();};
  $('shape-sliders').innerHTML=shapeSliders.map(item=>slider('shape',item)).join('');
  for(const [id] of shapeSliders){const el=$('shape-'+id);el.oninput=()=>changeShape(id,+el.value,true);el.onchange=commitEdit;el.closest('.adjustment').querySelector('button').onclick=()=>changeShape(id,id==='size'?w*.25:id==='opacity'?1:0);}
  for(const id of ['fill']){const el=$('shape-'+id);el.oninput=()=>changeShape(id,id==='fill'?el.checked:el.value,true);el.onchange=commitEdit;}
  bindColorControl($('shape-color'),{label:'ui.colour',get:()=>{const l=config?.layers.find(l=>l.id===selected&&l.kind==='shape');return {hex:l?.color||'#fa7b85',a:l?.colorAlpha??1};},begin:()=>{commitEdit();beginEdit();},change:value=>{changeShape('color',value.hex,true);changeShape('colorAlpha',value.a,true);},commit:commitEdit,cancel:cancelEdit});
  let previousBrush;
  bindColorControl($('brush-color'),{label:'colors.brushOverlay',get:()=>({hex:brushColor,a:brushAlpha}),begin:()=>{previousBrush={hex:brushColor,a:brushAlpha};},change:value=>{brushColor=value.hex;brushAlpha=value.a;syncProperties();queue();},commit:value=>{try{localStorage.setItem('luma-brush-overlay',value.hex+Math.round(value.a*255).toString(16).padStart(2,'0'));}catch{}},cancel:()=>{brushColor=previousBrush.hex;brushAlpha=previousBrush.a;syncProperties();queue();}});
  $('delete-shape').onclick=()=>{commitEdit();const id=selected;selected=null;record({...config,layers:config.layers.filter(l=>l.id!==id)});};
  $('settings').onclick=()=>{$('more-menu').hidden=true;$('more').setAttribute('aria-expanded','false');$('settings-dialog').showModal();};$('close-settings').onclick=async()=>{await sliderControls.flush();$('settings-dialog').close();};$('settings-dialog').addEventListener('cancel',e=>{e.preventDefault();$('close-settings').click();});$('language').onchange=()=>{commitEdit();setLanguage($('language').value);};
  $('share').onclick=async()=>{if(!source||busy)return;commitEdit();if(draft){msg("ui.applyOrCancelTheCropFirst");return;}try{await textController.whenReady();busy=true;update();const crop=output(),[ow,oh]=dimensions(crop,crop.w),blob=await exportPixels({image:current,w,h,config,crop,ow,oh,type:'image/png',quality:1});await shareImage(blob,'luma.png');msg("ui.thePhotoIsReadyToShare");}catch(e){msg(errorKey(e));}finally{busy=false;update();}};
}
window.addEventListener('pagehide',()=>{worker?.terminate();previewWorker?.terminate();checker.cache?.image.close?.();previewBase?.close();preview?.close?.();});

actionBar=new EditingActionBar({apply:()=>finishSession(true),cancel:()=>finishSession(false),reset:resetSession});
keyboard=new EditorKeyboard({commit:commitEdit});globalThis.lumaKeyboard=keyboard;panel=new ResizablePanel(keyboard);translateDOM();setupUI();localizeUI();window.addEventListener('languagechange',localizeUI);document.body.inert=false;
