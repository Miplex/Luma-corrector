export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const rad = degrees => degrees * Math.PI / 180;
export function pose(point, width, height, s, inverse=false) {
  const c=Math.cos(rad(s.angle)), d=Math.sin(rad(s.angle));
  const fx=s.flipX?-1:1, fy=s.flipY?-1:1;
  let {x,y}=point;
  if(inverse) return {x:(c*x+d*y)*fx+width/2,y:(-d*x+c*y)*fy+height/2};
  x=(x-width/2)*fx; y=(y-height/2)*fy;
  return {x:c*x-d*y,y:d*x+c*y};
}
export function bounds(w,h,s) {
  const p=[pose({x:0,y:0},w,h,s),pose({x:w,y:0},w,h,s)];
  const q=pose({x:w,y:0},w,h,s), t=pose({x:0,y:h},w,h,s);
  const x=Math.max(Math.abs(p[0].x),Math.abs(p[1].x),Math.abs(q.x),Math.abs(t.x));
  const y=Math.max(Math.abs(p[0].y),Math.abs(p[1].y),Math.abs(q.y),Math.abs(t.y));
  const bw=Math.max(1,Math.ceil(2*x-1e-6)),bh=Math.max(1,Math.ceil(2*y-1e-6));
  return {x:-bw/2,y:-bh/2,w:bw,h:bh};
}
export function centered(box,a) {
  if(!a) return {...box};
  const w=Math.min(box.w,box.h*a),h=w/a;
  return {x:box.x+(box.w-w)/2,y:box.y+(box.h-h)/2,w,h};
}
export function adjust(r,b,key,dx,dy,a=0) {
  if(key==='move') return {...r,x:clamp(r.x+dx,b.x,b.x+b.w-r.w),y:clamp(r.y+dy,b.y,b.y+b.h-r.h)};
  const l=key.includes('l'), t=key.includes('t'), x=l||key.includes('r'), y=t||key.includes('b');
  const minW=Math.min(8,b.w),minH=Math.min(8,b.h);
  const ax=l?r.x+r.w:r.x, ay=t?r.y+r.h:r.y;
  let maxW=l?ax-b.x:b.x+b.w-ax, maxH=t?ay-b.y:b.y+b.h-ay;
  if(!x) maxW=2*Math.min(r.x+r.w/2-b.x,b.x+b.w-r.x-r.w/2);
  if(!y) maxH=2*Math.min(r.y+r.h/2-b.y,b.y+b.h-r.y-r.h/2);
  let w=x?r.w+(l?-dx:dx):r.w,h=y?r.h+(t?-dy:dy):r.h;
  if(a){
    const target=(!x||(y&&Math.abs(dy*a)>Math.abs(dx)))?h*a:w;
    const cap=Math.min(maxW,maxH*a);
    w=clamp(target,Math.min(cap,Math.max(minW,minH*a)),cap);h=w/a;
  } else {w=clamp(w,Math.min(maxW,minW),maxW);h=clamp(h,Math.min(maxH,minH),maxH);}
  return {x:x?(l?ax-w:ax):r.x+(r.w-w)/2,y:y?(t?ay-h:ay):r.y+(r.h-h)/2,w,h};
}
export function dimensions(r,width){
  const w=clamp(Math.round(width)||Math.round(r.w),1,16384);
  const h=Math.max(1,Math.round(r.h/r.w*w)); 
  if(h>16384 || w*h>48_000_000) throw Error("ui.exportIsLimitedTo48MpAnd16");
  return [w,h];
}
