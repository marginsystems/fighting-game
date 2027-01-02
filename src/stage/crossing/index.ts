import type { Stage, StageFrame, StageOptions } from '../options.ts'
import { disposeGroup, disposeLighting, flashesAt, stageMood } from '../frame.ts'
import { clamp } from '../../math.ts'
import { loadPassengers, passengers } from './passengers.ts'
import { cabinLight } from './cabinLight.ts'
import { daylight, focusPull } from './daylight.ts'
import { deckLight } from './deckLight.ts'
import { createRoute } from './route.ts'
export { createRoute } from './route.ts'
import * as T from 'three'
import { createLight } from '../light.ts'
import { pictureBank } from '../pictures.ts'
import { loadCrossing, sky } from './load.ts'
import { createExpress } from './express.ts'
import { createFreight } from './freight.ts'
import { createBridge } from './bridge.ts'
import { createCanyon } from './canyon.ts'
import { boulders } from './canyon-talus.ts'
import { createWind } from './wind.ts'

const moods = {
  fight: { gain: 1, cold: 1, warm: 1, rim: 1 },
  super: { gain: 0.43, cold: 0.45, warm: 0.31, rim: 1.18 },
  finish: { gain: 0.69, cold: 0.64, warm: 0.95, rim: 1.16 },
}

export async function createCrossing({ renderer, quality = 'high' }: StageOptions): Promise<Stage> {
  const low = quality === 'low' || !!globalThis.matchMedia?.('(pointer: coarse)').matches
  const bank = pictureBank(renderer, low)
  const group = new T.Group()
  group.name = 'The Crossing'
  let captured: ReturnType<typeof sky> | null = null
  try {
    const [files, riders] = await Promise.all([loadCrossing(renderer, low, bank), loadPassengers(low, bank)])
    const { textures, bake, raw, cabin: glow, boulders: stones, wood, metal, rock } = files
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
    const pmrem = (captured = sky(group, renderer, textures.sky, uniforms))
    const opts = { low, wood, metal, rock, blue: uniforms.blue, gain: uniforms.gain }
    const indoors = cabinLight(glow, uniforms)
    indoors.cabinPhoto.value = textures.sky
    const freight = createFreight(opts),
      express = createExpress({ ...opts, cabin: indoors }),
      bridge = createBridge(opts)
    deckLight(freight.deck, textures, uniforms)
    const canyon = createCanyon({ ...opts, sunlight: uniforms.sunlight, rocks: boulders(stones, low) }),
      route = createRoute()
    group.add(freight.group, express, bridge.group, canyon.group)
    const wind = createWind({ group, ...opts })
    const sun = daylight(group, low),
      lights = sun.lights,
      focus = focusPull(low)
    const cabin = passengers(express, renderer, riders, indoors)
    const lighting = stageMood(moods),
      now = lighting.now
    const air = { dust: 0.78, wind: 0.75, speed: 0.72, sun: 1 }
    let distance = 0
    const stage: Stage = {
      ground: null,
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
      update(dt = 0, real = dt, { fighters = [], flashes = [] }: StageFrame = {}) {
        focus(stage)
        lighting.update(real)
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
        indoors.cabinTravel.value = distance
        cabin.update(dt, ((a?.x ?? 0) + (b?.x ?? 0)) * 0.5, 1.2 + Math.max(a?.y ?? 0, b?.y ?? 0))
        for (let i = 0; i < 2; i++) {
          const f = fighters[i]
          uniforms.tracks.value[i].set(f?.x ?? 0, f ? f.y || 0 : 20, f?.z ?? 0)
        }
        flashesAt(uniforms, flashes)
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
      reveal() {
        distance = (38 - 26.4) / 0.44
        route.reveal()
      },
      slam(hit = {}) {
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
      mood: lighting.set,
      reset() {
        lighting.reset()
        for (const w of freight.walls) w.wall.rotation.z = w.angle = w.velocity = 0
        distance = 0
        route.reset()
        cabin.reset()
        wind.reset()
      },
      dispose() {
        bank.dispose()
        group.removeFromParent()
        disposeGroup(group)
        cabin.dispose()
        indoors.cabinField.value.dispose()
        disposeLighting(textures, lights)
        wind.dispose()
        light.dispose()
        pmrem.dispose()
      },
    }
    stage.update()
    return stage
  } catch (e) {
    captured?.dispose()
    bank.dispose(true)
    throw e
  }
}
