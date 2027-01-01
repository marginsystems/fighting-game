import { DoubleSide, GLSL3, ShaderMaterial } from 'three'
import type { Texture } from 'three'

export type CabinLight = { sunlight: { value: number }; blue: { value: number }; gain: { value: number } }

const vertexShader = `
uniform highp sampler2D poses;
in vec4 bones, weights, skin, coat, locks;
in float part,row,crown;
out vec2 atlas;
out vec3 local,world;
out mat3 basis;
flat out vec4 complexion, trim, hair;
flat out float piece,mouth;
void main(){
  mat3x4 skinning=mat3x4(0.);
  for(int i=0;i<4;i++){
    if(weights[i]<=0.)continue;
    int x=int(bones[i])*4;
    for(int j=0;j<3;j++)skinning[j]+=weights[i]*texelFetch(poses,ivec2(x+j,int(row)),0);
  }
  mouth=texelFetch(poses,ivec2(3,int(row)),0).x;
  atlas=uv;
  local=position;
  if(part==0.)local.y-=crown;
  basis=mat3(skinning);
  complexion=skin;
  trim=coat;
  hair=locks;
  piece=part;
  vec3 p=vec4(position,1.)*skinning;
  if(p.z>1.13)p.z=1.13+.13*(1.-exp((1.13-p.z)/.13));
  world=(modelMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`

const fragmentShader = `
uniform sampler2D cloth,normalStamp,shadowStamp;
uniform float sunlight,blue,gain;
in vec2 atlas;
in vec3 local,world;
in mat3 basis;
flat in vec4 complexion, trim, hair;
flat in float piece,mouth;
out vec4 pixel;
void main(){
  int id=int(piece);
  if(id==1 && complexion.a<.44)discard;
  if(id==14 && trim.a<.55)discard;
  vec4 tex=texture(cloth,atlas);
  vec3 mask=texture(shadowStamp,atlas).rgb;
  vec3 surface=texture(normalStamp,atlas).rgb*2.-1.;
  vec3 mapped=surface*basis;
  vec3 n=mapped/max(.001,length(mapped));
  if(!gl_FrontFacing)n=-n;
  float shade=mask.r*mix(.74,1.,mask.g);
  vec3 dye=tex.rgb*mix(vec3(1.),2.3*trim.rgb,tex.a);
  if(id==0||id==10||id==2){
    dye=mix(tex.rgb,complexion.rgb*(.39+1.82*tex.g),tex.a);
    shade=mix(shade,1.,.55);
    if(id==2)dye=complexion.rgb*(.55+1.28*tex.g);
  }
  if(id==0){
    float hairline=local.y+.153-.099*smoothstep(-.072,.086,local.z)+.045*smoothstep(.038,.079,abs(local.x));
    hairline+=.009*sin(74.*local.x+3.)+.006*sin(local.z*116.);
    dye=mix(dye,hair.rgb*(.53+tex.g),smoothstep(-.007,.006,hairline));
    dye=mix(dye,vec3(.082,.018,.012),smoothstep(.31,.77,mask.b)*smoothstep(.1,.73,mouth));
    shade*=1.-.32*hair.a*smoothstep(-.175,-.06,local.y);
  }
  if(id==1)dye=hair.rgb*(.49+1.65*tex.g);
  if(id==3){
    float y=1.51-local.y;
    float fold=abs(local.x)-y*(.33+.18*trim.a);
    float chest=smoothstep(.036,.09,local.z)*smoothstep(1.09,1.38,local.y);
    float inset=(1.-smoothstep(-.016,.006,fold))*chest;
    vec3 lining=mix(vec3(.09,.04,.015),vec3(.58,.49,.33),smoothstep(.43,.52,trim.a));
    float grain=mix(.26,1.7,tex.g);
    dye=mix(trim.rgb*grain,lining*grain,inset);
    dye*=1.-.48*chest*(1.-smoothstep(.006,.033,abs(fold)));
    float pin=length(vec2(local.x,local.y-1.361));
    dye+=vec3(.62,.36,.09)*chest*(1.-smoothstep(.008,.015+fwidth(local.x),pin));
  }
  if(id==9||id==14)dye=(.26+tex.g)*mix(vec3(.25,.054,.027),vec3(.57,.32,.15),trim.a);
  if(id==4)dye=vec3(.046,.03,.02);
  vec3 view=normalize(cameraPosition-world);
  vec3 side=normalize(vec3(-.73,.42,.61));
  float direct=max(dot(n,side),0.);
  float edge=pow(1.-clamp(dot(n,view),0.,1.),3.);
  float window=smoothstep(.88,1.46,world.y);
  float shadow=mix(.08,.92,window);
  shadow*=1.-.49*smoothstep(1.68,1.95,world.y);
  float rake=smoothstep(1.21,1.64,world.y+.21*local.x);

  vec3 back=vec3(1.,.54,.21)*(.15+.85*max(0.,-n.z+.25*n.y));
  vec3 glow=vec3(.41,.54,.69)*(.58+.39*n.y)*blue+back*gain;
  vec3 key=vec3(1.,.77,.53)*sunlight;
  float spec=pow(max(0.,dot(n,normalize(side+view))),mix(18.,42.,mask.g));
  vec3 color=dye*shade*(glow+key*(direct*(1.03+.69*rake)+.053));
  color+=key*(spec*.068+edge*(.038+.29*direct))*shade;
  pixel=vec4(color*shadow,1.);
}`

export function passengerLight(poses: Texture, maps: Record<string, Texture>, light: CabinLight): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    glslVersion: GLSL3,
    side: DoubleSide,
    uniforms: {
      poses: { value: poses },
      cloth: { value: maps.color },
      normalStamp: { value: maps.normal },
      shadowStamp: { value: maps.mask },
      blue: light.blue,
      gain: light.gain,
      sunlight: light.sunlight,
    },
  })
}
