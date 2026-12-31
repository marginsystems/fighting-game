// What a skill does to a body: it burns up into ash and comes back out of it, it turns to stone, a double of stone falls to pieces.
// The ash is one more chapter in the programs of the one who burns. Grey is a chapter in the programs of everybody, it costs nothing to build. The stone itself is a small program of its own (ROCK), the same for skin, cloth, metal, eyes and hair
// and for every fighter: nothing of sweat, wounds or x-ray shows through stone. In the programs of the fighters it made each of them half as slow again to build on Windows, for everybody and before the first fight. world.js has it built when somebody
// who leaves a double of stone stands in the ring. Until it is there a body stays plain grey, so nobody waits for it.
// A statue is the same body once more with a pose of its own (view/skills.js).
//   uAsh: how much of the body is gone (0 to 1), how hot the edge is
//   uStone: how much of it is stone, which stone. 0 to .5: grey grows over it, still in its own programs. .5 to 1: cracks and grain come out of the grey
//   uBreak: seconds since it broke, the way the blow pushes along x, how hard
import * as THREE from 'three'
import { FRAGMENT, bind } from './glsl.js'

const TOP = 'uniform vec2 uAsh, uStone; float ashLeft = 9., stoneK = 0.; vec3 stoneLit = vec3(0.);'
const NOISE = /* glsl */`
float craftHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 craftHash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float craftNoise(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3. - 2. * f); return mix(mix(mix(craftHash(i), craftHash(i + vec3(1, 0, 0)), f.x), mix(craftHash(i + vec3(0, 1, 0)), craftHash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(craftHash(i + vec3(0, 0, 1)), craftHash(i + vec3(1, 0, 1)), f.x), mix(craftHash(i + vec3(0, 1, 1)), craftHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`
const LOOK = /* glsl */`
vec3 craftRise(float h, vec3 N) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, N), b = cross(N, px); float d = dot(px, a); d = abs(d) < 1e-14 ? 1e-14 : d; return (a * dFdx(h) + b * dFdy(h)) / d; }
// plates between cracks: metres to the next crack, and three numbers for the plate
float craftPlates(vec3 p, float many, out vec3 id) {
  p *= many; vec3 c = floor(p), f = p - c, va = vec3(9.), vb = vec3(9.1), own = c; float a = 99., b = 99.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), v = o + craftHash3(c + o) * .9 + .05 - f; float d = dot(v, v); if (d < a) { b = a; vb = va; a = d; va = v; own = c + o; } else if (d < b) { b = d; vb = v; } }
  vec3 n = vb - va; id = craftHash3(own + 7.); return max(dot((va + vb) * .5, n / max(length(n), 1e-3)), 0.) / many;
}
// grey stone of the hall: large clouds of two tones, dark and pale grains, sand, pits. It is cracked into plates that sit a little askew, some cracks gape, most are a hair
void craftStone(vec3 p, vec3 was, vec3 N0, vec3 N1, float up, out vec3 col, out vec3 n, out float rough, out float shut) {
  float s = uStone.y, big = craftNoise(p * 4.6 + s), mid = craftNoise(p * 17. + s), fine = craftNoise(p * 71.), px = length(fwidth(p)), near = 1. - smoothstep(.0009, .0034, px), sand = mix(.5, craftNoise(p * 330.), near), grain = mix(.5, craftNoise(p * 190. + 9.), 1. - smoothstep(.0016, .0060, px)); vec3 id;
  float e = craftPlates(p + (vec3(mid, fine, big) - .5) * vec3(.030, .024, .030), 8.6, id), gape = smoothstep(.40, .74, craftNoise(p * 6.3 + s * 3.) * .72 + id.z * .28), w = mix(.0005, .0034, gape), wide = max(w, px * .8), deep = (1. - smoothstep(wide * .35, wide * 1.35, e)) * min(1., w / wide + .18), lip = exp(-max(e - w, 0.) / .0050) * gape, pit = smoothstep(.70, .84, craftNoise(p * 47. + 5.)) * (.4 + .6 * mid);
  col = mix(vec3(.205, .199, .188), vec3(.400, .386, .360), smoothstep(.22, .80, big * .55 + mid * .30 + id.x * .15)) * (.80 + .40 * sand); col *= mix(1., .52, smoothstep(.70, .82, grain)); col = mix(col, vec3(.56, .54, .50), smoothstep(.27, .17, grain) * .42);
  col = mix(col, vec3(.210, .150, .102), smoothstep(.62, .86, craftNoise(vec3(p.x * 13., p.y * 2.4, p.z * 13.) + 3.)) * .34);          // rust that ran down over it
  col *= mix(.72, 1.22, smoothstep(.01, .30, dot(was, vec3(.3, .59, .11))));          // what was dark on the body stays a little darker, so that a face stays a face
  col = mix(col, vec3(.48, .465, .43), smoothstep(.35, .95, up) * (.18 + .42 * mid)); col = mix(col, vec3(.52, .50, .465) * (.7 + .5 * sand), lip * .55); col *= (1. - .90 * deep) * (1. - .40 * pit);
  vec3 b = normalize(mix(N1, N0, .55)); float tall = -deep * .0026 * gape - lip * .0011 - pit * .0011 + fine * .0010 + mid * .0016 + (sand * .00022 + grain * .00020) * near; n = normalize(b - craftRise(tall, b) * .85 + (id - .5) * .20 * (1. - deep)); rough = .93 - .16 * sand * mid; shut = (1. - .72 * deep) * (1. - .32 * lip) * (1. - .30 * pit);
}
`
// a body burns away in ragged holes, hands, feet and head first
const CUT = /* glsl */`
if (uAsh.x > 0.) { vec3 p = vRest; float n = craftNoise(p * 8.) * .46 + craftNoise(p * 23. + 5.) * .32 + craftNoise(p * 66.) * .22, core = 1. - clamp(length((p - vec3(0., 1.08, 0.)) * vec3(1., .92, 1.1)) * 1.05, 0., 1.); ashLeft = mix(n, .28 + .62 * core, .42) - mix(.20, .80, uAsh.x); if (ashLeft < 0.) discard; }`
// grey, what was dark stays darker. It grows over a body with a ragged edge of pale dust
const PLAIN = (was) => `mix(vec3(.205, .199, .188), vec3(.400, .386, .360), clamp(dot(${was}, vec3(.3, .59, .11)) * 2.2, 0., 1.))`
const GROW = (at) => `.5 + .5 * sin(${at}.x * 43. + 2.1 * sin(${at}.y * 31.)) * sin(${at}.z * 37. + ${at}.y * 19. + 1.7 * sin(${at}.x * 23.))`
const GREY = (kind) => `
if (uStone.x > 0.) {
  float at = uStone.x * 2.6 - .1 - (${GROW('vRest')}); stoneK = smoothstep(-.08, .08, at); S.col = mix(S.col, mix(vec3(.50, .48, .445), ${PLAIN('S.col')}, smoothstep(-.02, .2, at)), stoneK);
  ${/^(eyes|hair|teeth)$/.test(kind) ? '' : 'float k = 1. - stoneK; S.rough = mix(S.rough, .9, stoneK); S.f0 = mix(S.f0, vec3(.034), stoneK); S.metal *= k; S.film *= k; S.thin *= k; S.curve *= k; S.wet *= k;'}
}`
const END = 'if (stoneK > 0.) c = mix(c, stoneLit + S.col * RECIPROCAL_PI * lightD, stoneK);'          // lightD: only the soft lamp beside the camera by now (looks.js)
const GLOW = /* glsl */`
if (uAsh.x > 0.) { float black = 1. - smoothstep(.02, .17, ashLeft), hot = 1. - smoothstep(0., .055, ashLeft), flick = .55 + .9 * craftNoise(vRest * 60. + uAsh.x * 9.); c = mix(c, vec3(.016, .013, .011), black * .92); c += (vec3(3.2, .86, .13) * hot * hot + vec3(2.4, 1.5, .55) * pow(hot, 7.)) * flick * uAsh.y; }`
const glsl = (burns) => ({ top: () => (burns ? `${TOP}\n${NOISE}` : TOP), cut: () => (burns ? CUT : ''), hurt: GREY, end: () => END + (burns ? GLOW : '') })
// what the lamps throw on it so far: with the looks of a fighter only the soft lamp beside the camera (looks.js), which END adds once more
const LIT = { end: (kind) => `if (stoneK > 0.) stoneLit = S.col * RECIPROCAL_PI * lightD${/^(eyes|hair|teeth)$/.test(kind) ? ' * S.ao' : ' + lightS * .8'};` }

// It breaks into pieces as large as a fist: each falls by itself, turns over, stays on the floor for a moment and crumbles there. For the picture and for the shadows
export const SHARDS = [{
  vtop: `uniform vec3 uBreak; varying float vChip;\nvec3 craftHash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`,
  vertex: /* glsl */`
vChip = 0.; if (uBreak.x > 0.) {
  vec3 q = position * 7.4 + sin(position.yzx * 23.) * .22, cell = floor(q), h = craftHash3(cell + 11.), d = position - (cell + .5) / 7.4; float id = craftHash3(cell).x, t = max(uBreak.x - h.x * .07, 0.), mid = transformed.y - d.y;
  vec3 go = vec3((h.x - .5) * 1.5 + uBreak.y * uBreak.z * (.5 + 1.9 * h.z), .25 + h.y * 1.5 * uBreak.z, (h.z - .5) * 1.7) * t; go.y = max(go.y - 4.9 * t * t, .045 - mid);
  float a = t * (h.y - .5) * 13. * smoothstep(0., .08, t), c = cos(a), s = sin(a), k = 1. - smoothstep(.42, .80, t + h.y * .12); vec3 r = vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z);
  transformed += go + r * k - d; vChip = id;
}`,
  top: 'uniform vec3 uBreak; varying float vChip;',
  cut: 'if (uBreak.x > 0. && fwidth(vChip) > 2e-5) discard;',          // a triangle between two pieces: only there its number is not the same everywhere
}]
// The stone itself (rock in glsl.js)
export const ROCK = [...SHARDS, {
  vtop: 'varying float vNear;', vertex: 'vNear = projectionMatrix[1][1] / max(length((modelViewMatrix * vec4(transformed, 1.)).xyz), .1);',
  top: `uniform sampler2D tZone; uniform vec4 uShare; uniform float uOpen; uniform vec2 uStone; uniform vec3 uPour, uMid; uniform vec4 uFront; varying float vNear;\n${NOISE}\n${LOOK}`,
  cut: 'if (dot(uShare, vec4(1.)) > .5) { vec4 z = texture2D(tZone, vMap); if (dot(z, uShare) < max(max(z.r, z.g), max(z.b, z.a)) - .002) discard; }',
  hurt: /* glsl */`{
  if (uOpen > 0.) S.ao *= mix(1., texture2D(tNormal, vMap).a, uOpen); if (side < 0. && uBreak.x <= 0.) { S.ao *= .45; S.cav *= .25; }          // how open a place is (bake.js), and the inside of a sleeve
  float rich = smoothstep(.5, 1., uStone.x); vec3 was = S.col, col, n; float rough, shut; craftStone(vRest, was, S.N0, S.N, inverseTransformDirection(S.N0, viewMatrix).y, col, n, rough, shut);
  // a piece that turns over shows its own faces to the lamps, the inner side as well, or it would be as dark as the hollow it came from
  if (uBreak.x > 0.) { n = normalize(mix(n, normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition))), smoothstep(0., .12, uBreak.x) * .8)); shut = mix(shut, 1., .6); }
  S.col = mix(${PLAIN('was')}, col, rich); S.N = normalize(mix(S.N, n, rich)); S.rough = mix(.9, rough, rich); S.ao *= mix(1., shut, rich); S.cav *= mix(1., shut, rich);
}`,
  // The soft lamp beside the camera alone (looks.js), stronger than on a fighter: in the light of the hall it would be as pale as plaster, and all the lamps with their shadows would have to be built
  end: /* glsl */`{
  vec3 d = (viewMatrix * vec4(uPour, 1.)).xyz - (viewMatrix * vec4(uMid, 1.)).xyz, l = normalize(vec3(-clamp(d.x / max(length(d), 1e-3) * 7., -1., 1.) * uFront.x, uFront.y, uFront.z));
  shine(S, l, vec3(1., .93, .85) * uFront.w * mix(.78, 1., smoothstep(.6, 1.8, vNear)) * mix(.45, 1., S.ao), 1., vec3(1., 1., 9.)); vec3 soft_ = S.col * RECIPROCAL_PI * lightD; c = soft_ + lightS * .8;
  if (uBreak.x > 0.) { float g = max(dot(c, vec3(.3, .59, .11)), 0.); c = max(mix(vec3(g), c, .5), S.col * vec3(.150, .142, .130) * smoothstep(0., .12, uBreak.x)); }          // the inner side of a shell was never meant to be seen: it gets at least the soft light of the hall
  c += soft_;
}`,
}]
// what it asks for and not every surface has. uShare: the surfaces of most recorded fighters are one and the same skin of triangles, and each draws its own share of it. uOpen: how much the baked openness counts (both: actor/looks.js)
export const SHARE = { skin: [1, 0, 0, 0], cloth: [0, 1, 0, 0], leather: [0, 0, 1, 0], metal: [0, 0, 0, 1] }
const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true
export const BARE = { tZone: { value: blank }, uFine: { value: new THREE.Vector4(0, 1, 0, 0) }, uFuzz: { value: new THREE.Vector3() }, uFuzzR: { value: .5 }, uFront: { value: new THREE.Vector4(.72, .52, .78, 2.25) }, uPour: { value: new THREE.Vector3(0.12, 0.62, -10.2) }, uMid: { value: new THREE.Vector3(0, 1.3, 0) } }

// A surface wears the stone or its own program. Everything that three.js writes into the text of a program is the same for all of them then, so all of them share one. Only lids and brows that lie on the eyeballs of a body made in code keep making room for them (BALLS), which is a second one
export const isRock = (m) => !!m?.defines && 'STONE' in m.defines
export function harden(m, on) {
  if (!m || on === isRock(m)) return; const own = m.userData
  if (on) { own.soft = { defines: m.defines, side: m.side, blending: m.blending, premultipliedAlpha: m.premultipliedAlpha, alphaToCoverage: m.alphaToCoverage }; const { LOW, BLIND, BALLS, EYES } = m.defines || {}; Object.assign(m, { defines: { STANDARD: '', STONE: '', ...(LOW === undefined ? {} : { LOW }), ...(BLIND === undefined ? {} : { BLIND }), ...(BALLS === undefined || EYES !== undefined ? {} : { BALLS }) }, side: THREE.DoubleSide, blending: THREE.NoBlending, premultipliedAlpha: true, alphaToCoverage: false }) }
  else { Object.assign(m, own.soft); own.soft = null }
  m.needsUpdate = true
}
// of(): every surface of the body that can wear it, and what draws it then. wear(): puts it on or takes it off, whatever the body does. ready: it is built (view/world.js), before that nobody is sent to the driver for it. on: there is grey or stone to see
class Hard {
  constructor(of, k) { this.of = of; this.k = k; this.ready = this.building = this.on = this.rock = false }
  show(rock) { if (this.rock === rock) return; this.rock = rock; this.wear(rock) }
  wear(on) { for (const m of this.of()) harden(m, on) }
  // how much of the body is stone
  stone(k) { this.k.value.x = k; this.on = k > 0; this.show(this.ready && k >= .5) }
  ash() {}
  reset() { this.stone(0); this.ash(0) }
}

export class Craft extends Hard {
  // burns: this one can burn to ash. Single hairs are no stone, they stay grey, and so do the teeth
  constructor(body, burns = false) { const u = { uAsh: { value: new THREE.Vector2(0, 1) }, uStone: { value: new THREE.Vector2(0, 0) }, uBreak: { value: new THREE.Vector3(0, 0, 1) } }; super(() => body.meshes.map((m) => m.material).filter((m) => { const d = m.userData.soft?.defines || m.defines || {}; return !('GROWN' in d || 'TEETH' in d) }), u.uStone); this.glsl = glsl(burns); this.lit = { glsl: LIT }; this.u = u }
  // how much of the body is gone
  ash(k, heat = 1) { this.u.uAsh.value.set(k, heat) }
}

// The same stone on a body with ordinary three.js materials, which has no chapters of its own (Dawn Mage). Before its first picture. Each of its surfaces gets a twin of stone on the same bones: where grey has grown over the body
// its own surface ends and the twin begins, so that nothing can jump. As a second set of its own nine programs the stone took Windows 10 s longer, and then the first picture with it stood still for 1.4 to 2.5 s
const ORDINARY = /* glsl */`
#define STANDARD
varying vec3 vViewPosition, vRest, vRestN, vWorldAt; varying vec2 vMap; varying vec4 vFlesh; uniform mat3 uMapAt;
#include <common>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
//VTOP
void main() {
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <normal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  vRest = REST; vRestN = normal; vMap = (uMapAt * vec3(uv, 1.)).xy; vFlesh = vec4(0.);
  #include <skinning_vertex>
  //VERTEX
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vViewPosition = -mvPosition.xyz; vWorldAt = (modelMatrix * vec4(transformed, 1.)).xyz;
  #include <fog_vertex>
}`
const REST = '(bindMatrix * vec4(transformed, 1.)).xyz'          // metres in the pose it was made in, whatever units the file has
const grown = (at) => `uStone.x * 2.6 - .1 - (${GROW(at)})`, PALE = 'vec3(.50, .48, .445)'
const TWIN = [...ROCK, { cut: `float grown = ${grown('vRest')}; if (grown < 0.) discard;`, hurt: `S.col = mix(${PALE}, S.col, smoothstep(-.02, .2, grown)); if (side < 0.) { S.ao /= .45; S.cav /= .25; }` }]          // it never breaks, so nobody sees an inner side but as dark dots along an outline and between sheets of hair
const layers = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1); layers.needsUpdate = true

class Coat extends Hard {
  constructor(meshes, k) {
    super(() => this.twins.map((t) => t.material), k); this.u = { uStone: k, uTwin: { value: 0 } }
    for (const m of new Set(meshes.map((mesh) => mesh.material))) this.grey(m); this.twins = meshes.filter((mesh) => !mesh.material.transparent).map((mesh) => this.twin(mesh))
  }
  show(on) { for (const t of this.twins) t.visible = on }
  wear(on) { this.show(on) }
  stone(k) { this.k.value.x = k; this.on = k > 0; this.u.uTwin.value = this.on && this.ready ? 1 : 0; this.show(this.on && this.ready) }
  // grey in its own program, for as long as there is no stone
  grey(m) {
    const compile = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '-stone'
    m.onBeforeCompile = (s, gl) => {
      compile.call(m, s, gl); Object.assign(s.uniforms, this.u, m.transparent && { uTwin: { value: 0 } })          // glass has no twin and stays grey
      s.vertexShader = 'varying vec3 vRock;\n' + s.vertexShader.replace('#include <skinning_vertex>', `vRock = ${REST};\n#include <skinning_vertex>`)
      s.fragmentShader = 'uniform vec2 uStone; uniform float uTwin; float rockK = 0.; varying vec3 vRock;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
if (uStone.x > 0.) { float at = ${grown('vRock')}; if (uTwin > .5 && at > 0.) discard; rockK = smoothstep(-.08, .08, at); vec3 was = diffuseColor.rgb; diffuseColor.rgb = mix(was, .74 * mix(${PALE}, ${PLAIN('was')}, smoothstep(-.02, .2, at)), rockK); roughnessFactor = mix(roughnessFactor, .9, rockK); }
metalnessFactor *= 1. - rockK; totalEmissiveRadiance *= 1. - rockK;`).replace('#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat *= 1. - rockK;
#endif
#ifdef USE_SHEEN
material.sheenColor *= 1. - rockK;
#endif`)
    }
  }
  // its shadow stays the one of the body, and so does the blur of its movement
  twin(mesh) {
    const own = mesh.material, { map, normalMap } = own, rock = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, premultipliedAlpha: true }); if (map?.matrixAutoUpdate) map.updateMatrix(); rock.name = 'stone of ' + own.name; rock.defines = { STANDARD: '', STONE: '' }
    const u = { ...BARE, ...this.u, uShare: { value: new THREE.Vector4() }, uOpen: { value: 0 }, uBreak: { value: new THREE.Vector3() }, tMap: { value: map || blank }, tNormal: { value: normalMap || blank }, tOrm: { value: blank }, tMask: { value: blank }, tDetail: { value: layers }, uHas: { value: new THREE.Vector4(map ? 1 : 0, normalMap ? 1 : 0, 0, 0) }, uMetre: { value: 1 }, uBump: { value: own.normalScale?.x ?? 1 }, uColour: { value: own.color }, uPlain: { value: own.color }, uMapAt: { value: map ? map.matrix : new THREE.Matrix3() } }
    rock.customProgramCacheKey = () => 'stone of an ordinary body'; rock.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = bind(ORDINARY.replace('REST', () => REST), TWIN, 'rock'); s.fragmentShader = bind(FRAGMENT.rock(), TWIN, 'rock') }
    const t = new THREE.SkinnedMesh(mesh.geometry, rock); t.name = rock.name; t.bind(mesh.skeleton, mesh.bindMatrix); t.morphTargetInfluences = mesh.morphTargetInfluences; t.morphTargetDictionary = mesh.morphTargetDictionary
    t.visible = t.frustumCulled = false; t.layers.mask = mesh.layers.mask; t.userData.noBlur = true; t.onBeforeRender = (...x) => mesh.onBeforeRender(...x); mesh.add(t); return t
  }
}
export const coat = (meshes, k = { value: new THREE.Vector2(0, 3) }) => new Coat(meshes, k)
