import type { Debris } from './emission.ts'
import type { FxUniforms, FadingMesh, FxMesh } from './uniforms.ts'
import type { InstancedBufferAttribute } from 'three'
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE } from './glsl.ts'
import { quad, releaseMeshes } from './pool.ts'
import { irons } from './forge.ts'
import { WISP, BURST } from './smoke.ts'
import { SHOCK, PUNCH, BREATH } from './warp.ts'
import { SOOT, ASH } from './matter.ts'
import { clamp, lerp, smooth } from '../math.ts'

const PLATES = 10,
  LONG = 0.38,
  DEEP = 0.92,
  THICK = 0.05,
  START = 0.42,
  FLAT = 0.01,
  GLOW = [1, 0.47, 0.15]
const HOLD = 0.4,
  SINK = 0.34,
  COLD = 0.9,
  STACK = 0.24
const BED_V =
  HEAD +
  SHARED +
  `
in vec2 at; in vec4 iSpot, iHow; out vec2 vAt, vSize; flat out vec4 vHow;
void main() { vSize = iSpot.zw; vAt = at * (iSpot.zw + .10); vHow = iHow; if (iHow.x <= .004 || iSpot.z < .01) { gl_Position = GONE; return; } gl_Position = projectionMatrix * viewMatrix * vec4(iSpot.x + vAt.x, .006, iSpot.y + vAt.y, 1.); }`
const BED_F =
  HEAD +
  SHARED.split('\n')[1] +
  HEAT +
  NOISE +
  `
in vec2 vAt, vSize; flat in vec4 vHow; out vec4 o;
void main() {
  vec2 p = vAt + vHow.yz * 9., q = vSize - abs(vAt); float rim = min(q.x, q.y) + (fbm(p * 9.) - .5) * .16, solid = smoothstep(-.02, .045, rim); if (solid < .004) discard;
  float lump = fbm(p * 7. + noise(p * 3.) * 1.6), vein = smoothstep(.105, .0, abs(lump - .47)) + smoothstep(.05, .0, abs(fbm(p * 15. + 5.) - .5)) * .5, flick = .84 + .32 * noise(vec2(uClock.x * 9., vHow.y * 31.) + p * 2.), edge = smoothstep(.16, .0, rim + (lump - .5) * .22) * .34;
  float h = clamp((vein * .62 + edge + .10 + .16 * lump) * flick, 0., 1.) * vHow.x; o = vec4(vec3(.030, .024, .021) * (.6 + lump) + glow(h) * h * (1. + 5.5 * h * h), solid * smoothstep(.0, .12, vHow.x + vHow.w));
}`

function plate() {
  const g = new THREE.BoxGeometry(LONG, THICK, DEEP, 2, 1, 9),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    if (Math.abs(x) > 0.1)
      p.setX(i, x + Math.sign(x) * (Math.sin(z * 13.7 + Math.sign(x)) * 0.008 + Math.sin(z * 31.1 + 2) * 0.006))
    if (Math.abs(z) > DEEP / 2 - 0.01) p.setZ(i, z + Math.sin(x * 17 + z * 3) * 0.012)
  }
  g.computeVertexNormals()
  return g
}
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(1, 1, 1),
  E = new THREE.Euler()

export class Deck {
  declare meshes: (FxMesh | FadingMesh)[]
  declare plates: FadingMesh
  declare steel: THREE.ShaderMaterial
  declare flag: THREE.ShaderMaterial
  declare spot: InstancedBufferAttribute
  declare how: InstancedBufferAttribute
  declare bed: FxMesh
  declare n: number
  declare beds: { x: number; wide: number; deep: number; heat: number; crust: number; seed: number }[]
  constructor(shared: FxUniforms, stone: boolean) {
    this.plates = irons(shared, plate(), PLATES * 2, 4.2, 'fx floor plates', {
      PLATE: 1,
      HALF: `vec2(${(LONG / 2).toFixed(3)}, ${(DEEP / 2).toFixed(3)})`,
    })
    this.steel = this.plates.material
    this.flag = this.steel.clone()
    this.flag.uniforms = shared
    this.flag.defines = { ...this.steel.defines, FLAG: 1 }
    if (stone) this.plates.material = this.flag
    const g = new THREE.InstancedBufferGeometry(),
      b = quad(),
      own = () => new THREE.InstancedBufferAttribute(new Float32Array(16), 4).setUsage(THREE.DynamicDrawUsage)
    g.setIndex(b.index)
    g.setAttribute('at', b.attributes.at)
    this.spot = own()
    this.how = own()
    g.setAttribute('iSpot', this.spot)
    g.setAttribute('iHow', this.how)
    g.instanceCount = 4
    this.bed = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: BED_V,
        fragmentShader: BED_F,
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
    )
    this.bed.frustumCulled = false
    this.bed.renderOrder = 3
    this.bed.name = 'fx floor bed'
    this.bed.visible = false
    this.bed.layers.set(3)
    this.meshes = [this.plates, this.bed]
    this.n = 0
    this.beds = [0, 1, 2, 3].map(() => ({ x: 0, wide: 0, deep: DEEP / 2 - 0.02, heat: 0, crust: 0, seed: 0.3 }))
  }
  get stone(): boolean {
    return this.plates.material === this.flag
  }
  set stone(on: boolean) {
    this.plates.material = on ? this.flag : this.steel
  }
  begin(): void {
    this.n = 0
  }
  put(
    x: number,
    y: number,
    z: number,
    turn: number,
    tilt: number,
    roll: number,
    heat: number,
    seed: number,
    long = 1,
  ): void {
    if (this.n >= PLATES * 2) return
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(roll, turn, tilt)), S.set(long, 1, 1))
    this.plates.setMatrixAt(this.n, M)
    this.plates.fade.setXYZW(this.n++, 0.7, heat, seed, 0)
  }
  flush(): void {
    const { plates, beds } = this
    plates.count = this.n
    plates.visible = this.n > 0
    if (this.n) plates.instanceMatrix.needsUpdate = plates.fade.needsUpdate = true
    let on = false
    beds.forEach((q, i) => {
      this.spot.setXYZW(i, q.x, 0, q.wide, q.deep)
      this.how.setXYZW(i, q.heat, q.seed, 1 - q.seed, q.wide > 0.01 ? q.crust : 0)
      on ||= q.heat + q.crust > 0.004 && q.wide > 0.01
    })
    if (on || this.bed.visible) this.spot.needsUpdate = this.how.needsUpdate = true
    this.bed.visible = on
  }
  clear(): void {
    this.n = 0
    for (const m of this.meshes) m.visible = false
  }
  dispose(): void {
    const spare = this.stone ? this.steel : this.flag
    spare.dispose()
    releaseMeshes(this.meshes)
  }
}

export interface DeckState {
  warm(side: number, x: number, face: number, long: number, k: number, hot: boolean): void
  pull(side: number, x: number, face: number, long: number, hot: boolean): void
  tow(side: number, d: number, by: number): void
  hold(side: number, steps: number): void
  update(t: number, real: number): void
  clear(): void
}

export function createDeck(deck: Deck, { smoke, sparks, stones, warp, out, light, r, few, low }: Debris): DeckState {
  const bell = out.bell,
    puff = { drag: 4.2, lift: 0.7, grow: 6, from: 1, near: 0, flip: false },
    wisp = { drag: 2.2, lift: 1.1, grow: 3, from: 1, near: 0, flip: false }
  const rows = [0, 1].map(() => ({
      on: false,
      seen: 9,
      x: 0,
      face: 1,
      n: 0,
      warm: 0,
      t: -1,
      far: 0,
      folds: 4,
      hot: false,
      seed: 0,
      left: 0,
      shut: false,
      held: false,
    })),
    { beds } = deck
  type Row = (typeof rows)[number]
  const reach = (q: Row, long: number) => {
      q.n = Math.min(PLATES, Math.max(3, Math.round((long - START) / LONG)))
    },
    even = (q: Row) => Math.min((q.n - 1) & ~1, Math.max(2, Math.round((q.far + STACK) / LONG / 2) * 2))
  const come = (q: Row) => (q.t < 0 ? 0 : q.far * (1 - Math.exp(-q.t * 60 * 0.151)))
  const piece = (q: Row) => (q.t < 0 ? LONG : (q.far + STACK) / q.folds)

  return {
    warm(side: number, x: number, face: number, long: number, k: number, hot: boolean) {
      const q = rows[side]
      if (q.t >= 0 && k < 0.5) q.on = false
      if (!q.on) {
        Object.assign(q, { on: true, t: -1, warm: 0, far: 0, seed: r(), left: 0, shut: false })
      }
      if (q.t >= 0) return
      q.seen = 0
      q.x = x
      q.face = face
      q.hot = hot
      reach(q, long)
      q.warm = Math.max(q.warm, k)
    },
    pull(side: number, x: number, face: number, long: number, hot: boolean) {
      const q = rows[side]
      if (!q.on) Object.assign(q, { on: true, seed: r() })
      Object.assign(q, { t: 0, x, face, hot, warm: 1, far: 1.15, shut: false, left: 0 })
      reach(q, long)
      q.folds = even(q)
      const h = x + face * (START + 0.06),
        p = hot ? 1.2 : 1
      for (let i = 0; i < 90 * few * p; i++) {
        const a = r() ** 1.4 * 1.45,
          v = 2 + r() ** 1.7 * 15
        sparks.add(
          h + bell() * 0.1,
          0.04 + r() * 0.06,
          bell() * 0.3,
          (r() < 0.3 ? -face : face) * Math.cos(a) * v,
          Math.sin(a) * v,
          bell() * v * 0.4,
          0.1 + r() * r() * 0.5,
          0.0012 + r() ** 3 * 0.0036,
          4 + r() * 4,
          0.014 + r() * 0.016,
          0.74 + r() * 0.32,
        )
      }
      const end = x + face * (START + q.n * LONG)
      for (let i = 0; i < 170 * few * p; i++) {
        const u = r(),
          s = r() < 0.5 ? 1 : -1,
          v = 2.5 + r() * 6
        sparks.add(
          lerp(h, end, u),
          0.02 + r() * 0.02,
          s * DEEP * 0.5 + bell() * 0.02,
          -face * v,
          0.3 + r() * r() * 3.4,
          s * r() * 1.4,
          0.1 + r() * 0.28,
          0.0011 + r() ** 3 * 0.0028,
          3,
          0.022,
          0.7 + r() * 0.34,
          0,
          r() * 0.16,
        )
      }
      for (let i = 0; i < (low ? 8 : 18); i++) {
        const u = r()
        sparks.drop(
          lerp(h, end, u),
          0.05,
          bell() * 0.4,
          -face * (1 + r() * 3),
          1.2 + r() * 2.6,
          bell() * 1.4,
          0.6 + r() * 0.8,
          0.0028 + r() ** 2 * 0.005,
          1.05,
          r() * 0.1,
        )
      }
      for (let i = 0; i < 34 * few; i++) {
        const u = r()
        stones.add(
          lerp(h, end, u),
          0.03,
          bell() * 0.45,
          -face * r() * 2.6,
          1 + r() * 2.8,
          bell() * 1.2,
          0.004 + r() * r() * 0.016,
          1.8,
          { flat: 0.4, rust: true, steel: 0.6 },
        )
      }
      for (let i = 0; i < (low ? 4 : 9); i++) {
        const u = (i + r()) / 9
        puff.flip = r() < 0.5
        puff.from = (r() * 2) | 0
        smoke.add(
          BURST,
          lerp(h, end, u),
          0.08 + r() * 0.1,
          -0.46 - r() * 0.12,
          -face * (0.4 + r() * 1.3),
          0.25 + r() * 0.7,
          0,
          0.45 + r() * 0.4,
          0.16,
          0.46 + r() * 0.3,
          bell() * 1.2,
          0,
          0.55,
          ASH[0],
          ASH[1],
          ASH[2],
          i < 2 ? 2.2 : 0.2,
          puff,
        )
      }
      light(h + face * 0.1, 0.55, 0.55, [1, 0.62, 0.28], 3.4 * p, 5, 7, { flick: 0.12 })
      light(lerp(h, end, 0.6), 0.7, -1.2, GLOW, 5.5 * p, 7, 3.0, { flick: 0.14 })
      warp.add(PUNCH, h, 0.3, 0.1, face, 0.3, 0, 0.1, 0.3, 0.7, 0.8 * p)
      warp.add(SHOCK, h, 0.2, 0, face, 0.15, 0, 0.18, 0.2, 1.3, 0.7 * p)
    },
    tow(side: number, d: number, by: number) {
      const q = rows[side]
      q.far = Math.max(0.35, by)
      q.folds = even(q)
    },
    hold(side: number, steps: number) {
      const q = rows[side]
      if (q.on && q.t >= 0) {
        q.t = steps / 60
        q.held = true
      }
    },
    update(t: number, real: number) {
      deck.begin()
      rows.forEach((q, side) => {
        const bed = beds[side]
        if (!q.on) {
          bed.heat = bed.crust = 0
          return
        }
        const end = HOLD + SINK + COLD
        if (q.t < 0) {
          q.seen += real * 60
          if (q.seen > 2.5) {
            q.warm -= t * 5
            if (q.warm <= 0) {
              q.on = false
              bed.heat = 0
              return
            }
          }
        } else {
          if (q.held) q.held = false
          else q.t += t
          if (q.t > end) {
            q.on = false
            bed.heat = 0
            return
          }
        }
        const s = come(q),
          one = piece(q),
          run = q.folds * one,
          sink = smooth(HOLD, HOLD + SINK, q.t) ** 1.6,
          e = clamp(s / run, 0, 0.985),
          a = Math.acos(1 - e),
          x0 = q.x + q.face * START,
          cool = q.t < 0 ? 1 : lerp(1, 0, smooth(0.25, end - 0.15, q.t)),
          jerk = q.t < 0 ? 0 : Math.exp(-q.t * 10),
          up = q.t < 0 ? smooth(0, 0.35, q.warm) : 1 - smooth(end - 0.35, end, q.t)
        let x = 0
        for (let i = 0; i < q.n; i++) {
          const fold = i < q.folds,
            k = fold ? (i % 2 ? -a : a) : 0,
            wide = fold ? one * (1 - e) : LONG,
            odd = Math.sin(q.seed * 40 + i * 2.4),
            y = fold ? (Math.sin(a) * one) / 2 - sink * 0.55 : jerk * 0.05 * Math.abs(Math.sin(i * 1.3 + q.t * 34)),
            seam = q.t < 0 ? smooth((i / q.n) * 0.72, (i / q.n) * 0.72 + 0.28, q.warm) : 1
          deck.put(
            x0 + q.face * (x + wide / 2),
            y + lerp(-0.05, FLAT, up * (1 - sink)) - THICK / 2 + 0.012,
            odd * 0.012,
            q.face < 0 ? Math.PI + odd * 0.03 * e : odd * 0.03 * e,
            k + odd * 0.05 * jerk,
            odd * 0.05 * e,
            seam *
              (q.t < 0 ? 0.44 + 0.2 * q.warm : lerp(0.4, 0.72, cool) * smooth(0, 0.3, cool)) *
              (q.hot ? 1.1 : 1) *
              (1 - sink),
            (q.seed + i * 0.37) % 1,
            fold ? one / LONG : 1,
          )
          x += wide
        }
        const edge = START + run + (q.n - q.folds) * LONG
        bed.x = q.x + q.face * (edge - s / 2)
        bed.wide = s / 2
        bed.heat = q.t < 0 ? 0 : lerp(0.25, 0.8, cool) * smooth(0, 0.06, q.t)
        bed.crust = q.t < 0 ? 0 : 0.1 * (1 - smooth(end - 0.45, end, q.t))
        bed.heat *= q.t < 0 ? 0 : 1 - smooth(end - 0.45, end, q.t)
        bed.seed = q.seed
        if (q.t < 0) {
          light(q.x + q.face * (START + q.n * LONG * 0.5 * q.warm), 0.35, 0.45, GLOW, 1.3 * q.warm, 3.2, 12, {
            key: 4400 + side,
            flick: 0.16,
          })
          q.left += t * 60 * q.warm * few
          while (q.left > 1) {
            q.left--
            const u = r() * q.warm
            sparks.add(
              x0 + q.face * u * q.n * LONG,
              0.02,
              bell() * 0.42,
              bell() * 0.5,
              0.5 + r() * 1.8,
              bell() * 0.4,
              0.16 + r() * 0.3,
              0.0011 + r() ** 3 * 0.002,
              2,
              0.018,
              0.66 + r() * 0.3,
            )
          }
          return
        }
        if (s > 0.1) {
          light(bed.x, 0.3, 0.3, GLOW, 2.6 * bed.heat * clamp(s), 3.6, 10, { key: 4410 + side, flick: 0.2 })
          q.left += t * (34 * s) * few * bed.heat
          while (q.left > 1) {
            q.left--
            sparks.add(
              bed.x + (r() * 2 - 1) * bed.wide,
              0.02,
              bell() * 0.35,
              bell() * 0.4,
              0.6 + r() * 1.6,
              bell() * 0.2,
              0.35 + r() * 0.55,
              0.0011 + r() ** 3 * 0.0022,
              0.8,
              0.014,
              0.66 + r() * 0.3,
              0,
              0,
              -0.4,
            )
          }
          if (!low && t > 0 && r() < t * 9) {
            wisp.flip = r() < 0.5
            smoke.add(
              WISP,
              bed.x + (r() * 2 - 1) * bed.wide,
              0.1,
              -0.2 + bell() * 0.2,
              bell() * 0.15,
              0.5 + r() * 0.4,
              0,
              0.8 + r() * 0.5,
              0.14,
              0.46 + r() * 0.2,
              r() * 6.283,
              bell(),
              0.3,
              SOOT[0],
              SOOT[1],
              SOOT[2],
              0.3,
              wisp,
            )
          }
        }
        if (!q.shut && q.t > HOLD + SINK * 0.92) {
          q.shut = true
          const xe = q.x + q.face * (START + STACK / 2)
          for (let i = 0; i < 46 * few; i++)
            sparks.add(
              xe + bell() * 0.03,
              0.02,
              ((r() * 2 - 1) * DEEP) / 2,
              q.face * (0.5 + r() * 4),
              0.4 + r() * r() * 4,
              bell() * 0.8,
              0.1 + r() * 0.28,
              0.0012 + r() ** 3 * 0.0024,
              4,
              0.018,
              0.7 + r() * 0.3,
            )
          for (const v of [-1, 1]) {
            puff.flip = v < 0
            puff.from = (r() * 2) | 0
            smoke.add(
              BURST,
              xe,
              0.08,
              -0.44,
              v * 0.7,
              0.3 + r() * 0.3,
              0,
              0.5,
              0.12,
              0.42,
              v * 1.2,
              0,
              0.45,
              ASH[0],
              ASH[1],
              ASH[2],
              0.2,
              puff,
            )
          }
          warp.add(BREATH, xe, 0.5, -0.3, 0, 1, 0, 0.8, 0.3, 0.7, 0.6, 1)
        }
      })
      deck.flush()
    },
    clear() {
      for (const q of rows) {
        q.on = false
        q.t = -1
        q.warm = 0
      }
      for (const b of beds.slice(0, 2)) b.heat = b.crust = b.wide = 0
      deck.clear()
    },
  }
}
