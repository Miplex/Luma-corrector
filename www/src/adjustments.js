import {clamp} from './geometry.js';
export const groups = {
  light: [['exposure',"ui.exposure",-3,3,.05],['brightness',"ui.brightness",-100,100,1],['contrast',"ui.contrast",-100,100,1],['highlights',"ui.highlights",-100,100,1],['shadows',"ui.shadows",-100,100,1],['whites',"ui.whites",-100,100,1],['blacks',"ui.blacks",-100,100,1]],
  color: [['temperature',"ui.temperature",-100,100,1],['tint',"ui.tint",-100,100,1],['saturation',"ui.saturation",-100,100,1],['vibrance',"ui.vibrance",-100,100,1],['hue',"ui.hue",-180,180,1]]
};
export const defaults=()=>Object.fromEntries(Object.values(groups).flat().map(([id])=>[id,0]));
export const presets={original:{},soft:{contrast:-12,shadows:18,saturation:-12,temperature:6},warm:{temperature:24,tint:4,contrast:6,vibrance:12},film:{contrast:-15,blacks:18,highlights:-20,saturation:-18,temperature:10},mono:{saturation:-100,contrast:16},cool:{temperature:-24,contrast:8,vibrance:15}};
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const srgb=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
const lut=Float32Array.from({length:256},(_,i)=>linear(i/255));
// Exposure in linear light; tonal masks from original luminance, then perceptual colour.
// Alpha is never altered. Both preview and export use this exact function.
export function adjustPixels(data,values={}){
  const a={...defaults(),...values};
  if(Object.values(a).every(v=>v===0))return data;
  const exposure=2**a.exposure, contrast=2**(a.contrast/100), angle=a.hue*Math.PI/180,co=Math.cos(angle),si=Math.sin(angle);
  const noTone=!a.shadows&&!a.highlights&&!a.whites&&!a.blacks,perceptual=noTone?Float64Array.from(lut,v=>srgb(Math.max(0,v*exposure))):null;
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue;
    let r,g,b;
    if(noTone){r=perceptual[data[i]];g=perceptual[data[i+1]];b=perceptual[data[i+2]];}else{
    r=lut[data[i]]*exposure,g=lut[data[i+1]]*exposure,b=lut[data[i+2]]*exposure;
    const lum=clamp(.2126*r+.7152*g+.0722*b,0,1);
    const tone=(a.shadows*(1-lum)**2+a.highlights*lum**2)*.003 + a.whites*lum**4*.003 + a.blacks*(1-lum)**4*.0015;
    r=srgb(Math.max(0,r+tone));g=srgb(Math.max(0,g+tone));b=srgb(Math.max(0,b+tone));
    }
    r=(r-.5)*contrast+.5+a.brightness/400+a.temperature/600+a.tint/1200;
    g=(g-.5)*contrast+.5+a.brightness/400-a.tint/600;
    b=(b-.5)*contrast+.5+a.brightness/400-a.temperature/600+a.tint/1200;
    const y=.299*r+.587*g+.114*b;
    let u=.596*r-.274*g-.322*b,v=.211*r-.523*g+.312*b;
    const uu=u*co-v*si;v=u*si+v*co;u=uu;
    r=y+.956*u+.621*v;g=y-.272*u-.647*v;b=y-1.106*u+1.703*v;
    const chroma=Math.max(r,g,b)-Math.min(r,g,b), sat=Math.max(0,1+a.saturation/100)*(1+a.vibrance/100*(1-clamp(chroma,0,1)));
    data[i]=clamp((y+(r-y)*sat)*255,0,255);data[i+1]=clamp((y+(g-y)*sat)*255,0,255);data[i+2]=clamp((y+(b-y)*sat)*255,0,255);
  }
  return data;
}

// Analyse a small uncorrected thumbnail so Auto responds to the photo.
export function autoAdjustments(data){
  const histogram=new Uint32Array(256);let count=0,total=0;
  for(let i=0;i<data.length;i+=4){if(data[i+3]<32)continue;const y=Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]);histogram[y]++;count++;total+=y;}
  if(!count)return defaults();
  const percentile=f=>{let n=0;for(let i=0;i<256;i++){n+=histogram[i];if(n>=count*f)return i;}return 255;};
  const lo=percentile(.05),hi=percentile(.95),mean=total/count;
  return {...defaults(),exposure:Math.round(clamp(Math.log2(118/Math.max(16,mean))*.6,-.7,.7)*100)/100,shadows:Math.round(clamp((65-lo)*.45,0,30)),highlights:-Math.round(clamp((hi-220)*.65,0,30)),contrast:Math.round(clamp((170-(hi-lo))*.12,-10,14)),vibrance:12};
}
