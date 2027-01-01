// @ts-nocheck
import type { LiveShot } from '../sim/types.ts'
import * as THREE from 'three'
import { chance, clamp, lerp, smooth } from '../math.ts'
import { firm } from './pool.ts'
import { Lamps } from './lamps.ts'
import { Sparks } from './sparks.ts'
import { Smoke, BURST, FLAME, ROLL, WISP } from './smoke.ts'
import { Flash, CORE, FAN, GLINT, BEAM } from './flash.ts'
import { Liquid, SWEAT, BLOOD } from './liquid.ts'
import { Splash } from './splash.ts'
import { Marks, BLOT, BURN, CRACK, WET, DUST, SPLAT, SCRAPE, SPLIT } from './marks.ts'
import { Stones } from './stones.ts'
import { Trails } from './trails.ts'
import { Steel } from './steel.ts'
import { Rain } from './rain.ts'
import { Warp, SHOCK, PUNCH, BREATH } from './warp.ts'
import { createLightning } from './lightning.ts'
import { createFire, SIZE } from './fire.ts'
import { Strokes } from './strokes.ts'
import { createCraft, ARROW } from './craft.ts'
import { Forge, createForge } from './forge.ts'
import { Deck, createDeck } from './deck.ts'
import { Coals, createCoals } from './coals.ts'
import { createMatter, DUSTY, SOOT, ASH, STEAM, HIDE, GREY, PALE } from './matter.ts'

const BLOW = {
  light: {
    core: 0.25,
    fan: 0.8,
    fine: 46,
    long: 9,
    slag: 2,
    embers: 14,
    speed: 15,
    life: 0.45,
    sweat: 34,
    blood: 0,
    jet: 0.36,
    heat: 2.4,
    lick: 0.26,
    rags: 0,
    dust: 0,
    bend: 0.42,
    lamp: 0.48,
    fade: 20,
    power: 0.35,
  },
  solid: {
    core: 0.4,
    fan: 1.05,
    fine: 130,
    long: 24,
    slag: 10,
    embers: 80,
    speed: 20,
    life: 0.74,
    sweat: 70,
    blood: 4,
    jet: 0.82,
    heat: 3.0,
    lick: 0.42,
    rags: 5,
    dust: 4,
    bend: 0.68,
    lamp: 0.55,
    fade: 9,
    power: 0.6,
  },
  heavy: {
    core: 0.52,
    fan: 1.5,
    fine: 220,
    long: 44,
    slag: 24,
    embers: 150,
    speed: 32,
    life: 1.1,
    sweat: 130,
    blood: 13,
    jet: 1.5,
    heat: 3.6,
    rags: 9,
    dust: 9,
    bend: 1.25,
    lamp: 1.05,
    fade: 4.5,
    power: 1,
  },
  crush: {
    core: 0.64,
    fan: 1.7,
    fine: 250,
    long: 50,
    slag: 32,
    embers: 190,
    speed: 34,
    life: 1.2,
    sweat: 140,
    blood: 17,
    jet: 1.8,
    heat: 4.2,
    rags: 11,
    dust: 11,
    bend: 1.6,
    lamp: 1.15,
    fade: 4.5,
    power: 1.2,
  },
  lash: {
    core: 0.14,
    fan: 0.6,
    fine: 64,
    long: 10,
    slag: 4,
    embers: 8,
    speed: 18,
    life: 0.6,
    sweat: 16,
    blood: 3,
    jet: 0.32,
    heat: 0.7,
    rags: 1,
    dust: 0,
    bend: 0.42,
    lamp: 0.34,
    fade: 16,
    power: 0.4,
  },
  fire: {
    core: 0.34,
    fan: 0.55,
    fine: 54,
    long: 6,
    slag: 6,
    embers: 110,
    speed: 14,
    life: 0.8,
    sweat: 30,
    blood: 0,
    jet: 0.5,
    heat: 3.6,
    lick: 0.4,
    rags: 4,
    dust: 0,
    bend: 0.7,
    lamp: 0.6,
    fade: 8,
    power: 0.6,
  },
}
const THIN = Object.fromEntries(
  Object.entries(BLOW).map(([k, b]) => [
    k,
    {
      ...b,
      jet: b.jet * (k === 'solid' ? 0.95 : k === 'crush' ? 0.85 : 0.68),
      rags: Math.round(b.rags * 0.35),
      dust: 0,
      lick: 0,
      embers: Math.round(b.embers * 0.6),
      stay: b.power < 0.6 ? 1.1 : 1.5,
    },
  ]),
)
const STUFF = {
  skin: { sparks: 0.75, slag: 0.8, sweat: 1, blood: 1, cold: 0, tint: DUSTY },
  leather: { sparks: 0.85, slag: 1, sweat: 0.35, blood: 0.3, cold: 0, tint: HIDE },
  steel: { sparks: 1.35, slag: 1.3, sweat: 0.3, blood: 0, cold: 0.55, tint: GREY },
}
const WEARS = {
  ranger: { high: 'skin', mid: 'skin', low: 'leather' },
  mako: { high: 'skin', mid: 'skin', low: 'leather' },
  sable: { high: 'skin', mid: 'skin', low: 'steel' },
}
const VOLT = [0.3, 0.55, 1],
  HOT = [1, 0.66, 0.34],
  FIRE = [1, 0.44, 0.13],
  WHITE = [0.8, 0.9, 1],
  AIR = 1
const WIDE = { hand: 0.07, fore: 0.055, foot: 0.085, toe: 0.06, shin: 0.075, head: 0.1 }
const LIMBS = [
  ['footR', 'shinR', 'toeR', 0.45, 0.08],
  ['footL', 'shinL', 'toeL', 0.45, 0.08],
  ['handR', 'foreR', 0.1, 0.27, 0.06],
  ['handL', 'foreL', 0.1, 0.27, 0.06],
]
const LOW = 0.34

type Gore = 'full' | 'low' | 'off'
export type Launch = Pick<LiveShot, 'x' | 'y' | 'side' | 'look' | 'dir'> &
  Partial<Pick<LiveShot, 'r' | 'hot' | 'signature' | 'ball'>>
interface Spray {
  at: number[]
  dir?: number | number[]
  power?: number
}
interface FxOptions {
  renderer?: THREE.WebGLRenderer
  quality?: string
  base?: string
  paved?: string
}
export function createFx({ renderer, quality = 'high', base, paved }: FxOptions = {}) {
  if (globalThis.matchMedia?.('(pointer: coarse)').matches) quality = 'low'
  const v3 = () => new THREE.Vector3(),
    r = chance(4711),
    few = quality === 'low' ? 0.5 : 1,
    deep = quality !== 'low',
    group = new THREE.Group()
  group.name = 'fx'
  const shared = {
    uClock: { value: new THREE.Vector2() },
    uShut: { value: 1 },
    uPix: { value: 0.001 },
    uLampDir: { value: [v3(), v3(), v3()] },
    uLampCol: { value: [v3(), v3(), v3()] },
    uSky: { value: v3() },
    uGround: { value: v3() },
    uOpen: { value: 0 },
    uFlashAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uFlashCol: { value: [v3(), v3(), v3(), v3()] },
  }
  const lamps = new Lamps(shared),
    sparks = new Sparks(shared, r, { count: quality === 'low' ? 900 : 1800 }),
    smoke = new Smoke(shared, r, { renderer, quality, base: base ?? (import.meta.env?.BASE_URL ?? './') + 'fx/' }),
    flash = new Flash(shared, r, { low: quality === 'low' }),
    liquid = new Liquid(shared, r, { count: quality === 'low' ? 700 : 1400 }),
    stones = new Stones(shared, r),
    splash = new Splash(shared, r, {
      renderer,
      count: quality === 'low' ? 24 : 48,
      base: base ?? (import.meta.env?.BASE_URL ?? './') + 'fx/',
    }),
    marks = new Marks(shared, r, splash.u.tBook),
    trails = new Trails(shared),
    steel = new Steel(shared),
    rain = new Rain(shared),
    warp = new Warp(shared, r)
  const strokes = new Strokes(shared),
    iron = new Forge(shared),
    plates = new Deck(shared, paved === 'stone'),
    embers = new Coals(shared),
    parts = [sparks, smoke, flash, liquid, splash, marks, stones, trails, steel, rain, strokes, iron, plates, embers]
  for (const p of parts) {
    group.add(...p.meshes.filter((m) => deep || m !== p.far))
    for (const m of p.meshes) if (m.renderOrder >= 20) m.renderOrder += 20
  }
  const thin = [sparks.pool.mesh, liquid.pool.mesh, splash.pool.mesh, rain.mesh, steel.blades].map((m) => [m, firm(m)])
  if (deep) group.add(...thin.map(([, d]) => d), flash.far, strokes.far)
  group.add(lamps.group)
  for (const m of [
    ...smoke.meshes,
    ...liquid.meshes,
    ...splash.meshes,
    ...marks.meshes,
    ...trails.meshes,
    ...rain.meshes,
    sparks.floor,
  ])
    m.layers.set(3)
  const jobs = Array.from({ length: 16 }, () => ({
      what: '',
      left: 0,
      owed: 0,
      x: 0,
      y: 0,
      z: 0,
      dx: 0,
      dy: 1,
      dz: 0,
      amount: 1,
      size: 1,
    })),
    keys = [Object.create(null), Object.create(null)],
    shots = new Map(),
    sent = [0, 1].map(() => ({ look: '', r: SIZE, hot: false })),
    last = [{}, {}],
    heads = [
      [0, -9, 0],
      [0, -9, 0],
    ],
    down = [
      { x: 0, left: 0 },
      { x: 0, left: 0 },
    ],
    broke = { x: 0, z: 0, t: -9 },
    spit = [0, 1].map(() => ({ left: 0, long: 1, at: 0, f: 1, p: 0, last: false, blind: false, x: 0, y: -9, z: 0 })),
    W = [0, 0, 0]
  const out = createMatter({ sparks, smoke, liquid, splash, stones, r, few, paved }),
    bell = out.bell
  stones.wood = paved === 'wood'
  let now = 0,
    truth = 0,
    hold = 0,
    lash = null,
    turn = 0,
    loaded = false,
    awake = 0,
    woke = 0,
    guest = false
  const files = Promise.all([smoke.ready, splash.ready])
  files.then(() => {
    loaded = true
  })
  const dots = (gl, _, camera) => {
    const t = gl.getRenderTarget()
    warp.see(t)
    shared.uPix.value = 2 / (camera.projectionMatrix.elements[5] * (t?.height || gl.drawn || gl.domElement.height))
  }
  for (const m of [...sparks.meshes, ...liquid.meshes, ...rain.meshes, ...thin.map(([, d]) => d)])
    m.onBeforeRender = dots

  sparks.onland = (x, z, heat, hit, width) => {
    if (heat > 0.35) marks.add(BURN, x, z, r() * 6.3, 0.018 + width * 2.2, 1, 14, 0.9, heat * 0.9)
  }
  liquid.onland = (x, z, vx, vy, vz, width, kind) => {
    if (r() > (kind === BLOOD ? (width < 0.003 ? 0.12 : 0.6) : 0.2)) return
    const s = Math.hypot(vx, vz),
      slant = clamp(s / Math.max(-vy, 1), 0, 2.2)
    marks.add(
      kind === BLOOD ? BLOT : WET,
      x,
      z,
      Math.atan2(vz, vx),
      (kind === BLOOD ? 0.006 : 0.01) + width * (kind === BLOOD ? 6.4 : 3),
      1 + slant * 0.8,
      kind === BLOOD ? 600 : 5,
    )
  }
  const broken = new Float32Array(36).fill(99)
  let cracks = 0
  const crack = (x, z, angle, size, stretch, heat) => {
    for (let i = 0; i < 36; i += 3)
      if (Math.hypot(broken[i] - x, broken[i + 1] - z) < Math.max(broken[i + 2], size) * 0.7) return
    broken.set([x, z, size], cracks * 3)
    cracks = (cracks + 1) % 12
    if (paved === 'wood') marks.add(SPLIT, x, z + bell() * 0.08, bell() * 0.04, size * 0.8, stretch * 1.7, 600, 0.95)
    else marks.add(CRACK, x, z + bell() * 0.08, angle, size, stretch, 600, 0.9, heat)
  }
  splash.onland = (x, z, dx, dz, size, wait) =>
    marks.add(SPLAT, x, z, Math.atan2(dz, dx), size, 1.4 + r() * 0.8, 600, 1, 0, wait)
  const steelAt = [
    { at: null, size: 1.7, power: 0 },
    { at: null, size: 1.7, power: 0 },
  ]
  const view = (splash.view = {
    on: false,
    x: 0,
    z: 0,
    ux: 1,
    uz: 0,
    vx: 0,
    vz: 1,
    back: false,
    sparks: 0,
    slag: 0,
    smoke: 0,
    flash: 0,
    liquid: 0,
    stones: 0,
    warp: 0,
  })
  const light = (x, y, z, c, power, radius, fade, more) => {
    if (view.on) {
      const a = x - view.x,
        b = z - view.z
      x = view.x + a * view.ux + b * view.vx
      z = view.z + a * view.uz + b * view.vz
    }
    lamps.cast(x, y, z, c[0], c[1], c[2], power, radius, fade, more)
  }
  const lightning = createLightning(group, light, flash)
  const spray = (x, y, n) => {
    for (let i = 0; i < n * few; i++) {
      const a = r() * 6.283,
        s = 1.2 + r() * r() * 5
      sparks.add(
        x,
        y,
        0.12,
        Math.cos(a) * s,
        Math.sin(a) * s + 0.6,
        bell() * 1.2,
        0.3 + r() * 0.55,
        0.0016 + r() ** 3 * 0.0036,
        2.4,
        0.026,
        0.8 + r() * 0.26,
        0,
        0,
        5,
      )
    }
  }
  const electric = (e) => e.move === 'shot' && (e.look ?? sent[e.by]?.look) === 'lightning'
  const fire = createFire({ flash, smoke, sparks, warp, marks, out, light, r, few, low: quality === 'low' })
  const craft = createCraft({
    strokes,
    smoke,
    sparks,
    stones,
    flash,
    warp,
    marks,
    out,
    light,
    r,
    few,
    low: quality === 'low',
  })
  const deck = createDeck(plates, { smoke, sparks, stones, warp, out, light, r, few, low: quality === 'low' })
  const forge = createForge(iron, {
    smoke,
    sparks,
    stones,
    flash,
    warp,
    marks,
    out,
    light,
    r,
    few,
    low: quality === 'low',
  })
  const coals = createCoals(embers, plates.beds.slice(2), iron.toss.bind(iron), {
    smoke,
    sparks,
    stones,
    warp,
    out,
    light,
    r,
    few,
    low: quality === 'low',
  })
  const aim = (d) => {
    if (typeof d === 'number') return [Math.sign(d) * 0.97, 0.24]
    const l = Math.hypot(d[0], d[1]) || 1
    return [d[0] / l, d[1] / l]
  }

  const slid = [0, 1].map(() => ({
      until: -9,
      f: 0,
      load: 0,
      nails: 1,
      feet: ['R', 'L'].map(() => ({ on: false, x: 0, z: 0, dust: 0, fire: 0, wet: 0, sx: 0, sz: 0, way: 0 })),
    })),
    driven = (e, dir) => {
      const shut = Math.abs(last[e.side]?.hip?.[0] ?? 0) > 4.2
      for (const [side, f] of [
        [e.side, dir],
        [e.by, -dir],
      ]) {
        const s = slid[side]
        if (s && (side === e.side || shut)) {
          s.load = 0
          s.until = now + 0.55
          s.f = f
          s.nails = side === e.side && e.who === 'ranger' ? 0.35 : 1
        }
      }
    }
  const scrape = (q) => {
    if (q.way > 0.14)
      marks.add(
        SCRAPE,
        (q.x + q.sx) / 2,
        (q.z + q.sz) / 2,
        Math.atan2(q.z - q.sz, q.x - q.sx),
        0.075,
        (q.way * 0.5) / 0.075 + 1,
        40,
        clamp(q.way * 3, 0.4, 1),
        paved === 'wood' ? 1 : 0,
      )
    q.way = 0
  }
  function brake(side, where, dt, hip) {
    const s = slid[side],
      on = now < s.until && hip && hip[1] > LOW
    let pressed = false
    for (let i = 0; i < 2; i++) {
      const q = s.feet[i],
        heel = on && where(i ? 'footL' : 'footR'),
        toe = heel && where(i ? 'toeL' : 'toeR')
      if (!toe) {
        if (q.way) scrape(q)
        q.on = false
        continue
      }
      const x = (heel[0] + toe[0]) / 2 + s.f * 0.05,
        z = (heel[2] + toe[2]) / 2,
        v = q.on && dt > 1e-6 ? ((x - q.x) / dt) * s.f : 0
      if (s.load && toe[1] < 0.1) {
        out.press(x, z, s.f, s.load)
        pressed = true
      }
      if (v > 0.8 && v < 26 && toe[1] < 0.075) {
        out.skid(q, q.x, q.z, x, z, s.f, v, dt, s.nails)
        if (!q.way) {
          q.sx = q.x
          q.sz = q.z
        }
        q.way += Math.hypot(x - q.x, z - q.z)
        if (v > 1.3 && paved !== 'stone' && paved !== 'wood')
          light(x + s.f * 0.16, 0.3, z + 0.22, HOT, Math.min((v - 1.3) * 0.17, 0.55) * (0.6 + r() * 0.6), 1.9, 10, {
            key: 700 + side * 2 + i,
          })
      } else if (q.way) scrape(q)
      q.on = true
      q.x = x
      q.z = z
    }
    if (pressed || !on) s.load = 0
  }

  const calm = [-9, -9]
  let nextLimb = 4000
  const struck = (side) => {
    if (side !== 0 && side !== 1) return
    calm[side] = now + 0.25
    trails.drop(100 + side * 10, 109 + side * 10)
    for (const id of Object.values(keys[side])) trails.drop(id, id)
  }
  const below = (x, y, side) => {
    const h = heads[side]
    return h && h[1] > -1 && Math.hypot(x - h[0], y - h[1]) > 0.21 ? h : null
  }
  const mouth = (head, dx, p, last) => {
    const q = spit[heads.indexOf(head)]
    q.left = q.long = last ? 0.085 : 0.035
    q.at = now
    q.f = -Math.sign(dx)
    q.p = p
    q.last = last
    q.y = -9
  }
  const eyeOf = (where, name) => {
    try {
      return where(name)
    } catch {
      return null
    }
  }
  function pour(q, h, where) {
    const R = q.blind ? null : eyeOf(where, 'eyeR'),
      L = R && eyeOf(where, 'eyeL')
    q.blind = !L
    let fx,
      fy,
      fz = 0,
      ux,
      uy,
      uz = 0,
      x,
      y,
      z
    if (L) {
      let a = R[0] - L[0],
        b = R[1] - L[1],
        c = R[2] - L[2],
        l = Math.hypot(a, b, c) || 1
      a /= l
      b /= l
      c /= l
      const ex = (R[0] + L[0]) / 2,
        ey = (R[1] + L[1]) / 2,
        ez = (R[2] + L[2]) / 2
      let vx = ex - h[0],
        vy = ey - h[1],
        vz = ez - h[2]
      const d = vx * a + vy * b + vz * c
      vx -= a * d
      vy -= b * d
      vz -= c * d
      l = Math.hypot(vx, vy, vz) || 1
      vx /= l
      vy /= l
      vz /= l
      const px = (b * vz - c * vy) * q.f,
        py = (c * vx - a * vz) * q.f,
        pz = (a * vy - b * vx) * q.f
      fx = vx * 0.643 - px * 0.766
      fy = vy * 0.643 - py * 0.766
      fz = vz * 0.643 - pz * 0.766
      ux = vx * 0.766 + px * 0.643
      uy = vy * 0.766 + py * 0.643
      uz = vz * 0.766 + pz * 0.643
      x = ex - ux * 0.068 + fx * 0.014
      y = ey - uy * 0.068 + fy * 0.014
      z = ez - uz * 0.068 + fz * 0.014
    } else {
      const n = where('neck') ?? [h[0], h[1] - 0.1, h[2]],
        l = Math.hypot(h[0] - n[0], h[1] - n[1]) || 1
      ux = (h[0] - n[0]) / l
      uy = (h[1] - n[1]) / l
      fx = uy * q.f
      fy = -ux * q.f
      x = h[0] + fx * 0.11 + ux * 0.03
      y = h[1] + fy * 0.11 + uy * 0.03
      z = h[2]
    }
    const step = Math.min(now - q.at, q.left)
    q.at = now
    if (q.y > -9 && step > 1e-5) {
      if (q.last && q.left === q.long && out.gore !== 'off') out.spurt(x, y, z, fx, fy, fz, 1.25)
      const u = 1 - q.left / q.long,
        k = 0.5 / Math.max(step, 0.004)
      q.left -= step
      if (q.left < 1e-4) q.left = 0
      out.spit(
        q.x,
        q.y,
        q.z,
        x,
        y,
        z,
        fx + ux * 0.12,
        fy + uy * 0.12,
        fz + uz * 0.12,
        clamp((x - q.x) * k, -3, 3),
        clamp((y - q.y) * k, -3, 3),
        (((q.last ? 210 : 40) * q.p * step) / q.long) * 2 * (1 - u),
        (q.last ? 6.4 : 3 + q.p * 2) * (1 - u * 0.55),
        q.last ? 0.88 : 0.35,
        step,
      )
    }
    q.x = x
    q.y = y
    q.z = z
  }
  const eye = { x: 0, y: 0, z: 0, k: 0 },
    room = (x, y, z) => (eye.k ? clamp((Math.hypot(x - eye.x, y - eye.y, z - eye.z) * eye.k) / 2.75, 0.5, 1) : 1)
  function aside(x, z, dir) {
    let ax = x - eye.x,
      az = z - eye.z
    const l = Math.hypot(ax, az)
    if (!eye.k || l < 0.3) return
    ax /= l
    az /= l
    const along = dir * ax,
      right = -dir * az,
      far = Math.abs(along) > 0.62
    view.back = right * dir < 0
    if (!far && !view.back) return
    view.on = true
    view.x = x
    view.z = z
    view.ux = 1
    view.uz = 0
    view.vx = -ax
    view.vz = -az
    if (far) {
      const i = Math.sign(along) * 0.51,
        j = right < 0 ? -0.86 : 0.86
      view.ux = dir * (ax * i - az * j)
      view.uz = dir * (az * i + ax * j)
    }
    view.sparks = sparks.pool.at
    view.slag = sparks.slag
    view.smoke = smoke.pool.at
    view.flash = flash.pool.at
    view.liquid = liquid.pool.at
    view.stones = stones.pool.at
    view.warp = warp.pool.at
  }
  function flown() {
    if (!view.on) return
    view.on = false
    sparks.swing(view, view.sparks, view.slag)
    smoke.swing(view, view.smoke)
    flash.pool.swing(view, view.flash)
    liquid.pool.swing(view, view.liquid, 8)
    stones.pool.swing(view, view.stones)
    warp.pool.swing(view, view.warp)
  }
  function blow(x, y, z, dx, dy, b, what, head, volt) {
    const s = STUFF[what],
      p = b.power,
      c = room(x, y, z)
    const lump = bell() * 0.3
    for (let i = 0; i < (p > 0.8 ? 3 : 1); i++) {
      const s = b.core * c * (p > 0.8 ? [0.46, 0.34, 0.24][i] : 1),
        far = i * 0.3 * b.core * c,
        lean = i ? lump * i + bell() * 0.1 : 0
      flash.add(
        CORE,
        x + dx * far - dy * lean,
        y + dy * far + dx * lean,
        z + 0.1,
        dx,
        dy,
        0,
        (0.045 + p * 0.035) * (1 - i * 0.22),
        s,
        s * 1.35,
        1,
        volt ? 0.8 - i * 0.26 : 1,
        volt ? 0.92 - i * 0.14 : 0.95 - i * 0.15,
        volt ? 1 : 0.84 - i * 0.28,
        0.5,
        bell() * 0.6,
      )
    }
    flash.add(
      FAN,
      x,
      y,
      z + 0.05,
      dx,
      dy,
      0,
      0.045 + p * 0.03,
      b.fan * 0.55 * c,
      b.fan * c,
      0.8,
      volt ? 0.5 : 1,
      volt ? 0.74 : 0.8,
      volt ? 1 : 0.55,
      0.45,
      bell() * 0.3,
    )
    out.shower(x, y, z, dx, dy, b, { n: s.sparks, cold: s.cold })
    if (!volt) out.slag(x, y, z, dx, dy, p, Math.round(b.slag * s.slag))
    if (b.embers) out.embers(x, y, z, dx, dy, Math.round(b.embers * s.sparks * c * c), 0.5 + p * 0.5, s.cold * 0.5)
    out.jet(x, y, z, dx, dy, b.jet, b.heat, 0.56 + p * 0.4, s.tint, 0, b.stay)
    if (b.rags) out.rags(x, y, z, dx, dy, b.rags, b.jet * 0.95, 0.5, s.tint)
    if (b.lick) out.lick(x, y, z, dx, dy, b.lick, b.lick * 1.25, b.heat * 1.15)
    if (p > 0.9)
      out.grind(x + dx * 0.04, y + dy * 0.04, z + 0.06, dx, dy, 130 * p * s.sparks * c, 0.15 * p, 24, s.cold, 0.13)
    out.sweat(x + dx * 0.06, y, z, dx, dy + 0.1, Math.round(b.sweat * s.sweat * c), 5 + p * 8)
    if (s.sweat > 0.5 && p > 0.5)
      out.mist(x, y, z, dx * (0.5 + p * 0.5), dy, Math.round(1 + p * 2), 0.16 + p * 0.16, 0.05)
    if (head) {
      if (p > 0.5) mouth(head, dx, p, false)
    } else if (b.blood * s.blood >= 1)
      out.blood(x + dx * 0.05, y, z + 0.06, dx, dy + 0.12, Math.round(b.blood * s.blood), 3 + p * p * 10, 1 + p * 0.65)
    if (b.dust) out.floor(x + dx * 0.25, 0, dx, b.dust, 0.16 + p * 0.3, 1.0 + p * 3.2, 0.36 + p * 0.34, PALE)
    const over = Math.max(y, 0.6)
    light(
      x + dx * 0.3 * p,
      over + 0.12 + p * 0.33,
      z + 0.62 + p * 0.34,
      volt ? VOLT : [1, 0.66 - 0.16 * p, 0.34 - 0.16 * p],
      b.lamp * (1.1 + p * p * 4.6),
      3.5 + p * 2.5,
      b.fade,
      { flick: p * 0.1 },
    )
    light(x - dx * 0.06, over + 0.06, z + 0.9, volt ? [0.66, 0.84, 1] : [1, 0.82, 0.58], b.lamp * 3.6, 3.4, 26)
    if (b.jet > 0.7)
      light(x + dx * b.jet * 0.4, y + dy * b.jet * 0.4 + 0.3, z - 0.5, volt ? VOLT : FIRE, b.lamp * 18, 9, 3.6, {
        flick: 0.16,
      })
    if (p >= 1)
      light(x + dx * 1.3, Math.max(y + dy + 0.3, 1.2), z - 2.3, volt ? VOLT : FIRE, b.lamp * 13, 9, 4.2, {
        flick: 0.16,
      })
    warp.add(SHOCK, x, y, z, dx, dy, 0, 0.1 + p * 0.09, b.bend * 0.2, b.bend * 1.25, 0.35 + p * 0.6)
    if (p >= 0.6) warp.add(PUNCH, x, y, z, dx, dy, 0, 0.09, b.bend * 0.35, b.bend * 0.5, 0.7 * p)
    if (b.jet > 0.7)
      warp.add(
        BREATH,
        x + dx * b.jet * 0.55,
        y + dy * b.jet * 0.5 + 0.35,
        z - 0.7,
        0,
        1,
        0,
        1.1,
        0.4 + b.jet * 0.2,
        0.8 + b.jet * 0.35,
        0.8,
        1,
      )
  }

  const fx = {
    group,
    warp: warp.group,
    lamps: lamps.group,
    flashes: lamps.flashes,
    ready: files,
    hit(e) {
      const bolt = electric(e),
        volt = bolt || (e.presentation === 'ranger' && e.move !== 'shot')
      if (bolt && e.ball) {
        lightning.shock(e.side, 0.8)
        lightning.pop(e.x, e.y, 0.28, 1.1)
        spray(e.x, e.y, 26)
      }
      smoke.volt = sparks.volt = volt
      if (bolt && e.armor) {
        lightning.discharge(e, 0.56)
        out.shower(e.x, e.y, 0.16, e.dir, 0.15, BLOW.solid, { n: 0.4 })
        warp.add(SHOCK, e.x, e.y, 0.08, e.dir, 0.08, 0, 0.12, 0.13, 0.48, 0.82)
        smoke.volt = sparks.volt = false
        return
      }
      const ball = e.move === 'shot' && !bolt ? burning(e, stop(e, e.armor ? -1 : 1)) : null,
        final = !e.armor && (e.dead || (e.last && e.kind === 'crush')),
        kind = final ? 'crush' : ball ? 'fire' : BLOW[e.kind] ? e.kind : 'solid',
        b = sized((e.scene || e.again ? THIN : BLOW)[kind], final ? null : ball),
        dir = Math.sign(e.dir || (e.by === 1 ? -1 : 1)),
        x = e.x,
        y = Math.max(e.y, 0.12),
        z = e.z ?? 0.1
      let up = e.launch ? 1.55 : e.slam ? -1.0 : e.level === 'high' ? 0.16 : e.level === 'low' ? 0.22 : 0.1
      if (final && up > 0) up = Math.max(up, lerp(0.75, 0.2, smooth(0.4, 1.4, y)))
      const l = Math.hypot(1, up),
        dx = dir / l,
        dy = up / l
      if (e.armor) {
        if (ball) fire.split(x, y, z, dir, ball.r, ball.hot)
        else stop(e, -1)
        out.shower(x, y, z, -dx, 0.2, BLOW.solid, { n: 0.9, cold: 0.7 })
        flash.add(
          FAN,
          x,
          y,
          z + 0.2,
          -dx,
          0.3,
          0,
          0.09,
          0.4,
          0.6,
          1.1,
          volt ? 0.5 : 1,
          volt ? 0.74 : 0.88,
          volt ? 1 : 0.72,
          0.5,
        )
        light(x - dx * 0.2, y, z + 0.4, volt ? VOLT : HOT, 0.7, 4, 14)
        warp.add(SHOCK, x, y, z, -dx, 0, 0, 0.12, 0.1, 0.7, 0.8)
        smoke.volt = sparks.volt = false
        return
      }
      if (e.kind === 'lash') steel.strike()
      struck(e.side)
      driven(e, dir)
      const what = STUFF[e.what] ? e.what : WEARS[e.who]?.[e.level] || 'skin',
        head = below(x, y, e.side)
      if (e.scene || e.again) aside(x, z, dir)
      blow(x, y, z, dx, dy, b, what, head, volt)
      if (ball) fire.splash(x, y, z, dir, ball.r, ball.hot)
      if (volt && !e.scene) lightning.strike(x, y, z, dir, b.power)
      if (e.stormReady && !final && !e.scene) lightning.ready(x, y, dir)
      if (e.counter && !final) {
        flash.add(
          FAN,
          x,
          y,
          z + 0.2,
          dx,
          dy,
          0,
          0.075,
          b.fan * 0.9,
          b.fan * 1.45,
          0.9,
          volt ? 0.5 : 1,
          volt ? 0.74 : 0.84,
          volt ? 1 : 0.6,
          0.6,
          0.5,
        )
        out.shower(x, y, z, dx, dy, b, { n: 0.7, spread: 1.3 })
        if (b.power > 0.8) out.hang(x, y, z, dx, dy, STUFF[what].sweat * room(x, y, z))
      }
      if (e.scene && !final && b.power >= 0.6) out.hang(x, y, z, dx, dy, 0.5 * b.power * room(x, y, z))
      if (final) this.ko(x, y, z, dx, dy, heads[e.side], e.again, !head, volt)
      flown()
      smoke.volt = sparks.volt = false
    },
    ko(x, y, z, dx, dy, head, again, face, volt = false) {
      const b = BLOW.crush,
        c = room(x, y, z)
      out.shower(x, y, z, dx, dy, b, { n: 0.7, fork: 0.4, spread: 1.2 })
      if (!volt) out.slag(x, y, z, dx, dy, 1.3, 26)
      out.rags(x, y, z, dx, dy, 14, 1.5, 0.5)
      out.sweat(x, y, z, dx, dy + 0.15, 90 * c, 13)
      out.hang(x, y, z, dx, dy, c)
      if (head && head[1] > -1) mouth(head, dx, 1.2, true)
      if (face) out.blood(x, y, z + 0.05, dx, dy + 0.2, 22, 14, 1.9)
      flash.add(
        FAN,
        x,
        y,
        z - 0.3,
        dx,
        dy,
        0,
        0.11,
        1.7,
        2.7,
        1,
        volt ? 0.46 : 1,
        volt ? 0.72 : 0.78,
        volt ? 1 : 0.5,
        0,
      )
      flash.add(
        CORE,
        x + dx * 0.1,
        y + dy * 0.1,
        z + 0.12,
        dx,
        dy,
        0,
        0.08,
        0.3 * c,
        0.46 * c,
        1,
        volt ? 0.58 : 1,
        volt ? 0.84 : 0.8,
        volt ? 1 : 0.55,
        0.5,
        bell() * 0.3,
      )
      out.jet(x + dx * 0.55, y + dy * 0.55, z - 0.25, dx, dy, again ? 1.0 : 2.3, 5, 0.55, undefined, 0.035)
      if (!again) out.surge(x + dx * 0.1, z, 0.82, 0.3)
      light(x - dx * 0.2, y + 0.2, z + 1.0, volt ? VOLT : HOT, 3.8, 8, 3.2)
      light(x + dx * 1.1, y + 0.8, z - 1.4, volt ? VOLT : FIRE, 11, 11, 4.5)
      warp.add(SHOCK, x, y, z, dx, dy, 0, 0.34, 0.4, 3.0, 1.35)
      for (let i = 0; i < 260 * few; i++) {
        const a = r() < 0.8 ? Math.abs(bell()) * 1.1 : 0.9 + r() * 1.3
        out.spray(dx, dy, a, r() * 6.283, W)
        const v = (1.5 + r() ** 1.3 * 17) * (1 - Math.min(a, 2) * 0.38),
          q = r() * 6.283,
          h = Math.sqrt(r()) * 0.16
        sparks.add(
          x + W[0] * 0.08 - dy * Math.cos(q) * h,
          y + W[1] * 0.08 + dx * Math.cos(q) * h,
          z + W[2] * 0.08 + Math.sin(q) * h,
          W[0] * v,
          W[1] * v + r() * 1.2,
          W[2] * v,
          0.3 + r() ** 1.5 * 0.9,
          0.0024 + r() ** 3 * 0.0085,
          6 + r() * 4,
          0.022,
          0.8 + r() * 0.3,
          0,
          r() * 0.02,
          0.8,
          0.06,
        )
      }
      sparks.volt = false
      if (lamps.open < 0.5)
        for (let i = 0; i < 240 * few; i++) {
          const px = x + bell() * 4.6,
            py = 1.5 + r() * 2.4,
            pz = -1.9 + r() * 2.5,
            wait = r() * 0.05
          if (i % 7 === 0)
            sparks.drop(
              px,
              py + 0.6,
              pz,
              bell() * 0.5,
              -2 - r() * 4,
              bell() * 0.4,
              1.4 + r(),
              0.0032 + r() * r() * 0.0062,
              1.05,
              wait,
              2,
            )
          else
            sparks.add(
              px,
              py,
              pz,
              dx * 0.5 + bell() * 0.9,
              -1.6 - r() ** 1.5 * 7,
              bell() * 0.5,
              0.25 + r() * 0.7,
              0.0022 + r() ** 3 * 0.007,
              0.9,
              0.03 + r() * 0.03,
              0.82 + r() * 0.28,
              0,
              wait,
              6,
              0.06,
            )
        }
    },
    block(e) {
      const bolt = electric(e),
        volt = (sparks.volt = bolt || (e.presentation === 'ranger' && e.move !== 'shot'))
      driven(e, Math.sign(e.dir || 1))
      if (bolt) lightning.discharge(e, 0.55)
      const ball = e.move === 'shot' && !bolt ? burning(e, stop(e, -1)) : null,
        dir = Math.sign(e.dir || 1),
        hard = BLOW[e.kind]?.power ?? 0.6,
        top = clamp((hard - 0.9) / 0.3, 0, 1) + (e.move === 'T' ? 0.6 : 0),
        x = e.x,
        y = e.y,
        z = (e.z ?? 0.1) + 0.08,
        up = 0.25 + bell() * 0.5,
        l = Math.hypot(1, up)
      if (ball) {
        fire.split(x, y, z, dir, ball.r, ball.hot)
        out.squeeze(x, y, z, dir, hard * 0.7)
        out.sweat(x + dir * 0.1, y + 0.04, z, dir * 0.55, 0.6, 14, 5)
        return
      }
      out.shower(
        x,
        y,
        z,
        -dir / l,
        up / l,
        {
          fine: 26 + 90 * hard + 50 * top,
          long: 2 + 9 * hard + 14 * top,
          speed: 9 + 11 * hard + 5 * top,
          life: 0.45 + hard * 0.2 + top * 0.15,
        },
        { cold: 0.55, spread: 1.15, fork: 0.3 },
      )
      out.shower(
        x,
        y,
        z,
        -dir * 0.5,
        0.87,
        { fine: 30 + 80 * hard, long: 0, speed: 7 + hard * 4, life: 0.42 },
        { cold: 0.35, spread: 1.7, fork: 0.1 },
      )
      flash.add(
        FAN,
        x,
        y,
        z + 0.1,
        -dir,
        0.2,
        0,
        0.06 + hard * 0.03,
        0.22 + hard * 0.26,
        0.38 + hard * 0.38,
        1.1,
        volt ? 0.5 : 0.96,
        volt ? 0.74 : 0.95,
        volt ? 1 : 0.92,
        0.5,
        bell() * 0.6,
      )
      flash.add(
        CORE,
        x,
        y,
        z,
        -dir,
        0.25,
        0,
        0.055 + hard * 0.03,
        0.16 + hard * 0.14,
        0.24 + hard * 0.18,
        1.05,
        0.92,
        0.95,
        1,
        0.5,
        bell() * 0.5,
      )
      const secs = 0.03 + hard * 0.115,
        wide = 0.05 + hard * 0.05
      for (const s of [1, -1]) {
        const lean = 0.2 + r() * 0.45,
          k = Math.hypot(lean, 1)
        out.grind(
          x,
          y + s * 0.03,
          z + 0.02,
          (-dir * lean) / k,
          s / k,
          (s > 0 ? 95 : 60) * (0.35 + hard),
          secs,
          (s > 0 ? 13 : 10) + hard * 7,
          0.6,
          wide,
        )
      }
      if (hard > 0.5)
        for (let i = 1; i < 3; i++)
          flash.add(
            CORE,
            x + bell() * 0.03,
            y + bell() * 0.05,
            z,
            -dir,
            0.25,
            0,
            secs * 0.32,
            (0.08 + hard * 0.07) * (1.1 - i * 0.2),
            (0.11 + hard * 0.1) * (1.1 - i * 0.2),
            1,
            volt ? 0.55 : 1,
            volt ? 0.78 : 0.92,
            volt ? 1 : 0.8,
            0.5,
            bell() * 0.9,
            0,
            secs * i * 0.32,
            1,
          )
      out.embers(x, y, z, -dir / l, up / l, 20 + 70 * hard, 0.34 + hard * 0.4, 0.3)
      out.sweat(x + dir * 0.1, y + 0.04, z, dir * 0.55, 0.6, Math.round(16 + 44 * hard), 4 + hard * 5)
      out.squeeze(x, y, z, dir, hard + top * 0.35)
      if (top > 0.3) {
        for (const q of [1, -1]) {
          const lean = 0.15 + r() * 0.55,
            k = Math.hypot(1, lean)
          out.grind(
            x + dir * 0.08,
            y + q * (0.05 + r() * 0.1),
            z + 0.04,
            dir / k,
            (q * lean) / k,
            62 * top,
            0.05 + r() * 0.03,
            15 + top * 5,
            0.45,
            0.1 + r() * 0.05,
          )
        }
        const s = slid[e.side]
        if (s) s.load = Math.min(0.7 + top * 0.22, 1.05)
      }
      if (hard > 0.5 && !volt) out.slag(x, y, z, -dir, 0.4, 0.5, Math.round(hard * 9 + top * 6))
      if (hard > 0.9) out.floor(x + dir * 0.35, 0, dir, 5, 0.28, 1.9, 0.4)
      light(x - dir * 0.15, y, z + 0.4, volt ? [0.66, 0.84, 1] : [1, 0.86, 0.66], 0.4 + hard * 0.9, 3.4, 18)
      light(x - dir * 0.3, y + 0.2, z + 0.3, volt ? VOLT : HOT, 0.5 + hard * 1.1, 3.2, 8, { flick: 0.25 })
      warp.add(SHOCK, x, y, z, -dir, 0, 0, 0.1, 0.06, 0.3 + hard * 0.34, 0.5 + hard * 0.4)
      sparks.volt = false
    },
    parry(e) {
      const ball = e.move === 'shot' ? burning(e, stop(e, -1, 1 - e.side)) : (stop(e, -1, 1 - e.side), null),
        x = e.x,
        y = e.y,
        z = (e.z ?? 0.1) + 0.1,
        k = e.tech ? 0.7 : 1,
        me = heads[e.side] ?? heads[0],
        you = heads[1 - e.side] ?? heads[1],
        dir = me[1] > -1 && you[1] > -1 && me[0] !== you[0] ? Math.sign(you[0] - me[0]) : e.side === 0 ? 1 : -1,
        a = 0.32 + r() * 0.3,
        dx = dir * Math.cos(a),
        dy = Math.sin(a)
      if (electric(e)) lightning.discharge({ x, y, dir }, 0.8)
      if (ball) fire.split(x, y, z, -dir, ball.r, ball.hot)
      flash.add(CORE, x, y, z, dx, dy, 0, 0.085, 0.26 * k, 0.44 * k, 1.15, 0.88, 0.94, 1, 0.6, bell() * 0.4)
      flash.add(FAN, x, y, z + 0.1, dx, dy, 0, 0.09, 0.6 * k, 0.95 * k, 1.3, 0.82, 0.92, 1, 0.6)
      flash.add(FAN, x, y, z + 0.1, -dy * dir, dx * dir, 0, 0.06, 0.24 * k, 0.4 * k, 0.9, 0.82, 0.92, 1, 0.6)
      out.fan(x, y, z, dx, dy, 290 * k, 38 * k, 31)
      out.shower(
        x,
        y,
        z,
        -dx,
        -dy * 0.3,
        { fine: 34 * k, long: 3 * k, speed: 13, life: 0.55 },
        { cold: 0.6, spread: 1.2, fork: 0.4 },
      )
      const secs = 0.23 * (e.tech ? 0.72 : 1)
      out.grind(x, y, z, dx, dy, 320 * k, secs, 21)
      for (let i = 1; i < 5; i++)
        flash.add(
          CORE,
          x + bell() * 0.03,
          y + bell() * 0.03,
          z,
          dx,
          dy,
          0,
          secs * 0.27,
          0.17 * k * (1.12 - i * 0.14),
          0.28 * k * (1.12 - i * 0.14),
          1,
          1,
          0.92 - i * 0.03,
          0.8 - i * 0.08,
          0.6,
          bell() * 0.9,
          0,
          secs * (i * 0.2 - 0.04),
          1,
        )
      light(x + dx * 0.05, y + 0.05, z + 0.45, [1, 0.84, 0.6], 1.1 * k, 4, 7, { flick: 0.45 })
      out.slag(x, y, z, dx, dy, 0.8, 6)
      out.rags(x, y, z, dx, dy, 5, 0.8, 0.5, GREY)
      light(x - dx * 0.1, y, z + 0.6, [0.92, 0.95, 1], 1.6 * k, 6, 12)
      light(x + dx * 0.3, y, z - 0.9, [1, 0.9, 0.76], 4 * k, 7, 14)
      warp.add(SHOCK, x, y, z, dx, dy, 0, 0.2, 0.15, 1.7 * k, 1.25)
      warp.add(SHOCK, x, y, z, -dx, -dy, 0, 0.14, 0.1, 0.9 * k, 0.8)
    },
    dust({ x, z = 0, dir = 0, power = 0.5, kind = 'land' }) {
      if (power < 0.15) return
      if (power > 0.8 && kind === 'land' && !(now - broke.t < 0.25 && Math.hypot(broke.x - x, broke.z - z) < 1.2)) {
        const gap = (h) => (h ? Math.hypot(h[0] - x, h[2] - z) : 9),
          side = gap(last[1].hip) < gap(last[0].hip) ? 1 : 0,
          h = last[side].hip
        if (gap(h) < 0.9 && heads[side][1] - h[1] < 0.45) {
          if (h[1] > LOW) {
            down[side].left = 0.14
            down[side].x = x
          } else this.thud({ x: h[0], z: h[2] })
          return
        }
      }
      const n = Math.round((kind === 'dash' ? 3 : 4) + power * 4)
      out.floor(x, z, dir, n, 0.2 + power * 0.2, 0.9 + power * 1.5, 0.26 + power * 0.2)
      if (power > 0.8) {
        for (let i = 0; i < 6; i++)
          stones.add(
            x + bell() * 0.2,
            0.02,
            z + bell() * 0.2,
            bell() * 1.6,
            0.8 + r() * 1.4,
            bell() * 1.2,
            0.005 + r() * 0.008,
            1.4,
          )
        if (!out.wet) marks.add(DUST, x, z, r() * 6, 0.55, 1.3, 9, 0.5)
      }
    },
    thud({ x, z = 0, power = 1 }) {
      out.surge(x, z, 0.6 * power, 0.42)
      for (let i = 0; i < 14 * power; i++)
        stones.add(
          x + bell() * 0.7,
          0.02,
          z + bell() * 0.3,
          bell() * 1.8,
          0.7 + r() * 1.7,
          bell() * 1.3,
          0.004 + r() * r() * 0.01,
          1.6,
          { flat: 0.3 + r() * 0.4, rust: r() < 0.4 },
        )
      for (let j = 0; j < 2; j++)
        out.whip(
          SWEAT,
          x + (j ? 0.42 : -0.42),
          0.03,
          z + 0.1,
          j ? 0.75 : -0.75,
          0.66,
          Math.round(46 * power),
          3.4 + r() * 1.4,
          { arcs: 2, wide: 1, size: 1.25, loose: 0.6, up: 0.5 },
        )
      if (!out.wet) marks.add(DUST, x, z, 0, 0.62, 1.7, 14, 0.6)
    },
    slam(e) {
      const x = e.x,
        z = e.z ?? 0,
        p = e.power ?? 1
      out.surge(x, z, 0.65 + p * 0.35)
      broke.x = x
      broke.z = z
      broke.t = now
      for (const d of down) if (Math.abs(d.x - x) < 0.8) d.left = 0
      for (let i = 0; i < 36 * p; i++) {
        const slab = i < 6,
          a = r() * 6.283,
          s = (0.5 + r() ** 1.4 * 3.4) * (slab ? 0.5 : 1),
          c = Math.cos(a),
          t = Math.sin(a)
        stones.add(
          x + c * 0.18,
          0.02,
          z + t * 0.16,
          c * s,
          slab ? 1.5 + r() * 1.7 * p : 1.3 + r() * 3.9 * p,
          t * s * 0.7,
          slab ? 0.018 + r() * 0.022 : 0.0035 + r() * r() * 0.015,
          2.6 + r(),
          { flat: slab ? 0.2 + r() * 0.18 : 0.3 + r() * 0.5, steel: r() < 0.4 ? 1 : 0, rust: !slab && r() < 0.3 },
        )
      }
      for (let j = 0; j < 2; j++) {
        const s = j ? 1 : -1,
          lean = [0.05 + r() * 0.12, 0.25 + r() * 0.25, 0.65 + r() * 0.5],
          pace = [0.75 + r() * 0.5, 0.35 + r() * 0.75, 0.25 + r() * 0.55]
        for (let i = 0; i < 46 * p * few * (out.wet ? 0.4 : 1); i++) {
          const f = r() < 0.5 ? 0 : r() < 0.6 ? 1 : 2,
            a = lean[f] + bell() * 0.16,
            v = (1.5 + r() ** 1.5 * 13) * pace[f],
            dz = bell() * 0.45
          sparks.add(
            x + s * r() * 0.3,
            0.02 + r() * 0.03,
            z + bell() * 0.2,
            s * Math.cos(a) * v,
            Math.abs(Math.sin(a)) * v + 0.3,
            dz * v,
            0.1 + r() ** 1.7 * 0.6,
            0.0013 + r() ** 3 * 0.0042,
            4 + r() * 3,
            0.012 + r() * 0.022,
            0.78 + r() * 0.34,
            0,
            r() * 0.02,
          )
        }
        out.whip(SWEAT, x + s * 0.1, 0.03, z + 0.05, s * 0.8, 0.6, Math.round(70 * p), 5.2 + r() * 2, {
          arcs: 3,
          wide: 0.8,
          size: 1.25,
          loose: 0.5,
          up: 0.8,
        })
      }
      out.slag(x, 0.08, z, 0, 1, 0.7, Math.round(8 * p))
      if (p > 0.8) crack(x + bell() * 0.12, z, r() * 6.3, 0.72 * p, 1.35, 0)
      if (!out.wet) marks.add(DUST, x, z, r() * 6.3, 1.05 * p, 1.3, 40, 0.7)
      light(x, 0.22, z + 0.42, HOT, 1.1 * p, 3.2, 13)
      light(x, 0.55, z - 0.9, HOT, 2.2 * p, 5, 9)
      warp.add(SHOCK, x, 0.15, z, 0, 1, 0, 0.2, 0.2, 1.6 * p, 0.6)
    },
    wall(e) {
      const s = Math.sign(e.dir || e.x || 1),
        x = s * Math.min(Math.abs(e.x) + 0.44, 5.24),
        p = e.power ?? 1,
        high = e.y > 2.1,
        y = high ? e.y - 0.4 : 1.06
      out.rail(x, y, s, high ? 0.7 : 1)
      out.slag(x - s * 0.05, y, 0.05, -s * 0.5, 0.8, 1.1, 20)
      out.embers(x, y, 0, -s * 0.3, 0.9, 40, 0.8)
      out.shed(x, y, s, high ? 0.5 : 1)
      out.plates(x, y, s, 1)
      out.floor(x - s * 0.15, 0, -s, 6, 0.32, 2.8, 0.4)
      out.sweat(x - s * 0.25, e.y + 0.35, 0.1, s * 0.5, 0.8, 60, 7)
      for (let i = 0; i < 2; i++) {
        const k = i ? 1 : 0.5 + r() * 0.3,
          z = 0.02 + (i - 0.5) * 0.34 + bell() * 0.08,
          a = 0.35 + bell() * 0.7,
          late = i ? 0 : 0.012
        flash.add(
          CORE,
          x,
          y,
          z,
          s * a,
          0.94,
          0,
          0.05 + r() * 0.025,
          0.27 * k,
          0.42 * k,
          1.2,
          1,
          0.93,
          0.82,
          0.5,
          0,
          0,
          late,
        )
        flash.add(
          FAN,
          x,
          y,
          z,
          s * (a + 0.15),
          0.89,
          0,
          0.06 + r() * 0.03,
          0.55 * k,
          1.15 * k,
          1,
          1,
          0.84,
          0.62,
          0.45,
          0,
          0,
          late,
        )
      }
      out.grind(x, y, 0.05, -s * 0.3, 0.95, 110 * p, 0.11, 15, 0.35, 0.3)
      if (!high) out.grind(x, y * 0.65, 0.28, -s * 0.25, 0.97, 60 * p, 0.07, 12, 0.35, 0.24)
      light(x - s * 0.02, y + 0.1, 0.4, [1, 0.86, 0.68], 1.7 * p, 4.5, 14)
      light(x + s * 0.1, y + 0.3, -0.55, HOT, 8 * p, 7, 8)
      warp.add(SHOCK, x, y, 0, -s, 0.2, 0, 0.2, 0.2, 1.8 * p, 1)
    },
    burst(e) {
      const soft = e.look === 'lightning' && lightning.near(e.x, e.y)
      if (soft || e.ball) {
        const over = soft && soft.left < 0.1
        stop(e, -1)
        lightning.pop(e.x, e.y, soft ? soft.r : 0.25, over ? 0.45 : 1)
        if (!over) {
          spray(e.x, e.y, 30)
          warp.add(SHOCK, e.x, e.y, 0.08, 1, 0, 0, 0.12, 0.1, 0.7, 0.7)
        }
        return
      }
      if (e.look === 'lightning') {
        stop(e, -1)
        lightning.discharge(e, 0.7)
        return
      }
      const ball = stop(e, -1)
      if (ball) {
        if (met.both) fire.meet(met.x, met.y, 0.1, ball.r, ball.hot)
        else fire.fade(ball.x, ball.y, 0.1, ball.dir, ball.r, ball.hot)
        if (!met.other) return
      }
      if (e.look === 'wave') {
        out.floor(e.x, 0, 0, 5, 0.34, 1.4, 0.44)
        for (let i = 0; i < 3; i++)
          smoke.add(
            BURST,
            e.x + bell() * 0.12,
            0.04,
            -0.2 - i * 0.06,
            bell() * 0.8,
            1.8 + r(),
            0,
            0.5,
            0.3,
            0.75 + r() * 0.4,
            1.57 + bell() * 0.5,
            0,
            0.85,
            ...ASH,
            2.6,
            { flip: r() < 0.5, drag: 5, grow: 12, from: 1, long: 1.2, wait: i * 0.02 },
          )
        for (let i = 0; i < 12; i++)
          stones.add(e.x, 0.03, bell() * 0.3, bell() * 2.2, 1.4 + r() * 2.8, bell(), 0.006 + r() * 0.014, 2)
        light(e.x, 0.6, -0.5, FIRE, 3.5, 6, 8)
        return
      }
      const k = e.small ? 0.6 : 1,
        a = r() * 6.283,
        dx = Math.cos(a),
        dy = Math.abs(Math.sin(a))
      for (let i = 0; i < 40 * k * few; i++) {
        out.spray(dx, dy, i % 3 ? Math.abs(bell()) * 0.7 : r() * 3, r() * 6.283, W)
        const s = 2 + r() ** 1.4 * 11
        sparks.add(
          e.x,
          e.y,
          0.1,
          W[0] * s,
          W[1] * s,
          W[2] * s,
          0.06 + r() * r() * 0.26,
          0.0014 + r() * 0.0016,
          6 + r() * 2,
          0.012 + r() * 0.014,
          1,
          0.8,
          0,
          5,
        )
      }
      flash.add(FAN, e.x, e.y, 0.3, dx, dy, 0, 0.07, 0.24 * k, 0.4 * k, 1.1, 0.8, 0.9, 1, 0.5)
      light(e.x, e.y, 0.5, [0.75, 0.87, 1], 0.7 * k, 3, 18)
      warp.add(SHOCK, e.x, e.y, 0.1, dx, dy, 0, 0.1, 0.05, 0.45 * k, 0.8)
    },
    shoot({ side, look, r: radius, hot, x, y, dir = side ? -1 : 1, signature, ball }: Launch) {
      const q = sent[side]
      if (!q) return
      q.look = look
      q.hot = !!hot
      q.r = look === 'arrow' ? ARROW : radius || (hot ? SIZE * 1.3 : SIZE)
      if (ball) lightning.leave(x, dir, radius || 0.25)
      else if (look === 'lightning' && Number.isFinite(x) && Number.isFinite(y))
        lightning.discharge({ x, y, dir }, signature ? 0.68 : 0.44)
    },
    casts(side, shot, from = 0) {
      if (sent[side]) Object.assign(sent[side], { round: shot?.ball ? shot.r : 0, from })
    },
    arc(side, where, k, dir, signature) {
      palm(where, 'L', left)
      palm(where, 'R', right)
      lightning.charge(side, left, right, k, dir, signature, signature ? 0 : sent[side]?.round, sent[side]?.from)
    },
    bolts: lightning.draw,
    craft,
    forge,
    deck,
    coals,
    haul(side, where) {
      const h = where('handR')
      palm(where, 'R', right)
      for (let i = 0; i < 3; i++) right[i] = (right[i] + h[i]) / 2
      forge.haul(side, right)
    },
    draw(side, where, k, dir) {
      palm(where, 'L', left)
      palm(where, 'R', right)
      craft.draw(side, left, right, k, dir)
    },
    gather(side, where, k, radius, hot, dir) {
      palm(where, 'L', left)
      palm(where, 'R', right)
      fire.charge(side, left, right, k, radius, hot, dir)
    },
    charge(side, a, b, k, radius, hot, dir) {
      fire.charge(side, a, b, k, radius, hot, dir)
    },
    shots(list, a = 1) {
      steel.begin()
      for (const s of shots.values()) s.seen = false
      for (const s of list) {
        if (s.look === 'lightning') {
          sent[s.side].look = s.look
          continue
        }
        let q = shots.get(s.id)
        if (!q) {
          q = {
            seen: true,
            x: s.x,
            y: s.y,
            dir: s.dir,
            look: s.look,
            spin: r() * 6,
            back: 0.3,
            way: 0.08,
            step: 0,
            side: s.side,
            went: 0,
            r: s.look === 'arrow' ? ARROW : s.r || SIZE,
            hot: !!s.hot,
            v: s.v || 6,
          }
          shots.set(s.id, q)
          if (s.look === 'arrow') {
            fx.shoot(s)
            q.x = s.prevX ?? s.x
            craft.born(s)
          } else if (s.look === 'fire') {
            fx.shoot(s)
            q.x = s.prevX ?? s.x
            fire.born(s.id, s.side, q.x, s.y, s.dir, q.r, q.hot, q.v)
          } else if (s.look !== 'wave') warp.add(PUNCH, s.x, s.y, 0.1, s.dir, 0, 0, 0.12, 0.1, 0.3, 0.8)
        }
        q.seen = true
        q.went = 0
        const x = s.look === 'fire' || s.look === 'arrow' ? lerp(s.prevX ?? s.x, s.x, a) : s.x,
          moved = Math.abs(x - q.x),
          t = moved / Math.max(s.v || 6, 1)
        if (s.look === 'fire') fire.fly(s.id, x, s.y, moved, q.v)
        else if (s.look === 'arrow') craft.fly(s.id, x, s.y, moved, q.v)
        else if (s.look === 'wave') {
          q.step += moved
          while (q.step > 0.17) {
            q.step -= 0.17
            wave(x - s.dir * q.step, s.dir, s.id)
          }
        } else {
          const back = t * 52
          q.spin += back
          if (moved > 0.001) {
            q.back = back * 0.6
            q.way = moved * 0.6
          }
          for (let i = -1; i < 2; i++) {
            const y = s.y + i * 0.085,
              z = 0.12 + i * 0.05,
              a = q.spin + i * 1.9,
              bx = x - s.dir * Math.abs(i) * 0.1
            steel.fly(
              bx,
              y,
              z,
              s.dir * q.way,
              0,
              0,
              -s.dir * a,
              -s.dir * q.back,
              0.5 + i * 0.35,
              i ? 1.9 : 2.5,
              i ? 0.5 : 0.62,
            )
            if (moved > 0.001) {
              trails.add(
                2000 + (s.id % 50) * 4 + i,
                bx,
                y,
                z,
                i ? 1.0 : 1.6,
                i ? 0.02 : 0.034,
                0.13,
                0.82,
                1.7,
                1.02,
                0.52,
              )
              if (r() < 0.45)
                sparks.add(
                  bx,
                  y,
                  z,
                  -s.dir * (1 + r() * 2.5),
                  bell() * 0.9,
                  bell() * 0.6,
                  0.18 + r() * 0.3,
                  0.0026,
                  3.2,
                  0.03,
                  0.9,
                )
            }
            if (Math.cos(a) > 0.93 && moved > 0.001)
              flash.add(GLINT, bx, y, z + 0.05, 1, 0, 0, 0.05, 0.11, 0.18, 1.3, 0.85, 0.93, 1, 0.3, a)
          }
          light(x, s.y, 0.42, HOT, 0.62, 3.2, 14, { key: 900 + (s.id % 50) })
          if (moved > 0.001 && r() < 0.5) warp.add(PUNCH, x - s.dir * 0.1, s.y, 0.1, s.dir, 0, 0, 0.1, 0.16, 0.22, 0.7)
        }
        q.x = x
        q.y = s.y
      }
      steel.thrown = steel.n
      for (const [id, s] of shots)
        if (!s.seen) {
          shots.delete(id)
          if (s.look === 'fire') fire.gone(id, s.went, s.v)
          else if (s.look === 'arrow') craft.gone(id)
          else if (s.look !== 'wave') spill(s)
        }
    },
    lash(on, from, to) {
      if (on && from && to) lash = { a: from, b: to, on: true }
      else if (lash) lash.on = false
    },
    limb(side, bone, from, to, speed) {
      const k = smooth(10, 30, speed)
      if (k <= 0 || now <= calm[side]) return
      const id = (keys[side][bone] ??= nextLimb++),
        w = WIDE[bone.replace(/[RL]$/, '')] ?? 0.06
      trails.add(id, to[0], to[1], to[2], k, w, 0.16, 0, AIR, AIR, AIR)
    },
    follow(side, where, dt, swings = true) {
      const took = dt > 1e-6 ? dt : 1 / 60
      lightning.follow(side, (n) => eyeOf(where, n))
      const h = where('head')
      if (h) {
        for (let i = 0; i < 3; i++) heads[side][i] = h[i]
        if (spit[side].left > 0) pour(spit[side], h, where)
      }
      const hip = eyeOf(where, 'root'),
        was = (last[side].hip ??= [0, 0, 0])
      let calmly = 1
      if (hip) {
        calmly = 1 - smooth(9, 18, Math.hypot(hip[0] - was[0], hip[1] - was[1], hip[2] - was[2]) / took)
        for (let k = 0; k < 3; k++) was[k] = hip[k]
      }
      brake(side, where, dt, hip)
      const d = down[side]
      if (d.left > 0 && hip) {
        d.left -= dt
        if (hip[1] <= LOW) {
          d.left = 0
          this.thud({ x: hip[0], z: hip[2] })
        } else if (d.left <= 0) out.floor(hip[0], hip[2], 0, 6, 0.36, 2.0, 0.42)
      }
      let kick = 0
      for (let i = 0; i < 4; i++) {
        const [end, joint, more, broad, thick] = LIMBS[i],
          a = where(joint),
          b = where(end),
          q = (last[side][end] ??= { on: false, a: [0, 0, 0], b: [0, 0, 0] })
        if (!a || !b) continue
        const c = typeof more === 'string' ? where(more) : b,
          l = c === b ? 1 + more / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1) : 1
        for (let k = 0; k < 3; k++) W[k] = a[k] + (c[k] - a[k]) * l
        const out = Math.hypot(W[0] - q.b[0], W[1] - q.b[1], W[2] - q.b[2]),
          up = Math.hypot(a[0] - q.a[0], a[1] - q.a[1], a[2] - q.a[2]),
          k =
            swings && q.on && now > calm[side] && out < Math.min(2.4, took * 130)
              ? (i < 2 ? smooth(10, 30, out / took) : smooth(14, 34, out / took) * (1 - 0.95 * kick)) * calmly
              : 0
        if (i < 2) kick = Math.max(kick, k)
        if (k > 0)
          trails.add(
            100 + side * 10 + i,
            W[0],
            W[1],
            W[2],
            k,
            thick,
            0.17,
            0,
            AIR,
            AIR,
            AIR,
            a,
            clamp(up / Math.max(out, 1e-3), 0.15, 1),
            broad,
          )
        q.on = true
        for (let k = 0; k < 3; k++) {
          q.a[k] = a[k]
          q.b[k] = W[k]
        }
      }
    },
    blood({ at, dir = 1, power = 1 }: Spray) {
      const d = aim(dir),
        l = Array.isArray(dir) ? Math.hypot(dir[0], dir[1]) || 1 : 1
      out.spurt(at[0], at[1], at[2] ?? 0.1, d[0], d[1], (dir[2] || 0) / l, power)
    },
    sweat({ at, dir = 1, power = 1 }: Spray) {
      const d = aim(dir)
      out.sweat(at[0], at[1], at[2] ?? 0.1, d[0], d[1], Math.round(12 + power * 60), 4 + power * 9)
    },

    beam(from, to, { power = 1, colour = [1, 0.78, 0.5], seconds = 0.35, wide = 0.1, matter = false } = {}) {
      flash.add(
        BEAM,
        from[0],
        from[1],
        from[2],
        to[0] - from[0],
        to[1] - from[1],
        to[2] - from[2],
        seconds,
        wide * 0.6,
        wide,
        3 * power,
        ...colour,
        0.1,
        0,
        matter ? 1 : 0,
      )
      light(
        (from[0] + to[0]) / 2,
        (from[1] + to[1]) / 2,
        (from[2] + to[2]) / 2 + 0.3,
        colour,
        1.6 * power,
        5,
        3 / Math.max(seconds, 0.05),
      )
    },
    lamp(at, colour = [1, 0.93, 0.84], power = 1, radius = 5, key = 901) {
      light(at[0], at[1], at[2], colour, power, radius, 14, { key })
    },
    fire(at, { size = 1, seconds = 1, power = 1 } = {}) {
      return job('fire', at, [0, 1, 0], power, seconds, size)
    },
    steam(at, dir = [0, 1, 0], { amount = 1, seconds = 1, size = 1 } = {}) {
      return job('steam', at, dir, amount, seconds, size)
    },
    sparks(at, dir = [0, 1, 0], amount = 1, seconds = 0.5) {
      return job('sparks', at, dir, amount, seconds, 1)
    },
    rain(freeze: number | false | null = 0, { amount = 1, red = 0 } = {}) {
      const off = freeze === false || freeze == null || (lamps.open > 0.5 && !red)
      rain.set(off ? 0 : +freeze, off ? 0 : amount, red)
    },
    get gore() {
      return level
    },
    set gore(v: boolean | Gore) {
      level(v)
    },

    update(dt, camera, real = dt) {
      lightning.pass(real)
      if (awake === 1 || awake === 2) guest ||= thrown() !== woke || jobs.some((j) => j.left > 0 && j.x < 900)
      if (awake === 2) {
        awake = 3
        const wet = rain.want !== MIST
        if (!guest && !wet) this.clear(true)
        else {
          coals.forget(900)
          if (!wet) rain.clear()
          if (lash?.a[0] > 900) {
            lash = null
            steel.clear()
          }
        }
      } else if (loaded && !awake && !parts.some((p) => p !== marks && p.meshes.some((m) => m.visible))) wake(camera)
      const stopped = real > 0 && dt < real * 0.03
      hold = stopped ? hold + real : 0
      const pace = stopped ? lerp(1, 0.26, smooth(0.045, 0.12, hold)) : real > 0 ? dt / real : 0,
        step = stopped ? real * pace : dt
      now += step
      truth += real
      shared.uClock.value.set(now, truth)
      shared.uShut.value = clamp(pace * 2.4, 0.1, 1)
      camera.updateMatrixWorld()
      {
        const m = camera.matrixWorld.elements
        eye.x = m[12]
        eye.y = m[13]
        eye.z = m[14]
        eye.k = 2 / camera.projectionMatrix.elements[5]
      }
      for (const j of jobs)
        if (j.left > 0) work(j, Math.min(step, j.left))
        else j.what = ''
      if (lash) {
        steel.lash(lash.on, lash.a, lash.b, step)
        if (lash.on && step > 1e-5 && steel.out > 0.5) whip(step)
        if (!lash.on && steel.out <= 0) lash = null
      }
      fire.update(now, step)
      strokes.begin()
      craft.update(step, real)
      if (awake === 1) forge.fall(FALLS, 0)
      forge.update(step, real)
      coals.update(step)
      deck.update(step, real)
      strokes.flush()
      let root = group
      while (root.parent) root = root.parent
      lamps.update(root === group ? null : root, step, real)
      out.wet = lamps.wet
      sparks.update(now, truth)
      smoke.update(now, truth)
      flash.update(now, truth)
      liquid.update(now)
      splash.update(now, camera)
      marks.update(now)
      stones.update(now)
      trails.update(now * 0.67 + truth * 0.33, camera, real)
      rain.update(dt, real, camera)
      const hall = quality === 'low' ? null : lamps.hall
      if (hall) {
        steelAt[0].at = hall.uPourAt.value
        steelAt[0].power = hall.uHot.value
        steelAt[1].at = hall.uDoorAt.value
        steelAt[1].power = hall.uHot.value * hall.uDoor.value
      }
      warp.update(now, truth, hall && steelAt)
      sparks.flush(now)
      smoke.flush(now, camera)
      flash.flush()
      liquid.flush(now)
      splash.flush(now)
      marks.flush(now)
      stones.flush(now)
      steel.loose(step, 0.6 / 60, ring)
      steel.flush()
      warp.flush()
      for (const [m, d] of thin) {
        d.visible = m.visible
        if (m.isInstancedMesh) d.count = m.count
      }
      if (awake === 1) woke = thrown()
    },
    async warm(gl, scene, camera) {
      await files
      if (awake !== 1) wake(camera)
    },
    pave(floor) {
      paved = out.paved = floor
      stones.wood = floor === 'wood'
      plates.stone = floor === 'stone'
    },
    within(paved, draw) {
      const m = plates.plates,
        was = plates.stone,
        { visible, count } = m
      plates.stone = paved === 'stone'
      m.visible = true
      m.count = 1
      try {
        return draw()
      } finally {
        plates.stone = was
        m.visible = visible
        m.count = count
      }
    },
    clear(floor = false) {
      for (const p of parts) if (p !== marks || floor) p.clear()
      for (const w of slid) {
        w.until = -9
        w.load = 0
        for (const q of w.feet) {
          q.on = false
          q.way = q.dust = q.fire = q.wet = 0
        }
      }
      if (floor) broken.fill(99)
      for (const [, d] of thin) d.visible = false
      warp.clear()
      lamps.clear()
      fire.clear()
      craft.clear()
      forge.clear()
      deck.clear()
      coals.clear()
      lightning.clear()
      for (const s of sent) s.look = ''
      for (const j of jobs) j.left = 0
      shots.clear()
      lash = null
      hold = 0
      for (const s of last) for (const k in s) delete s[k]
      heads[0][1] = heads[1][1] = calm[0] = calm[1] = -9
      spit[0].left = spit[1].left = down[0].left = down[1].left = 0
      broke.t = -9
    },
    dispose() {
      for (const p of parts) p.dispose()
      for (const [, d] of thin) d.material.dispose()
      warp.dispose()
      lamps.dispose()
      lightning.dispose()
      group.removeFromParent()
    },
  }
  const met = { both: false, other: false, x: 0, y: 0 }
  function stop(e, went, by = e.by) {
    let ball = null,
      n = 0,
      sides = 0
    met.other = false
    met.x = met.y = 0
    for (const s of shots.values())
      if ((by ?? s.side) === s.side && Math.abs(s.x - e.x) < 1 && Math.abs(s.y - e.y) < 1) {
        s.went = went
        n++
        sides |= 1 << s.side
        met.x += s.x
        met.y += s.y
        if (s.look !== 'fire' && s.look !== 'arrow') met.other = true
        else if (!ball || s.r > ball.r) ball = s
      }
    met.both = sides === 3
    met.x /= n || 1
    met.y /= n || 1
    return ball
  }
  function burning(e, ball) {
    const q = sent[e.by]
    return ball || (/^(fire|arrow)$/.test(e.look ?? q?.look) ? q : null)
  }
  const sized = (b, ball) => {
    if (!ball) return b
    const k = (ball.r / SIZE) * (ball.hot ? 1.15 : 1)
    return {
      ...b,
      core: b.core * k,
      fan: b.fan * k,
      jet: b.jet * k,
      lick: b.lick * k,
      lamp: b.lamp * k,
      embers: Math.round(b.embers * k),
    }
  }
  const left = [0, 0, 0],
    right = [0, 0, 0],
    palm = (where, s, to) => {
      const h = where('hand' + s),
        f = where('fore' + s),
        l = Math.hypot(h[0] - f[0], h[1] - f[1], h[2] - f[2]) || 1
      for (let i = 0; i < 3; i++) to[i] = h[i] + ((h[i] - f[i]) / l) * 0.09
    }
  function spill(q) {
    const [on, more, up, high] = q.went < 0 ? [-3.6, -3.4, 2.2, 3.2] : q.went ? [2.6, 3, 1.2, 2.6] : [6, 2.6, 0.2, 0.8],
      far = q.went > 0 ? 0.34 : 0
    for (let i = -1; i < 2; i++) {
      const v = q.dir * (on + r() * more)
      steel.drop(
        q.x + q.dir * (far - Math.abs(i) * 0.1),
        q.y + i * 0.085,
        far ? -0.26 - r() * 0.1 : 0.16 + i * 0.06,
        v,
        up + r() * high,
        far ? -0.3 - r() * 1.4 : (i < 1 ? 1 : -1) * (1.6 + r() * 1.6),
        -q.dir * (q.spin + i * 1.9),
        -Math.sign(v) * (18 + r() * 20),
        0.5 + i * 0.35,
        i ? 1.9 : 2.5,
        i ? 0.5 : 0.62,
      )
    }
  }
  function ring(x, y, z, hard) {
    for (let i = 0; i < 3 + hard; i++)
      sparks.add(
        x,
        y + 0.01,
        z,
        bell() * 1.6,
        0.4 + r() * hard * 0.5,
        bell() * 1.4,
        0.1 + r() * 0.22,
        0.0018 + r() * 0.0012,
        4,
        0.02,
        0.9,
      )
  }
  function level(v: boolean | Gore): void {
    out.gore = level.level = v === true ? 'full' : v === false ? 'off' : v
  }
  level(true)
  const FALLS = [{ id: -4, x: 1000, y: 2, k: 8, fall: 15, wide: 0.4, age: 20 }],
    MIST = 0.08,
    thrown = () => {
      let n = 0
      for (const p of parts) if (p.pool) n += p.pool.at
      return n
    }
  function wake(camera) {
    awake = 1
    const x = 1000,
      e = { x, y: 1.1, dir: 1, kind: 'crush', level: 'high', who: 'mako', dead: true }
    fx.hit(e)
    fx.block(e)
    fx.slam({ x, power: 1 })
    fx.wall({ x, y: 1.1, dir: 1 })
    fx.beam([x - 1, 1, 0], [x + 1, 1, 0])
    fx.lash(true, [x - 1, 1, 0], [x + 1, 1, 0])
    fx.rain(0, { amount: MIST })
    warp.add(PUNCH, x, 1, 0, 1, 0, 0, 1, 0.2, 0.3, 1)
    deck.pull(0, x, 1, 2.9, false)
    deck.tow(0, 2.4, 1.4)
    coals.lay(0, { x0: x - 0.6, x1: x + 0.6, face: 1, hot: true, lit: 0.01, time: 9 })
    coals.hold(0, 40)
    lightning.charge(0, [x, 1, 0], [x + 0.2, 1, 0], 1, 1, false)
    for (let i = 0; i < 3; i++) {
      fx.limb(0, 'handR', [x + i * 0.2, 1, 0], [x + 0.2 + i * 0.2, 1.1, 0], 20)
      fx.shots([
        { id: -1, x: x + i * 0.1, y: 1, dir: 1, look: 'knife', v: 7, side: 0 },
        { id: -2, x: x + i * 0.1, y: 1, dir: 1, look: 'fire', v: 6, r: SIZE, side: 0 },
        { id: -3, x: x + i * 0.1, y: 0.3, dir: 1, look: 'arrow', v: 9, side: 0 },
      ])
      craft.draw(1, [x + 0.4, 1.2, 0], [x - 0.2, 1.2, 0], 0.9, 1)
      forge.haul(0, [x, 1.9, 0])
      forge.fall(FALLS, 1 / 60)
      if (!i) forge.crash({ x, y: 0, on: 'floor' })
      fx.update(1 / 60, camera, 1 / 60)
    }
    shots.delete(-2)
    shots.delete(-3)
    craft.gone(-3)
    sent[0].look = ''
    woke = thrown()
    guest = false
  }
  flash.meshes[0].onAfterRender = () => {
    if (awake === 1) awake = 2
  }
  function wave(x, dir, id) {
    const tall = 0.55 + r() * r() * 0.75
    smoke.add(
      BURST,
      x,
      0.03,
      -0.16 - r() * 0.12,
      dir * (1.4 + r()),
      1.6 + r() * 1.6,
      0,
      0.34 + r() * 0.22,
      0.26 * tall,
      tall,
      dir * (1.15 + bell() * 0.35),
      0,
      0.9,
      ...ASH,
      3.4,
      { flip: dir < 0, drag: 5, lift: 0.4, grow: 11, from: 1, long: 1.25 },
    )
    if (r() < 0.6)
      smoke.add(
        BURST,
        x - dir * 0.1,
        0.05,
        -0.34,
        dir * 0.5,
        1.0 + r(),
        0,
        0.6 + r() * 0.4,
        0.2,
        0.55 + r() * 0.45,
        dir * (1.4 + bell() * 0.5),
        0,
        0.7,
        ...ASH,
        0,
        { flip: dir < 0, drag: 4, lift: 0.3, grow: 7, from: 6 },
      )
    if (r() < 0.7)
      smoke.add(
        ROLL,
        x,
        0,
        (r() < 0.4 ? 0.3 : -0.34) + bell() * 0.1,
        dir * 1.8,
        0,
        bell() * 0.5,
        0.45 + r() * 0.4,
        0.2,
        0.5 + r() * 0.35,
        0,
        0,
        0.5,
        ...DUSTY,
        0,
        { low: true, flip: dir < 0 },
      )
    crack(x, 0, dir > 0 ? 0 : 3.14, 0.3, 1.5, 0.7)
    if (r() < 0.5)
      flash.add(FAN, x, 0.1, 0.05, dir * 0.5, 0.87, 0, 0.06, 0.22, 0.42, 0.7, 1, 0.62, 0.3, 0.3, bell() * 0.4)
    for (let i = 0; i < 4; i++)
      stones.add(x, 0.03, bell() * 0.15, dir * (0.6 + r() * 2.0), 1.6 + r() * 2.8, bell(), 0.006 + r() * 0.016, 2)
    for (let i = 0; i < 14 * few; i++)
      sparks.add(
        x,
        0.03,
        bell() * 0.1,
        dir * (0.5 + r() * 5),
        1 + r() ** 1.5 * 7,
        bell() * 1.6,
        0.12 + r() * r() * 0.5,
        0.0014 + r() * 0.0018,
        4.5,
        0.012 + r() * 0.012,
        0.8 + r() * 0.3,
      )
    light(x, 0.55, 0.3, FIRE, 2.4, 5, 8, { key: 900 + (id % 90) })
  }
  function job(what, at, dir, amount, seconds, size) {
    const l = Math.hypot(dir[0], dir[1], dir[2]) || 1,
      dx = dir[0] / l,
      dy = dir[1] / l,
      dz = dir[2] / l
    let j = null
    for (const q of jobs)
      if (
        q.left > 0 &&
        q.what === what &&
        Math.hypot(q.x - at[0], q.y - at[1], q.z - at[2]) < 0.25 &&
        q.dx * dx + q.dy * dy + q.dz * dz > 0.85
      )
        j = q
    if (!j)
      for (const q of jobs)
        if (q.left <= 0) {
          j = q
          if (what === 'fire')
            warp.add(
              BREATH,
              at[0],
              at[1] + size * 0.85,
              at[2] - 0.12,
              0,
              1,
              0,
              seconds + 0.7,
              size * 0.5,
              size * 0.95,
              0.5 * Math.min(amount, 1.5),
              1,
            )
          break
        }
    if (!j) return null
    j.what = what
    j.left = seconds
    j.x = at[0]
    j.y = at[1]
    j.z = at[2]
    j.dx = dx
    j.dy = dy
    j.dz = dz
    j.amount = amount
    j.size = size
    return j
  }
  function work(j, t) {
    j.left -= t
    if (j.what === 'sparks') {
      let all = 0
      for (const q of jobs) if (q.left > 0 && q.what === 'sparks') all += q.amount
      j.owed += (t * 760 * few * j.amount) / Math.max(1, all / 3.2)
      const n = Math.floor(j.owed)
      j.owed -= n
      out.stream(j.x, j.y, j.z, j.dx, j.dy, j.dz, n, t, truth)
      if (r() < t * 26) {
        const s = (0.03 + r() * 0.035) * Math.min(0.7 + j.amount * 0.4, 1.5) * room(j.x, j.y, j.z)
        flash.add(
          CORE,
          j.x + bell() * 0.02,
          j.y + bell() * 0.02,
          j.z + 0.04,
          j.dx,
          j.dy,
          0,
          0.035 + r() * 0.03,
          s,
          s * 1.7,
          0.9,
          1,
          0.92,
          0.78,
          0.3,
          bell() * 0.9,
          0,
          0,
          1,
        )
      }
      light(j.x + j.dx * 0.3, j.y + j.dy * 0.3, j.z + 0.65, HOT, Math.min((0.5 + r() * 0.5) * j.amount, 0.9), 4, 9, {
        key: 500 + jobs.indexOf(j),
      })
      return
    }
    j.owed += t * (j.what === 'fire' ? 26 : 22)
    while (j.owed >= 1) {
      j.owed--
      const a = r() * 6.283,
        b = Math.abs(bell()) * 0.34
      if (j.what === 'fire') {
        smoke.add(
          FLAME,
          j.x + bell() * 0.2 * j.size,
          j.y + (0.12 + r() * 0.16) * j.size,
          j.z + bell() * 0.14 * j.size,
          bell() * 0.25,
          (0.5 + r() * 0.8) * j.size,
          0,
          0.75 + r() * 0.5,
          0.3 * j.size,
          (0.62 + r() * 0.28) * j.size,
          1.5 + bell() * 0.4,
          bell() * 0.5,
          Math.min(0.16 * j.amount, 0.3),
          ...SOOT,
          3.3 * Math.min(j.amount, 1.2),
          { flip: a > 3.14, drag: 1.1, lift: 1.7 * j.size, long: 1.35 },
        )
        if (r() < 0.7)
          sparks.add(
            j.x + bell() * 0.2 * j.size,
            j.y + r() * 0.3,
            j.z,
            bell() * 0.8,
            1.2 + r() * 2.4,
            bell() * 0.5,
            0.5 + r() * 0.8,
            0.0022,
            1.2,
            0.02,
            0.85,
            0,
            0,
            -1.2,
          )
      } else {
        const v = (1.6 + r() * 3.0) * j.size,
          k = r() * 0.16 * j.size
        smoke.add(
          WISP,
          j.x + j.dx * k + bell() * 0.03,
          j.y + j.dy * k,
          j.z + bell() * 0.06,
          (j.dx + Math.cos(a) * b) * v,
          (j.dy + Math.sin(a) * b) * v,
          (j.dz + bell() * 0.25) * v,
          0.7 + r() * 1.0,
          (0.05 + r() * 0.05) * j.size,
          (0.42 + r() * 0.62) * j.size,
          a,
          bell() * 2,
          (0.06 + r() * 0.12) * j.amount,
          ...STEAM,
          0,
          { flip: r() < 0.5, drag: 2.6, lift: 0.8, grow: 1.8, from: (r() * 4) | 0 },
        )
      }
    }
    if (j.what === 'fire')
      light(
        j.x,
        j.y + 0.4 * j.size,
        j.z + 0.4,
        [1, 0.5, 0.16],
        (1.0 + 0.4 * Math.sin(truth * 31) + r() * 0.4) * j.amount * j.size,
        6,
        5,
        { key: 500 + jobs.indexOf(j) },
      )
  }
  function whip(t) {
    turn += t * 320 * few
    const L = steel.line
    while (turn > 1) {
      turn--
      const k = Math.floor(r() ** 0.6 * 46) * 3,
        a = r() * 6.283,
        s = 1 + r() * 4
      sparks.add(
        L[k],
        L[k + 1],
        L[k + 2],
        ((L[k] - steel.old[k]) / t) * 0.12 + Math.cos(a) * s,
        ((L[k + 1] - steel.old[k + 1]) / t) * 0.12 + Math.sin(a) * s,
        bell() * 1.5,
        0.08 + r() * 0.25,
        0.0022,
        4,
        0.024,
        0.95,
      )
    }
    const e = 46 * 3
    trails.add(3000, L[e], L[e + 1], L[e + 2], 0.9, 0.05, 0.1, 0.6, 1.5, 0.62, 0.16)
    trails.add(3001, L[90], L[91], L[92], 0.6, 0.04, 0.09, 0.4, 0.8, 0.34, 0.12)
    light(L[e], L[e + 1] + 0.1, L[e + 2] + 0.25, FIRE, 1.0, 4, 10, { key: 3000 })
  }
  return fx
}

export type Fx = ReturnType<typeof createFx>
