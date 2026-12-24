// The casting floor. Pools, ripples and the mirrored picture are the wet ground of the rendering kit (kit/road.js); this file gives it steel plates, worn paint, chalk and damp steel
// that mirrors in long streaks, two layers of baked light and the shadows of the fighters. The mirrored picture comes from the camera (src/view/optics.js).
import * as THREE from 'three'
import L from './layout.json'
import { U, AIR, LIT } from './shade.js'
import { loadPicture } from './steel.js'
import { wetGround } from './kit/road.js'

const HEAD = /* glsl */`
uniform sampler2D tDirt, tMask, atlasHot; uniform vec2 uRange, uMain; uniform vec3 uStand[2]; uniform float uRain, uOnly[4];
vec3 fresnel(vec3 f0, float rough, float nv) { vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 k = vec2(-1.04, 1.04) * a + r.zw; return f0 * k.x + k.y; }
vec2 drops(vec2 p) {                                                    // rain that falls through the roof
  vec2 s = vec2(0.); for (int k = 0; k < 2; k++) { vec2 g = p * (k == 0 ? 2.3 : 3.7) + float(k) * 7.3, c = floor(g), f = fract(g) - .5; float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453), t = uTime * .8 + h * 9.7, a = fract(t); vec2 o = (fract(vec2(h * 57.3 + floor(t) * .37, h * 91.7 + floor(t) * .73)) - .5) * .5, d = f - o; float r = length(d), q = (r - a * .42) * 16.; s += d / max(r, .01) * sin(q * 3.75) * exp(-q * q) * (1. - a) * step(.62, fract(h * 13.7 + floor(t) * .29)); }
  return s * uRain;
}
`
// each pair: a line of the kit or of three.js, and what stands there on this floor
const SWAP = [
  // two layers of light, stored with more steps in the dark
  ['vec3 baked=texture2D(atlas,clamp(atlasUV,0.,1.)).rgb*atlasRange;', `
   vec2 floorUv = clamp(atlasUV, 0., 1.); vec3 coolL = texture2D(atlas, floorUv).rgb, hotL = texture2D(atlasHot, floorUv).rgb; coolL = coolL * coolL * sqrt(coolL) * uRange.x * uCool; hotL = hotL * hotL * sqrt(hotL) * uRange.y * uHot;
   vec3 baked = (coolL + hotL) * PI; for (int i = 0; i < 2; i++) { vec2 e = pt - uStand[i].xz; baked *= 1. - .55 * exp(-dot(e, e) * 7.) * exp(-uStand[i].y * 3.5); }`],
  // the edge of a pool follows the dents of the plates
  ['edge+=.042*sin(pt.x*61.+sin(pt.y*48.))+.064*cos(pt.y*39.+sin(pt.x*50.));', 'vec4 d1 = texture2D(tDirt, pt * .23), d2 = texture2D(tDirt, pt * vec2(1.4, 1.1) + .3); edge += (texture2D(tDirt, pt * .47).r - .5) * 1.5 + (d2.r - .5) * .35;'],
  // plates: grey steel, scratches, worn paint, chalk, damp places around the pools
  ['diffuseColor.rgb*=1.0-.35*wet;', `
   vec3 marks = texture2D(tMask, vec2((pt.x + 5.4) / 10.8, (pt.y + 4.7) / 9.2)).rgb; float cloud = d1.r * .6 + d2.r * .4, damp = max(smoothstep(.06, .42, marks.r), 1. - smoothstep(.95, 1.45, edge)) * (1. - wet), scratch = d2.b * (1. - wet) * (1. - .6 * damp);
   diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))), diffuseColor.rgb, .28) * vec3(1.10, 1.11, 1.13) * (.74 + .46 * cloud); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .357, .352), scratch * .55);
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.44, .30, .075) * (.5 + .8 * cloud), marks.g * .72); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.54, .53, .50), marks.b * .55); diffuseColor.rgb *= 1. - .30 * damp; diffuseColor.rgb *= 1.0 - .5 * wet;`],
  ['roughnessFactor=mix(max(.31,roughnessFactor),.18,wet);', 'roughnessFactor = clamp(roughnessFactor * .8 + .12 + (cloud - .5) * .22, .26, .95); roughnessFactor = mix(roughnessFactor, .30, scratch * .7); roughnessFactor = mix(roughnessFactor, .66, max(marks.g * .7, marks.b * .6)); roughnessFactor = mix(roughnessFactor, .20, damp * .72); roughnessFactor = mix(roughnessFactor, .10, wet);'],
  ['#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = (metalnessFactor * .38 + .06 + .35 * scratch) * (1. - marks.g) * (1. - marks.b) * (1. - .6 * wet);'],
  // the kit was made for a street seen from a hand above it. Here a wave is as long as a hand, and a heavy fall reaches every pool
  ['vec2 delta=pt-wave.xy;', 'vec2 delta=(pt-wave.xy)*.15;'], ['float footprint=max(length(dFdx(pt)),length(dFdy(pt)));', 'float footprint=max(length(dFdx(pt)),length(dFdy(pt)))*.15;'], ['if(length((wave.xy-basin.xy)/basin.zw)<1.14){', '{'], ['vec2 flow=vec2(sin(pt.y*76.+pt.x*26.),cos(pt.x*58.-pt.y*31.));', 'vec2 flow=vec2(sin(pt.y*11.+pt.x*4.+uTime*.7),cos(pt.x*9.-pt.y*5.-uTime*.5));'],
  ['slope*=1.-smoothstep(.76,1.05,edge);', 'slope += drops(pt) * .05 * (1. - smoothstep(.012, .05, footprint)); slope*=1.-smoothstep(.76,1.05,edge);'],
  // which of the lamps reach the floor: the key and the pour, which gets weaker with the distance. The others are only for the fighters
  ['getSpotLightInfo( spotLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight ); { vec3 way = uPourAt - streetPos; directLight.color *= float( UNROLLED_LOOP_INDEX == 0 ) * clamp( 38. / dot( way, way ), 0., 1.6 ); }'],
  ['getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= float( UNROLLED_LOOP_INDEX == 0 ) * smoothstep( 5.6, 3.6, abs( streetPos.x ) ) * smoothstep( -5.2, -2.4, streetPos.z ) * smoothstep( 5.4, 3.4, streetPos.z );'],
  ['#include <lights_fragment_maps>', ''],
  ['reflectedLight.indirectDiffuse += material.diffuseColor * baked * RECIPROCAL_PI;', `reflectedLight.indirectDiffuse += material.diffuseColor * baked * RECIPROCAL_PI; reflectedLight.directSpecular = min(reflectedLight.directSpecular * .22, vec3(.8)) * (1. - wet);
   vec3 up3 = normalize(vec3(-slope.x, 1., -slope.y)), eye3 = normalize(cameraPosition - streetPos), sparkle = vec3(0.); reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * flashes(streetPos, up3, eye3, max(roughnessFactor * roughnessFactor, .05), sparkle); reflectedLight.directSpecular += min(sparkle * .12, vec3(2.));`],
  ['vec2 uv=gl_FragCoord.xy/res;', 'vec2 uv=gl_FragCoord.xy/uMain;'], ['vec3 reflected=texture2D(mirrorMap,vec2(uv.x,1.-uv.y)+distortion).rgb;', 'vec3 reflected=min(textureLod(mirrorMap,vec2(uv.x,1.-uv.y)+distortion,0.).rgb,vec3(9.));'], ['+vec3(.23,.32,.4)*glint', '+vec3(.20,.21,.22)*glint*uCool'],
  // steel that is only damp or worn smooth: the mirrored picture in upright streaks
  ['if(wet>.001){\n vec2 distortion', `{ vec3 nw = normal * mat3(viewMatrix); float rr = roughnessFactor, nv = max(dot(normalize(cameraPosition - streetPos), nw), .03), blur = rr * rr + rr * .25, lod = clamp(log2(1. + blur * uMain.y * .055) - 1.2, 0., 5.), reach = blur * .105, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
   vec2 at = gl_FragCoord.xy / uMain, q = vec2(at.x, 1. - at.y) + vec2(nw.x, -nw.z) * .035 + (d2.rg - .5) * .010; vec3 streak = vec3(0.); for (int i = 0; i < 6; i++) { float k = (float(i) + .5 + j * .8) / 3. - 1.; streak += min(textureLod(mirrorMap, clamp(q + vec2(k * reach * .10 * (float(i % 2) * 2. - 1.), k * reach), .002, .998), lod).rgb, vec3(7.)); }
   outgoingLight += streak / 6. * fresnel(mix(vec3(.045), diffuseColor.rgb * 1.5 + .05, metalnessFactor), rr, nv) * (1. - wet); }
 if(wet>.001){\n vec2 distortion`],
]

// reflection: target with the mirrored picture, exactly as big as the main picture
export async function createFloor({ steel, bake, reflection }) {
  const on = !!bake?.floor, light = (n) => (on ? loadPicture(`floor_${n}.webp`, { wrap: false, aniso: 4, flip: true }) : steel.blank), [mask, cool, hot] = await Promise.all([loadPicture('tex/floor_mask.webp', { wrap: false, aniso: 8 }), light('cool'), light('hot')])
  const target = reflection || new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), main = new THREE.Vector2(64, 64)
  target.texture.generateMipmaps = true; target.texture.minFilter = THREE.LinearMipmapLinearFilter       // smaller copies of the mirrored picture for the blurred streaks
  const base = new THREE.MeshStandardMaterial({ map: steel.tex.floorc, normalMap: steel.tex.floorn, roughnessMap: steel.tex.floorm, metalnessMap: steel.tex.floorm, roughness: 1, metalness: 1 }); base.normalScale.set(1, -1)
  const water = wetGround({ material: base, reflection: target, light: cool, grid: { atlas: L.atlas, range: 1 }, pools: L.pools }), material = water.material, kit = material.onBeforeCompile, stand = [new THREE.Vector3(0, 9, 0), new THREE.Vector3(0, 9, 0)], rain = { value: .5 }
  material.name = 'stage floor'; material.customProgramCacheKey = () => 'foundry-floor'
  material.onBeforeCompile = (s, r) => {
    kit(s, r); Object.assign(s.uniforms, U, { tDirt: { value: steel.dirt }, tMask: { value: mask }, atlasHot: { value: hot }, uRange: steel.shared.uRange, uMain: { value: main }, uStand: { value: stand }, uRain: rain })
    let f = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin); for (const [a, b] of SWAP) { if (!f.includes(a)) console.warn('stage floor: line not found', a.slice(0, 60)); f = f.replace(a, () => b) }
    f = f.replace('void main() {', () => `${AIR}${LIT}${HEAD}\nvoid main() {`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = air(max(gl_FragColor.rgb, 0.), streetPos);'); s.fragmentShader = f
  }

  const meshes = []; let step = 0
  return {
    material, meshes, rain,
    // the pattern runs in metres over the whole floor
    lay(mesh) { mesh.updateWorldMatrix(true, false); const p = mesh.geometry.attributes.position, uv = new Float32Array(p.count * 2), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); uv[i * 2] = v.x / 2.5; uv[i * 2 + 1] = -v.z / 2.5 } mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); mesh.material = material; mesh.receiveShadow = true; mesh.onBeforeRender = () => { main.set(target.width, target.height) }; mesh.renderOrder = 2; meshes.push(mesh) },
    update(dt, fighters) {
      const t = U.uTime.value; water.update(t); step += dt
      for (let i = 0; i < 2; i++) { const f = fighters[i]; if (f) stand[i].set(f.x, Math.max(0, f.y), 0); else stand[i].y = 9 }
      if (step > .22) { step = 0; for (const f of fighters) if (f.y < .05 && Math.abs(f.vx || 0) > .012) water.splash(f.x - Math.sign(f.vx) * .18, .1, t, false) }
    },
    ripple(x, z, power) { const t = U.uTime.value; water.splash(x, z, t, true, 0, .3 * power); if (power > .6) water.splash(x + .3, z + .2, t + .05, true, 1.2, .5) },
    still() { for (let i = 0; i < 12; i++) water.splash(0, 0, -50) }, dispose() { if (!reflection) target.dispose(); material.dispose(); base.dispose(); mask.dispose(); if (on) { cool.dispose(); hot.dispose() } },
  }
}
