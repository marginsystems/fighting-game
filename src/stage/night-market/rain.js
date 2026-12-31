// Wind-driven rain, gravity-fed runoff and water kicked up from the cobbles.
import * as THREE from 'three'
import { clothWind } from './light.js'

// The floor shader and the airborne drops sample the same cell. xy offsets
// the impact within the cell and z sets the phase of the expanding ring.
export const rainCell=/* glsl */`
vec3 rainCell(vec2 id){
  vec3 h=fract(id.xyx*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.xxy+h.yzz)*h.zyx);
}
`

// Four folds spill into the street. The floor reads these same
// landing coordinates, impacts/second and phase. Flight starts at the hem.
const folds=[
  [5, .17,.26,2.37,.13],
  [8, .15,.29,3.26,.65],
  [9, .20,.28,2.08,.41],
  [12,.12,.26,2.93,.81],
]
function streams(drips) {
  return folds.flatMap(([panel,dx,dz,hz,phase])=>{
    const tip=drips[panel]
    if(!tip)return []
    return [{tip,hit:new THREE.Vector4(tip[0]+dx,tip[2]+dz,hz,phase)}]
  })
}
export function runoff(drips=[]) {
  return streams(drips).map(s=>s.hit)
}

const airShader=/* glsl */`
attribute vec4 seed;
uniform float clock, gain, lamps, blue;
uniform highp sampler3D tHall;
uniform vec3 uFieldAt[2], uFieldStep[2], uFieldN[2];
varying vec2 v;
varying vec3 energy;

// The upward-facing probes see the sky close off under an awning and
// the lamps above the lane. Sample that broad light once per vertex.
void overhead(vec3 p,out vec3 sky,out vec3 fire){
  vec3 n=uFieldN[1];
  vec3 q=(clamp((p-uFieldAt[1])/uFieldStep[1],vec3(0.),n-1.)+.5)/n;
  sky=textureLod(tHall,vec3(q.xy,(q.z+2.)/12.),0.).rgb;
  fire=textureLod(tHall,vec3(q.xy,(q.z+8.)/12.),0.).rgb;
}
`
const dropShader=/* glsl */`
${airShader}
uniform float rain, pixelHeight;
uniform vec3 sources[12], colours[12];
uniform vec4 uFlashAt[4];
uniform vec3 uFlashCol[4];
${rainCell}
vec2 landing(vec2 cell,vec3 h){
  return (cell+.5+(h.xy-.5)*.39)/2.4;
}

// Project the velocity into the moving lens. A streak shortens into a bead
// at the top of its flight. Soften the highlight as the filter widens to
// keep a subpixel raindrop from sparkling in and out between frames.
void drop(vec3 p,vec3 velocity,float radius,float opacity){
  vec4 view=viewMatrix*vec4(p,1.);
  float depth=-view.z;
  if(depth<.35 || opacity<.001)return;
  vec3 speed=mat3(viewMatrix)*velocity;
  vec2 axis=speed.xy+view.xy*(speed.z/depth);
  float span=length(axis);
  vec2 dir=span>.0001?axis/span:vec2(0.,-1.);
  float pixel=2.*depth/(projectionMatrix[1][1]*pixelHeight);
  float close=1.-smoothstep(.45,2.3,depth);
  #ifdef FALLING
    // Transparent drops do not write to the lens' depth texture. Spread
    // the near ones here so they cannot lay sharp lines over the fighters.
    float front=1.-smoothstep(.42,2.14,depth/projectionMatrix[1][1]);
    float blur=front*front;
    float width=max(radius,(1.03+.24*seed.y)*pixel)+.0056*blur;
    float exposure=(.006+.003*fract(seed.y*33.1))*(1.-.24*front);
    float reach=width+min(.1,span*exposure);
    opacity*=1.-.73*front;
  #else
    float width=max(radius+.003*close,1.28*pixel);
    float reach=width+min(.12,span*.009);
  #endif
  vec4 clip=projectionMatrix*view;
  vec2 scale=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  // Cull the whole streak before looking up any of the lights.
  if(any(greaterThan(abs(clip.xy),clip.w+scale*(width+reach))))return;
  v=uv*2.-1.;
  clip.xy+=scale*(dir*v.y*reach+vec2(dir.y,-dir.x)*v.x*width);
  gl_Position=clip;

  vec3 sky,fire;
  overhead(p,sky,fire);
  vec3 local=vec3(0.);
  for(int i=0;i<12;i++){
    vec3 d=sources[i]-p;
    local+=colours[i]*.31/(.46+dot(d,d));
  }
  vec3 light=blue*(vec3(.13,.27,.46)+sky*vec3(.21,.35,.46));
  light+=lamps*mix(fire,local,.87*(1.-smoothstep(3.,9.,abs(p.z))));
  for(int i=0;i<4;i++){
    vec3 d=uFlashAt[i].xyz-p;
    float r=uFlashAt[i].w;
    float d2=dot(d,d)+.13;
    light+=uFlashCol[i]*.21*max(0.,1.-d2/max(.01,r*r))/d2;
  }
  float visibility=(1.-close)*(1.-.62*smoothstep(8.,20.,depth));
  energy=min(light,vec3(4.))*gain*opacity*visibility*sqrt(radius/width);
}
`

const rainShader=/* glsl */`
${dropShader}
void main(){
  gl_Position=vec4(2.,2.,2.,1.);
  if(rain<.001)return;
  vec2 end=seed.xz;
  float size=seed.w*(.56+.44*seed.w);
  float hz=.81+.62*size;
  float phase=seed.y;
  // Larger drops are the ones that throw a crown up from a puddle.
  if(seed.w<0.){
    vec3 h=rainCell(seed.xz);
    end=landing(seed.xz,h);
    size=.6+.4*seed.y;
    hz=1.75;
    phase=h.z;
  }
  float left=(1.-fract(clock*hz+phase))/hz;
  float time=clock+left;
  float down=5.35+4.66*size;
  float gust=.92+.34*size+.29*sin(time*1.58+end.x*.64+end.y*.45)+.46*(seed.y-.5);
  if(seed.w>=0.)end+=.16*vec2(sin(time*4.31+end.y),cos(time*2.78+end.x));
  vec3 velocity=vec3(gust,-down,.62*(seed.y-.4));
  vec3 p=vec3(end.x,0.,end.y)-velocity*left;
  float fade=smoothstep(0.,.095,p.y)*smoothstep(0.,.13,1.-left*hz);
  float density=smoothstep(0.,.26,rain-(1.-size)*.74);
  float glint=(.115+.184*size)*(.71+.58*fract(phase*16.2));
  drop(p,velocity,.00089+.00155*size,fade*density*glint);
}
`

const sprayShader=/* glsl */`
${dropShader}
${clothWind}
attribute vec4 hit;
#ifdef WAKES
  uniform vec4 wake[WAKES];
#endif
void main(){
  gl_Position=vec4(2.,2.,2.,1.);
  if(hit.z>=0. && rain<.001)return;
  if(seed.w<0.){
    // Several clumps may be falling together. Count backwards from each
    // scheduled impact so the leading drop meets the ring at age zero.
    float left=(-seed.w-fract(clock*hit.z+hit.w))/hit.z;
    float flight=sqrt(seed.y/4.905);
    float t=flight-left;
    if(t<=0.)return;
    // Freeze the fold at release. Later gusts cannot tug an airborne bead.
    vec3 start=seed.xyz+clothWind(seed.xyz,clock-t);
    vec3 drift=(vec3(hit.x,seed.y,hit.y)-start)/flight;
    vec3 velocity=drift-vec3(0.,9.81*t,0.);
    vec3 p=start+drift*t-vec3(0.,4.905*t*t,0.);
    float taper=smoothstep(0.,.046,t)*smoothstep(0.,.018,left);
    drop(p,velocity,.0036,.45*rain*taper);
    return;
  }
  // hit.z is zero for the rain grid, positive for runoff and negative
  // for the indexed footstep / body impact slots in the paving shader.
  vec2 center=hit.xy;
  float age, lift, radial, radius, opacity;
  if(hit.z==0.){
    vec3 h=rainCell(center);
    center=landing(center,h);
    age=fract(clock*1.75+h.z)/1.75;
    lift=.47+.46*seed.y;
    radial=.21+.36*seed.z;
    radius=.0019+.0014*seed.w;
    opacity=.51*rain;
  }
  #ifdef WAKES
  else if(hit.z<0.){
    vec4 w=wake[int(-hit.z)-1];
    if(w.w<=0.)return;
    center=w.xy;
    age=w.z;
    float force=sqrt(w.w);
    lift=(.39+1.32*force)*(.5+.79*seed.y);
    radial=(.55+1.63*force)*(.42+.82*seed.z);
    radius=.0023+.0041*seed.w;
    opacity=(.31+.39*force)*smoothstep(0.,.24,.35+.81*force-seed.w);
  }
  #endif
  else{
    age=fract(clock*hit.z+hit.w)/hit.z;
    lift=.67+.49*seed.y;
    radial=.34+.54*seed.z;
    radius=.0028+.0016*seed.w;
    opacity=.61*rain;
  }
  age-=.024*seed.z;
  float height=age*(lift-4.905*age);
  if(height<=0.)return;
  float a=seed.x*6.283185+sin(center.x*5.7+center.y*8.1+(clock-age)*3.);
  vec2 outwards=vec2(cos(a),sin(a));
  vec2 point=center+outwards*(.007+radial*age);
  vec3 velocity=vec3(outwards.x*radial,lift-9.81*age,outwards.y*radial);
  float fade=smoothstep(0.,.009,height)*(1.-smoothstep(.52,1.,age*4.905/lift));
  drop(vec3(point.x,.002+height,point.y),velocity,radius,opacity*fade);
}
`

const steamShader=/* glsl */`
${airShader}
varying float curl, density;
void main(){
  v=uv*2.-1.;
  float wisp=fract(seed.w*37.);
  float t=fract(clock*.51+seed.w+.026*sin(clock*1.54+seed.w*6.283185));
  curl=clock*1.84-t*7.8+seed.x+2.74*wisp;
  vec3 p=seed.xyz;
  p.x+=t*(.26+.16*wisp+.22*sin(curl));
  p.z+=t*(.14+.17*cos(curl+seed.w*11.));
  p.y+=t*1.15;
  vec4 view=viewMatrix*vec4(p,1.);
  view.xy+=v*vec2(.077+.18*t,.158+.19*t);
  view.x+=v.y*(.038-.161*t*cos(curl));
  gl_Position=projectionMatrix*view;
  density=.068*smoothstep(0.,.135,t)*(1.-smoothstep(.18,.96,t))*smoothstep(.3,1.6,-view.z);
  vec3 sky,fire;
  overhead(p,sky,fire);
  energy=gain*((vec3(.17,.29,.42)+.33*sky)*blue+lamps*(vec3(.39,.27,.19)+.29*fire));
}
`

const fragmentShader=/* glsl */`
varying vec2 v;
varying vec3 energy;
#ifdef VAPOUR
  varying float curl, density;
#endif
void main(){
  #ifdef VAPOUR
    vec2 q=v;
    q.x+=.28*(1.-v.x*v.x)*sin(3.7*v.y+curl);
    float k=max(0.,1.-dot(q,q));
    float strand=.73+.27*sin(8.*q.x+curl+1.5*sin(4.*q.y-curl));
    float alpha=density*k*k*strand;
    gl_FragColor=vec4(energy*alpha,alpha);
  #else
    float y=v.y*v.y;
    float k=max(0.,1.-v.x*v.x-y*y);
    gl_FragColor=vec4(energy*k*k*(.88+.42*v.y),0.);
  #endif
}
`

export function weather(group,uniforms,simple,wake,drips=[]) {
  let seed=9894
  const rand=()=>(seed=seed*16807%2147483647)/2147483647
  const size=new THREE.Vector2(), pixelHeight={value:1080}
  function cards(name,seeds,vertexShader,defines={},hits) {
    const g=new THREE.InstancedBufferGeometry()
    const plane=new THREE.PlaneGeometry(1,1)
    g.setIndex(plane.index)
    for(const k of ['position','uv'])g.setAttribute(k,plane.attributes[k])
    g.setAttribute('seed',new THREE.InstancedBufferAttribute(new Float32Array(seeds),4))
    if(hits)g.setAttribute('hit',new THREE.InstancedBufferAttribute(new Float32Array(hits),4))
    g.instanceCount=seeds.length/4
    const mat=new THREE.ShaderMaterial({uniforms:{...uniforms,pixelHeight,...(hits&&wake&&{wake})},
      defines,vertexShader,fragmentShader,transparent:true,depthWrite:false,
      blending:defines.VAPOUR?THREE.NormalBlending:THREE.AdditiveBlending,premultipliedAlpha:true})
    const mesh=new THREE.Mesh(g,mat)
    mesh.name=name
    mesh.layers.set(3)
    mesh.frustumCulled=false
    mesh.onBeforeRender=r=>{pixelHeight.value=r.getRenderTarget()?.height||r.getDrawingBufferSize(size).y}
    group.add(mesh)
  }
  const drops=[], spray=[], hits=[], steam=[]
  function crown(count,x,z,rate,phase) {
    for(let k=0;k<count;k++){
      spray.push((k+rand())/count,rand(),rand(),rand())
      hits.push(x,z,rate,phase)
    }
  }
  for(let i=0;i<(simple?2520:7800);i++) {
    const far=rand()<.22
    drops.push(far?-.6+rand()*3:rand()*14-7,rand(),far?-2.2-rand()*13:rand()*7.2-2.2,rand())
  }
  for(let x=-14;x<14;x++)for(let z=-6;z<9;z++){
    drops.push(x,rand(),z,-1)
    crown(simple?2:6,x,z,0,0)
  }
  for(const {tip:[x,y,z],hit} of streams(drips)){
    const packets=Math.ceil(Math.sqrt(y/4.905)*hit.z)
    for(let j=0;j<(simple?5:9);j++){
      const delay=j*(.008+.009*rand())
      const dx=j ? .024*(rand()-.5) : 0,dz=j ? .016*(rand()-.5) : 0
      for(let i=0;i<packets;i++){
        spray.push(x+dx,y,z+dz,-1-i)
        hits.push(hit.x+dx,hit.y+dz,hit.z,hit.w-delay*hit.z)
      }
    }
    crown(simple?7:15,hit.x,hit.y,hit.z,hit.w)
  }
  const slots=wake?.value.length||0
  for(let i=0;i<slots;i++)crown(simple?32:76,0,0,-1-i,0)
  // Evenly stagger the wisps so they cannot bunch into a glowing ball.
  const wisps=simple?12:26
  for(const [x,z,scale] of [[-1.47,-3.02,1],[4.82,-3.04,.775]]) {
    for(let j=0;j<wisps;j++) steam.push(x+.19*(rand()-.5),.83+.36*scale,z+.15*(rand()-.5),(j+rand())/wisps)
  }
  cards('Rain',drops,rainShader,{FALLING:1})
  cards('Spindrift',spray,sprayShader,slots?{WAKES:slots}:{},hits)
  cards('Steam',steam,steamShader,{VAPOUR:1})
}
