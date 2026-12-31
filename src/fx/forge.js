// What comes down from the crane: the chain somebody hauls on, the casting that hangs from it red-hot, its light on the place where it will strike, and the lumps it breaks into.
// Real shapes, lit by the lamps of the stage, and only drawn while there is something to see. Their fire, dust and sparks come from the layers of the blows (index.js).
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE, LIT } from './glsl.js'
import { quad } from './pool.js'
import { Oval } from './steel.js'
import { WISP, BURST, FLAME } from './smoke.js'
import { SHOCK, PUNCH, BREATH } from './warp.js'
import { CORE } from './flash.js'
import { BURN } from './marks.js'
import { SOOT, ASH, STEAM } from './matter.js'
import { clamp, lerp, smooth } from '../math.js'

const CASTINGS = 4, LUMPS = 42, LINKS = 44, TAIL = 22, PITCH = .108, SIZE = 2.7, HIGH = 5.4, DOWN = 13, GLOW = [1, .47, .15]          // LINKS: of each chain that hangs down to a hand, TAIL: of the one a casting hangs on. DOWN: steps in which it is let down from the crane
const VERT = HEAD + SHARED + /* glsl */`
in vec4 iFade; out vec3 vN, vPos, vAt, vOwn; flat out vec4 vFade;
void main() { vec4 p = instanceMatrix * vec4(position, 1.); vN = mat3(instanceMatrix) * normal; vPos = p.xyz; vAt = position; vOwn = normal; vFade = iFade; gl_Position = projectionMatrix * viewMatrix * p; }`
// iron out of the fire: a rough black crust, and it glows where the scale has sprung off and in the cracks, brightest in the middle of its sides, because edges cool first. iFade: how dirty, heat, seed
const FRAG = HEAD + SHARED.split('\n')[1] + HEAT + NOISE + LIT + /* glsl */`
in vec3 vN, vPos, vAt, vOwn; flat in vec4 vFade; out vec4 o;
void main() {
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vPos); if (dot(n, eye) < 0.) n = -n; float seed = vFade.z * 37., heat = vFade.y;
  vec2 q = abs(vOwn.y) > .7 ? vAt.xz : abs(vOwn.x) > abs(vOwn.z) ? vAt.zy : vAt.xy; float worn = fbm(q * GRAIN + seed), fine = noise(q * GRAIN * 5.3 + seed * 2.), scale = smoothstep(.33, .64, worn + (fine - .5) * .26);
  float bits = fbm(q * GRAIN * 2.3 + seed * 1.7), crust = smoothstep(.37, .49, bits + (worn - .5) * .62);
#ifndef PLATE
  vec2 w = q * GRAIN * 7.; n = normalize(n + (vec3(noise(w + seed), noise(w + 31.7), noise(w * 1.3 + 57.1)) - .5) * mix(.30, .70, crust));          // cast in sand
  const float RAW = .22;          // and it mirrors next to nothing
#elif defined(FLAG)
  const float RAW = .3;          // stone mirrors little
#else
  const float RAW = 1.;
#endif
  vec3 r = normalize(mix(n, reflect(-eye, n), RAW)), base = mix(vec3(.30, .29, .28), vec3(.105, .072, .054), clamp(vFade.x * (.45 + scale * .6), 0., 1.)), room = mix(uGround, uSky, r.y * .5 + .5) * .45 + (uLampCol[1] * .24 * pow(max(dot(r, uLampDir[1]), 0.), 3.) + uLampCol[2] * .30 * pow(max(dot(r, uLampDir[2]), 0.), 4.)) * (.3 + .7 * RAW);
#ifdef PLATE
  // tread plate: bars that lie crosswise. Only its torn sides glow, and they eat their way in a little
  vec2 g = vAt.xz * 17., cell = floor(g), f = fract(g) - .5, d = (mod(cell.x + cell.y, 2.) < 1. ? vec2(f.x + f.y, f.y - f.x) : vec2(f.x - f.y, f.x + f.y)) * .707; float bar = smoothstep(.17, .09, abs(d.y)) * smoothstep(.50, .38, abs(d.x)) * step(.7, abs(vAt.y) * 40.);
  vec2 rim = HALF - abs(vAt.xz); float open = min(rim.x, rim.y * 1.6 + .035) + (fine - .5) * .05 + (worn - .5) * .07; heat *= smoothstep(.115, .0, open);
#ifdef FLAG
  // in a place without a steel floor: a slab of old stone, split across once, with moss that grows in from the joints
  float split = abs(vAt.z - (fract(seed * 1.7) - .5) * .34 - (worn - .5) * .16 - vAt.x * .22), joint = smoothstep(.016, .004, split), moss = smoothstep(.10, .0, open - (bits - .36) * .34) * step(.5, vOwn.y); n = normalize(n + (vec3(noise(vAt.xz * 34. + seed), .5, noise(vAt.xz * 34. + 31.7)) - .5) * .55);
  base = mix(mix(vec3(.105, .100, .086), vec3(.190, .180, .152), worn), vec3(.058, .076, .022) * (.7 + fine * .8), moss * .85) * (.72 + .5 * fine) * (1. - joint * .8);
#else
  base = mix(base, vec3(.17, .16, .15), .5) * (.60 + bar * .62);
#endif
#endif
  vec3 near = min(lit(vPos, n, .15), vec3(5.)) * .085, c = base * (room + near / (1. + 1.6 * max(near.x, max(near.y, near.z)))), gleam = shine(vPos, n, eye, 30.) * base * .22 * RAW; gleam /= 1. + .7 * max(gleam.x, max(gleam.y, gleam.z));
#ifdef CASTING
  float side = max(abs(vAt.x) / .40, abs(vAt.z) / .30), rim = smoothstep(.62, 1.02, side) * smoothstep(.02, .12, vAt.y) * .8 + smoothstep(.55, .80, vAt.y) * .55; heat *= mix(1.06, .70, rim) * mix(1., 1.12, smoothstep(.25, .0, vAt.y));
#endif
#ifdef PLATE
  float h = heat * mix(1.0, .42, scale) * (.86 + .28 * fine), crack = smoothstep(.05, .0, abs(worn - .47)) * heat; h = max(h, crack * 1.25);
#else
  float h = heat * mix(.84 + .24 * fine, .20 + .20 * fine, crust), crack = smoothstep(.075, .0, abs(bits - .50)) * smoothstep(.36, .62, fbm(q * GRAIN * .9 + seed + 11.)) * heat; h = max(h, crack * crack * .92);
#endif
  o = vec4((c + gleam) * (1. - .7 * min(h * 1.2, 1.)) + glow(h) * h * (1.0 + 4.6 * h * h * h), 1.);
}`
// the light of the hot iron on the floor below it, in the shape of the iron: so scratches and wet places show in it, and one sees exactly how far it reaches. The nearer it comes, the smaller and harder it is
const FLOOR_V = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iSpot, iHow; out vec2 vAt; flat out vec4 vHow;
void main() { vAt = at * 2.4; vHow = iHow; if (iHow.x <= .004) { gl_Position = GONE; return; } gl_Position = projectionMatrix * viewMatrix * vec4(iSpot.x + vAt.x * iSpot.z, .007, iSpot.y + vAt.y * iSpot.w, 1.); }`
const FLOOR_F = HEAD + SHARED.split('\n')[1] + HEAT + NOISE + /* glsl */`
in vec2 vAt; flat in vec4 vHow; out vec4 o;
void main() {
  vec2 q = abs(vAt); float soft = mix(.95, .16, vHow.y), edge = (noise(vAt * 2.6 + vHow.z * 19.) - .5) * .30, d = length(max(q - .78, 0.)) + min(max(q.x, q.y) - .78, 0.) * .4 + edge, pool = smoothstep(soft, -.20, d - .10), far = exp(-dot(vAt, vAt) * .9) * .20;
  float flick = .86 + .28 * noise(vec2(uClock.x * 13., vHow.z * 31.)), h = vHow.x * (pool * (.80 + .20 * noise(vAt * 7. + uClock.x * .7)) + far) * smoothstep(2.4, 1.7, max(q.x, q.y));
  o = vec4(glow(clamp(.30 + h * .62, 0., 1.05)) * h * flick * 5.6, 0.);
}`

// a die of cast iron: wide below, a collar and an eye on top. Eight corners on every height, flat sides
function casting() {
  const rings = [[.0, .33, .23], [.045, .40, .30], [.20, .40, .30], [.27, .345, .255], [.60, .315, .235], [.665, .26, .19], [.68, .13, .115], [.77, .11, .10]], v = [], corner = (x, z, c) => [[x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c], [-x + c, z]]
  const at = rings.map(([y, x, z]) => corner(x, z, Math.min(x, z) * .30).map(([a, b]) => [a, y, b])), tri = (...p) => p.forEach((q) => v.push(...q))
  for (let i = 0; i + 1 < at.length; i++) for (let k = 0; k < 8; k++) { const a = at[i][k], b = at[i][(k + 1) % 8], c = at[i + 1][(k + 1) % 8], d = at[i + 1][k]; tri(a, b, c, a, c, d) }
  for (const [ring, y] of [[at[0], 0], [at.at(-1), rings.at(-1)[0]]]) for (let k = 0; k < 8; k++) tri(ring[k], ring[(k + 1) % 8], [0, y, 0])
  const eye = new THREE.TorusGeometry(.075, .026, 7, 18).translate(0, .84, 0).toNonIndexed(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals()
  const join = (k) => new THREE.Float32BufferAttribute([...g.attributes[k].array, ...eye.attributes[k].array], 3), out = new THREE.BufferGeometry(); out.setAttribute('position', join('position')); out.setAttribute('normal', join('normal')); g.dispose(); eye.dispose(); return out
}
// a torn lump: about one metre across, so its size is the scale of its place. Round enough to be a piece of slag and not a cut stone: its corners share their normals
export function lump() {
  const g = new THREE.IcosahedronGeometry(.5, 2), p = g.attributes.position, sum = new Map(), key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .80 + .30 * Math.sin(x * 9.1 + z * 5.3 + 1.7) * Math.cos(y * 7.7 - x * 3.1); p.setXYZ(i, x * k * 1.18, y * k * .78, z * k) }
  g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const s = sum.get(key(i)) || [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); sum.set(key(i), s) }
  for (let i = 0; i < p.count; i++) { const [x, y, z] = sum.get(key(i)), k = 1 / Math.hypot(x, y, z); n.setXYZ(i, lerp(x * k, n.getX(i), .25), lerp(y * k, n.getY(i), .25), lerp(z * k, n.getZ(i), .25)) }
  return g
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), V = new THREE.Vector3(.12, .2, 1), E = new THREE.Euler()

// so many pieces of one shape, all in one call. Its `fade` says for each: how dirty, heat, seed
export function irons(shared, g, n, grain, name, defines) {
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: shared, side: THREE.DoubleSide, defines: { GRAIN: grain.toFixed(1), ...defines } }), n), f = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('iFade', f); m.fade = f; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = true; m.visible = false; m.name = name; m.count = 0; return m
}

export class Forge {
  constructor(shared) {
    this.iron = irons(shared, casting(), CASTINGS, 5.5, 'fx casting', { CASTING: 1 }); this.lumps = irons(shared, lump(), LUMPS, 2.6, 'fx lumps'); this.links = irons(shared, new THREE.TubeGeometry(new Oval(), 14, .0056, 6, true), LINKS * 2 + CASTINGS * TAIL, 60, 'fx crane chain')
    const g = new THREE.InstancedBufferGeometry(), b = quad(); g.setIndex(b.index); g.setAttribute('at', b.attributes.at); this.spot = new THREE.InstancedBufferAttribute(new Float32Array(CASTINGS * 4), 4).setUsage(THREE.DynamicDrawUsage); this.how = new THREE.InstancedBufferAttribute(new Float32Array(CASTINGS * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iSpot', this.spot); g.setAttribute('iHow', this.how); g.instanceCount = CASTINGS
    this.floor = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FLOOR_V, fragmentShader: FLOOR_F, uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }))
    this.floor.frustumCulled = false; this.floor.renderOrder = 4; this.floor.name = 'fx casting light'; this.floor.visible = false; this.floor.layers.set(3); this.meshes = [this.iron, this.lumps, this.links, this.floor]
    this.place = Array.from({ length: CASTINGS }, () => ({ id: null, x: 0, heat: 0, tight: 0, wide: .4, left: 0, fire: 0, seed: 0 })); this.bits = Array.from({ length: LUMPS }, () => ({ left: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, b: 0, va: 0, vb: 0, size: .1, heat: 1, cool: .5, seed: 0, rest: false })); this.next = 0; this.n = this.m = 0
  }
  begin() { this.n = this.m = 0 }
  // one link from a to b, every other one turned by a quarter
  link(ax, ay, az, bx, by, bz, i, heat) {
    if (this.m >= this.links.instanceMatrix.count) return; X.set(bx - ax, by - ay, bz - az); const l = X.length() || 1; X.divideScalar(l); Z.crossVectors(X, V).normalize(); Y.crossVectors(Z, X); if (i % 2) { P.copy(Y); Y.copy(Z); Z.copy(P).negate() }
    M.makeBasis(X, Y, Z); M.scale(S.set(SIZE * l / PITCH, SIZE, SIZE)); M.setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); this.links.setMatrixAt(this.m, M); this.links.fade.setXYZW(this.m++, .75, heat, .3, 0)
  }
  // the die at a height, slightly turned, on its chain. torn: how far the upper end has run up since the catch has opened, below 0 as long as it holds
  hang(x, y, z, turn, lean, heat, seed, torn) {
    if (this.n >= CASTINGS) return; M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, turn, lean)), S.setScalar(1)); this.iron.setMatrixAt(this.n, M); this.iron.fade.setXYZW(this.n++, .9, heat, seed, 0)
    let ax = x - lean * .9, ay = y + .90, az = z; for (let i = 0; i < (torn < 0 ? TAIL : 4) && ay < HIGH; i++) { const w = torn < 0 ? -lean * PITCH : Math.sin(i * 1.7 + y * 2.3 + seed * 9) * .035 * (i + 1), bx = ax + w, by = ay + PITCH * .97, bz = az + (torn < 0 ? 0 : w * .6); this.link(ax, ay, az, bx, by, bz, i, heat * Math.max(0, 1 - i / 5) * .8); ax = bx; ay = by; az = bz }
    if (torn < 0) return; ay = 3.6 + torn; for (let i = 0; i < TAIL - 4 && ay < HIGH; i++) { const w = Math.sin(i * .9 - torn * 5 + seed * 9) * .05 * Math.max(0, 1 - i / 12), bx = x - lean + w, by = ay + PITCH; this.link(ax = x - lean + w * .7, ay, z, bx, by, z, i, heat * Math.max(0, .5 - i / 6)); ay = by }
  }
  toss(x, y, z, vx, vy, vz, size, heat, r) { const q = this.bits[this.next]; this.next = (this.next + 1) % LUMPS; Object.assign(q, { left: 2.0 + r() * 1.4, x, y, z, vx, vy, vz, a: r() * 6.283, b: r() * 6.283, va: (r() - .5) * 26, vb: (r() - .5) * 20, size, heat, cool: .55 + r() * .45 + .03 / size, seed: r(), rest: false }) }
  // they fly, knock on the floor, roll out and go dark. land(q, hard): one has touched the floor
  move(dt, land) {
    let n = 0; for (const q of this.bits) {
      if (q.left <= 0) continue; q.left -= dt; const low = q.size * .33; q.heat *= Math.exp(-dt * q.cool); if (!q.rest) {
        q.vy -= 13 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.a += q.va * dt; q.b += q.vb * dt
        if (q.y < low) { q.y = low; const hard = -q.vy; if (hard > .9) { land(q, hard); q.vy = hard * .26; q.vx *= .58; q.vz *= .58; q.va *= .5; q.vb *= .4 } else { const k = Math.exp(-dt * 9); q.vy = 0; q.vx *= k; q.vz *= k; q.va *= k; q.vb *= k; if (Math.abs(q.vx) + Math.abs(q.vz) < .03) q.rest = true } }
      }
      const s = q.size * smooth(0, .45, q.left); if (s < 1e-3) continue; M.compose(P.set(q.x, q.y, q.z), Q.setFromEuler(E.set(q.a, q.b, 0)), S.setScalar(s)); this.lumps.setMatrixAt(n, M); this.lumps.fade.setXYZW(n++, .85, q.heat, q.seed, 0)
    }
    this.lumps.count = n; this.lumps.visible = n > 0; if (n) this.lumps.instanceMatrix.needsUpdate = this.lumps.fade.needsUpdate = true
  }
  flush() {
    for (const [m, n] of [[this.iron, this.n], [this.links, this.m]]) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = m.fade.needsUpdate = true }
    let on = false; this.place.forEach((q, i) => { this.spot.setXYZW(i, q.x, 0, q.wide, .34); this.how.setXYZW(i, q.heat, q.tight, q.seed, 0); on ||= q.heat > .004 }); if (on || this.floor.visible) this.spot.needsUpdate = this.how.needsUpdate = true; this.floor.visible = on
  }
  clear() { this.n = this.m = 0; for (const q of this.bits) q.left = 0; for (const q of this.place) { q.id = null; q.heat = q.left = 0 } for (const m of this.meshes) m.visible = false }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); m.dispose?.(); m.removeFromParent() } }
}

// The part that knows the fight: who holds a chain, what hangs over whom, where it has struck
export function createForge(iron, { smoke, sparks, stones, flash, warp, marks, out, light, r, few, low }) {
  const bell = out.bell, round = () => r() * 6.283, wisp = { drag: 2.2, lift: .9, grow: 3, from: 1, near: 0, flip: false }, flame = { drag: 2.4, lift: 1.4, grow: 3.4, from: 1, long: 1.5, flip: false }, puff = { drag: 4.2, lift: .7, grow: 6, from: 1, near: 0, flip: false }
  // the two chains. low: how far the lower end is above the hand, up: how fast it goes away again, x: where it hangs from
  const chains = [0, 1].map(() => ({ on: false, seen: 9, out: HIGH, up: 0, x: 0, sway: 0, hand: [0, 0, 0], old: 0, tail: 0, vt: 0, jerk: 0, time: 0 })), shown = [], falling = []; let many = 0          // falling: what is in the air in this picture
  const spot = (id) => { let q = iron.place.find((p) => p.id === id); if (!q) { q = iron.place.find((p) => p.id === null && p.heat < .05) || iron.place.reduce((a, b) => (a.heat < b.heat ? a : b)); Object.assign(q, { id, heat: 0, tight: 0, left: 0, fire: 0, seed: r() }) } return q }

  const forge = {
    // somebody has hold of the chain: hand is where, once per picture. Not called any more: they let go
    haul(side, hand) { const q = chains[side]; if (!q.on) { q.on = true; q.out = q.out < HIGH ? q.out : 2.4; q.up = 0; q.x = hand[0]; q.old = hand[1]; q.tail = q.vt = 0 } q.seen = 0; for (let i = 0; i < 3; i++) q.hand[i] = hand[i] },
    // the haul itself: the catch of the crane opens
    loose(side, x) { const q = chains[side]; q.jerk = 1; const h = q.hand; for (let i = 0; i < 26 * few; i++) sparks.add(h[0] + bell() * .03, h[1] + .1 + r() * 1.3, h[2] + .03, bell() * 1.6, .4 - r() * 3.4, bell() * 1.2, .12 + r() * r() * .4, .0012 + r() ** 3 * .003, 3, .020, .8 + r() * .25); for (let i = 0; i < 14; i++) stones.add(h[0] + bell() * .05, h[1] + r() * 1.6, h[2] + bell() * .05, bell() * .7, -r(), bell() * .6, .003 + r() * r() * .008, 1.8, { flat: .15, rust: true, steel: 1 }) },
    // all castings there are: [{ id, x, y, k, fall, wide, hot }], k below 0 as long as it still hangs. once per picture
    fall(list, t) {
      shown.length = 0; for (const s of list) {
        shown.push(s.id); const q = spot(s.id), falls = s.k >= 0, u = falls ? s.k / s.fall : 0, down = clamp(s.age / DOWN), seed = q.seed, ring = Math.exp(-Math.max(0, s.age - DOWN) * .16), y0 = falls ? s.y : s.y + 3.0 * (1 - down) ** 1.7 - (s.age > DOWN ? Math.sin((s.age - DOWN) * .75) * .055 * ring : 0), sway = falls ? 0 : Math.sin(s.age * .34 + seed) * .045 * (.35 + ring); q.x = s.x; q.wide = .40 * lerp(1.15, 1, u); q.tight = falls ? .45 + .55 * u : .15 + .30 * smooth(0, 14, s.age); q.heat = falls ? lerp(.62, 1.05, u * u) : .10 + .52 * smooth(0, 12, s.age)
        const near = clamp(1 - y0 / 3), high = Math.min(y0 + .1, 3); light(s.x, Math.max(.6, high - .25), .50, GLOW, (falls ? 2.0 + 3.2 * near : 1.9) * (s.hot ? 1.2 : 1) * smooth(-2, 8, s.age), 3.6 + near * 1.6, 12, { key: 4300 + s.id % 40, flick: .10 })
        // what springs off it comes down before it does
        q.left += t * (falls ? 90 : 46) * few; while (q.left > 1) { q.left--; const x = s.x + bell() * .34, z = bell() * .24, y = falls ? y0 + r() * 1.2 : y0 + r() * .12; if (!falls && r() < .20) sparks.drop(x, y, z, bell() * .3, -.2 - r(), bell() * .3, 1.2 + r() * .6, .0024 + r() * .0030, .95, 0, 2); else sparks.add(x, y, z, bell() * .4, falls ? -2 - r() * 5 : -.2 - r() * 1.6, bell() * .3, falls ? .14 + r() * .24 : .55 + r() * .35, .0013 + r() ** 3 * .0034, .4, .020, .72 + r() * .32, 0, 0, 6) }
        const f = falling[many++] ||= {}; f.x = s.x + sway; f.y = y0; f.u = u; f.seed = seed; f.lean = falls ? (seed - .5) * .10 * u : sway * 1.1; f.torn = falls ? (s.k * .055) ** 2 * 6 + s.k * .05 : -1; if (!falls) continue
        // the air burns behind it, and stays behind
        q.fire += t * 95 * smooth(.15, .5, u) * few; while (q.fire > 1) { q.fire--; flame.flip = r() < .5; flame.from = r() * 4; const b = bell(), size = .26 + r() * .16; smoke.add(FLAME, s.x + b * .30, s.y + .30 + r() * .85, .26 - Math.abs(b) * .30, -b * .7, -3.2 * u - r(), 0, .16 + r() * .20, size, size * 1.7, 1.57 + b * .30, 0, .20, SOOT[0], SOOT[1], SOOT[2], 2.4 + r() * 1.2, flame) }
        if (!low && t > 0 && r() < t * 40) { wisp.flip = r() < .5; smoke.add(WISP, s.x + bell() * .2, s.y + 1.1, -.12, 0, -2.5, 0, .5 + r() * .4, .16, .50 + r() * .2, round(), bell(), .42, SOOT[0], SOOT[1], SOOT[2], .25, wisp) }
      }
      for (const q of iron.place) if (q.id !== null && !shown.includes(q.id)) { q.id = null; q.left = 0 }
    },
    // it has struck and flies to pieces. on: 'floor', or what else was in its way
    crash({ x, y, id, on, hot }) {
      const p = hot ? 1.15 : 1, floor = on === 'floor', h = Math.max(y, .02), q = iron.place.find((p) => p.id === id); if (q) { q.heat = floor ? 1.15 : .22; if (!floor) q.tight = .1 }          // burst on a body high above the floor, it warns nobody any more: only its last soft light is left there
      const n = low ? 9 : 15; for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, big = i < 5, u = (i + r()) / n; iron.toss(x + s * r() * .30, h + .10 + r() * .60, bell() * .18, s * (.7 + r() * (big ? 1.8 : 3.6)) * p, floor ? 1.2 + r() * (big ? 1.6 : 3.4) * p : -.8 + r() * (big ? 1.4 : 2.6), bell() * 1.4 + .3, big ? .20 + r() * .13 : .055 + r() * .09, .48 + r() * .20, r) }
      for (let i = 0; i < (low ? 10 : 22); i++) { const a = (r() * 2 - 1) * 1.45, v = 2 + r() * r() * 7; sparks.drop(x + bell() * .22, h + .06 + r() * .4, bell() * .15, Math.sin(a) * v, Math.cos(a) * v * .8, bell() * 1.6, .7 + r() * .9, .0030 + r() ** 2 * .0062, 1.08, r() * .02) }
      for (let i = 0; i < (floor ? 230 : 130) * few * p; i++) { const s = r() < .5 ? -1 : 1, a = floor ? r() ** 1.5 * 1.35 + .05 : bell() * 1.5, v = 3 + r() ** 1.6 * (floor ? 25 : 18); sparks.add(x + s * r() * .34, h + r() * .12, bell() * .2, s * Math.cos(a) * v, Math.sin(a) * v, bell() * v * .35, .12 + r() * r() * .75, .0012 + r() ** 3 * .0042, 4 + r() * 4, .012 + r() * .020, .74 + r() * .36, 0, r() * r() * .03) }
      for (const s of [-1, 1]) for (let i = 0; i < (low ? 2 : 4); i++) { puff.flip = s < 0; puff.from = r() * 2 | 0; smoke.add(BURST, x + s * (.18 + r() * .12), h + .08 + r() * .2, -.10 - r() * .15, s * (1.0 + r() * 1.6), .3 + r() * .9, 0, .50 + r() * .40, .20, .60 + r() * .35, s * (1.35 + bell() * .25), 0, .70, ASH[0], ASH[1], ASH[2], i > (floor ? 1 : 0) ? .3 : 2.8, puff) }
      flash.add(CORE, x, h + .12, .20, 0, 1, 0, .05, floor ? .22 : .14, floor ? .46 : .30, 1, 1, .84, .55, .5, bell()); light(x, h + .55, .55, [1, .62, .28], 4.6 * p, 6, 6, { flick: .12 }); light(x, .9, -1.4, GLOW, 7 * p, 7, 3.2, { flick: .14 })
      warp.add(SHOCK, x, h + .2, 0, 0, 1, 0, .16, .25, 1.4, .8 * p); warp.add(PUNCH, x, h + .2, .1, 0, 1, 0, .10, .3, .7, .8); warp.add(BREATH, x, h + .8, -.3, 0, 1, 0, 1.5, .5, 1.0, .9, 1); if (floor) marks.add(BURN, x, bell() * .05, round(), .50, 1.3, 40, .9, 1)
    },
    // once per picture, before the layers go to the card
    update(t, real) {
      iron.begin(); for (let i = 0; i < many; i++) {
        const { x, y, u, seed, lean, torn } = falling[i]; iron.hang(x, y, 0, .35 + seed * .4, lean, .56 + .10 * u, seed, torn)
      }
      many = 0
      chains.forEach((q, i) => {
        q.seen += real * 60; if (q.seen > 2.5) q.on = false; if (!q.on && q.out >= HIGH) return; q.time += t; q.jerk *= Math.exp(-t * 7)
        if (q.on) { q.out += (-.62 - q.out) * (1 - Math.exp(-t * 11)); q.up = 0 } else { q.up += t * 13; q.out += q.up * t }          // it is let down to the hand, and runs up again when the hand is open
        const h = q.hand, v = t > 0 ? clamp((h[1] - q.old) / t, -9, 9) : 0; q.old = h[1]; q.x += (h[0] - q.x) * (1 - Math.exp(-t * 5)); q.vt += (-q.tail * 90 - q.vt * 5 + v * 1.2) * t; q.tail = clamp(q.tail + q.vt * t, -.6, .6)
        const end = h[1] + q.out, first = Math.ceil((end - h[1]) / PITCH), at = (k) => { const y = h[1] + k * PITCH, u = Math.max(0, k * PITCH) / Math.max(HIGH - h[1], .5), low_ = Math.max(0, -k * PITCH), wave = (q.jerk * .07 + (q.on ? 0 : .06)) * Math.sin(k * .55 - q.time * 38) * Math.min(1, Math.abs(k) * .12); P1[0] = lerp(h[0], q.x, u) + wave + low_ * low_ * q.tail * .8 + low_ * q.tail * .35; P1[1] = y; P1[2] = h[2] + .02 + wave * .4; return P1 }
        let [ax, ay, az] = at(first); for (let k = first; k < first + LINKS && ay < HIGH; k++) { const b = at(k + 1), bx = b[0], by = b[1], bz = b[2]; iron.link(ax, ay, az, bx, by, bz, k & 1, 0); ax = bx; ay = by; az = bz }
      })
      for (const q of iron.place) if (q.id === null && q.heat > 0) { q.heat *= Math.exp(-t * 3.4); if (q.heat < .01) q.heat = 0 }
      iron.move(t, (q, hard) => { if (q.size > .09 || r() < .4) { for (let i = 0; i < 3 + hard * 2; i++) sparks.add(q.x, .03, q.z, bell() * 1.6 + q.vx * .3, .4 + r() * hard * .7, bell() * 1.2, .10 + r() * .28, .0013 + r() * .0018, 3, .018, .7 + r() * .3 * q.heat) } if (q.size > .12 && q.heat > .5) { marks.add(BURN, q.x, q.z, round(), q.size * .55, 1, 16, .7, q.heat * .8); if (!low) { wisp.flip = r() < .5; smoke.add(WISP, q.x, .06, q.z - .05, bell() * .2, .7 + r() * .5, 0, .7 + r() * .6, .05, .30 + r() * .2, round(), bell(), .16, STEAM[0], STEAM[1], STEAM[2], 0, wisp) } } })
      iron.flush()
    },
    clear() { many = 0; for (const q of chains) { q.on = false; q.out = HIGH; q.seen = 9; q.jerk = 0 } iron.clear() },
  }
  return forge
}
const P1 = [0, 0, 0]
