import type { Chance } from '../math.ts'
import type { FxUniforms, FxLight, Projection, FxInstances } from './uniforms.ts'
import type { Lightning } from './lightning.ts'
import type { FireState } from './fire.ts'
import type { CraftState } from './craft.ts'
import type { ForgeState } from './forge.ts'
import type { DeckState } from './deck.ts'
import type { CoalsState } from './coals.ts'
import type { Matter } from './matter.ts'
import type { WebGLRenderer } from 'three'
import type { FxMesh, LightOptions } from './uniforms.ts'
import type { HotSpot } from './warp.ts'
import { uniforms, projection } from './uniforms.ts'
import * as THREE from 'three'
import { chance, clamp } from '../math.ts'
import { firm } from './pool.ts'
import { Lamps } from './lamps.ts'
import { Sparks } from './sparks.ts'
import { Smoke } from './smoke.ts'
import { Flash } from './flash.ts'
import { Liquid, BLOOD } from './liquid.ts'
import { Splash } from './splash.ts'
import { Marks, BLOT, BURN, CRACK, WET, SPLAT, SPLIT } from './marks.ts'
import { Stones } from './stones.ts'
import { Trails } from './trails.ts'
import { Steel } from './steel.ts'
import { Rain } from './rain.ts'
import { Warp } from './warp.ts'
import { createLightning } from './lightning.ts'
import { createFire, SIZE } from './fire.ts'
import { Strokes } from './strokes.ts'
import { createCraft } from './craft.ts'
import { Forge, createForge } from './forge.ts'
import { Deck, createDeck } from './deck.ts'
import { Coals, createCoals } from './coals.ts'
import { createMatter } from './matter.ts'
export interface FxOptions {
  renderer?: WebGLRenderer
  quality?: string
  base?: string
  paved?: string
}

export interface Missile {
  look: string
  r: number
  hot: boolean
  round?: number
  from?: number
}

export interface Flight extends Missile {
  x: number
  y: number
  dir: number
  side: number
  spin: number
  back: number
  way: number
  step: number
  went: number
  v: number
  seen: boolean
}

export type Limb = 'handR' | 'handL' | 'footR' | 'footL'
type Frame = { hip?: number[] } & Partial<Record<Limb, { on: boolean; a: number[]; b: number[] }>>

export interface Effects {
  readonly loaded: boolean
  now: number
  quality: string
  group: THREE.Group
  shared: FxUniforms
  lamps: Lamps
  sparks: Sparks
  smoke: Smoke
  flash: Flash
  liquid: Liquid
  stones: Stones
  splash: Splash
  marks: Marks
  trails: Trails
  steel: Steel
  rain: Rain
  warp: Warp
  strokes: Strokes
  plates: Deck
  parts: (
    Sparks | Smoke | Flash | Liquid | Stones | Splash | Marks | Trails | Steel | Rain | Strokes | Deck | Forge | Coals
  )[]
  thin: (readonly [FxMesh, FxMesh | FxInstances])[]
  jobs: Job[]
  keys: Map<string, number>[]
  shots: Map<number, Flight>
  sent: Missile[]
  last: Frame[]
  heads: number[][]
  down: { x: number; left: number }[]
  broke: { x: number; z: number; t: number }
  spit: Spit[]
  W: number[]
  out: Matter
  bell: () => number
  r: Chance
  few: number
  files: Promise<[void, boolean]>
  broken: Float32Array
  crack: (x: number, z: number, angle: number, size: number, stretch: number, heat: number) => void
  steelAt: HotSpot[]
  view: Projection
  light: FxLight
  lightning: Lightning
  spray: (x: number, y: number, n: number) => void
  fire: FireState
  craft: CraftState
  deck: DeckState
  forge: ForgeState
  coals: CoalsState
}
interface Job {
  what: string
  left: number
  owed: number
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  amount: number
  size: number
}
interface Spit {
  left: number
  long: number
  at: number
  f: number
  p: number
  last: boolean
  blind: boolean
  x: number
  y: number
  z: number
}
export function createEffects({ renderer, quality = 'high', base, paved }: FxOptions): Effects {
  if (globalThis.matchMedia?.('(pointer: coarse)').matches) quality = 'low'
  const shared = uniforms(),
    r = chance(4711),
    few = quality === 'low' ? 0.5 : 1,
    deep = quality !== 'low',
    group = new THREE.Group()
  group.name = 'fx'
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
    group.add(...p.meshes.filter((m) => deep || !('far' in p) || m !== p.far))
    for (const m of p.meshes) if (m.renderOrder >= 20) m.renderOrder += 20
  }
  const thin = [sparks.pool.mesh, liquid.pool.mesh, splash.pool.mesh, rain.mesh, steel.blades].map(
    (m: FxMesh) => [m, firm(m)] as const,
  )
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
    keys = [new Map<string, number>(), new Map<string, number>()],
    shots = new Map<number, Flight>(),
    sent: Missile[] = [0, 1].map(() => ({ look: '', r: SIZE, hot: false })),
    last: Frame[] = [{}, {}],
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
  let loaded = false
  const files = Promise.all([smoke.ready, splash.ready]).then((ready) => {
    loaded = true
    return ready
  })
  const dots: FxMesh['onBeforeRender'] = (gl, _, camera) => {
    const t = gl.getRenderTarget()
    warp.see(t)
    shared.uPix.value =
      2 /
      (camera.projectionMatrix.elements[5] *
        (t?.height || ('drawn' in gl && typeof gl.drawn === 'number' && gl.drawn) || gl.domElement.height))
  }
  for (const m of [...sparks.meshes, ...liquid.meshes, ...rain.meshes, ...thin.map(([, d]) => d)])
    m.onBeforeRender = dots

  sparks.onland = (x: number, z: number, heat: number, _hit: number, width: number) => {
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
  const crack = (x: number, z: number, angle: number, size: number, stretch: number, heat: number) => {
    for (let i = 0; i < 36; i += 3)
      if (Math.hypot(broken[i] - x, broken[i + 1] - z) < Math.max(broken[i + 2], size) * 0.7) return
    broken.set([x, z, size], cracks * 3)
    cracks = (cracks + 1) % 12
    if (out.paved === 'wood')
      marks.add(SPLIT, x, z + bell() * 0.08, bell() * 0.04, size * 0.8, stretch * 1.7, 600, 0.95)
    else marks.add(CRACK, x, z + bell() * 0.08, angle, size, stretch, 600, 0.9, heat)
  }
  splash.onland = (x, z, dx, dz, size, wait) =>
    marks.add(SPLAT, x, z, Math.atan2(dz, dx), size, 1.4 + r() * 0.8, 600, 1, 0, wait)
  const steelAt: HotSpot[] = [
    { at: null, size: 1.7, power: 0 },
    { at: null, size: 1.7, power: 0 },
  ]
  const view = (splash.view = projection())
  const light = (
    x: number,
    y: number,
    z: number,
    c: number[],
    power: number,
    radius: number,
    fade: number,
    more?: LightOptions,
  ) => {
    if (view.on) {
      const a = x - view.x,
        b = z - view.z
      x = view.x + a * view.ux + b * view.vx
      z = view.z + a * view.uz + b * view.vz
    }
    lamps.cast(x, y, z, c[0], c[1], c[2], power, radius, fade, more)
  }
  const lightning = createLightning(group, light, flash)
  const spray = (x: number, y: number, n: number) => {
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
  const emit = { smoke, sparks, stones, flash, warp, marks, out, light, r, few, low: quality === 'low', strokes },
    fire = createFire(emit),
    craft = createCraft(emit),
    deck = createDeck(plates, emit),
    forge = createForge(iron, emit),
    coals = createCoals(embers, plates.beds.slice(2), iron.toss.bind(iron), emit)
  return {
    get loaded() {
      return loaded
    },
    now: 0,
    quality,
    group,
    shared,
    lamps,
    sparks,
    smoke,
    flash,
    liquid,
    stones,
    splash,
    marks,
    trails,
    steel,
    rain,
    warp,
    strokes,
    plates,
    parts,
    thin,
    jobs,
    keys,
    shots,
    sent,
    last,
    heads,
    down,
    broke,
    spit,
    W,
    out,
    bell,
    r,
    few,
    files,
    broken,
    crack,
    steelAt,
    view,
    light,
    lightning,
    spray,
    fire,
    craft,
    deck,
    forge,
    coals,
  }
}
