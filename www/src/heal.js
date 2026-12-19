import {clamp} from './geometry.js';

export function strokeRegion(points,r,w,h,extra=0){
  let x=w,y=h,right=0,bottom=0;
  for(const p of points){x=Math.min(x,p.x);y=Math.min(y,p.y);right=Math.max(right,p.x);bottom=Math.max(bottom,p.y);}
  x=Math.max(0,Math.floor(x-r-extra)); y=Math.max(0,Math.floor(y-r-extra));
  right=Math.min(w,Math.ceil(right+r+extra+1)); bottom=Math.min(h,Math.ceil(bottom+r+extra+1));
  return {x,y,w:Math.max(0,right-x),h:Math.max(0,bottom-y)};
}
export function rasterMask(points,r,w,h){
  const mask=new Float32Array(w*h).fill(-1), r2=r*r;
  const stamp=(x,y)=>{
    for(let j=Math.max(0,Math.floor(y-r));j<Math.min(h,Math.ceil(y+r));j++)
      for(let i=Math.max(0,Math.floor(x-r));i<Math.min(w,Math.ceil(x+r));i++){
        const q=(i+.5-x)**2+(j+.5-y)**2;
        if(q<r2){const n=j*w+i;mask[n]=Math.max(mask[n],1-Math.sqrt(q)/r);}
      }
  };
  if(points.length)stamp(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++){
    const a=points[i-1], b=points[i], n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(0.75,r*.30)));
    for(let s=1;s<=n;s++)stamp(a.x+(b.x-a.x)*s/n,a.y+(b.y-a.y)*s/n);
  }
  return mask;
}
const dirs=[[1,0],[0,1],[1,1],[1,-1],[2,1],[1,2],[2,-1],[1,-2],[1,8],[1,-8],[8,1],[8,-1],[1,16],[1,-16],[16,1],[16,-1]];
export function heal({data,w,h,points,radius,hardness=0.6,feather=0.3,opacity=1,mode='auto'}){
  const mask=rasterMask(points,radius,w,h);
  const holes=[];let xmin=w,xmax=-1,ymin=h,ymax=-1;
  for(let i=0;i<mask.length;i++) if(mask[i]>=0){
    const x=i%w,y=(i/w)|0; holes.push(i);xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);
  }
  if(!holes.length)return null;
  if(holes.length>400000||holes.length===w*h)throw Error("ui.theStrokeIsTooLargeForSpotHealing");
  const guide=new Float32Array(data), limit=Math.min(192,Math.ceil(radius*3+14));
  let rough=0, samples=0; 
  // Estimate texture from known neighbours only. Edges in the masked original
  // are deliberately never used, otherwise the defect could leak back in.
  for(let y=ymin;y<=ymax;y+=2)for(let x=xmin;x<=xmax;x+=2){
    const i=y*w+x; if(mask[i]>=0||x+1>=w||mask[i+1]>=0||data[i*4+3]<220||data[i*4+7]<220)continue;
    rough+=Math.min(34,Math.abs(data[4*i]-data[4*i+4])+Math.abs(data[4*i+1]-data[4*i+5])+Math.abs(data[4*i+2]-data[4*i+6]));samples++;
  }
  const textured=mode==='texture'||(mode==='auto'&&samples>8&&rough/samples>12);
  // Edge-directed interpolation: reward opposite clean boundary samples
  // that agree in colour; retain smooth gradients by distance interpolation.
  for(const i of holes){
    const x=i%w,y=(i/w)|0, sum=[0,0,0,0]; let total=0, single=null;
    for(const [dx,dy] of dirs){
      const unit=Math.max(Math.abs(dx),Math.abs(dy)), ux=dx/unit,uy=dy/unit;
      let a=-1,b=-1,da=1,db=1;
      for(;da<=limit;da++){const xx=x-Math.round(ux*da),yy=y-Math.round(uy*da);if(xx<0||xx>=w||yy<0||yy>=h)break;const j=yy*w+xx;if(mask[j]<0){a=j*4;break;}}
      for(;db<=limit;db++){const xx=x+Math.round(ux*db),yy=y+Math.round(uy*db);if(xx<0||xx>=w||yy<0||yy>=h)break;const j=yy*w+xx;if(mask[j]<0){b=j*4;break;}}
      if(a<0||b<0){
        if(a>=0&&(!single||da<single[1]))single=[a,da];
        if(b>=0&&(!single||db<single[1]))single=[b,db];continue;
      }
      const delta=Math.abs(data[a]-data[b])+Math.abs(data[a+1]-data[b+1])+Math.abs(data[a+2]-data[b+2])+Math.abs(data[a+3]-data[b+3]);
      let agreement=1;
      // A mortar joint or strand must continue across the hole, not be
      // replaced with the more common background. Compare both end profiles
      // perpendicular to the interpolation ray to favour real continuations.
      const adx=x-Math.round(ux*da),ady=y-Math.round(uy*da),bdx=x+Math.round(ux*db),bdy=y+Math.round(uy*db);
      const px=Math.round(-dy/Math.hypot(dx,dy)),py=Math.round(dx/Math.hypot(dx,dy));
      let energy=0,mismatch=0,hits=0;
      for(const k of [-3,-2,-1,1,2,3]){
        const xx=adx+px*k,yy=ady+py*k,vx=bdx+px*k,vy=bdy+py*k;
        if(xx<0||xx>=w||yy<0||yy>=h||vx<0||vx>=w||vy<0||vy>=h)continue;
        const u=yy*w+xx,v=vy*w+vx;if(mask[u]>=0||mask[v]>=0)continue;
        const al=(data[4*u]-data[a]+data[4*u+1]-data[a+1]+data[4*u+2]-data[a+2])/3;
        const bl=(data[4*v]-data[b]+data[4*v+1]-data[b+1]+data[4*v+2]-data[b+2])/3;
        energy+=Math.min(Math.abs(al),Math.abs(bl));mismatch+=Math.abs(al-bl);hits++;
      }
      if(hits>=3)agreement+=Math.min(25,((energy/hits)/11)**2)/(1+(mismatch/hits/13)**2);
      const weight=agreement*(unit>2?.30:1)/((1+(delta/28)**2)*(4+(da+db)*Math.hypot(ux,uy)));
      const frac=da/(da+db);
      total+=weight;for(let c=0;c<4;c++)sum[c]+=weight*(data[a+c]*(1-frac)+data[b+c]*frac);
    }
    if(total)for(let c=0;c<4;c++)guide[4*i+c]=sum[c]/total;
    else if(single)for(let c=0;c<4;c++)guide[4*i+c]=data[single[0]+c];
    else throw Error("ui.notEnoughNeighbouringPixelsUseASmallerStroke");
  }
  const tx=new Float32Array(holes.length*3), weight=new Float32Array(holes.length);
  if(textured){
    const index=new Int32Array(w*h).fill(-1);
    holes.forEach((p,i)=>{index[p]=i;});
    const k=4, all=(cx,cy)=>cx>=k&&cy>=k&&cx<w-k&&cy<h-k;
    const lum=(buf,j)=>(buf[j*4]*.299+buf[j*4+1]*.587+buf[j*4+2]*.114);
    for(let y=ymin;y<=ymax+2;y+=4)for(let x=xmin;x<=xmax+2;x+=4){
      if(!all(x,y))continue;
      let touched=false;for(let dy=-k;dy<=k&&!touched;dy++)for(let dx=-k;dx<=k;dx++)if(index[(y+dy)*w+x+dx]>=0){touched=true;break;}
      if(!touched)continue;
      let best=Infinity,sx=-1,sy=-1;
      // Candidate patches are intact. Compare detail and gradients in the
      // known context, plus colour in the interpolated hole.
      const R=Math.ceil(Math.min(112,Math.max(20,radius*2+12))/3)*3;
      const check=(xx,yy)=>{
        if(!all(xx,yy))return;
        let err=0,n=0;
        for(let dy=-k;dy<=k;dy++)for(let dx=-k;dx<=k;dx++)if(mask[(yy+dy)*w+xx+dx]>=0)return;
        for(let dy=-k;dy<=k;dy+=2)for(let dx=-k;dx<=k;dx+=2){
          const a=(y+dy)*w+x+dx,b=(yy+dy)*w+xx+dx, known=mask[a]<0;
          const al=Math.abs(guide[a*4+3]-data[b*4+3]);
          const delta=lum(guide,a)-lum(data,b);
          let diff=delta*delta+al*al*2;
          if(known&&dx<k&&mask[a+1]<0){const g=lum(data,a+1)-lum(data,a)-lum(data,b+1)+lum(data,b);diff+=g*g*2;}
          const c1=guide[a*4]-guide[a*4+2]-(data[b*4]-data[b*4+2]);
          err+=(diff+c1*c1*.15)*(known?1:.09);n++;
        }
        err=err/n+Math.hypot(xx-x,yy-y)*.10;
        if(err<best){best=err;sx=xx;sy=yy;}
      };
      const step=R>60?7:4;
      for(let yy=Math.max(k,y-R);yy<=Math.min(h-k-1,y+R);yy+=step)
        for(let xx=Math.max(k,x-R);xx<=Math.min(w-k-1,x+R);xx+=step) check(xx,yy);
      if(sx<0)continue;
      // Refine at single-pixel offsets so periodic texture can align.
      const bx=sx,by=sy;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)check(bx+i,by+j);
      const offset=[0,0,0];let n=0;
      for(let dy=-k;dy<=k;dy++)for(let dx=-k;dx<=k;dx++){
        const a=(y+dy)*w+x+dx,b=(sy+dy)*w+sx+dx;
        if(mask[a]>=0)continue;n++;for(let c=0;c<3;c++)offset[c]+=data[a*4+c]-data[b*4+c];
      }
      for(let dy=-k;dy<=k;dy++)for(let dx=-k;dx<=k;dx++){
        const a=(y+dy)*w+x+dx,idx=index[a],b=(sy+dy)*w+sx+dx;
        if(idx<0||Math.abs(guide[a*4+3]-data[b*4+3])>30)continue;
        const f=(1-Math.abs(dx)/5)*(1-Math.abs(dy)/5)/(1+best/620);
        weight[idx]+=f;
        for(let c=0;c<3;c++){
          let avg=0;
          // Preserve detail without carrying across old lighting if this patch
          // lies entirely inside the mask and has no matching boundary.
          if(!n)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)avg+=data[((sy+clamp(dy+j,-k,k))*w+sx+clamp(dx+i,-k,k))*4+c]/9;
          tx[idx*3+c]+=f*(n?data[b*4+c]+clamp(offset[c]/n,-32,32):guide[a*4+c]+data[b*4+c]-avg);
        }
      }
    }
  }
  const sw=xmax-xmin+1, sh=ymax-ymin+1, before=new Uint8ClampedArray(sw*sh*4), after=new Uint8ClampedArray(sw*sh*4);
  for(let y=0;y<sh;y++){const off=((y+ymin)*w+xmin)*4;before.set(data.subarray(off,off+sw*4),y*sw*4);}
  after.set(before);const fade=Math.max(0.000001,(1-hardness)*.6+feather*.55);
  for(let k=0;k<holes.length;k++){
    const i=holes[k], j=((i%w-xmin)+((i/w|0)-ymin)*sw)*4;
    const t=clamp(mask[i]/fade,0,1), mix=t*t*(3-2*t)*opacity;
    for(let c=0;c<4;c++){
      const fill=c<3&&weight[k]>0?(.82*tx[k*3+c]/weight[k]+.18*guide[i*4+c]):guide[i*4+c];
      after[j+c]=data[i*4+c]*(1-mix)+fill*mix;
    }
  }
  return {x:xmin,y:ymin,w:sw,h:sh,before,after,method:textured?'texture':'smooth'};
}
