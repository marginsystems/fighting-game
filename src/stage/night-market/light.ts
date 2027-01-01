import type { Uniforms } from '../options.ts'
import type { Texture } from 'three'
import type { ShaderMaterial } from 'three'
import * as THREE from 'three'

export const streetLight = `
uniform float lamps, blue, gain, clock;
uniform vec3 sources[12], colours[12], koiAt;
uniform vec4 uFlashAt[4];
uniform vec3 uFlashCol[4];
uniform highp sampler3D tHall;
uniform vec3 uFieldAt[2], uFieldStep[2], uFieldN[2];
vec3 mist(vec3 c,vec3 p){
  float d=max(0.,distance(cameraPosition,p)-5.);
  float fog=1.-exp(-d*(.037+.021*exp(-abs(p.y)*.65)));
  return gain*mix(c,vec3(.028,.106,.184)*blue,fog);
}
vec3 flashLight(vec3 p, vec3 n) {
  vec3 f=vec3(0.);
  if (uFlashAt[0].w + uFlashAt[1].w + uFlashAt[2].w + uFlashAt[3].w <= 0.) return f;
  for(int i=0;i<4;i++) {
    vec3 l=uFlashAt[i].xyz-p;
    float d=dot(l,l)+.08;
    float r=uFlashAt[i].w;
    f+=uFlashCol[i]*max(0.,dot(n,l))*inversesqrt(d)*max(0.,1.-d/max(.01,r*r))*.31831/d;
  }
  return f;
}
vec3 illuminate(vec3 p,vec3 n,vec3 albedo,float rough,float sheen){
  vec3 eye=normalize(cameraPosition-p);
  vec3 v=uFieldN[1];
  vec3 q=(clamp((p+n*.18-uFieldAt[1])/uFieldStep[1],vec3(0.),v-1.)+.5)/v;
  vec3 side=(vec3(n.x<0.?1.:0.,n.y<0.?3.:2.,n.z<0.?5.:4.)+q.z)/12.;
  vec3 w=n*n;
  vec3 cool=texture(tHall,vec3(q.xy,side.x)).rgb*w.x+
    texture(tHall,vec3(q.xy,side.y)).rgb*w.y+texture(tHall,vec3(q.xy,side.z)).rgb*w.z;
  vec3 hot=texture(tHall,vec3(q.xy,side.x+.5)).rgb*w.x+
    texture(tHall,vec3(q.xy,side.y+.5)).rgb*w.y+texture(tHall,vec3(q.xy,side.z+.5)).rgb*w.z;
  float local=1.-smoothstep(3.,6.,abs(p.z));
  vec3 diff=cool*blue*vec3(.38,.71,.95)+hot*lamps*vec3(.42,.49,.63)*(1.-.46*local)+flashLight(p,n);
  float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),4.);
  vec3 spec=vec3(.052,.123,.185)*fresnel*blue*max(0.,n.y+.36);
  float a=max(.007,rough*rough*rough*rough);
  for(int i=0;i<12;i++){
    vec3 l=sources[i]-p;
    float d=dot(l,l)+.06;
    vec3 dir=l*inversesqrt(d);
    float nl=max(0.,dot(n,dir));
    float h=max(0.,dot(n,normalize(dir+eye)));
    float den=1.+(a-1.)*h*h;
    vec3 e=colours[i]*lamps*nl/d;
    diff+=.21*local*e;
    spec+=e*(.018+.12*fresnel)*min(14.,a/(den*den));
  }
  vec3 ray=koiAt-p;
  float rr=dot(ray,ray)+.35;
  vec3 l=ray*inversesqrt(rr);
  float h=max(0.,dot(n,normalize(l+eye)));
  spec+=vec3(.694,.16,.039)*lamps*max(0.,dot(n,l))*pow(h,29.)/rr;
  return mist(albedo*diff+spec*(.73*sheen),p);
}
vec3 illuminate(vec3 p,vec3 n,vec3 albedo,float rough){
  return illuminate(p,n,albedo,rough,1.);
}`

export const clothWind = `
vec3 clothWind(vec3 p,float time){
  float gust=1.57*time-1.32*p.x+.48*p.z;
  float w=.016*sin(gust)+.008*sin(1.81*gust+3.8*p.y);
  return vec3(.28*w,.16*abs(w),w);
}`

const vertexShader = `
#ifdef CLOTH
  uniform float clock;
  attribute float flex;
  ${clothWind}
#endif
varying vec3 p,n,tint;
varying vec2 st;
void main(){
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
    m=m*instanceMatrix;
  #endif
  st=uv;
  tint=color;
  p=(m*vec4(position,1.)).xyz;
  n=normalize(mat3(m)*normal);
  #ifdef CLOTH
    float gust=1.57*clock-1.32*p.x+.48*p.z;
    p+=flex*clothWind(p,clock);
    n=normalize(n+flex*vec3(.025*cos(gust),.024*sin(gust),0.));
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`

const fragmentShader = `
${streetLight}
varying vec3 p,n,tint;
varying vec2 st;
uniform sampler2D surfaceMap,reliefMap,armMap;
uniform vec3 dye;
uniform float repeatScale, shine;
void main(){
  vec2 uv=st*repeatScale;
  vec3 face=normalize(n)*(gl_FrontFacing?1.:-1.);
  vec3 tex=texture2D(surfaceMap,uv).rgb;
  vec3 arm=texture2D(armMap,uv).rgb;
  #ifdef PAPER
    float slat=.89+.11*cos(uv.y*43.);
    vec3 c=tint*vec3(1.,.54,.22)*lamps*(.49+tex.r)*slat;
    gl_FragColor=vec4(mist(c+vec3(.022,.025,.03)*blue,p),1.);
  #else
    vec3 x=dFdx(p),y=dFdy(p);
    vec2 a=dFdx(uv),b=dFdy(uv);
    vec3 dx=cross(y,face),dy=cross(face,x);
    vec3 u=dx*a.x+dy*b.x,v=dx*a.y+dy*b.y;
    vec2 slope=texture2D(reliefMap,uv).rg*2.-1.;
    float scale=inversesqrt(max(1e-14,max(dot(u,u),dot(v,v))));
    vec3 bumped=normalize(face+.57*scale*(u*slope.x+v*slope.y));
    #ifdef NEUTRAL
      tex=vec3(.66+tex.r*.91);
    #endif
    vec3 rgb=tex*arm.r*dye*tint;
    float rough=clamp(arm.g*shine,.22,.91);
    gl_FragColor=vec4(illuminate(p,bumped,rgb,rough),1.);
  #endif
}`

export function surfaces(uniforms: Uniforms, textures: Record<string, Texture>): Record<string, ShaderMaterial> {
  const materials: Record<string, ShaderMaterial> = {}
  function add(
    name: string,
    key: string,
    col: number[],
    scale: number,
    rough: number,
    defines: Record<string, number> = {},
  ) {
    materials[name] = new THREE.ShaderMaterial({
      name,
      vertexShader,
      fragmentShader,
      vertexColors: true,
      side: THREE.DoubleSide,
      defines,
      uniforms: {
        ...uniforms,
        surfaceMap: { value: textures[key] },
        reliefMap: { value: textures[key + '-n'] },
        armMap: { value: textures[key + '-arm'] },
        dye: { value: new THREE.Color(...col) },
        repeatScale: { value: scale },
        shine: { value: rough },
      },
    })
  }
  add('wood', 'timber', [1.32, 2.66, 3.9], 0.56, 0.73)
  add('roof', 'paving', [0.12, 0.174, 0.216], 0.41, 0.46)
  add('stone', 'paving', [0.52, 0.57, 0.6], 0.34, 0.74)
  add('plaster', 'paving', [0.39, 0.345, 0.29], 0.32, 1, { NEUTRAL: 1 })
  add('metal', 'timber', [0.61, 0.36, 0.125], 0.83, 0.46, { NEUTRAL: 1 })
  add('goods', 'silk', [0.89, 0.86, 0.81], 1.2, 0.73, { NEUTRAL: 1 })
  add('fabric', 'silk', [0.81, 0.77, 0.66], 1.05, 1, { NEUTRAL: 1, CLOTH: 1 })
  add('glow', 'silk', [1, 1, 1], 1.03, 0.81, { PAPER: 1 })
  return materials
}
export type Surfaces = ReturnType<typeof surfaces>
