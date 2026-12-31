import * as THREE from 'three'

// Falling drops and their rebounds share a seed and landing time. The cards
// are narrow in world space, with a minimum projected width in the distance.
const vertexShader=/* glsl */`
attribute vec4 seed;
uniform float clock, rain, gain, lamps, blue;
uniform vec3 sources[12], colours[12];
varying vec2 v;
varying vec3 energy;
void main(){
  v=uv*2.-1.;
  float speed=1.11+.41*seed.w;
  float t=fract(clock*speed+seed.y);
  vec3 p=vec3(seed.x,0.,seed.z);
  float opacity=1.;
  vec2 halfSize;
  #ifdef VAPOUR
    t=fract(clock*(.36+.18*seed.w)+seed.y);
    p.y=position.z+1.18+t*1.51;
    p.x+=.22*t+.14*sin(t*5.+seed.w*6.28);
    p.z+=.13*sin(seed.w*32.+t*8.);
    halfSize=vec2(.14+.44*t);
    opacity=.066*sin(t*3.14159);
    energy=vec3(.28,.45,.59)*blue+lamps*vec3(.83,.48,.27);
  #else
    float gust=.167+.029*sin(clock*1.7+seed.x*.7);
    float threshold=smoothstep(.0,.2,rain-seed.w*.8);
    #ifdef SPLASH
      float a=seed.w*73.;
      vec2 dir=vec2(cos(a),sin(a));
      float life=clamp(t*5.,0.,1.);
      p.y=.004+(.022+.08*seed.w)*4.*life*(1.-life);
      p.xz+=.103*dir*life;
      halfSize=vec2(.003,.012*(1.-life));
      opacity=(1.-life)*threshold*.61;
    #else
      p.y=7.*(1.-t);
      p.x-=p.y*gust;
      halfSize=vec2(.0013+.00017*distance(p,cameraPosition),.052+.061*seed.w);
      opacity=.24*threshold*(1.-smoothstep(.004,.018,halfSize.x))*smoothstep(.05,.2,p.y);
    #endif
    vec3 light=vec3(.27,.54,.91)*blue;
    for(int i=0;i<10;i++){
      vec3 d=sources[i]-p;
      light+=lamps*colours[i]*.31/(.4+dot(d,d));
    }
    energy=light;
  #endif
  vec4 screen=viewMatrix*vec4(p,1.);
  energy*=gain*opacity*smoothstep(.25,1.9,-screen.z);
  screen.xy+=v*halfSize;
  #if !defined(VAPOUR) && !defined(SPLASH)
    screen.x-=v.y*halfSize.y*gust;
  #endif
  gl_Position=projectionMatrix*screen;
}
`
const fragmentShader=/* glsl */`
varying vec2 v;
varying vec3 energy;
void main(){
  float k=max(0.,1.-dot(v,v));
  gl_FragColor=vec4(energy*k*k,0.);
}
`
export function weather(group,uniforms,simple) {
  let seed=9894
  const rand=()=>(seed=seed*16807%2147483647)/2147483647
  function cards(name,seeds,defines) {
    const g=new THREE.InstancedBufferGeometry()
    const plane=new THREE.PlaneGeometry(1,1)
    g.setIndex(plane.index)
    for(const k of ['position','uv'])g.setAttribute(k,plane.attributes[k])
    g.setAttribute('seed',new THREE.InstancedBufferAttribute(new Float32Array(seeds),4))
    g.instanceCount=seeds.length/4
    const mat=new THREE.ShaderMaterial({uniforms,defines,vertexShader,fragmentShader,transparent:true,
      depthWrite:false,blending:THREE.AdditiveBlending,premultipliedAlpha:true})
    const mesh=new THREE.Mesh(g,mat)
    mesh.name=name
    mesh.layers.set(3)
    mesh.frustumCulled=false
    group.add(mesh)
  }
  const drops=[], steam=[]
  for(let i=0;i<(simple?2800:8500);i++) {
    const far=rand()<.27
    drops.push(far?-.6+rand()*3:rand()*14-7,rand(),far?-2.2-rand()*13:rand()*7.2-2.2,rand())
  }
  for(const [x,z] of [[-1.47,-3.02],[4.82,-3.04]]) {
    for(let j=0;j<(simple?12:26);j++) steam.push(x+.22*(rand()-.5),rand(),z+.19*(rand()-.5),rand())
  }
  cards('Rain',drops,{})
  cards('Spindrift',drops,{SPLASH:1})
  cards('Steam',steam,{VAPOUR:1})
}
