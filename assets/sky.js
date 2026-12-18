// A Schwarzschild disk as seen by a distant observer. A radius table lets
// the fragment shader trace different views without integrating every frame.
const tau = Math.PI * 2
const clamp = (x,a,b) => Math.max(a,Math.min(b,x))
const cols=1024, rows=1024
function rayTable(){
  const a=new Uint8Array(cols*rows*2), step=Math.PI*3/(rows-1)
  for(let x=0;x<cols;x++){
    const q=3.5*x/(cols-1)-1, b=Math.max(.01,1+q*Math.abs(q))*Math.sqrt(27)
    let u=0,v=1/b
    for(let y=0;y<rows;y++){
      const n=(y*cols+x)*2,k=Math.round(65535*Math.min(1,u*2))
      a[n]=k>>8; a[n+1]=k&255
      // Inverse radial coordinate in units of GM/c².
      const mid=u+v*step*.5, dv=3*u*u-u
      u+=step*(v+dv*step*.5); v+=step*mid*(3*mid-1)
      if(u>=.5){for(let j=y+1;j<rows;j++){const m=2*(j*cols+x);a[m]=255;a[m+1]=255}break}
      if(u<0)break
    }
  }
  return a
}

const vertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0,1);
}`
const fragment=`#version 300 es
precision highp float;
uniform sampler2D rays, plasma;
uniform vec4 view;
uniform vec3 eye;
out vec4 color;
const float PI=3.141592653589793;
float bell(float d){return exp(-d*d);}
float disk(float t,float nr,float speed){
  float az=t+eye.z*speed;
  float val=textureLod(plasma,vec2(az,nr),0.12).r;
  return min(5.5,tan(val*1.50)*1.18);
}
void main(){
  vec2 pt=(gl_FragCoord.xy-view.xy)/view.z;
  float c=cos(view.w),s=sin(view.w);
  vec2 p=mat2(c,-s,s,c)*pt;
  float d=max(.0001,length(p)),x=p.x/d,y=p.y/d;
  float b=(1.+sign(d-1.)*sqrt(abs(d-1.)))/3.5;
  float inc=eye.x,ci=cos(inc);
  float phi=atan(sin(inc),-ci*y);
  float v=0., haze=0., occ=1.;
  float width=abs(p.y);
  for(int k=0;k<3;k++){
    vec2 uv=(vec2(b,phi/(PI*3.))*1023.+.5)/1024.;
    float inv=dot(textureLod(rays,uv,0.).rg,vec2(256.,1.)/514.);
    if(inv>.02274 && inv<.211 && b<1.){
      float r=1./inv, nr=log(r/4.74)/2.25;
      float t=atan(cos(phi)/ci,sin(phi)*x)/(2.*PI);
      float boost=pow(1.-.195*x*sqrt(6./r),-2.85);
      float a=smoothstep(4.74,6.3,r)*(1.-smoothstep(29.,44.,r));
      float slope=smoothstep(.18,1.18,width*(1.-.7*inc));
      float power=pow(5.95/r,3.06+2.5*slope);
      float amp=(1.-.58*smoothstep(.1,.99,width))*a*power*boost*occ*(k==0?1.62:k==1?.59:.26);
      float speed=pow(7.4/r,1.5);
      float grain=mix(disk(t,nr,1.),disk(t,nr,2.),clamp(speed-1.,0.,1.));
      if(speed<1.) grain=mix(disk(t,nr,.22),grain,clamp((speed-.08)*1.09,.08,1.));
      v+=amp*(.16+.84*grain);
      haze+=amp;
      occ*=1.-.59*a*clamp(2.*power,0.,1.);
    }
    phi+=PI;
  }
  float delta=d-1.;
  float ring=(.74*bell(delta/.0065)+.17*bell(delta/.024)+.037*bell(delta/.085))*(1.+.43*x);
  float mist=smoothstep(.91,1.55,d)*(.073*bell(p.y/.68)*bell((d-1.4)/2.25)+.075*bell(p.y/.20)*bell((d-1.)/2.2));
  mist+=.044*bell((d-1.29)/.39)+.018*bell(delta/.88);
  float stripe=bell((p.y+.24*sin(inc))/(.096+.28*inc));
  mist+=.087*stripe*bell(p.x/2.38);
  float luminance=v+ring+mist+.30*haze;
  float dust=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
  vec3 light=vec3(1.,.994,.975)*(1.-exp(-luminance*vec3(1.94,1.12,.58)));
  light+=dust*.028*smoothstep(.01,.26,luminance);
  float mask=1.-smoothstep(.977,1.12,d);
  float limb=smoothstep(-3.68,-1.48,pt.x);
  float fade=mix(limb,1.,eye.y);
  color=vec4(light*fade+vec3(.003,.006,.012)*mask,max(mask,min(1.,luminance*.8)*fade));
}`

export function renderer(canvas,grain){
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,powerPreference:'low-power'})
  const table=rayTable()
  if(!gl)return software(canvas,grain,table)
  const program=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const sh=gl.createShader(type)
    gl.shaderSource(sh,src);gl.compileShader(sh)
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(program,sh)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const uniform=name=>gl.getUniformLocation(program,name)
  for(const [i,name] of ['rays','plasma'].entries()){
    gl.activeTexture(gl.TEXTURE0+i)
    const tex=gl.createTexture(), target=gl.TEXTURE_2D
    gl.bindTexture(target,tex)
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,i?gl.REPEAT:gl.CLAMP_TO_EDGE)
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    if(i) gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,grain)
    else gl.texImage2D(target,0,gl.RG8,cols,rows,0,gl.RG,gl.UNSIGNED_BYTE,table)
    gl.uniform1i(uniform(name),i)
  }
  const view=uniform('view'),eye=uniform('eye')
  return {gpu:true,draw({x,y,r,angle,tilt,full,phase}){
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.uniform4f(view,x,canvas.height-y,r,angle)
    gl.uniform3f(eye,tilt,full,phase)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }}
}

// Low resolution CPU ray tracing for browsers without WebGL. Geometry stays
// cached while the gas flows, then changes when the observer moves.
function software(canvas,grain,table){
  const ctx=canvas.getContext('2d'), map=document.createElement('canvas')
  map.width=768;map.height=1728
  const g=map.getContext('2d');g.drawImage(grain,0,0)
  const tex=g.getImageData(0,0,768,1728).data
  let last,frame,base,amp,addr
  return {gpu:false,draw({x,y,r,angle,tilt,phase,full}){
    const w=canvas.width,h=canvas.height, key=[w,h,x,y,r,angle,tilt,full].join(',')
    if(key!==last){
      last=key;frame=ctx.createImageData(w,h)
      base=new Float32Array(w*h);amp=new Float32Array(w*h);addr=new Int32Array(w*h)
      let c=Math.cos(angle),s=Math.sin(angle),si=Math.sin(tilt),ci=Math.cos(tilt)
      for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i++){
        const u=(k-x)/r,v=(y-j)/r, a=c*u+s*v,b=c*v-s*u,d=Math.hypot(a,b)||.001
        let phi=Math.atan2(si,-ci*b/d)
        const col=Math.round((1+Math.sign(d-1)*Math.sqrt(Math.abs(d-1)))*1023/3.5)
        const edge=d-1
        base[i]=.66*Math.exp(-((edge/.016)**2))+.057*Math.exp(-((edge/.19)**2))+.09*Math.exp(-((b+.03)**2)*8-a*a*.16)
        for(let l=0;l<3 && col<1023;l++,phi+=Math.PI){
          const n=2*(col+1024*Math.round(phi*1023/(3*Math.PI)))
          const rad=131070/(table[n]*256+table[n+1])
          if(rad>42||rad<4.85)continue
          const strength=Math.pow(5.95/rad,3.4+2*clamp(Math.abs(b)-.18,0,1))*clamp((rad-4.85)/1.56,0,1)*(1+.48*a/d)*(l===0?1.64:l===1?.61:.22)
          if(strength>amp[i]){
            amp[i]=strength
            const az=Math.atan2(Math.cos(phi)/ci,Math.sin(phi)*a/d)/tau
            addr[i]=Math.floor(Math.log(rad/4.74)*768)*768+Math.floor((az+1)*768)%768
          }
        }
        frame.data[i*4+3]=d<1?255:Math.min(255,500*(base[i]+amp[i]))
      }
    }
    let shift=phase*768
    for(let i=0;i<base.length;i++){
      if(!frame.data[4*i+3])continue
      const k=addr[i],u=k%768, offset=(u+shift)%768,v=Math.floor(offset)
      const l=(k-u+v)*4, f=offset-v
      let b=base[i]+amp[i]*(.11+1.58*((1-f)*tex[l]+f*tex[l+4])/152)
      const a=255*255/Math.max(1,frame.data[4*i+3])
      frame.data[4*i]=a*(1-Math.exp(-b*1.94));frame.data[4*i+1]=a*(1-Math.exp(-b*1.12));frame.data[4*i+2]=a*(1-Math.exp(-b*.58))
    }
    ctx.putImageData(frame,0,0)
  }}
}
