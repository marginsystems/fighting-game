import * as THREE from 'three'
import { Lamps } from '../../fighter/shared/lamps.js'
import { OWN } from '../../fighter/shared/glsl.js'
import { rainCell } from './rain.js'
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
uniform vec4 wake[6], stream[4];
uniform vec3 stand[2];
uniform float rain;
uniform vec2 size;
varying vec3 at;

// A drop makes a crown at the centre, followed by a pair of outgoing waves.
// Offset two grids so a neighbouring ring can cross a cell without a seam.
${rainCell}
vec2 rings(vec2 p,float rate){
  vec3 h=rainCell(floor(p));
  float t=fract(clock*rate+h.z);
  vec2 d=fract(p)-.5-(h.xy-.5)*.39;
  float r=length(d);
  float q=(r-.32*t)*81.;
  float resolved=1.-smoothstep(1.8,4.1,fwidth(q));
  return d/max(.005,r)*resolved*cos(q)*exp(-q*q*.04)*(1.-smoothstep(.025,.29,r))
    *smoothstep(0.,.08,t)*(1.-smoothstep(.8,1.,t));
}
vec2 spill(vec2 p,vec4 drip){
  float t=fract(clock*drip.z+drip.w);
  vec2 d=p-drip.xy;
  float r=length(d);
  float wave=(r-.72*t/drip.z)*88.;
  float envelope=smoothstep(0.,.08,t)*(1.-smoothstep(.33,1.,t));
  float resolved=1.-smoothstep(1.8,4.1,fwidth(wave));
  return d/max(.01,r)*resolved*cos(wave)*exp(-.023*wave*wave)*envelope;
}
// Overlapping basins across the paving. Their edges follow the measured
// height of individual stones, independent of the repeated texture tile.
float basin(vec2 p){
  vec2 cell=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(rainCell(cell).x,rainCell(cell+vec2(1,0)).x,f.x),
    mix(rainCell(cell+vec2(0,1)).x,rainCell(cell+1.).x,f.x),f.y);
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
  vec2 basinUV=vec2(.69*p.x+.27*p.y,.8*p.y-.23*p.x);
  float tide=.51+.32*basin(basinUV+vec2(2.67,.46))+.09*(basin(p*1.97)-.5);
  float bank=max(.047,fwidth(arm.b)*.78);
  float wet=1.-smoothstep(tide-bank,tide+bank,arm.b);
  float storm=rain*(1.-smoothstep(5.,11.,length(p)));
  vec2 swells=storm*.097*(rings(p*2.4,1.75)+rings(p*3.21+1.9,1.45));
  for(int i=0;i<4;i++)swells+=.142*storm*spill(p,stream[i]);
  for(int i=0;i<6;i++) {
    vec2 d=p-wake[i].xy;
    float r=length(d),t=wake[i].z,f=r-t*1.36;
    float wave=cos(46.*f)*exp(-26.*f*f)-.54*cos(61.*f)*exp(-32.*(f+.093)*(f+.093));
    swells+=wake[i].w*.22*d/max(.01,r)*wave*exp(-2.65*t)*smoothstep(0.,.05,t);
  }
  slope*=mix(.73,.049,wet);
  slope+=swells*(.27+.94*wet);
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
  // Project perturbations along the lens axes even when the camera turns
  // around in Walk. Reduce the offset near a missing mirror border.
  vec3 projected=mat3(viewMatrix)*vec3(slope.x,0.,slope.y);
  vec2 warp=vec2(projected.x,projected.z)*vec2(size.y/size.x,1.)*.19;
  vec2 border=min(mirrored,1.-mirrored);
  warp*=smoothstep(vec2(0),vec2(.055),border);
  vec3 reflected=texture2D(pool,clamp(mirrored+warp,.001,.999)).rgb;
  // A rough stone spreads a reflection vertically. The pool keeps the
  // original pixels of the four-sample mirror apart from its moving waves.
  #ifndef PHONE
    vec2 blur=vec2(.001,.017)*arm.g*(1.-wet);
    vec3 sides=texture2D(pool,clamp(mirrored+warp+blur,.001,.999)).rgb+
               texture2D(pool,clamp(mirrored+warp-blur,.001,.999)).rgb;
    reflected=mix(reflected,sides*.5,(1.-wet)*.59);
  #endif
  float weight=mix(.162,.994,wet)*(.297+.701*fresnel);
  vec3 shine=vec3(0.);
  for(int i=0;i<10;i++){
    vec3 l=sources[i]-at;
    float h=clamp(dot(n,normalize(normalize(l)+eye)),0.,1.);
    shine+=colours[i]*lamps*pow(h,62.)/(.64+dot(l,l));
  }
  vec3 carp=koiAt-at;
  float ndh=max(0.,dot(n,normalize(normalize(carp)+eye)));
  shine+=vec3(9.5,2.85,.38)*lamps*pow(ndh,43.)/(1.+dot(carp,carp));
  c+=shine*(.054+.061*wet)*(1.+min(2.,length(swells)*8.));
  gl_FragColor=vec4(mix(mist(c,at),reflected,weight),1.);
}
`

export function paving({group,renderer,quality,reflection,simple,uniforms,textures,runoff}) {
  // Borrow the fighters' shared uniforms. Lamps.add/remove owns the shadow
  // target for this renderer, so disposing the ground must not release it.
  const own=quality==='low'?null:Lamps.of(renderer,quality)
  const size=new THREE.Vector2()
  const wake=Array.from({length:6},()=>new THREE.Vector4(0,0,0,0))
  const stand=[new THREE.Vector3(0,10,0),new THREE.Vector3(0,10,0)]
  const stride=[0,0], foot=[1,-1]
  let cursor=0
  const material=new THREE.ShaderMaterial({
    vertexShader,fragmentShader,lights:true,
    defines:{...(simple&&{PHONE:1}),...(own&&{OWN_DEPTH:1}),...(own?.blind&&{BLIND:1})},
    uniforms:{
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),...uniforms,...own?.u,
      stream:{value:runoff},stand:{value:stand},size:{value:size},wake:{value:wake},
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
      stand.forEach((p,i)=>{
        const f=fighters[i]
        if(!f){p.y=10;stride[i]=0;return}
        const y=Math.max(0,f.y||0),z=f.z||0
        const dx=f.x-p.x,dz=z-p.z,travel=Math.hypot(dx,dz)
        // Distance rather than the frame clock keeps independent footfalls
        // in slow motion. Ignore cuts, pose corrections and airborne travel.
        if(y>.05||p.y>.05||travel>.65)stride[i]=0
        else if(dt>0&&travel>.0001&&(Math.abs(f.vx||0)>.004||Math.abs(dz)>.002)){
          stride[i]+=travel
          if(stride[i]>=.48){
            stride[i]%=.48
            const side=foot[i]*.113/travel
            this.ripple(f.x+dz*side+.145*dx/travel,z-dx*side+.145*dz/travel,.24)
            foot[i]*=-1
          }
        }
        p.set(f.x,y,z)
      })
    },
    still(){
      for(const w of wake)w.w=0
      for(const p of stand)p.y=10
      stride.fill(0)
      foot[0]=1
      foot[1]=-1
      cursor=0
    },
  }
}
