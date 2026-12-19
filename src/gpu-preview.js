// Opaque photo previews only. Export and transparency retain the exact CPU pipeline.
export class GpuPreview {
 constructor(){
  this.canvas=new OffscreenCanvas(1,1);const gl=this.gl=this.canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});if(!gl)throw Error('WebGL2 unavailable');
  const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const vertex=compile(gl.VERTEX_SHADER,`#version 300 es
   precision highp float;out vec2 uv;void main(){vec2 p=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);uv=vec2((p.x+1.)*.5,1.-(p.y+1.)*.5);gl_Position=vec4(p,0.,1.);}`);
  const fragment=compile(gl.FRAGMENT_SHADER,`#version 300 es
   precision highp float;in vec2 uv;out vec4 color;uniform sampler2D image;uniform bool neutral;uniform float u[13];
   vec3 linearRGB(vec3 c){return mix(pow((c+.055)/1.055,vec3(2.4)),c/12.92,lessThanEqual(c,vec3(.04045)));}
   vec3 srgb(vec3 c){return mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,lessThanEqual(c,vec3(.0031308)));}
   void main(){vec3 raw=texture(image,uv).rgb;if(neutral){color=vec4(raw,1.);return;}
    vec3 rgb=linearRGB(raw)*u[0];float lum=clamp(dot(rgb,vec3(.2126,.7152,.0722)),0.,1.);float inv=1.-lum;
    float tone=u[4]*inv*inv+u[3]*lum*lum+u[5]*lum*lum*lum*lum+u[6]*inv*inv*inv*inv;
    rgb=srgb(max(vec3(0.),rgb+tone));rgb=(rgb-.5)*u[2]+.5+u[1]+vec3(u[7]+u[8]*.5,-u[8],-u[7]+u[8]*.5);
    float y=dot(rgb,vec3(.299,.587,.114));vec2 q=vec2(dot(rgb,vec3(.596,-.274,-.322)),dot(rgb,vec3(.211,-.523,.312)));
    q=vec2(q.x*u[11]-q.y*u[12],q.x*u[12]+q.y*u[11]);rgb=vec3(y+.956*q.x+.621*q.y,y-.272*q.x-.647*q.y,y-1.106*q.x+1.703*q.y);
    float chroma=max(rgb.r,max(rgb.g,rgb.b))-min(rgb.r,min(rgb.g,rgb.b)),sat=u[9]*(1.+u[10]*(1.-clamp(chroma,0.,1.)));
    color=vec4(clamp(vec3(y)+(rgb-y)*sat,0.,1.),1.);
   }`);
  const program=this.program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.deleteShader(vertex);gl.deleteShader(fragment);
  this.uniform=gl.getUniformLocation(program,'u[0]');this.neutral=gl.getUniformLocation(program,'neutral');this.texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.disable(gl.DITHER);
 }
 source(w,h,data){const g=this.gl;this.canvas.width=w;this.canvas.height=h;g.bindTexture(g.TEXTURE_2D,this.texture);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,w,h,0,g.RGBA,g.UNSIGNED_BYTE,data);}
 render(a){const g=this.gl;if(g.isContextLost())throw Error('GPU context lost');g.viewport(0,0,this.canvas.width,this.canvas.height);g.useProgram(this.program);g.bindTexture(g.TEXTURE_2D,this.texture);const n=k=>+a[k]||0,angle=n('hue')*Math.PI/180;
  g.uniform1i(this.neutral,Object.values(a).every(v=>v===0)?1:0);g.uniform1fv(this.uniform,new Float32Array([2**n('exposure'),n('brightness')/400,2**(n('contrast')/100),n('highlights')*.003,n('shadows')*.003,n('whites')*.003,n('blacks')*.0015,n('temperature')/600,n('tint')/600,Math.max(0,1+n('saturation')/100),n('vibrance')/100,Math.cos(angle),Math.sin(angle)]));g.drawArrays(g.TRIANGLES,0,3);return this.canvas.transferToImageBitmap();
 }
}
