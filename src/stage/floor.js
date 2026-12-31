// The casting floor. Pools, ripples and the mirrored picture are the wet ground of the rendering kit (kit/road.js); this file gives it steel plates, worn paint, chalk and damp steel
// that mirrors in long streaks, two layers of baked light and the shadows of the fighters. The mirrored picture comes from the camera (src/view/optics.js).
import * as THREE from 'three'
import L from './layout.json'
import { U, AIR, LIT } from './shade.js'
import { loadPicture } from './pictures.js'
import { trackCode, parted } from './track.js'
import { wetGround } from './kit/road.js'
import { OWN } from '../fighter/shared/glsl.js'
import { Lamps } from '../fighter/shared/lamps.js'

const HEAD = /* glsl */`
uniform sampler2D tDirt, tMask, atlasHot; uniform vec2 uRange, uMain; uniform vec3 uStand[2]; uniform float uRain, uMirror;
vec3 fresnel(vec3 f0, float rough, float nv) { vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 k = vec2(-1.04, 1.04) * a + r.zw; return max(f0 * k.x + k.y, 0.); }
vec2 drops(vec2 p) {                                                    // rain that falls through the roof
  vec2 s = vec2(0.); for (int k = 0; k < 2; k++) { vec2 g = p * (k == 0 ? 2.3 : 3.7) + float(k) * 7.3, c = floor(g), f = fract(g) - .5; float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453), t = uTime * .8 + h * 9.7, a = fract(t); vec2 o = (fract(vec2(h * 57.3 + floor(t) * .37, h * 91.7 + floor(t) * .73)) - .5) * .5, d = f - o; float r = length(d), q = (r - a * .42) * 16.; s += d / max(r, .01) * sin(q * 3.75) * exp(-q * q) * (1. - a) * step(.62, fract(h * 13.7 + floor(t) * .29)); }
  return s * uRain;
}
`
// The shadow of the fighters on the floor, from their own crisp pictures: first how far away the thing is that stands in the light, then an edge as wide as that distance makes it
const SHADOW = /* glsl */`${OWN}
float under(int i, vec3 at) {
  vec4 K = uOwnK[i], c = uOwn[i] * vec4(at, 1.); if (K.w < .5) return 1.; vec3 p = c.xyz / c.w; if (min(p.x, p.y) < 0. || max(p.x, p.y) > 1. || p.z < 0.) return 1.;      // the edge of the shadow picture lies far from the fighters, a broken quad there shows nothing
  vec2 four = mod(floor(gl_FragCoord.xy), 2.), shape = vec2(1., uOwnP[i].z), q = vec2(0.); float a = (four.x * .25 + four.y * .125) * 6.2832 + .4, z = min(p.z, 1.), e = slack(i, z, .004), here = away(i, p.z), wide = K.z * 1.9, s = 1., soft = 0.; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  for (int k = 0; k < 16; k++) { float f = float(k) + .5, l = sqrt(f / 16.), w = f * 2.39996323; float d = textureLod(tOwnFar, pick(i, p.xy + r * vec2(cos(w), sin(w)) * l * l * wide * shape), 0.).r; if (d < z - e) q += vec2(away(i, d), 1.) * (1.2 - l); }
  q -= dFdx(q) * (four.x - .5); q -= dFdy(q) * (four.y - .5);      // four neighbouring pixels look together, nothing is random: no grain
  if (q.y > .05) { float near = clamp((here - q.x / q.y) * K.z, .9 * K.x, wide); s = 0.; soft = smoothstep(3., 8., near / K.x); for (int k = 0; k < 24; k++) { float f = float(k) + .5, l = sqrt(f / 24.), w = f * 2.39996323; s += lit(vec3(pick(i, p.xy + r * vec2(cos(w), sin(w)) * l * near * shape), z - e)); } s /= 24.; }
  float all_ = s; all_ -= dFdx(all_) * (four.x - .5); all_ -= dFdy(all_) * (four.y - .5); return clamp(mix(s, all_, soft), 0., 1.);
}
`
// The picture shows 5 x 2.5 m: four plates of 2.5 x 1.25 m. Every second pair of rows is shifted by whole plates, and each plate has a number of its own: how it lies, how dark and how smooth it is
const PLATE = /* glsl */`
 float pairZ = floor(streetPos.z / 2.5), lie = fract(sin(pairZ * 127.1 + 3.7) * 43758.5453); vec2 place = vec2((streetPos.x + floor(lie * 4.) * 1.25) / 5., -streetPos.z / 2.5), gx = dFdx(streetPos.xz) * vec2(.2, -.4), gy = dFdy(streetPos.xz) * vec2(.2, -.4);
 vec2 cell = vec2(floor(streetPos.z / 1.25), 0.); cell.y = floor(place.x * 2. - (mod(cell.x, 2.) > .5 ? 0. : .5)); vec4 own = fract(sin(vec4(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)), dot(cell, vec2(74.7, 246.1)))) * 43758.5453);
 vec3 relief = textureGrad(normalMap, place, gx, gy).xyz * 2. - 1., metalPic = textureGrad(roughnessMap, place, gx, gy).rgb; float calm = clamp(length(relief), .5, 1.); vec4 sampledDiffuseColor = textureGrad(map, place, gx, gy); diffuseColor *= sampledDiffuseColor; diffuseColor.rgb *= .52 + .22 * own.x;
`
// each pair: a line of the kit or of three.js, and what stands there on this floor
const SWAP = [
  ['#include <map_fragment>', PLATE],
  // the picture lies with v = -z / 2.5, so its up (green) points to +z of the world: no change of sign here
  ['#include <normal_fragment_maps>', `vec2 sag = (own.zw - .5) * .013 + .0030 * vec2(sin(streetPos.x * 4.1 + own.x * 40. + 1.3 * sin(streetPos.z * 3.1)), cos(streetPos.z * 4.7 + own.y * 40. + 1.2 * sin(streetPos.x * 2.7)));        // no plate lies quite level or is quite flat
   normal = normalize(mat3(viewMatrix) * normalize(vec3(relief.x * .85 + sag.x, max(relief.z, .2), relief.y * .85 + sag.y)));`],
  ['#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * min(1., metalPic.g + (own.y - .5) * .16 + (1. - calm) * .9);'],
  // two layers of light, stored with more steps in the dark
  ['vec3 baked=texture2D(atlas,clamp(atlasUV,0.,1.)).rgb*atlasRange;', `
   vec2 floorUv = vec2(atlasUV.x, 1. - atlasUV.y), fx = dFdx(floorUv), fy = dFdy(floorUv); floorUv.x += (aside(pt.x) - pt.x) / atlasRect.z; floorUv = clamp(floorUv, 0., 1.); vec3 coolL = textureGrad(atlas, floorUv, fx, fy).rgb, hotL = textureGrad(atlasHot, floorUv, fx, fy).rgb; coolL = nightCool(coolL * coolL * sqrt(coolL) * uRange.x); hotL = nightHot(hotL * hotL * sqrt(hotL) * uRange.y);
   vec3 baked = (coolL + hotL) * PI; for (int i = 0; i < 2; i++) { vec2 e = pt - uStand[i].xz; baked *= 1. - .55 * exp(-dot(e, e) * 7.) * exp(-uStand[i].y * 3.5); }`],
  // the edge of a pool follows the dents of the plates, but water pulls itself together: it reads a smaller copy of the clouds, so there are bays and tongues and no bristles (fine scratches shine through into the clouds of the full picture).
  // Away from the pools the dents count less: a drop as large as a hand mirrors one red spot and looks like a stain
  ['edge+=.042*sin(pt.x*61.+sin(pt.y*48.))+.064*cos(pt.y*39.+sin(pt.x*50.));', 'vec4 d1 = texture2D(tDirt, pt * .23), d2 = texture2D(tDirt, pt * vec2(1.4, 1.1) + .3); float bays = (textureLod(tDirt, pt * .47, 3.).r - .5) * 1.5 + (textureLod(tDirt, pt * vec2(1.4, 1.1) + .3, 4.).r - .5) * .35; edge += bays * (1. - .55 * smoothstep(1.05, 1.35, edge));'],
  // its water ends in a line, not in a haze: never softer than a finger, never thinner than a picture point
  ['float wet=1.-smoothstep(.94,1.035,edge);', `float line = max(fwidth(edge) * .8, .012), wet = 1. - smoothstep(.985 - line, .985 + line, edge); vec2 climb = inverse(transpose(mat2(dFdx(pt), dFdy(pt)))) * vec2(dFdx(edge), dFdy(edge));
   // the rim: from near one sees how the skin of the water rounds down to the steel, a finger wide. lip: how far that is at this point, lean: to which side
   float steep = max(length(climb), .001), lip = wet * exp(-max(.985 - edge, 0.) / max(steep, .3) / .009) * (1. - smoothstep(.004, .012, max(length(dFdx(pt)), length(dFdy(pt))))); vec2 lean = climb / steep;`],
  // plates: grey steel, scratches, worn paint, chalk, damp places around the pools
  ['diffuseColor.rgb*=1.0-.35*wet;', `
   vec3 rail = track(pt); float steel = rail.x + rail.z; wet *= 1. - .96 * steel;          // the rails stand clear of the water, their grooves are full of it
   vec3 marks = texture2D(tMask, vec2((pt.x + 5.4) / 10.8, (pt.y + 4.7) / 9.2)).rgb; float cloud = d1.r * .6 + d2.r * .4, damp = (1. - smoothstep(.98, 1.24, edge + (cloud - .5) * .22)) * (1. - wet), scratch = d2.b * (1. - wet) * (1. - .6 * damp);
   float dry = (1. - wet) * (1. - min(steel + rail.y, 1.)), roll = (texture2D(tDirt, pt * vec2(.07, 1.9) + .11).r - .5) * 2. * dry;          // dry: plates only, no pool, no rail, no groove. roll: sheet steel comes out of the mill with long, faint bands. Without them, and with less metal, the plates read as concrete
   diffuseColor.rgb *= mix(.60 + .22 * cloud, .87 + .16 * cloud + .28 * roll, dry); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .267, .262), scratch * mix(.42, .30, dry));
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.44, .30, .075) * (.5 + .8 * cloud), marks.g * .72); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.54, .53, .50), marks.b * .55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.040, .037, .033) * (.5 + cloud), rail.y); diffuseColor.rgb *= 1. - .32 * damp; diffuseColor.rgb *= 1.0 - .5 * wet;`],
  ['roughnessFactor=mix(max(.31,roughnessFactor),.18,wet);', 'roughnessFactor = clamp(roughnessFactor + (cloud - .5) * .08 - (.02 + .20 * roll) * dry, .24, .95); roughnessFactor = mix(roughnessFactor, .30, scratch * .5); roughnessFactor = mix(roughnessFactor, .66, max(marks.g * .7, marks.b * .6)); roughnessFactor = mix(roughnessFactor, .22, damp * .62); roughnessFactor = mix(roughnessFactor, .10, wet);'],
  ['#include <metalnessmap_fragment>', 'float metalnessFactor = (metalPic.b * mix(.42, .58, dry) + mix(.30, .25, dry) * scratch) * (1. - marks.g) * (1. - marks.b) * (1. - .6 * wet);'],
  // the kit was made for a street seen from a hand above it. Here a wave is as long as a hand, and a heavy fall reaches every pool
  ['vec2 delta=pt-wave.xy;', 'vec2 delta=(pt-wave.xy)*.15;'], ['float footprint=max(length(dFdx(pt)),length(dFdy(pt)));', 'float footprint=max(length(dFdx(pt)),length(dFdy(pt)))*.15;'], ['if(length((wave.xy-basin.xy)/basin.zw)<1.14){', '{'], ['vec2 flow=vec2(sin(pt.y*76.+pt.x*26.),cos(pt.x*58.-pt.y*31.));', 'vec2 flow=vec2(sin(pt.y*11.+pt.x*4.+uTime*.7),cos(pt.x*9.-pt.y*5.-uTime*.5));'],
  // so its crests must not jitter every few centimetres either: long, calm rings that are only a little out of round
  ['float dist=r*(1.+.057*dot(dir,flow)+.032*sin(dot(pt,vec2(99.,62.))));', 'float dist=r*(1.+.016*dot(dir,flow)+.012*sin(dot(pt,vec2(3.1,4.7))));'], ['float k=wave.w>.3?251.:396.;', 'float k=wave.w>.3?178.:290.;'], ['slope+=dir*amp*(.108*cos(phase)+.037*cos(phase*1.57-age*5.));', 'slope+=dir*amp*(.092*cos(phase)+.024*cos(phase*1.57-age*5.));'],
  ['slope*=1.-smoothstep(.76,1.05,edge);', 'slope += drops(pt) * .05 * (1. - smoothstep(.012, .05, footprint)); slope*=1.-smoothstep(.76,1.05,edge);'],
  // which of the lamps reach the floor: the key and the light from behind, both with the shadows of the fighters, and the pour, which comes in so flat that it only shines
  ['getSpotLightInfo( spotLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight ); { vec3 way = uPourAt - streetPos; directLight.color *= float( UNROLLED_LOOP_INDEX == 0 ) * clamp( 38. / dot( way, way ), 0., 1.6 ); }'],
  ['getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= SHADE( UNROLLED_LOOP_INDEX ) * smoothstep( 5.6, 3.6, abs( streetPos.x ) ) * smoothstep( -5.2, -2.4, streetPos.z ) * smoothstep( 5.4, 3.4, streetPos.z );'],
  ['#include <lights_fragment_maps>', ''],
  ['reflectedLight.indirectDiffuse += material.diffuseColor * baked * RECIPROCAL_PI;', `reflectedLight.indirectDiffuse += material.diffuseColor * baked * RECIPROCAL_PI; reflectedLight.directSpecular = min(reflectedLight.directSpecular * .16, vec3(.46)) * (1. - wet);
   vec3 up3 = normalize(vec3(-slope.x, 1., -slope.y)), eye3 = normalize(cameraPosition - streetPos), sparkle = vec3(0.); reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * flashes(streetPos, up3, eye3, max(roughnessFactor * roughnessFactor, .05), sparkle); reflectedLight.directSpecular += min(sparkle * .12, vec3(2.));`],
  ['+vec3(.23,.32,.4)*glint', '+vec3(.20,.21,.22)*glint*uCool'],
  // seen flat a pool is a mirror, seen from above it is clear water: it hardly mirrors and shows the plates it stands on
  ['float fresnel=pow(1.-normalize(cameraPosition-streetPos).y,3.);', 'float above = clamp(normalize(cameraPosition - streetPos).y, 0., 1.), clear = mix(.24, .66, smoothstep(.2, .95, above)), shine = .08 + .86 * pow(1. - above, 2.3);'],
  ['outgoingLight*.24+reflected*(.23+.68*fresnel)', 'outgoingLight * clear * (1. - .30 * lip) + reflected * shine + coolL * lip * (.05 + .55 * pow(max(dot(lean, vec2(-.6, -.8)), 0.), 3.))'],
  // steel that is only damp or worn smooth: the mirrored picture in upright streaks
  ['if(wet>.001){\n vec2 distortion', `{ vec3 nw = normal * mat3(viewMatrix); float rr = roughnessFactor, nv = max(dot(normalize(cameraPosition - streetPos), nw), .03), blur = rr * rr + rr * .25, lod = clamp(log2(1. + blur * uMirror * .055) - 1.2, 0., 5.), reach = blur * .105, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
   vec2 at = gl_FragCoord.xy / uMain, q = vec2(at.x, 1. - at.y) + vec2(nw.x - sag.x, sag.y - nw.z) * .035 + vec2(sag.x, -sag.y) * 1.7 + (d2.rg - .5) * .006;
   outgoingLight += streaks(mirrorMap, q, reach, lod, j) * fresnel(mix(vec3(.045), diffuseColor.rgb * 1.5 + .05, metalnessFactor), rr, nv) * (1. - wet); outgoingLight *= 1. - .85 * rail.y * (1. - wet);
   if (steel > .002) outgoingLight = mix(outgoingLight, rails(mirrorMap, pt, gx * vec2(5., -2.5), gy * vec2(5., -2.5), at, baked * RECIPROCAL_PI, normalize(cameraPosition - streetPos), rail, j), steel); }
 vec2 bent = vec2(gl_FragCoord.x / uMain.x, 1. - gl_FragCoord.y / uMain.y) + vec2(slope.x * (.08 + normalize(cameraPosition - streetPos).y), -slope.y) * .31 + vec2(-lean.x, lean.y) * lip * .05, bendX = dFdx(bent), bendY = dFdy(bent);
 if(wet>.001){\n vec2 distortion`],
  // a wave seen this flat moves the mirrored picture up and down, hardly sideways. Where it folds the picture together, four looks along the fold take the place of one, so that it melts and does not break into dashes
  [' vec2 distortion=vec2(slope.x,-slope.y)*.31;', ''], [' vec2 uv=gl_FragCoord.xy/res;', ''], ['vec3 reflected=texture2D(mirrorMap,vec2(uv.x,1.-uv.y)+distortion).rgb;', `vec3 reflected = vec3(0.); vec2 size = vec2(textureSize(mirrorMap, 0)); float lx = length(bendX * size), ly = length(bendY * size), wide = max(lx, ly);
   if (wide < 1.5) reflected = min(textureLod(mirrorMap, bent, 0.).rgb, vec3(9.)); else { vec2 run = lx > ly ? bendX : bendY; float lod = min(log2(max(max(min(lx, ly), wide * .25), 1.)), 5.); for (int i = 0; i < 4; i++) reflected += min(textureLod(mirrorMap, clamp(bent + run * (float(i) * .25 - .375), .002, .998), lod).rgb, vec3(9.)) * .25; }`],
]

// reflection: target with the mirrored picture. It may be smaller than the main picture (src/view/optics.js): the floor looks into it with shares of the main picture, 0 to 1
export async function createFloor({ steel, bake, reflection, renderer, quality }) {
  const on = !!bake?.floor, light = (n) => (on ? loadPicture(`floor_${n}.webp`, { wrap: false, aniso: 4 }) : steel.blank), [mask, cool, hot] = await Promise.all([loadPicture('tex/floor_mask.webp', { wrap: false, aniso: 8 }), light('cool'), light('hot')])
  const target = reflection || new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), main = steel.mirror.uMain.value, mirrorHigh = steel.mirror.uMirror
  target.texture.generateMipmaps = true; target.texture.minFilter = THREE.LinearMipmapLinearFilter; steel.mirror.mirrorMap.value = target.texture       // smaller copies of the mirrored picture for the blurred streaks
  const base = new THREE.MeshStandardMaterial({ map: steel.tex.floorc, normalMap: steel.tex.floorn, roughnessMap: steel.tex.floorm, metalnessMap: steel.tex.floorm, roughness: 1, metalness: 1 }); base.normalScale.set(1, -1)
  const water = wetGround({ material: base, reflection: target, light: cool, grid: { atlas: L.atlas, range: 1 }, pools: L.pools }), material = water.material, kit = material.onBeforeCompile, stand = [new THREE.Vector3(0, 9, 0), new THREE.Vector3(0, 9, 0)], rain = { value: .5 }, lamps = quality !== 'low' && renderer ? Lamps.of(renderer, quality) : null, own = lamps?.u
  if (lamps?.blind) material.defines = { ...material.defines, BLIND: '' }
  material.name = 'stage floor'; material.customProgramCacheKey = () => 'foundry-floor' + (own ? '' : ' low')
  material.onBeforeCompile = (s, r) => {
    kit(s, r); Object.assign(s.uniforms, U, { tDirt: { value: steel.dirt }, tMask: { value: mask }, atlasHot: { value: hot }, uRange: steel.shared.uRange, uMain: { value: main }, uMirror: mirrorHigh, uLens: steel.mirror.uLens, uStand: { value: stand }, uRain: rain }, own || {})
    // both shadows are worked out once, before the lamps: three.js writes the loop over the lamps out, so inside of it the long search stood in the program six times
    const lit = own ? 'float underKey = uKeyDir < 0 ? 1. : under(0, streetPos), underBack = uBackDir < 0 ? 0. : under(2, streetPos);\n' : ''
    let f = s.fragmentShader.replace('#include <lights_fragment_begin>', lit + THREE.ShaderChunk.lights_fragment_begin); for (const [a, b] of SWAP) { if (!f.includes(a)) console.warn('stage floor: line not found', a.slice(0, 60)); f = f.replace(a, () => b) }
    f = f.replace('void main() {', () => `${AIR}${LIT}${HEAD}${trackCode(L.rails)}${own ? `uniform int uKeyDir, uBackDir;\n#define SHADE(k) (uKeyDir < 0 ? (k == 0 ? 1. : 0.) : k == uKeyDir ? underKey : k == uBackDir ? underBack : 0.)\n${SHADOW}` : '#define SHADE(k) (k == 0 ? 1. : 0.)\n'}\nvoid main() {`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = air(max(gl_FragColor.rgb, 0.), streetPos);'); s.fragmentShader = f
  }

  const meshes = [], size = (r, scene, cam) => { const t = r.getRenderTarget(); steel.mirror.uLens.value.set(cam.projectionMatrix.elements[0] / 2, cam.projectionMatrix.elements[5] / 2); if (t) main.set(t.width, t.height); else r.getDrawingBufferSize(main); mirrorHigh.value = target.height }; let step = 0
  return {
    material, meshes, rain,
    // Plates at the height of the floor look into the same picture, so they must not be drawn into it: they become a mesh of their own. The walkways and platforms above them stay in it
    level(mesh, look) {
      mesh.updateWorldMatrix(true, false); const g = mesh.geometry, p = g.attributes.position, v = new THREE.Vector3(), [low, rest] = parted(g.index.array, (i) => v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).y); if (!low.length) return
      const flat = mesh.clone(), own = new THREE.BufferGeometry(); for (const n in g.attributes) own.setAttribute(n, g.attributes[n]); own.setIndex(low); g.setIndex(rest)
      flat.geometry = own; flat.material = look; flat.name = 'static__tread__level'; flat.layers.set(3); flat.onBeforeRender = size; flat.updateMatrix(); flat.matrixAutoUpdate = false; mesh.parent.add(flat)
    },
    // the pattern runs in metres over the whole floor
    lay(mesh) { mesh.updateWorldMatrix(true, false); const p = mesh.geometry.attributes.position, uv = new Float32Array(p.count * 2), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); uv[i * 2] = v.x / 2.5; uv[i * 2 + 1] = -v.z / 2.5 } mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); mesh.material = material; mesh.receiveShadow = true; mesh.onBeforeRender = size; mesh.renderOrder = 2; meshes.push(mesh) },
    update(dt, fighters) {
      const t = U.uTime.value; water.update(t); step += dt
      for (let i = 0; i < 2; i++) { const f = fighters[i]; if (f) stand[i].set(f.x, Math.max(0, f.y), f.z || 0); else stand[i].y = 9 }
      if (step > .22) { step = 0; for (const f of fighters) if (f.y < .05 && Math.abs(f.vx || 0) > .012) water.splash(f.x - Math.sign(f.vx) * .18, (f.z || 0) + .1, t, false) }
    },
    ripple(x, z, power) { const t = U.uTime.value; water.splash(x, z, t, true, 0, .3 * power); if (power > .6) water.splash(x + .3, z + .2, t + .05, true, 1.2, .5) },
    still() { for (let i = 0; i < 12; i++) water.splash(0, 0, -50) }, dispose() { if (!reflection) target.dispose(); material.dispose(); base.dispose(); mask.dispose(); if (on) { cool.dispose(); hot.dispose() } },
  }
}
