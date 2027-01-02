import { capture, type Reflections } from '../environment.ts'
import { isMesh } from '../../geometry.ts'
import type { Stage, StageFrame } from '../options.ts'
import { disposeScene, flashesAt, stageFocus, stageMood } from '../frame.ts'
import type { Group, WebGLRenderer } from 'three'
import type { StageOptions } from '../options.ts'
import * as THREE from 'three'
import { createLight } from '../light.ts'
import { pictureBank } from '../pictures.ts'
import { arrange } from '../order.ts'
import { shade, sun } from './dapple.ts'
import { loadGrove } from './scans.ts'
import { forest } from './forest.ts'
import { surfaces } from './surfaces.ts'
import { createLife } from './life.ts'
import { undergrowth } from './undergrowth.ts'
import { offerings } from './offerings.ts'
import { createMill } from './mill.ts'
import { spare } from '../spare.ts'

function sky(group: Group, renderer: WebGLRenderer, morning: THREE.Texture, gain: { value: number }): Reflections {
  const geometry = new THREE.SphereGeometry(76, 48, 24)
  const material = new THREE.ShaderMaterial({
    uniforms: { morning: { value: morning }, gain },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D morning;
      uniform float gain;
      void main() {
        vec3 n = normalize(ray);
        vec2 uv = vec2(.5 + atan(n.z,n.x)/6.2831853,.5 + asin(n.y)/3.14159265);
        vec3 c = texture2D(morning,uv).rgb;
        gl_FragColor = vec4(c*c*8.*gain,1.);
      }`,
  })
  const dome = new THREE.Mesh(geometry, material)
  return capture(group, renderer, dome, gain, undefined, undefined, morning)
}

const moods = {
  overcast: { gain: 1, sunlight: 0, cool: 1, rim: 1 },
  fight: { gain: 1, sunlight: 1, cool: 1, rim: 1 },
  super: { gain: 0.38, sunlight: 0.86, cool: 0.86, rim: 1.25 },
  finish: { gain: 0.67, sunlight: 0.79, cool: 0.43, rim: 1.16 },
}

const PHONE = {
  skip: /^(Pilgrim path|Cascade|Spring foam|Shower|Canopy|Crown shadows)/,
  unseen: /^(Shrine (meadow|grass|fern)|Sedges|Leaf litter|Kingfishers)/,
}

export async function createShrine({ renderer, quality, reflection }: StageOptions): Promise<Stage> {
  const simple = quality === 'low' || !!globalThis.matchMedia?.('(pointer: coarse)').matches
  const bank = pictureBank(renderer, simple)
  const group = new THREE.Group()
  group.name = 'shrine'
  let captured: Reflections | null = null
  try {
    const { textures, rock, boulder, grass, fern, meadow, raw, bake } = await loadGrove(renderer, simple, bank)
    const light = createLight({ raw, bake })
    const time = { value: 0 },
      gain = { value: 1 },
      mist = { value: 1 }
    const flashAt = Array.from({ length: 4 }, () => new THREE.Vector4())
    const flashCol = Array.from({ length: 4 }, () => new THREE.Vector3())
    const uniforms = {
      ...light.field.uniforms,
      time,
      gain,
      mist,
      cool: { value: 1 },
      sunlight: { value: 1 },
      uFlashAt: { value: flashAt },
      uFlashCol: { value: flashCol },
      uGroveSun: { value: sun },
      uGroveClock: time,
      uGroveMask: { value: textures.canopy },
    }
    const pmrem = (captured = sky(group, renderer, textures.morning, gain))
    const floor = surfaces({ renderer, uniforms, textures, quality, simple, group, reflection })
    const { mask, walls } = forest({ ...floor, group, simple, rock, boulder })
    offerings({ ...floor, group, simple })
    rock.dispose()
    const mill = createMill({
      ...floor,
      group,
      simple,
      boulder,
      gearsMask: mask,
      wetCliff: textures.cliff,
      light: uniforms,
    })
    boulder.dispose()
    group.traverse((o) => {
      if (
        isMesh(o) &&
        o !== floor.ground &&
        !Array.isArray(o.material) &&
        o.material.vertexColors &&
        !['Ash forest', 'Canopy', 'Leaf litter'].includes(o.name)
      ) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    if (!globalThis.matchMedia?.('(pointer: coarse)').matches) {
      const root = group.getObjectByName('Shrine mill')
      arrange({
        ground: floor.ground,
        still: [group, mask, mask.getObjectByName('Sleeping guardian'), root],
        moving: [root],
      })
    }
    const plants = undergrowth({ group, simple, uniforms, fern, grass, meadow, textures })
    const life = createLife({ group, simple, uniforms, onLanding: plants.slam.bind(plants) })
    shade(group, uniforms)
    if (quality === 'low') await spare(group, PHONE)

    const key = new THREE.DirectionalLight(0xffdca8)
    key.castShadow = true
    key.shadow.mapSize.setScalar(simple ? 1024 : 2048)
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 5, bottom: -4, near: 1, far: 34 })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.bias = -0.00045
    key.shadow.normalBias = 0.009
    key.shadow.intensity = 0.91
    key.target.position.set(0, 0.82, 0)
    key.position.copy(key.target.position).addScaledVector(sun, 17)
    const moon = new THREE.DirectionalLight(0xd4e8ff)
    moon.position.set(-2.7, 4.2, 6.2)
    const door = new THREE.DirectionalLight(0xffdda5)
    door.userData.back = true
    door.position.set(5.4, 2.1, -7.6)
    const pour = new THREE.SpotLight(0xffe5be, 1, 0, 1.02, 0.88, 0)
    pour.position.set(-3.2, 3.3, -5.7)
    pour.target.position.set(0, 1, 0)
    const lights = { key, moon, door, pour }
    for (const l of Object.values(lights)) group.add(l, l.target)
    const lighting = stageMood(moods),
      now = lighting.now
    let dust = 1
    const veil = mill.props.flood.dust.bind(mill.props.flood)
    mill.props.flood.dust = (amount = 1, immediate = false) => {
      veil(amount, immediate)
      dust = amount
      if (immediate) mist.value = amount
    }
    const focus = stageFocus(simple, 3.25, 0.69, 0.5)
    const stage: Stage = {
      place: 'shrine',
      paved: 'stone',
      group,
      light,
      field: light.field,
      steel: { shared: uniforms },
      lights,
      get env() {
        return pmrem.texture
      },
      floor,
      ground: floor.ground,
      props: mill.props,
      nodes: Object.fromEntries(walls.map(({ wall }) => [wall.name, wall])),
      layout: { sun: sun.toArray(), probes: bake.field.volumes },
      update(dt = 0, real = dt, { camera, fighters = [], flashes = [], stroll = null }: StageFrame = {}) {
        focus(stage)
        time.value += dt
        lighting.update(real)
        mist.value = THREE.MathUtils.damp(mist.value, dust, 4, real)
        gain.value = now.gain
        uniforms.cool.value = now.cool
        uniforms.sunlight.value = now.sunlight
        light.mix(now.cool, now.sunlight)
        key.target.position.set(stroll?.x || 0, 0.82, stroll?.z || 0)
        key.position.copy(key.target.position).addScaledVector(sun, 17)
        key.intensity = 8.4 * now.sunlight
        moon.intensity = 4.9 * now.cool
        door.intensity = 5.25 * now.rim * now.sunlight
        pour.intensity = 6.8 * now.rim * now.sunlight
        flashesAt(uniforms, flashes)
        for (const w of walls) {
          const n = Math.max(1, Math.ceil(dt / 0.008)),
            h = dt / n
          for (let i = 0; i < n; i++) {
            w.speed -= (w.angle * 535 + w.speed * 15) * h
            w.angle += w.speed * h
          }
          w.wall.rotation.z = -w.side * w.angle
        }
        floor.update(dt, fighters)
        mill.update(dt, real)
        plants.update(dt)
        life.update(dt, real, { camera, fighters, flashes })
      },
      slam({ x = 0, z = 0, power = 1 }: { x?: number; z?: number; power?: number } = {}) {
        life.slam({ x, z, power })
        plants.slam({ x, z, power })
        floor.ripple(x, z, power)
        mill.shake(power * 0.51)
      },
      wall({ side = 1, y = 1, power = 1 }: { side?: number; y?: number; power?: number } = {}) {
        const w = walls[side < 0 ? 0 : 1]
        w.speed += 0.88 * Math.min(3, power)
        life.wall({ side: w.side, y, power })
        plants.slam({ x: w.side * 5, z: 0, power })
        return 0
      },
      gust: life.gust.bind(life),
      crowd: life.crowd.bind(life),
      mood: lighting.set,
      reset() {
        lighting.reset()
        for (const w of walls) w.wall.rotation.z = w.angle = w.speed = 0
        dust = mist.value = 1
        floor.still()
        plants.reset()
        life.reset()
        mill.reset()
      },
      dispose() {
        bank.dispose()
        group.removeFromParent()
        plants.dispose()
        life.dispose()
        mill.dispose()
        floor.dispose()
        disposeScene(stage, textures, pmrem)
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
