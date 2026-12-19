// Native semantics and keyboard; one local pointer surface, frame-coalesced input.
export async function initializeSliders(){
 const root=document.documentElement,key='luma-slider-thumb-size',paddingKey='luma-slider-hit-padding';let size=22,padding=4,drag=null,frame=0;
 const queued=new Map(),validPadding=n=>[0,4,8,12].includes(n);
 try{const n=Number(localStorage.getItem(key));if(n>=18&&n<=34)size=Math.round(n);const p=localStorage.getItem(paddingKey);if(p!==null&&validPadding(+p))padding=+p;}catch{}
 const native=globalThis.Capacitor?.isNativePlatform?.()===true;let pending=Promise.resolve(),lastSize,lastPadding;
 if(native)try{const saved=await Capacitor.nativePromise('AppearanceSettings','getThumbSize',{});if(Number.isInteger(saved.size)&&saved.size>=18&&saved.size<=34){size=saved.size;lastSize=size;}if(validPadding(saved.hitPadding)){padding=saved.hitPadding;lastPadding=padding;}}catch{}
 const save=(method,data)=>{pending=pending.catch(()=>{}).then(()=>Capacitor.nativePromise('AppearanceSettings',method,data)).catch(()=>{lastSize=lastPadding=undefined;});};
 const setting=document.getElementById('slider-thumb-size'),output=document.getElementById('slider-thumb-value'),sensitivity=document.getElementById('slider-sensitivity');
 const apply=value=>{size=Math.max(18,Math.min(34,Math.round(value)));root.style.setProperty('--slider-thumb-size',size+'px');setting.value=String(size);output.value=size+' px';try{localStorage.setItem(key,String(size));}catch{}if(native&&size!==lastSize){lastSize=size;save('setThumbSize',{size});}};
 const applyPadding=value=>{padding=validPadding(+value)?+value:4;root.style.setProperty('--slider-hit-padding',padding+'px');sensitivity.value=String(padding);document.getElementById('slider-sensitivity-value').value='+'+padding+' px';try{localStorage.setItem(paddingKey,String(padding));}catch{}if(native&&padding!==lastPadding){lastPadding=padding;save('setSensitivity',{padding});}};
 apply(size);applyPadding(padding);setting.addEventListener('input',()=>apply(+setting.value));sensitivity.onchange=()=>applyPadding(sensitivity.value);document.getElementById('slider-thumb-reset').onclick=()=>apply(22);
 const range=target=>target instanceof HTMLInputElement&&target.type==='range';
 const progress=el=>{const min=el.min===''?0:+el.min,max=el.max===''?100:+el.max,p=Math.max(0,Math.min(1,(+el.value-min)/(max-min||1)));if(el.dataset.fraction===String(p))return;el.dataset.fraction=String(p);const target=el.parentElement?.classList.contains('slider-shell')?el.parentElement:el;target.style.setProperty('--slider-fraction',p);target.style.setProperty('--slider-progress',p*100+'%');};
 const decorate=el=>{if(el.closest('.slider-shell'))return;const shell=document.createElement('span'),surface=document.createElement('span');shell.className='slider-shell';surface.className='slider-pointer';surface.setAttribute('aria-hidden','true');el.before(shell);shell.append(el,surface);const descriptor=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');Object.defineProperty(el,'value',{configurable:true,get(){return descriptor.get.call(this);},set(v){descriptor.set.call(this,v);progress(this);}});progress(el);};
 const scan=node=>{if(!(node instanceof Element))return;if(range(node))decorate(node);else for(const el of node.querySelectorAll('input[type=range]'))decorate(el);};
 scan(document.body);new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'&&range(record.target))progress(record.target);for(const node of record.addedNodes)scan(node);}}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['min','max']});
 const control=target=>range(target)?target:target instanceof Element&&target.classList.contains('slider-pointer')?target.parentElement.querySelector('input'):null;
 document.addEventListener('input',e=>{if(range(e.target))progress(e.target);},true);
 function flush(){
  if(frame){cancelAnimationFrame(frame);frame=0;}const values=[...queued];queued.clear();let changed=false;
  for(const [el,entry] of values){if(el.disabled||!el.isConnected)continue;const before=el.value;el.value=String(entry.value);if(el.value!==before){entry.drag.changed=true;changed=true;el.dispatchEvent(new Event('input',{bubbles:true}));}}
  if(changed)window.dispatchEvent(new Event('luma-slider-frame'));
 }

 function finish(){if(!drag)return;const d=drag;drag=null;flush();d.el.parentElement.classList.remove('slider-dragging');if(d.surface.hasPointerCapture(d.id))d.surface.releasePointerCapture(d.id);if(d.changed)d.el.dispatchEvent(new Event('change',{bubbles:true}));window.dispatchEvent(new CustomEvent('luma-slider-state',{detail:{active:false,id:d.el.id}}));}
 document.addEventListener('pointerdown',e=>{const el=control(e.target);if(!el)return;e.preventDefault();if(drag||el.disabled||!e.isPrimary||e.button!==0)return;
  const diameter=parseFloat(getComputedStyle(el).getPropertyValue('--slider-thumb-size'))||size,r=el.getBoundingClientRect(),min=el.min===''?0:+el.min,max=el.max===''?100:+el.max,rtl=getComputedStyle(el).direction==='rtl',fraction=(+el.value-min)/(max-min||1),cx=r.left+diameter/2+(rtl?1-fraction:fraction)*(r.width-diameter),cy=r.top+r.height/2;
  if(Math.hypot(e.clientX-cx,e.clientY-cy)>diameter/2+padding||max<=min||r.width<=diameter)return;
  el.focus({preventScroll:true});const surface=el.parentElement.querySelector('.slider-pointer');surface.setPointerCapture(e.pointerId);el.parentElement.classList.add('slider-dragging');drag={el,surface,id:e.pointerId,x:e.clientX,y:e.clientY,value:+el.value,min,max,travel:r.width-diameter,rtl,changed:false,horizontal:false};window.dispatchEvent(new CustomEvent('luma-slider-state',{detail:{active:true,id:el.id}}));
 },{capture:true,passive:false});
 document.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const d=drag;if(d.el.disabled||!d.el.isConnected){finish();return;}const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.horizontal){if(Math.max(Math.abs(dx),Math.abs(dy))<2)return;if(Math.abs(dy)>Math.abs(dx)){finish();return;}d.horizontal=true;}e.preventDefault();queued.set(d.el,{value:Math.max(d.min,Math.min(d.max,d.value+dx/d.travel*(d.max-d.min)*(d.rtl?-1:1))),drag:d});if(!frame)frame=requestAnimationFrame(flush);
 },{capture:true,passive:false});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(event,e=>{if(drag?.id===e.pointerId)finish();},true);window.addEventListener('blur',finish);document.addEventListener('click',e=>{if(control(e.target))e.preventDefault();},true);
 return {flush:()=>pending};
}
