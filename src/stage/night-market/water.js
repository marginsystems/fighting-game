import * as THREE from 'three'
import { Lamps } from '../../fighter/shared/lamps.js'
import { OWN } from '../../fighter/shared/glsl.js'
import { streetLight } from './light.js'

// The recorded cast renders its own depth atlas on desktop. Compare the sun
// slice here too, with the penumbra widening as a foot leaves the floor.
const cast = /* glsl */ `
${OWN}
float shadowFromCast(vec3 w) {
  vec4 K = uOwnK[0];
  if (K.w < .5) return 1.;
  vec4 q = uOwn[0] * vec4(w,1.);
  vec3 p = q.xyz / q.w;
  if (any(lessThan(p,vec3(0.))) || any(greaterThan(p.xy,vec2(1.)))) return 1.;
  // The low sun projects a head beyond the fitted character frustum.
  // Keep the real distance for softness, cap only the depth comparison.
  float z = min(p.z,1.);
  float depth = textureLod(tOwnFar,pick(0,p.xy),0.).r;
  float delta = depth < 1. ? p.z-depth : 0.;
  float r = clamp(delta * K.y * K.z, 1.3 * K.x, K.z * 1.4);
  float result = 0.;
  for (int i=0;i<16;i++) result += lit(vec3(pick(0,p.xy+DISK[i]*r),z-slack(0,z,.003)));
  return result * .0625;
}
`


const vertexShader=/* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 at;
void main() {
  at = (modelMatrix*vec4(position,1.)).xyz;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(at+vec3(0.,.005,0.),1.);
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`
const fragmentShader=/* glsl */`
#include <common>
#include <packing>
#include <shadowmap_pars_fragment>
${streetLight}
#ifdef OWN_DEPTH
  ${cast}
#endif
uniform sampler2D paving, reliefMap, armMap, skyMap, warmMap, pool;
uniform vec4 wake[6];
uniform vec3 stand[2];
uniform float rain;
uniform vec2 size;
varying vec3 at;

// A drop makes a crown at the centre, followed by a pair of outgoing waves.
// Offset two grids so a neighbouring ring can cross a cell without a seam.
vec2 rings(vec2 p,float rate){
  vec2 id=floor(p);
  vec3 h=fract(id.xyx*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  h=fract((h.xxy+h.yzz)*h.zyx);
  float t=fract(clock*rate+h.z);
  vec2 d=fract(p)-.5-(h.xy-.5)*.39;
  float r=length(d);
  float q=(r-.32*t)*81.;
  return d/max(.005,r)*cos(q)*exp(-q*q*.04)*(1.-smoothstep(.02,.29,r))*smoothstep(0.,.08,t);
}
float shade(){
  float result=1.;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow d=directionalLightShadows[0];
    result=getShadow(directionalShadowMap[0],d.shadowMapSize,d.shadowIntensity,d.shadowBias,d.shadowRadius,vDirectionalShadowCoord[0]);
  #endif
  #ifdef OWN_DEPTH
    result*=shadowFromCast(at);
  #endif
  return result;
}
void main(){
  vec2 p=at.xz,uv=vec2(p.x,-p.y)/3.25;
  vec3 eye=normalize(cameraPosition-at);
  vec3 arm=texture2D(armMap,uv).rgb;
  vec3 stone=texture2D(paving,uv).rgb;
  vec2 slope=texture2D(reliefMap,uv).rg*2.-1.;
  slope.y*=-1.;
  // The same cobbles reappear through the shallow pockets between stones.
  float tide=.644+.12*sin(p.x*2.3+p.y*.7)+.122*sin(p.y*4.1+.6*cos(p.x*6.));
  float wet=1.-smoothstep(tide-.1,tide+.08,arm.b);
  float storm=rain*(1.-smoothstep(5.,11.,length(p)));
  vec2 swells=storm*.097*(rings(p*2.4,1.75)+rings(p*3.21+1.9,1.45));
  for(int i=0;i<6;i++) {
    vec2 d=p-wake[i].xy;
    float r=length(d),t=wake[i].z,f=r-t*1.36;
    swells+=wake[i].w*.18*d/max(.01,r)*cos(46.*f)*exp(-21.*f*f-2.8*t)*smoothstep(0.,.06,t);
  }
  slope*=mix(.75,.064,wet);
  slope+=swells;
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  float nv=clamp(dot(n,eye),0.,1.);
  vec2 q=clamp((vec2(p.x,-p.y)+vec2(9.,4.))/18.,.001,.999);
  vec3 cold=texture2D(skyMap,q).rgb, fire=texture2D(warmMap,q).rgb;
  float shadow=shade();
  vec3 lit=5.*(cold*cold*blue*vec3(.24,.78,1.45)*(.24+.76*shadow)+fire*fire*lamps*.24);
  float contact=1.;
  for(int i=0;i<2;i++){
    vec2 d=p-stand[i].xz;
    contact*=1.-.72*exp(-stand[i].y*3.8-dot(d,d)*7.);
  }
  vec3 c=stone*arm.r*(.44-.27*wet)*contact*(lit+flashLight(at,n));
  float fresnel=.047+.903*pow(1.-nv,4.);
  vec2 mirrored=vec2(0.,1.)+gl_FragCoord.xy/size*vec2(1.,-1.);
  vec2 warp=slope*vec2(.098,.147);
  vec3 reflected=texture2D(pool,clamp(mirrored+warp,.001,.999)).rgb;
  // A rough stone spreads a reflection vertically. The pool keeps the
  // original pixels of the four-sample mirror apart from its moving waves.
  #ifndef PHONE
    vec2 blur=vec2(.001,.017)*arm.g*(1.-wet);
    vec3 sides=texture2D(pool,clamp(mirrored+warp+blur,.001,.999)).rgb+
               texture2D(pool,clamp(mirrored+warp-blur,.001,.999)).rgb;
    reflected=mix(reflected,sides*.5,(1.-wet)*.59);
  #endif
  float weight=mix(.135,.975,wet)*(.243+.752*fresnel);
  vec3 shine=vec3(0.);
  for(int i=0;i<10;i++){
    vec3 l=sources[i]-at;
    float h=clamp(dot(n,normalize(normalize(l)+eye)),0.,1.);
    shine+=colours[i]*lamps*pow(h,62.)/(.64+dot(l,l));
  }
  c+=shine*(.035+.058*wet);
  gl_FragColor=vec4(mix(mist(c,at),reflected,weight),1.);
}
`

export function paving({group,renderer,quality,reflection,simple,uniforms,textures}) {
  // Borrow the fighters' shared uniforms. Lamps.add/remove owns the shadow
  // target for this renderer, so disposing the ground must not release it.
  const own=quality==='low'?null:Lamps.of(renderer,quality)
  const size=new THREE.Vector2()
  const wake=Array.from({length:6},()=>new THREE.Vector4(0,0,0,0))
  const stand=[new THREE.Vector3(),new THREE.Vector3()]
  let cursor=0,step=0
  const material=new THREE.ShaderMaterial({
    vertexShader,fragmentShader,lights:true,
    defines:{...(simple&&{PHONE:1}),...(own&&{OWN_DEPTH:1}),...(own?.blind&&{BLIND:1})},
    uniforms:{
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),...uniforms,...own?.u,
      stand:{value:stand},size:{value:size},wake:{value:wake},
      paving:{value:textures.paving},reliefMap:{value:textures['paving-n']},armMap:{value:textures['paving-arm']},
      skyMap:{value:textures['light-sky']},warmMap:{value:textures['light-warm']},pool:{value:reflection?.texture||null},
    },
  })
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(88,88).rotateX(-Math.PI/2).translate(0,0,-16),material)
  ground.receiveShadow=true
  ground.name='Rain on worn cobbles'
  ground.onBeforeRender=r=>{
    const target=r.getRenderTarget()
    if(target) size.set(target.width,target.height)
    else r.getDrawingBufferSize(size)
  }
  group.add(ground)
  return {
    ground,meshes:[ground],
    ripple(x,z=0,power=1){wake[cursor].set(x,z,0,power);cursor=(cursor+1)%wake.length},
    update(dt,fighters){
      for (const w of wake) if (w.w && (w.z+=dt)>1.8) w.w=0
      step+=dt
      if(step>.22) {
        step=0
        for(const f of fighters)if((f.y||0)<.05&&Math.abs(f.vx||0)>.012) {
          this.ripple(f.x-Math.sign(f.vx)*.18,(f.z||0)+.1,.22)
        }
      }
      stand.forEach((p,i)=>{
        const f=fighters[i]
        if(f)p.set(f.x,Math.max(0,f.y||0),f.z||0)
        else p.y=10
      })
    },
    still(){for(const w of wake) w.w=0;cursor=step=0},
  }
}
