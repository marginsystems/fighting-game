import { loadPassengers, passengers } from './passengers.ts'
import { daylight, disposeScene, focusPull } from './daylight.ts'
import { deckLight } from './deckLight.ts'
import { createRoute } from './route.ts'
export { createRoute } from './route.ts'
import * as T from 'three'
import { createLight } from '../light.ts'
import { loadCrossing, sky } from './load.ts'
import { createExpress } from './express.ts'
import { createFreight } from './freight.ts'
import { createBridge } from './bridge.ts'
import { createCanyon } from './canyon.ts'
import { createWind } from './wind.ts'

const { clamp, damp, lerp } = T.MathUtils
const moods = {
  fight: { gain: 1, cold: 1, warm: 1, rim: 1 },
  super: { gain: 0.43, cold: 0.45, warm: 0.31, rim: 1.18 },
  finish: { gain: 0.69, cold: 0.64, warm: 0.95, rim: 1.16 },
}

type Hit = { x?: number; z?: number; power?: number }
type Point = { x: number; y: number; z: number }
type Flash = {
  at: Point | number[]
  colour: { r: number; g: number; b: number } | number[]
  radius?: number
  power?: number
}
type Frame = { fighters?: Point[]; flashes?: (Flash | null)[] }
type Weather = { dust: number; wind: number; speed: number; sun: number }
type Options = { renderer: T.WebGLRenderer; quality?: string; reflection?: unknown }

function keys<K extends string>(value: Record<K, number>) {
  return Object.keys(value) as K[]
}
export async function createCrossing({ renderer, quality = 'high' }: Options) {
  const low = quality === 'low' || !!globalThis.matchMedia?.('(pointer: coarse)').matches
  const group = new T.Group()
  group.name = 'The Crossing'
  const [{ textures, bake, raw, wood, metal, rock }, riders] = await Promise.all([
    loadCrossing(renderer, low),
    loadPassengers(low),
  ])
  const light = createLight({ bake, raw })
  const uniforms = {
    ...light.field.uniforms,
    blue: { value: 1 },
    sunlight: { value: 1 },
    gain: { value: 1 },
    tracks: { value: [new T.Vector3(), new T.Vector3()] },
    uFlashAt: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    uFlashCol: { value: Array.from({ length: 4 }, () => new T.Vector3()) },
  }
  const pmrem = sky(group, renderer, textures.sky, uniforms)
  const opts = { low, wood, metal, rock, blue: uniforms.blue, gain: uniforms.gain }
  const freight = createFreight(opts),
    express = createExpress(opts),
    bridge = createBridge(opts)
  deckLight(freight.deck, textures, uniforms)
  const canyon = createCanyon(opts),
    route = createRoute()
  group.add(freight.group, express, bridge.group, canyon.group)
  const wind = createWind({ group, ...opts })
  const sun = daylight(group, low),
    lights = sun.lights,
    focus = focusPull(low)
  const cabin = passengers(express, riders, uniforms)
  const now = { ...moods.fight },
    want = { ...now }
  const settings = { dust: 0.78, wind: 0.75, speed: 0.72, sun: 1 },
    air = { ...settings }
  let distance = 0,
    pace = 6
  const stage = {
    place: 'crossing',
    paved: 'wood',
    group,
    light,
    field: light.field,
    lights,
    steel: { shared: uniforms },
    get env() {
      return pmrem.texture
    },
    props: {},
    layout: { probes: bake.field.volumes, pools: [] },
    nodes: { express, freight: freight.group, bridge: bridge.group },
    update(dt = 0, real = dt, { fighters = [], flashes = [] }: Frame = {}) {
      focus(stage)
      for (const k of keys(now)) now[k] = damp(now[k], want[k], pace, real)
      for (const k of keys(settings)) air[k] = damp(air[k], settings[k], 6, real)
      const metres = dt * (6 + 25 * air.speed)
      distance += metres
      route.move(metres)
      express.position.set(route.tail, 0, -6.6)
      express.visible = route.tail < 44 && route.tail > -154
      bridge.update(distance)
      canyon.update(distance)
      wind.update(dt, air, route.wake)
      const hot = air.sun * now.warm,
        cool = (0.54 + 0.46 * air.sun) * now.cold
      uniforms.blue.value = cool * 0.78
      uniforms.gain.value = now.gain
      uniforms.sunlight.value = hot
      light.mix(cool, hot)
      sun.update(hot, cool, now.rim)
      const a = fighters[0],
        b = fighters[1]
      cabin.update(dt, ((a?.x ?? 0) + (b?.x ?? 0)) * 0.5, 1.2 + Math.max(a?.y ?? 0, b?.y ?? 0))
      for (let i = 0; i < 2; i++) {
        const f = fighters[i]
        uniforms.tracks.value[i].set(f?.x ?? 0, f ? f.y || 0 : 20, f?.z ?? 0)
      }
      for (let i = 0; i < 4; i++) {
        const f = flashes[i],
          colour = uniforms.uFlashCol.value[i]
        if (!f) {
          colour.setScalar(0)
          continue
        }
        const a = f.at,
          c = f.colour
        uniforms.uFlashAt.value[i].set(
          ...(Array.isArray(a) ? ([a[0], a[1], a[2]] as const) : ([a.x, a.y, a.z] as const)),
          f.radius || 4,
        )
        if (Array.isArray(c)) colour.fromArray(c)
        else colour.set(c.r, c.g, c.b)
        colour.multiplyScalar(f.power ?? 1)
      }
      for (const w of freight.walls) {
        const n = Math.max(1, Math.ceil(dt / 0.008)),
          h = dt / n
        for (let i = 0; i < n; i++) {
          w.velocity -= (w.angle * 415 + w.velocity * 11) * h
          w.angle += w.velocity * h
        }
        w.wall.rotation.z = -w.side * w.angle
      }
    },
    weather(options: Partial<Weather> = {}) {
      for (const k of keys(settings)) {
        const next = options[k]
        if (next !== undefined && Number.isFinite(next)) settings[k] = clamp(next, 0, 1)
      }
    },
    reveal() {
      distance = (38 - 26.4) / 0.44
      route.reveal()
    },
    slam(hit: Hit = {}) {
      wind.kick(hit)
      cabin.startle(hit.x ?? 0, hit.power ?? 1)
    },
    wall({ side = 1, power = 1 } = {}) {
      const w = freight.walls[side < 0 ? 0 : 1]
      cabin.startle(w.side * 4.92, power)
      w.velocity += 0.69 * clamp(power, 0, 3)
      wind.kick({ x: w.side * 4.92, power })
      return 0
    },
    gust({ x = 0, power = 1 } = {}) {
      wind.kick({ x, power: power * 0.48 })
    },
    mood(name: keyof typeof moods = 'fight', amount = 1) {
      const m = moods[name] || moods.fight
      for (const k of keys(now)) want[k] = lerp(moods.fight[k], m[k], amount)
      pace = name === 'super' ? 16 : 6
    },
    reset() {
      Object.assign(now, moods.fight)
      Object.assign(want, now)
      for (const w of freight.walls) w.wall.rotation.z = w.angle = w.velocity = 0
      distance = 0
      route.reset()
      cabin.reset()
      wind.reset()
    },
    dispose() {
      disposeScene(group)
      cabin.dispose()
      for (const t of Object.values(textures)) t.dispose()
      for (const l of Object.values(lights)) l.dispose()
      wind.dispose()
      light.dispose()
      pmrem.dispose()
    },
  }
  stage.update()
  return stage
}
