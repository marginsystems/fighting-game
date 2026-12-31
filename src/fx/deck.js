// The floor that Bram tears toward himself: a row of tread plates in front of him. Their seams light up while he winds up, then they fold together like a paper, and whoever stands on the last ones comes along.
// The fold ends in front of their feet and never reaches their legs. Where the plates lay is a bed of slag that still glows. Then the fold sinks away, the slag goes cold, and the floor is whole again: that of the stage, which stays as it is under all of it.
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE } from './glsl.js'
import { quad } from './pool.js'
import { irons } from './forge.js'
import { WISP, BURST } from './smoke.js'
import { SHOCK, PUNCH, BREATH } from './warp.js'
import { SOOT, ASH } from './matter.js'
import { clamp, lerp, smooth } from '../math.js'

const PLATES = 10, LONG = .38, DEEP = .92, THICK = .05, START = .42, FLAT = .010, GLOW = [1, .47, .15]          // PLATES: of one side, START: how far in front of his middle the first one begins
const HOLD = .40, SINK = .34, COLD = .9, STACK = .24          // seconds after the pull until the fold sinks, that this takes, and until the last heat is gone. STACK: how long it still is when it is shut, in metres
// the bed under the plates, torn at its rims: crust with fire between the lumps
const BED_V = HEAD + SHARED + /* glsl */`
in vec2 at; in vec4 iSpot, iHow; out vec2 vAt, vSize; flat out vec4 vHow;
void main() { vSize = iSpot.zw; vAt = at * (iSpot.zw + .10); vHow = iHow; if (iHow.x <= .004 || iSpot.z < .01) { gl_Position = GONE; return; } gl_Position = projectionMatrix * viewMatrix * vec4(iSpot.x + vAt.x, .006, iSpot.y + vAt.y, 1.); }`
const BED_F = HEAD + SHARED.split('\n')[1] + HEAT + NOISE + /* glsl */`
in vec2 vAt, vSize; flat in vec4 vHow; out vec4 o;
void main() {
  vec2 p = vAt + vHow.yz * 9., q = vSize - abs(vAt); float rim = min(q.x, q.y) + (fbm(p * 9.) - .5) * .16, solid = smoothstep(-.02, .045, rim); if (solid < .004) discard;
  float lump = fbm(p * 7. + noise(p * 3.) * 1.6), vein = smoothstep(.105, .0, abs(lump - .47)) + smoothstep(.05, .0, abs(fbm(p * 15. + 5.) - .5)) * .5, flick = .84 + .32 * noise(vec2(uClock.x * 9., vHow.y * 31.) + p * 2.), edge = smoothstep(.16, .0, rim + (lump - .5) * .22) * .34;
  float h = clamp((vein * .62 + edge + .10 + .16 * lump) * flick, 0., 1.) * vHow.x; o = vec4(vec3(.030, .024, .021) * (.6 + lump) + glow(h) * h * (1. + 5.5 * h * h), solid * smoothstep(.0, .12, vHow.x + vHow.w));
}`

// one plate: a slab whose short sides are torn. It lies along x, its middle is its place
function plate() {
  const g = new THREE.BoxGeometry(LONG, THICK, DEEP, 2, 1, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (Math.abs(x) > .1) p.setX(i, x + Math.sign(x) * (Math.sin(z * 13.7 + Math.sign(x)) * .008 + Math.sin(z * 31.1 + 2) * .006)); if (Math.abs(z) > DEEP / 2 - .01) p.setZ(i, z + Math.sin(x * 17 + z * 3) * .012) }
  g.computeVertexNormals(); return g
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler()

export class Deck {
  // stone: the stage has no steel floor, so slabs of its own stone come up
  constructor(shared, stone) {
    this.plates = irons(shared, plate(), PLATES * 2, 4.2, 'fx floor plates', { PLATE: 1, HALF: `vec2(${(LONG / 2).toFixed(3)}, ${(DEEP / 2).toFixed(3)})`, ...(stone && { FLAG: 1 }) })
    const g = new THREE.InstancedBufferGeometry(), b = quad(), own = () => new THREE.InstancedBufferAttribute(new Float32Array(16), 4).setUsage(THREE.DynamicDrawUsage); g.setIndex(b.index); g.setAttribute('at', b.attributes.at); this.spot = own(); this.how = own(); g.setAttribute('iSpot', this.spot); g.setAttribute('iHow', this.how); g.instanceCount = 4
    this.bed = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BED_V, fragmentShader: BED_F, uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); this.bed.frustumCulled = false; this.bed.renderOrder = 3; this.bed.name = 'fx floor bed'; this.bed.visible = false; this.bed.layers.set(3)
    this.meshes = [this.plates, this.bed]; this.n = 0; this.beds = [0, 1, 2, 3].map(() => ({ x: 0, wide: 0, deep: DEEP / 2 - .02, heat: 0, crust: 0, seed: .3 }))          // two under his plates, two under the coals (coals.js)
  }
  // another arena has another floor. Both kinds of plates are built once and kept
  get stone() { return 'FLAG' in this.plates.material.defines }
  set stone(on) { const m = this.plates.material; if (on === this.stone) return; if (on) m.defines.FLAG = 1; else delete m.defines.FLAG; m.needsUpdate = true }
  begin() { this.n = 0 }
  put(x, y, z, turn, tilt, roll, heat, seed, long = 1) { if (this.n >= PLATES * 2) return; M.compose(P.set(x, y, z), Q.setFromEuler(E.set(roll, turn, tilt)), S.set(long, 1, 1)); this.plates.setMatrixAt(this.n, M); this.plates.fade.setXYZW(this.n++, .7, heat, seed, 0) }
  flush() {
    const { plates, beds } = this; plates.count = this.n; plates.visible = this.n > 0; if (this.n) plates.instanceMatrix.needsUpdate = plates.fade.needsUpdate = true
    let on = false; beds.forEach((q, i) => { this.spot.setXYZW(i, q.x, 0, q.wide, q.deep); this.how.setXYZW(i, q.heat, q.seed, 1 - q.seed, q.wide > .01 ? q.crust : 0); on ||= q.heat + q.crust > .004 && q.wide > .01 }); if (on || this.bed.visible) this.spot.needsUpdate = this.how.needsUpdate = true; this.bed.visible = on
  }
  clear() { this.n = 0; for (const m of this.meshes) m.visible = false }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); m.dispose?.(); m.removeFromParent() } }
}

// The part that knows the fight: who has his hands in the floor, and who stands on it
export function createDeck(deck, { smoke, sparks, stones, warp, out, light, r, few, low }) {
  const bell = out.bell, puff = { drag: 4.2, lift: .7, grow: 6, from: 1, near: 0, flip: false }, wisp = { drag: 2.2, lift: 1.1, grow: 3, from: 1, near: 0, flip: false }
  // warm: how far the light has run along the seams, t: seconds since the pull, below 0 before it. far: how far the last plates come along, folds: how many fold up in front of them
  const rows = [0, 1].map(() => ({ on: false, seen: 9, x: 0, face: 1, n: 0, warm: 0, t: -1, far: 0, folds: 4, hot: false, seed: 0, left: 0, shut: false, held: false })), { beds } = deck
  const reach = (q, long) => { q.n = Math.min(PLATES, Math.max(3, Math.round((long - START) / LONG))) }, even = (q) => Math.min((q.n - 1) & ~1, Math.max(2, Math.round((q.far + STACK) / LONG / 2) * 2))
  // how far they have come at a time: at once, and wearing off, step by step like the one who stands on them (match.js)
  const come = (q) => (q.t < 0 ? 0 : q.far * (1 - Math.exp(-q.t * 60 * .151)))
  // the ones that fold are as long as it takes for the shut fold to end where it should, whatever the distance
  const piece = (q) => (q.t < 0 ? LONG : (q.far + STACK) / q.folds)

  return {
    // the wind-up, once per picture: k from 0 to 1
    warm(side, x, face, long, k, hot) { const q = rows[side]; if (q.t >= 0 && k < .5) q.on = false; if (!q.on) { Object.assign(q, { on: true, t: -1, warm: 0, far: 0, seed: r(), left: 0, shut: false }) } if (q.t >= 0) return; q.seen = 0; q.x = x; q.face = face; q.hot = hot; reach(q, long); q.warm = Math.max(q.warm, k) },
    // he pulls. Nobody on it: the near half folds up all the same
    pull(side, x, face, long, hot) {
      const q = rows[side]; if (!q.on) Object.assign(q, { on: true, seed: r() }); Object.assign(q, { t: 0, x, face, hot, warm: 1, far: 1.15, shut: false, left: 0 }); reach(q, long); q.folds = even(q); const h = x + face * (START + .06), p = hot ? 1.2 : 1
      for (let i = 0; i < 90 * few * p; i++) { const a = r() ** 1.4 * 1.45, v = 2 + r() ** 1.7 * 15; sparks.add(h + bell() * .10, .04 + r() * .06, bell() * .30, (r() < .30 ? -face : face) * Math.cos(a) * v, Math.sin(a) * v, bell() * v * .4, .10 + r() * r() * .5, .0012 + r() ** 3 * .0036, 4 + r() * 4, .014 + r() * .016, .74 + r() * .32) }
      // both long sides grind along the floor, all the way
      const end = x + face * (START + q.n * LONG); for (let i = 0; i < 170 * few * p; i++) { const u = r(), s = r() < .5 ? 1 : -1, v = 2.5 + r() * 6; sparks.add(lerp(h, end, u), .02 + r() * .02, s * DEEP * .5 + bell() * .02, -face * v, .3 + r() * r() * 3.4, s * r() * 1.4, .10 + r() * .28, .0011 + r() ** 3 * .0028, 3, .022, .70 + r() * .34, 0, r() * .16) }
      for (let i = 0; i < (low ? 8 : 18); i++) { const u = r(); sparks.drop(lerp(h, end, u), .05, bell() * .4, -face * (1 + r() * 3), 1.2 + r() * 2.6, bell() * 1.4, .6 + r() * .8, .0028 + r() ** 2 * .0050, 1.05, r() * .10) }
      for (let i = 0; i < 34 * few; i++) { const u = r(); stones.add(lerp(h, end, u), .03, bell() * .45, -face * r() * 2.6, 1 + r() * 2.8, bell() * 1.2, .004 + r() * r() * .016, 1.8, { flat: .4, rust: true, steel: .6 }) }
      for (let i = 0; i < (low ? 4 : 9); i++) { const u = (i + r()) / 9; puff.flip = r() < .5; puff.from = r() * 2 | 0; smoke.add(BURST, lerp(h, end, u), .08 + r() * .10, -.46 - r() * .12, -face * (.4 + r() * 1.3), .25 + r() * .7, 0, .45 + r() * .4, .16, .46 + r() * .3, bell() * 1.2, 0, .55, ASH[0], ASH[1], ASH[2], i < 2 ? 2.2 : .2, puff) }
      light(h + face * .1, .55, .55, [1, .62, .28], 3.4 * p, 5, 7, { flick: .12 }); light(lerp(h, end, .6), .7, -1.2, GLOW, 5.5 * p, 7, 3.0, { flick: .14 }); warp.add(PUNCH, h, .3, .1, face, .3, 0, .10, .3, .7, .8 * p); warp.add(SHOCK, h, .2, 0, face, .15, 0, .18, .2, 1.3, .7 * p)
    },
    // somebody comes along: they stood `d` metres away and end up `by` metres nearer
    tow(side, d, by) { const q = rows[side]; q.far = Math.max(.35, by); q.folds = even(q) },
    // as long as he has his hands in it, it goes with the steps of the rules, like the one who stands on it: so both hold still when the blow does
    hold(side, steps) { const q = rows[side]; if (q.on && q.t >= 0) { q.t = steps / 60; q.held = true } },
    // once per picture. t: slowed seconds
    update(t, real) {
      deck.begin(); rows.forEach((q, side) => {
        const bed = beds[side]; if (!q.on) { bed.heat = bed.crust = 0; return } const end = HOLD + SINK + COLD
        if (q.t < 0) { q.seen += real * 60; if (q.seen > 2.5) { q.warm -= t * 5; if (q.warm <= 0) { q.on = false; bed.heat = 0; return } } } else { if (q.held) q.held = false; else q.t += t; if (q.t > end) { q.on = false; bed.heat = 0; return } }          // stopped before he could pull: the light goes out again
        const s = come(q), one = piece(q), run = q.folds * one, sink = smooth(HOLD, HOLD + SINK, q.t) ** 1.6, e = clamp(s / run, 0, .985), a = Math.acos(1 - e), x0 = q.x + q.face * START, cool = q.t < 0 ? 1 : lerp(1, 0, smooth(.25, end - .15, q.t)), jerk = q.t < 0 ? 0 : Math.exp(-q.t * 10), up = q.t < 0 ? smooth(0, .35, q.warm) : 1 - smooth(end - .35, end, q.t)
        let x = 0; for (let i = 0; i < q.n; i++) {
          const fold = i < q.folds, k = fold ? (i % 2 ? -a : a) : 0, wide = fold ? one * (1 - e) : LONG, odd = Math.sin(q.seed * 40 + i * 2.4), y = fold ? Math.sin(a) * one / 2 - sink * .55 : jerk * .05 * Math.abs(Math.sin(i * 1.3 + q.t * 34)), seam = q.t < 0 ? smooth(i / q.n * .72, i / q.n * .72 + .28, q.warm) : 1
          deck.put(x0 + q.face * (x + wide / 2), y + lerp(-.05, FLAT, up * (1 - sink)) - THICK / 2 + .012, odd * .012, q.face < 0 ? Math.PI + odd * .03 * e : odd * .03 * e, k + odd * .05 * jerk, odd * .05 * e, seam * (q.t < 0 ? .44 + .20 * q.warm : lerp(.40, .72, cool) * smooth(0, .3, cool)) * (q.hot ? 1.10 : 1) * (1 - sink), (q.seed + i * .37) % 1, fold ? one / LONG : 1); x += wide
        }
        // what lay under the last ones lies open
        const edge = START + run + (q.n - q.folds) * LONG; bed.x = q.x + q.face * (edge - s / 2); bed.wide = s / 2; bed.heat = q.t < 0 ? 0 : lerp(.25, .80, cool) * smooth(0, .06, q.t); bed.crust = q.t < 0 ? 0 : .1 * (1 - smooth(end - .45, end, q.t)); bed.heat *= q.t < 0 ? 0 : 1 - smooth(end - .45, end, q.t); bed.seed = q.seed
        if (q.t < 0) { light(q.x + q.face * (START + q.n * LONG * .5 * q.warm), .35, .45, GLOW, 1.3 * q.warm, 3.2, 12, { key: 4400 + side, flick: .16 }); q.left += t * 60 * q.warm * few; while (q.left > 1) { q.left--; const u = r() * q.warm; sparks.add(x0 + q.face * u * q.n * LONG, .02, bell() * .42, bell() * .5, .5 + r() * 1.8, bell() * .4, .16 + r() * .3, .0011 + r() ** 3 * .0020, 2, .018, .66 + r() * .3) } return }
        if (s > .1) {
          light(bed.x, .30, .30, GLOW, 2.6 * bed.heat * clamp(s), 3.6, 10, { key: 4410 + side, flick: .20 }); q.left += t * (34 * s) * few * bed.heat; while (q.left > 1) { q.left--; sparks.add(bed.x + (r() * 2 - 1) * bed.wide, .02, bell() * .35, bell() * .4, .6 + r() * 1.6, bell() * .2, .35 + r() * .55, .0011 + r() ** 3 * .0022, .8, .014, .66 + r() * .3, 0, 0, -.4) }
          if (!low && t > 0 && r() < t * 9) { wisp.flip = r() < .5; smoke.add(WISP, bed.x + (r() * 2 - 1) * bed.wide, .10, -.2 + bell() * .2, bell() * .15, .5 + r() * .4, 0, .8 + r() * .5, .14, .46 + r() * .2, r() * 6.283, bell(), .30, SOOT[0], SOOT[1], SOOT[2], .3, wisp) }
        }
        // the fold goes down with a knock
        if (!q.shut && q.t > HOLD + SINK * .92) { q.shut = true; const xe = q.x + q.face * (START + STACK / 2); for (let i = 0; i < 46 * few; i++) sparks.add(xe + bell() * .03, .02, (r() * 2 - 1) * DEEP / 2, q.face * (.5 + r() * 4), .4 + r() * r() * 4, bell() * .8, .10 + r() * .28, .0012 + r() ** 3 * .0024, 4, .018, .70 + r() * .3); for (const v of [-1, 1]) { puff.flip = v < 0; puff.from = r() * 2 | 0; smoke.add(BURST, xe, .08, -.44, v * .7, .3 + r() * .3, 0, .5, .12, .42, v * 1.2, 0, .45, ASH[0], ASH[1], ASH[2], .2, puff) } warp.add(BREATH, xe, .5, -.3, 0, 1, 0, .8, .3, .7, .6, 1) }
      })
      deck.flush()
    },
    clear() { for (const q of rows) { q.on = false; q.t = -1; q.warm = 0 } for (const b of beds.slice(0, 2)) b.heat = b.crust = b.wide = 0; deck.clear() },
  }
}
