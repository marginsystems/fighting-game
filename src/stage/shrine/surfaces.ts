import type { StageOptions, PavedSurface, Uniforms, StageFighter, Textures } from '../options.ts'
import * as THREE from 'three'
import { Lamps } from '../../fighter/shared/lamps.ts'
import { OWN } from '../../fighter/shared/glsl.ts'
import { slip } from '../../view/slip.ts'
import { air, dapple } from './dapple.ts'
import { guardianEyes } from './guardian.ts'
import { height } from './forest.ts'

const vertex = `
#include <common>
#include <shadowmap_pars_vertex>
varying vec2 vTile;
varying vec3 at, tint, outward;
#ifdef GUARDIAN
varying vec3 vCarving;
#endif
void main() {
  #ifdef GUARDIAN
    vCarving = position;
  #endif
  vTile = uv;
  tint = color;
  outward = normalize(mat3(modelMatrix) * normal);
  at = (modelMatrix * vec4(position,1.)).xyz;
  #ifdef LEAVES
    at.x += uv.y * .14 * sin(at.x + at.z * .8 + uGroveClock * 1.4);
    at.y += uv.y * .08 * cos(at.x * 1.4 + uGroveClock);
  #endif
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * vec4(at + outward * .006,1.);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}
`

const cast = `
${OWN}
float shadowFromCast(vec3 w) {
  vec4 K = uOwnK[0];
  if (K.w < .5) return 1.;
  vec4 q = uOwn[0] * vec4(w,1.);
  vec3 p = q.xyz / q.w;
  if (any(lessThan(p,vec3(0.))) || any(greaterThan(p.xy,vec2(1.)))) return 1.;
  float z = min(p.z,1.);
  float depth = textureLod(tOwnFar,pick(0,p.xy),0.).r;
  float delta = depth < 1. ? p.z-depth : 0.;
  float r = clamp(delta * K.y * K.z, 1.3 * K.x, K.z * 1.4);
  float result = 0.;
  for (int i=0;i<16;i++) result += lit(vec3(pick(0,p.xy+DISK[i]*r),z-slack(0,z,.003)));
  return result * .0625;
}
`

const fragment = `
#include <common>
#include <packing>
#include <shadowmap_pars_fragment>
${dapple}
${air}
#ifdef GUARDIAN
${guardianEyes}
#endif
uniform sampler2D surfaceMap, detailMap, tSky, tBounce, tPool, tStone;
uniform vec4 wake[4], uFlashAt[4];
uniform vec3 stand[2], uFlashCol[4];
uniform vec2 size, uSlip;
uniform float cool;
uniform vec3 dye;
uniform highp sampler3D tHall;
uniform vec3 uFieldAt[2], uFieldStep[2], uFieldN[2];

vec3 indirect(vec3 at, vec3 n) {
  vec3 p = (at + n*.2 - uFieldAt[1]) / uFieldStep[1];
  vec3 grid = uFieldN[1];
  vec3 q = (clamp(p,vec3(0.),grid-1.)+.5) / grid;
  vec3 side = (vec3(n.x<0.?1.:0., n.y<0.?3.:2., n.z<0.?5.:4.) + q.z)/12.;
  vec3 w = n*n;
  vec3 sky = texture(tHall,vec3(q.xy,side.x)).rgb*w.x +
    texture(tHall,vec3(q.xy,side.y)).rgb*w.y + texture(tHall,vec3(q.xy,side.z)).rgb*w.z;
  vec3 sun = texture(tHall,vec3(q.xy,side.x+.5)).rgb*w.x +
    texture(tHall,vec3(q.xy,side.y+.5)).rgb*w.y + texture(tHall,vec3(q.xy,side.z+.5)).rgb*w.z;
  return cool*sky*vec3(.75,.92,1.1) + sunlight*sun;
}
varying vec2 vTile;
varying vec3 at, tint, outward;
#ifdef OWN_DEPTH
  ${cast}
#endif
float visibleSun() {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow d = directionalLightShadows[0];
    vec3 uvw = vDirectionalShadowCoord[0].xyz;
    float shade = getShadow(directionalShadowMap[0], d.shadowMapSize, d.shadowIntensity,
      d.shadowBias, d.shadowRadius, vDirectionalShadowCoord[0]);
    float inside = min(.5 - abs(uvw.x - .5), .5 - abs(uvw.y - .5));
    return mix(.09 + .91*canopy(at), shade, smoothstep(.0,.04,inside));
  #else
    return canopy(at);
  #endif
}
vec3 relief(vec3 N, vec2 uv, vec2 xy) {
  vec3 dx = dFdx(at), dy = dFdy(at), a = cross(dy,N), b = cross(N,dx);
  vec3 U = a*dFdx(uv.x) + b*dFdy(uv.x);
  vec3 V = a*dFdx(uv.y) + b*dFdy(uv.y);
  float s = inversesqrt(max(max(dot(U,U),dot(V,V)),1e-12));
  return normalize(N * sqrt(max(.04,1.-dot(xy,xy))) + (U*xy.x+V*xy.y)*s);
}
void main() {
  #if defined(BARK) || defined(LEAVES)
    if (at.z > 6. && cameraPosition.z > at.z) discard;
  #endif
  vec3 N = normalize(outward) * (gl_FrontFacing ? 1. : -1.);
  vec3 V = normalize(cameraPosition-at);
  vec4 albedo = texture2D(surfaceMap,vTile);
  vec3 base = albedo.rgb*tint*dye;
  #ifdef LITTER
    float rib = 1. - smoothstep(.0,.041,abs(vTile.x-.5));
    base *= .81 + .24*abs(vTile.x-.5) + .68*rib + .18*sin(62.*vTile.y-24.*abs(vTile.x-.5));
  #endif
  #ifdef LEAVES
    if (albedo.a < .29) discard;
    float s = canopy(at);
    vec3 c = base*(vec3(.19,.32,.39) + vec3(2.6,2.1,.9)*sunlight*(.2+.64*s));
    gl_FragColor = vec4(atmosphere(c,at), smoothstep(.29,.58,albedo.a));
  #else
    vec3 packedNR = texture2D(detailMap,vTile).rgb;
    vec2 slope = packedNR.xy*2.-1.;
    float rough = clamp(packedNR.z,.18,1.);
    float wet = 0.;
    vec3 fill, bounce;
    float shade = visibleSun();
    #ifdef ROPE
      rough = mix(rough,.26,smoothstep(1.1,2.1,tint.r));
      base *= 1.31;
    #endif
    #if defined(STONE) || defined(MASONRY) || defined(CLIFF)
      float moss = smoothstep(.29,.59,N.y*.34 + packedNR.b*.31 - packedNR.r*.16 + .11*sin(at.z*4.+at.x*3.));
      base *= mix(vec3(.91,1.,1.13),vec3(.50,.84,.33),moss);
      float water = (1. - smoothstep(.03,.5,at.y)) * (1.-moss) * .81;
      float spray = (1.-smoothstep(.5,1.4,length(at.xz-vec2(.12,-10.2)))) * (1.-smoothstep(2.3,3.8,at.y));
      water = max(water,spray*.86);
      #if defined(CLIFF) || defined(MASONRY)
        float grain = texture2D(tStone,at.xy*.51 + at.z*vec2(.29,-.36)).g;
        float lichen = smoothstep(.26,.65,1.4*grain + .38*N.y + .19*sin(3.*at.x+at.y));
        base *= mix(vec3(.81,.95,1.08),vec3(.43,.84,.27),lichen);
        slope *= 1.21;
      #endif
      rough = mix(rough,.18,water);
      base *= 1. - water*.31;
    #endif
    #ifdef GROUND
      vec2 st = (vec2(at.x,-at.z)+vec2(9.,4.))/18.;
      vec3 sky = texture2D(tSky,st).rgb, up = texture2D(tBounce,st).rgb;
      fill = sky*sky*2.*cool*vec3(.78,.95,1.19);
      bounce = up*up*2.;
      float path = 1.-smoothstep(.22,1.31,abs(at.z)+.18*sin(2.2*at.x)+.11*cos(5.2*at.z-at.x));
      vec3 gravel = texture2D(tStone,at.xz*.47).rgb;
      float patchiness = texture2D(surfaceMap,at.zx*.14+.18).g;
      base = mix(base*vec3(.65,1.,.57), .52*base+.4*gravel, path);
      base *= mix(vec3(.56,.91,.42),vec3(1.),smoothstep(.046,.166,patchiness+.12*path));
      wet = smoothstep(.025,.128, .204 - patchiness*.73 - albedo.g*.24 - .062*cos(at.x*2.3+at.z*3.9));
      wet *= 1.-smoothstep(.58,1.6,abs(at.z));
      rough = mix(rough*.83,.18,wet);
      slope *= mix(.94,.22,wet);
      base *= 1.-.48*wet;
      for (int i=0;i<4;i++) {
        if (wake[i].w <= 0.) continue;
        vec2 d = at.xz-wake[i].xy;
        float r = length(d), t = wake[i].z;
        float phase = r-t*1.43;
        slope += wet*wake[i].w*.064*d/max(r,.01)*sin(49.*phase)*exp(-18.*phase*phase-t*3.);
      }
      #ifdef OWN_DEPTH
        shade *= shadowFromCast(at);
      #endif
      for(int i=0;i<2;i++) {
        vec2 d = at.xz-stand[i].xz;
        float s = exp(-stand[i].y*3.4-dot(d,d)*6.6);
        fill *= 1.-s*.63;
        bounce *= 1.-s*.63;
      }
    #else
      fill = indirect(at, N) + cool * vec3(.094,.124,.145) * smoothstep(3.,8.,-at.z);
      bounce = vec3(0.);
    #endif
    #if defined(CLIFF) || defined(MASONRY)
      float horizon = .46 + .54*max(0.,dot(N,vec3(-.46,.67,.58)));
      fill += vec3(.36,.438,.49)*cool*horizon;
    #endif
    N = relief(N,vTile,slope*.86);
    vec3 H = normalize(V+uGroveSun);
    float nl = max(0.,dot(N,uGroveSun)), nv = max(.01,dot(N,V));
    float nh = max(0.,dot(N,H));
    float a = max(.003,rough*rough*rough*rough);
    float k = (rough+1.)*(rough+1.)*.125;
    float vis = .25/((nl*(1.-k)+k)*(nv*(1.-k)+k));
    float D = a / pow(1.+(a-1.)*nh*nh,2.);
    float F = .038+.962*pow(1.-clamp(dot(V,H),0.,1.),5.);
    vec3 direct = vec3(1.,.714,.391)*2.674*nl*sunlight*shade;
    vec3 c = base*(fill+bounce*sunlight) + (base+min(2.,vis*D*F))*direct;
    #ifdef GROUND
      vec2 mirror = vec2(0.,1.) + (gl_FragCoord.xy / size + uSlip) * vec2(1.,-1.) + slope*.12;
      vec3 reflection = texture2D(tPool,clamp(mirror,.002,.998)).rgb;
      c = mix(c,reflection,wet*(.08+.74*pow(1.-min(1.,nv),3.)));
    #endif
    for (int i=0;i<4;i++) {
      vec3 l = uFlashAt[i].xyz-at;
      float d2 = max(.02,dot(l,l)), range = uFlashAt[i].w;
      c += base*uFlashCol[i]*max(dot(N,l),0.)/sqrt(d2)*max(0.,1.-d2/max(.01,range*range))/(PI*d2);
    }
    #ifdef GUARDIAN
      c += base * cool * vec3(.19,.25,.294) * max(0.,dot(N,vec3(-.57,.57,.59)));
      c = eyesOnStone(vCarving,base,N,V,c);
    #endif
    gl_FragColor = vec4(atmosphere(c,at),1.);
  #endif
}
`

export interface Grove {
  group: THREE.Group
  uniforms: Uniforms
  simple: boolean
}
interface SurfaceOptions extends Grove, StageOptions {
  textures: Textures
}
interface GroveSurfaces extends PavedSurface {
  stone: THREE.ShaderMaterial
  cliff: THREE.ShaderMaterial
  masonry: THREE.ShaderMaterial
  bark: THREE.ShaderMaterial
  rope: THREE.ShaderMaterial
  moss: THREE.ShaderMaterial
  litter: THREE.ShaderMaterial
  leaves: THREE.ShaderMaterial
  dispose(): void
}
export function surfaces({
  renderer,
  uniforms,
  textures,
  quality = 'high',
  simple,
  group,
  reflection,
}: SurfaceOptions): GroveSurfaces {
  const lamps = quality === 'low' ? null : Lamps.of(renderer, quality)
  const size = new THREE.Vector2(),
    wake = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)),
    stand = [new THREE.Vector3(), new THREE.Vector3()]
  let cursor = 0
  function make(tag: string, map: string, tone = 0xffffff) {
    const own = tag === 'ground' ? lamps : null
    const m = new THREE.ShaderMaterial({
      name: tag,
      vertexColors: true,
      side: THREE.DoubleSide,
      lights: true,
      defines: {
        [tag.toUpperCase()]: 1,
        SHAFT_STEPS: simple ? 4 : 9,
        ...(own && { OWN_DEPTH: 1 }),
        ...(own?.blind && { BLIND: 1 }),
      },
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
        ...uniforms,
        ...(own?.u || {}),
        dye: { value: new THREE.Color(tone) },
        surfaceMap: { value: textures[map] },
        detailMap: { value: textures[map + 'NR'] },
        tSky: { value: textures.skyLight },
        tBounce: { value: textures.bounce },
        tStone: { value: textures.stone },
        size: { value: size },
        uSlip: slip,
        tPool: { value: reflection?.texture },
        stand: { value: stand },
        wake: { value: wake },
      },
      vertexShader: 'uniform float uGroveClock;\n' + vertex,
      fragmentShader: fragment,
    })
    m.alphaToCoverage = tag === 'leaves'
    return m
  }
  const materials = {
    stone: make('stone', 'stone'),
    cliff: make('cliff', 'cliff'),
    masonry: make('masonry', 'masonry', 0xf1f6fc),
    bark: make('bark', 'bark', 0xe8eced),
    rope: make('rope', 'bark'),
    moss: make('moss', 'ground', 0x9ddb60),
    litter: make('litter', 'ground'),
    leaves: make('leaves', 'sprig'),
  }
  const plane = new THREE.PlaneGeometry(92, 104, 1, 520).rotateX(-Math.PI / 2)
  const p = plane.attributes.position,
    uv = plane.attributes.uv,
    colour = new Float32Array(p.count * 3).fill(1)
  for (let i = 0; i < p.count; i++) {
    p.setY(i, height(p.getZ(i)))
    uv.setXY(i, p.getX(i) / 3.15, -p.getZ(i) / 3.15)
  }
  plane.computeVertexNormals()
  plane.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  const ground = new THREE.Mesh(plane, make('ground', 'ground'))
  ground.name = 'Pilgrim path'
  ground.receiveShadow = true
  ground.onBeforeRender = (r) => {
    const t = r.getRenderTarget()
    if (t) size.set(t.width, t.height)
    else r.getDrawingBufferSize(size)
  }
  group.add(ground)
  return {
    ...materials,
    ground,
    meshes: [ground],
    update(dt: number, fighters: StageFighter[]) {
      for (const w of wake) if (w.w && (w.z += dt) > 1.8) w.w = 0
      stand.forEach((p, i) => {
        const f = fighters[i]
        if (f) p.set(f.x, Math.max(0, f.y || 0), f.z || 0)
        else p.y = 10
      })
    },
    ripple(x: number, z: number, power: number) {
      wake[cursor].set(x, z, 0, power)
      cursor = (cursor + 1) % wake.length
    },
    still() {
      for (const w of wake) w.w = 0
      cursor = 0
    },
    dispose() {
      for (const m of Object.values(materials)) m.dispose()
      ground.material.dispose()
      plane.dispose()
    },
  }
}
