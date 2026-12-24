// The machines the finishers need: a drop hammer with its pedal, a round window for a furnace door, a crane hook with a mould. Built from code at true size, shown only while a scene uses them.
// All of them stand in scene space inside one group, so a mirrored scene has mirrored machines.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp, smooth } from '../math.js'

const NOISE = /* glsl */`
float mh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float mn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(mh(i), mh(i + vec3(1,0,0)), f.x), mix(mh(i + vec3(0,1,0)), mh(i + vec3(1,1,0)), f.x), f.y), mix(mix(mh(i + vec3(0,0,1)), mh(i + vec3(1,0,1)), f.x), mix(mh(i + vec3(0,1,1)), mh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float mf(vec3 p) { return mn(p) * .55 + mn(p * 2.3 + 7.1) * .28 + mn(p * 5.1 + 3.7) * .17; }`
/* worked iron: cast skin, rubbed edges, oil and rust. heat: 0 cold, 1 white hot. cast: how rough the skin of the casting is */
export function iron({ color = 0x55534f, rough = .5, metal = .85, rust = .3, cast = 1, scale = 1, heat = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }), u = m.userData.u = { uRust: { value: rust }, uHeat: { value: heat }, uCast: { value: cast }, uSize: { value: scale } }
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOre;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOre = position;\n#ifdef USE_INSTANCING\nvOre += instanceMatrix[3].xyz;\n#endif')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOre; uniform float uRust, uHeat, uCast, uSize;${NOISE}\nfloat ore(vec3 p) { return mn(p * 46.) * .5 + mn(p * 120.) * .3 + mf(p * 9.) * .9; }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 op = vOre * uSize; float big = mf(op * 1.7), mid = mf(op * 7.), dots = mn(op * 60.), eaten = smoothstep(.60 - uRust * .34, .74 - uRust * .2, big * .6 + mid * .4) * uRust; diffuseColor.rgb *= .62 + .62 * mid; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .092, .045) * (.5 + dots), clamp(eaten * 1.3, 0., .92)); float oil = smoothstep(.56, .70, mf(op * 2.6 + 11.)); diffuseColor.rgb *= 1. - oil * .55;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (mid - .5) * .5 + eaten * .4 - oil * .22, .16, 1.);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - eaten * .85;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float h = ore(op) * uCast * .0011 / uSize; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1), hx = dFdx(h), hy = dFdy(h); vec3 g = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - g); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float q = clamp(uHeat * 1.45 - (1. - mid) * .5, 0., 1.5); totalEmissiveRadiance += vec3(3.2, .55, .06) * q * q * q + vec3(1.8, 1.2, .4) * max(q - .95, 0.) * 3.; }') }
  m.customProgramCacheKey = () => 'iron'; return m
}
const box = (w, h, d, x = 0, y = 0, z = 0, r = .012) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z)
const rod = (r, l, x, y, z, axis = 'y', r2 = r, seg = 28) => { const g = new THREE.CylinderGeometry(r2, r, l, seg); if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z) }
const dome = (r, x, y, z, axis = 'x', way = -1) => { const g = new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .62, 1); if (axis === 'x') g.rotateZ(-way * Math.PI / 2); if (axis === 'z') g.rotateX(way * Math.PI / 2); return g.translate(x, y, z) }
const join = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q }), false)
const part = (geos, mat) => { const m = new THREE.Mesh(Array.isArray(geos) ? join(geos) : geos, mat); m.castShadow = m.receiveShadow = true; return m }

// a foot pedal on a plate, with the rod that runs away to the machine. foot: 0 up, 1 down
export class Pedal {
  constructor() {
    const bright = iron({ color: 0x7d7a74, rough: .34, rust: .2, cast: .7 }), dark = iron({ color: 0x43413e, rough: .62, rust: .5, cast: 1.6 }); this.group = new THREE.Group(); this.group.visible = false; this.group.name = 'pedal'
    this.leaf = part([box(.30, .032, .17, 0, .0, -.02, .012), ...[-.10, -.05, 0, .05, .10].map((x) => box(.014, .012, .15, x, .02, -.02, .003)), box(.05, .035, .16, 0, -.004, -.17, .01)], bright); this.leaf.position.set(0, .13, .10)
    this.group.add(this.leaf, part([box(.46, .03, .56, 0, .015, 0, .008), box(.05, .15, .06, .14, .09, -.15, .01), box(.05, .15, .06, -.14, .09, -.15, .01), rod(.016, .34, 0, .13, -.15, 'x', .016, 14), rod(.014, 1.6, 0, .06, -.95, 'z', .014, 12), ...[[-.19, .24], [.19, .24], [-.19, -.24], [.19, -.24]].map(([x, z]) => dome(.016, x, .03, z, 'y', 1))], dark)); this.press(0)
  }
  press(k) { this.foot = k; this.leaf.rotation.x = .30 - k * .34; this.leaf.position.y = .125 - k * .055 }
}

/* the drop hammer: a ram between two posts over an anvil. top: how high the ram hangs over the anvil */
export class Hammer {
  constructor({ at = [0, 0, 0], anvil = .72, top = 1.55 } = {}) {
    this.group = new THREE.Group(); this.group.visible = false; this.group.name = 'hammer'; this.group.position.set(...at); this.at = at; this.anvil = anvil; this.top = top; this.y = top; this.v = 0; this.falling = false; this.foot = 0
    const dark = iron({ color: 0x43413e, rough: .62, rust: .45, cast: 1.6 }), bright = this.bright = iron({ color: 0x7d7a74, rough: .34, rust: .18, cast: .7 }), P = [], W = .86
    for (const e of [1, -1]) { P.push(box(.30, 3.9, .42, e * W, 1.95, 0, .035), box(.10, 3.0, .20, e * (W - .19), 2.2, 0, .012), box(.62, .22, .74, e * W, .11, 0, .03)); for (let i = 0; i < 6; i++) for (const z of [.13, -.13]) P.push(dome(.028, e * W + z * .6, .9 + i * .52, .21, 'z', 1), dome(.028, e * W + z * .6, .9 + i * .52, -.21, 'z', -1)); for (const z of [.24, -.24]) for (const x of [.18, -.18]) P.push(rod(.036, .06, e * W + x, .25, z, 'y', .036, 6)) }
    P.push(box(2.3, .42, .62, 0, 3.98, 0, .05), rod(.24, .9, 0, 4.6, 0, 'y', .24, 36), rod(.29, .10, 0, 4.22, 0, 'y', .29, 36), rod(.29, .10, 0, 5.02, 0, 'y', .29, 36)); this.frame = part(P, dark)
    const A = [box(1.02, anvil - .16, .92, 0, (anvil - .16) / 2, 0, .04), box(1.18, .16, 1.06, 0, .08, 0, .03)]; this.block = part(A, dark); this.die = part([box(.92, .16, .80, 0, anvil - .08, 0, .018)], bright)
    const R = [box(1.24, .62, .74, 0, .52, 0, .03), box(.96, .22, .80, 0, .11, 0, .02), box(.20, .52, .52, .68, .52, 0, .02), box(.20, .52, .52, -.68, .52, 0, .02), rod(.075, 2.6, 0, 2.1, 0, 'y', .075, 24)]; for (const e of [1, -1]) for (let i = 0; i < 4; i++) R.push(rod(.034, .05, -.42 + i * .28, .60, e * .385, 'z', .034, 6)); this.ram = part(R, bright)
    this.pedal = part([box(.30, .035, .17, 0, .02, 0, .012), box(.035, .035, .50, .0, .0, -.30, .01), ...[-.09, -.03, .03, .09].map((x) => box(.012, .012, .15, x, .042, 0, .003))], bright); this.pedal.position.set(-1.02, .17, .74); this.group.add(this.frame, this.block, this.die, this.ram, this.pedal); this.place()
  }
  place() { this.ram.position.y = this.anvil + Math.max(0, this.y); this.pedal.rotation.z = 0; this.pedal.position.y = .17 - this.foot * .075; this.pedal.rotation.x = -this.foot * .12 }
  raise(k = 1) { this.y = this.top * k; this.v = 0; this.falling = false; this.place() }
  drop() { if (!this.falling) { this.falling = true; this.v = 0 } }
  // stop: how high something keeps the ram
  update(dt, stop = 0) { if (this.falling && dt > 0) { this.v -= 26 * dt; this.y += this.v * dt; if (this.y < stop) { this.y = stop; const hit = this.v; this.v = Math.abs(hit) > 1.2 ? -hit * .10 : 0; if (this.v === 0) this.falling = false; this.place(); return hit } } this.place(); return 0 }
}

// thick glass with the fire behind it, and the shadow of whoever beats on it. uHand: x, y, turn, how close; uHead: x, y, -, how close
const glass = (size) => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 1 }, uHand: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, uHead: { value: new THREE.Vector4(0, 0, .5, 0) }, uSoot: { value: 0 }, uR: { value: size } }, vertexShader: 'varying vec2 v; void main() { v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform float uT, uK, uSoot, uR; uniform vec4 uHand[2], uHead;${NOISE}
      float cap(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
      float palm(vec2 p, vec4 h, float e) { p -= h.xy; p.x *= e; float c = cos(h.z), s = sin(h.z); p = mat2(c, -s, s, c) * p; float d = length(p * vec2(1., .92)) - .040; for (int i = 0; i < 4; i++) { float a = float(i) - 1.5; d = min(d, cap(p, vec2(a * .019, .030), vec2(a * .034, .094 - abs(a) * .010), .0085)); } d = min(d, cap(p, vec2(-.028, -.004), vec2(-.074, .036), .0105)); return min(d, cap(p, vec2(0., -.03), vec2(.01, -.2), .026)); }
      void main() { float n = mf(vec3(v * 7. + vec2(0., -uT * 2.4), uT * .7)), far = mf(vec3(v * 3. + vec2(0., -uT * 1.2), 4.)); float k = .55 + n * .7 + far * .35; float d = 1.; for (int i = 0; i < 2; i++) if (uHand[i].w > .01) { float q = palm(v, uHand[i], i == 0 ? 1. : -1.), soft = mix(.075, .006, uHand[i].w); d *= mix(1., smoothstep(-soft * .3, soft, q), smoothstep(0., .25, uHand[i].w)); }
        float hd = length((v - uHead.xy) * vec2(1.25, 1.)) - .085, body = cap(v, uHead.xy + vec2(0., -.16), uHead.xy + vec2(0., -.5), .13), hs = mix(.14, .02, uHead.w); d *= mix(1., smoothstep(-hs * .4, hs, min(hd, body)), smoothstep(0., .3, uHead.w) * .92);
        float r = length(v) / uR, grime = smoothstep(.55, 1.05, r + (mn(vec3(v * 30., 1.)) - .5) * .35); vec3 c = (vec3(4.6, 1.35, .22) * k * k + vec3(2.6, 1.9, .8) * max(k - 1.05, 0.) * 3.) * uK; c *= mix(.035, 1., d); c *= 1. - grime * .8; c *= 1. - uSoot * smoothstep(.2, .8, n); gl_FragColor = vec4(c, 1.); }` })
// a round window for a furnace door: iron ring, bolts, glass. It looks along +z
export class Porthole {
  constructor(r = .30) {
    this.group = new THREE.Group(); this.group.visible = false; this.group.name = 'porthole'; this.glass = glass(r); const w = r + .15, P = [new THREE.LatheGeometry([[w, -.10], [w, .05], [w - .04, .09], [r + .03, .09], [r, .075], [r - .02, .035], [r - .02, -.10]].map(([x, y]) => new THREE.Vector2(x, y)), 72).rotateX(Math.PI / 2)]
    for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * Math.PI * 2; P.push(dome(.024, Math.cos(a) * (r + .08), Math.sin(a) * (r + .08), .088, 'z', 1)) } P.push(box(.10, .20, .07, -w - .02, 0, .02, .012), rod(.026, .26, -w - .05, 0, .05, 'y', .026, 16), box(.12, .06, .06, w + .03, 0, .03, .012))
    const pane = new THREE.Mesh(new THREE.CircleGeometry(r, 48), this.glass); pane.position.z = .012; this.group.add(part(P, iron({ color: 0x6b675f, rough: .44, rust: .34, cast: 1.1 })), pane)
  }
  update(real, heat = 1) { this.glass.uniforms.uT.value += real; this.glass.uniforms.uK.value = heat }
}

export class Crane {
  constructor({ at = [0, 0, 0] } = {}) {
    this.group = new THREE.Group(); this.group.visible = false; this.group.name = 'crane'; this.group.position.set(...at); this.at = at; const bright = this.bright = iron({ color: 0x77746d, rough: .38, rust: .25 }), dark = iron({ color: 0x3d3a36, rough: .7, rust: .5, cast: 1.8 }), curve = new THREE.CatmullRomCurve3([[0, .30, 0], [0, .17, 0], [.075, .08, 0], [.085, -.03, 0], [.02, -.115, 0], [-.07, -.09, 0], [-.098, -.01, 0], [-.088, .03, 0]].map((p) => new THREE.Vector3(...p)))
    this.hook = new THREE.Group(); this.hook.add(part([new THREE.TubeGeometry(curve, 40, .024, 12), box(.20, .26, .13, 0, .40, 0, .03), rod(.085, .15, 0, .44, 0, 'z', .085, 24), new THREE.SphereGeometry(.024, 12, 8).translate(-.088, .03, 0)], bright)); this.group.add(this.hook)
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const u = i / 16 * Math.PI * 2; return new THREE.Vector3(Math.cos(u) * .030, Math.sin(u) * .040 + Math.sign(Math.sin(u)) * .012, 0) }), true), 24, .0105, 8, true); this.links = new THREE.InstancedMesh(g, bright, 90); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1); for (let i = 0; i < 90; i++) { q.setFromAxisAngle(up, i % 2 ? Math.PI / 2 : 0); M.compose(new THREE.Vector3(0, .60 + i * .083, 0), q, one); this.links.setMatrixAt(i, M) } this.links.frustumCulled = false; this.links.castShadow = true; this.hook.add(this.links)
    this.box = part([box(1.55, .46, .10, 0, .23, .52, .02), box(1.55, .46, .10, 0, .23, -.52, .02), box(.10, .46, 1.0, .74, .23, 0, .02), box(.10, .46, 1.0, -.74, .23, 0, .02), ...[-.5, 0, .5].flatMap((x) => [box(.07, .44, .06, x, .23, .59, .01), box(.07, .44, .06, x, .23, -.59, .01)]), rod(.04, .22, .88, .28, 0, 'x', .04), rod(.04, .22, -.88, .28, 0, 'x', .04)], dark); this.sand = part([box(1.42, .30, .98, 0, .20, 0, .05)], iron({ color: 0x2a2019, rough: .95, metal: 0, rust: 0, cast: 5, scale: 1.4 })); this.group.add(this.box, this.sand)
  }
  move(x, y, z = 0) { this.hook.position.set(x, y, z) }
}
// The workers who stand between the camera and a machine are not there while a scene needs the view: switched at a hard cut only. Gives back what brings them back
export function clearing(world, [x0, x1], [z0, z1]) {
  let crowd = null; world.stage.group?.traverse?.((o) => { crowd ||= o.userData.crowd }); if (!Array.isArray(crowd?.people)) return () => {}
  const gone = crowd.people.filter((m) => m.x > x0 && m.x < x1 && m.z > z0 && m.z < z1); for (const m of gone) m.y -= 60; return () => { for (const m of gone.splice(0)) m.y += 60 }
}
// shows machines while a scene runs: stand in the scene, mirrored with it
export function stand(s, list) {
  const root = new THREE.Group(); root.name = 'machines'; for (const m of list) { m.group.visible = true; root.add(m.group) } s.world.scene?.add(root); const place = () => { root.position.x = s.x; root.scale.x = s.face }; place()
  return { root, place, off() { root.removeFromParent(); for (const m of list) m.group.visible = false } }
}
void clamp; void smooth
