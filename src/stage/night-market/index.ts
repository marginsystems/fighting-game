import { readBake } from '../bake.ts'
import type { Stage, StageFrame } from '../options.ts'
import { change, disposeScene, flashesAt, stageFocus, stageMood, tune } from '../frame.ts'
import { clamp } from '../../math.ts'
import type { StageOptions } from '../options.ts'
import * as THREE from 'three'
import { createLight } from '../light.ts'
import { loadMarket, sky } from './load.ts'
import { lanterns, hangLanterns } from './lanterns.ts'
import { hangCarp } from './koi.ts'
import { createStreet } from './street.ts'
import { surfaces } from './light.ts'
import { makeRails } from './rail.ts'
import { weather, runoff } from './rain.ts'
import { paving } from './water.ts'
import { createAudience } from './audience.ts'
import { spare } from '../spare.ts'

const moods = {
  fight: { gain: 1, cold: 1, warm: 1, rim: 1 },
  super: { gain: 0.39, cold: 0.83, warm: 0.54, rim: 1.18 },
  finish: { gain: 0.71, cold: 0.48, warm: 1.28, rim: 1.16 },
}
const PHONE = {
  skip: /^(Rain|Silk carp|Spindrift|market-(spectators|foot|street-fabric)|River reed hats|Pendant cords|Strings)/,
  unseen: /^(Spindrift|River reed hats|market-foot-shadows)/,
}
const { damp } = THREE.MathUtils

export async function createNightMarket({
  renderer,
  quality = 'high',
  reflection = null,
}: StageOptions): Promise<Stage> {
  const simple = quality === 'low' || !!globalThis.matchMedia?.('(pointer: coarse)').matches
  const group = new THREE.Group()
  group.name = 'Night Market'
  const { textures, bake: metadata, raw, file, near } = await loadMarket(renderer, simple)
  const bake = readBake(metadata)
  const light = createLight({ bake, raw })
  const uniforms = {
    ...light.field.uniforms,
    clock: { value: 0 },
    lamps: { value: 1 },
    blue: { value: 1 },
    gain: { value: 1 },
    rain: { value: 1 },
    silk: { value: textures.silk },
    koiAt: { value: new THREE.Vector3() },
    sources: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) },
    colours: {
      value: lanterns.slice(0, 12).map((l) => new THREE.Vector3(...l.colour).multiplyScalar(3.34 * (l.r / 0.2) ** 2)),
    },
    uFlashAt: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
    uFlashCol: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
  }
  const pmrem = sky(group, renderer, textures.sky, uniforms)
  const materials = surfaces(uniforms, textures)
  const drips = createStreet({ group, materials, simple })
  const rails = makeRails(group, materials)
  const carp = hangCarp({ group, uniforms, textures, simple })
  const shades = hangLanterns({ group, materials, uniforms, simple })
  const audience = createAudience({ group, uniforms, file, near, textures, simple })
  const floor = paving({ group, renderer, quality, reflection, simple, uniforms, textures, runoff: runoff(drips) })
  weather(group, uniforms, simple, floor.wake, drips)
  if (quality === 'low') await spare(group, PHONE)

  const key = new THREE.DirectionalLight(0xbedfff)
  key.castShadow = true
  key.shadow.mapSize.setScalar(simple ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -6.3, right: 6.3, top: 4, bottom: -3, near: 1, far: 26 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00045
  key.shadow.normalBias = 0.009
  const moon = new THREE.DirectionalLight(0x99baff)
  moon.userData.back = true
  moon.position.set(4.8, 4.1, -8)
  const door = new THREE.DirectionalLight(0xff9042)
  door.position.set(-4.4, 2.6, -6.7)
  const pour = new THREE.SpotLight(0xffdfa9, 1, 0, 1.16, 0.86, 0)
  pour.position.set(3, 3.2, 3.3)
  pour.target.position.set(0, 0.93, 0)
  const lights = { key, moon, door, pour }
  for (const l of Object.values(lights)) group.add(l, l.target)
  const lighting = stageMood(moods),
    now = lighting.now
  const settings = { rain: 1, lanterns: 1, dusk: 0 },
    air = { ...settings }
  let falling = 1
  const focus = stageFocus(simple, 7.3, 0.74, 0.14)
  const stage: Stage = {
    place: 'night-market',
    paved: 'stone',
    group,
    light,
    field: light.field,
    lights,
    steel: { shared: uniforms },
    get env() {
      return pmrem.texture
    },
    floor,
    ground: floor.ground,
    props: {},
    layout: { probes: bake.field.volumes, pools: [[0, 0, 5, 1]] },
    nodes: Object.fromEntries(rails.map(({ rail }) => [rail.name, rail])),
    update(dt = 0, real = dt, { camera, fighters = [], flashes = [], stroll = null }: StageFrame = {}) {
      const world = globalThis.window?.world
      focus(stage)
      lighting.update(real)
      change(air, settings, 6, real)
      const hot = air.lanterns * now.warm,
        cool = (1 + air.dusk * 1.82) * now.cold
      uniforms.clock.value += dt
      const frozen = world?.stage === stage && globalThis.window?.game?.cinema?.active === 'cuts'
      falling = damp(falling, frozen ? 0 : 1, 12, real)
      uniforms.rain.value = air.rain * falling
      uniforms.blue.value = cool
      uniforms.lamps.value = hot
      uniforms.gain.value = now.gain
      light.mix(cool, hot * 0.69)
      key.target.position.set(stroll?.x || 0, 0.86, stroll?.z || 0)
      key.position.set(-5, 7, 4).add(key.target.position)
      key.intensity = 5.4 * cool
      moon.intensity = 4.4 * cool * now.rim
      pour.intensity = 2.67 * hot
      door.intensity = 6.7 * hot * now.rim
      flashesAt(uniforms, flashes, true)
      for (const w of rails) {
        const n = Math.max(1, Math.ceil(dt / 0.008)),
          h = dt / n
        for (let i = 0; i < n; i++) {
          w.speed -= (w.angle * 413 + w.speed * 12) * h
          w.angle += w.speed * h
        }
        w.rail.rotation.z = -w.sign * w.angle
      }
      let x = 0
      for (const f of fighters) x += f.x / fighters.length
      floor.update(dt, fighters)
      audience.update(dt, real, { x, camera, fighters })
      shades.update(dt)
      carp.update(dt)
    },
    tapLantern(raycaster) {
      const hit = raycaster.intersectObjects([shades.mesh, carp.mesh], false)[0]
      if (!hit) return false
      if (hit.object === carp.mesh) carp.shake(uniforms.koiAt.value.x, 2)
      else {
        const id = hit.instanceId
        if (id === undefined) return false
        const centreX = shades.mesh.instanceMatrix.array[id * 16 + 12]
        shades.tap(id, hit.point.x < centreX ? 1 : -1)
      }
      return true
    },
    weather(options = {}) {
      tune(settings, options)
      if (typeof options.crowd === 'boolean') audience.group.visible = options.crowd
    },
    slam({ x = 0, z = 0, power = 1 }: { x?: number; z?: number; power?: number } = {}) {
      const p = clamp(power, 0, 1.8)
      floor.ripple(x, z, p)
      shades.shake(x, p)
      carp.shake(x, p)
      audience.slam({ x, power: p })
    },
    wall({ side = 1, power = 1 }: { side?: number; power?: number } = {}) {
      const w = rails[side < 0 ? 0 : 1]
      w.speed += 0.84 * clamp(power, 0, 3)
      stage.slam({ x: w.sign * 5, power })
      return 0
    },
    crowd(name: string, amount = 1) {
      audience.mood(name === 'roar' ? 'cheer' : name, amount)
    },
    gust({ x = 0, power = 1 }: { x?: number; power?: number } = {}) {
      shades.shake(x, power * 0.38)
    },
    mood: lighting.set,
    reset() {
      lighting.reset()
      for (const w of rails) w.rail.rotation.z = w.angle = w.speed = 0
      falling = 1
      floor.still()
      audience.reset()
      shades.reset()
      carp.reset()
    },
    dispose() {
      group.removeFromParent()
      audience.dispose()
      disposeScene(stage, textures, pmrem)
    },
  }
  stage.update()
  return stage
}
