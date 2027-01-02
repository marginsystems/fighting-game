import { isMesh } from '../geometry.ts'
import type { StageOptions, Stage, StageNodes, StageFrame } from './options.ts'
export type { Stage } from './options.ts'
import { change, flashesAt, mood } from './frame.ts'
import type { Bake } from './bake.ts'
import { readBake } from './bake.ts'
import { clamp } from '../math.ts'
import type { Mesh } from 'three'
import type { Box3, WebGLRenderer } from 'three'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { stageChoice, mountChoice, arenaName } from './choice.ts'
import L from './layout.json'
import D from './furnace.json'
import { U } from './shade.ts'
import { createSteel } from './steel.ts'
import { loadPicture, pictures, fresh, again } from './pictures.ts'
import { createFloor } from './floor.ts'
import { createSky } from './sky.ts'
import { createLight, onFighters, opened } from './light.ts'
import { grow, grown, mirrorTwin, readLists } from './lists.ts'
import { createRound } from './round.ts'
import { zones, turn, FLOOR } from './order.ts'

const BASE = import.meta.env?.BASE_URL || './'
async function use<T>(name: string, loaded: Promise<T>): Promise<Partial<T>> {
  try {
    return await loaded
  } catch (e) {
    console.warn('stage: without', name, e)
    return {}
  }
}
const LIVE = { key: 5, pour: 7, door: 2, moon: 6 }
const get = <T>(n: string, read: (response: Response) => Promise<T>) =>
    again(() => fetch(`${BASE}stage/${n}`))
      .then((r) => (r.ok ? read(r) : null))
      .catch(() => null),
  damp = THREE.MathUtils.damp

const blurred = (renderer: WebGLRenderer, make: (gen: THREE.PMREMGenerator) => THREE.WebGLRenderTarget) => {
  const gen = new THREE.PMREMGenerator(renderer)
  try {
    return make(gen)
  } finally {
    gen.dispose()
  }
}
function reflections(renderer: WebGLRenderer, pic: THREE.Texture, bake: Bake | null, into?: THREE.WebGLRenderTarget) {
  const w = 1024,
    h = 512,
    rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    }),
    was = renderer.getRenderTarget()
  const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: pic }, k: { value: bake?.range?.env || 1 } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader:
        'varying vec2 v; uniform sampler2D t; uniform float k; void main() { vec3 c = texture2D(t, vec2(v.x, 1. - v.y)).rgb; gl_FragColor = vec4(c * c * sqrt(c) * k, 1.); }',
      depthTest: false,
    }),
    q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m),
    s = new THREE.Scene()
  q.frustumCulled = false
  s.add(q)
  renderer.setRenderTarget(rt)
  renderer.render(s, new THREE.Camera())
  rt.texture.mapping = THREE.EquirectangularReflectionMapping
  const env = blurred(renderer, (gen) => {
    const fresh = gen.fromEquirectangular(rt.texture)
    if (!into) return fresh
    gen.fromEquirectangular(rt.texture, into)
    fresh.dispose()
    return into
  })
  rt.dispose()
  m.dispose()
  q.geometry.dispose()
  renderer.setRenderTarget(was)
  return env
}

const home = U.uFogHot.value.clone(),
  mouths = U.uPitCol.value.map((c) => c.clone())
const LANES = {
  crossing: async (o: StageOptions) => (await import('./crossing/index.ts')).createCrossing(o),
  'night-market': async (o: StageOptions) => (await import('./night-market/index.ts')).createNightMarket(o),
  shrine: async (o: StageOptions) => (await import('./shrine/index.ts')).createShrine(o),
}
export async function createStage({
  renderer,
  quality = 'high',
  reflection = null,
  id = null,
}: StageOptions): Promise<Stage> {
  const choice = id || stageChoice()
  if (choice === 'crossing' || choice === 'night-market' || choice === 'shrine') {
    try {
      const lane = await LANES[choice]({ renderer, quality, reflection })
      if (!id) mountChoice(choice)
      return lane
    } catch (error) {
      if (id) throw error
      console.warn(`${arenaName(choice)} unavailable, opening Foundry`, error)
    }
  }
  if (!id) mountChoice('foundry')
  const touch = !!globalThis.matchMedia?.('(pointer: coarse)').matches,
    simple = quality === 'low' || touch,
    releasePictures = pictures(renderer, simple)
  const group = new THREE.Group()
  group.name = 'stage'
  const low = quality === 'low',
    bake = await get('bake.json', async (r) => readBake(await r.json()))
  const [
    gltf,
    dots,
    raw,
    lists,
    picture,
    night,
    works,
    molten,
    air,
    flood_,
    crowd_,
    gears_,
    hammer_,
    furnace_,
    crane_,
    fire,
  ] = await Promise.all([
    again(() => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}stage/stage.glb`)).catch(
      (e: unknown) => (
        console.warn('stage: without the built place', e instanceof Error ? e.message : String(e)),
        null
      ),
    ),
    get('dots.bin', (r) => r.arrayBuffer()),
    get('field.bin', (r) => r.arrayBuffer()),
    simple ? get('phone-lists.bin', async (r) => readLists(await r.arrayBuffer())) : null,
    bake?.env ? loadPicture('env.webp', { aniso: 1 }) : null,
    loadPicture('sky.webp', { aniso: 1, mips: false }),
    loadPicture('works.webp', { wrap: false, aniso: 4 }),
    use('molten', import('./molten.ts')),
    use('air', import('./air.ts'))
      .then((m) => m.createAir?.({ quality, simple }))
      .catch(
        (e: unknown) => (console.warn('stage: without the air', e instanceof Error ? e.message : String(e)), null),
      ),
    use('flood', import('./flood.ts')),
    use('crowd', import('./crowd.ts')),
    use('gears', import('./gears.ts')),
    use('hammer', import('./hammer.ts')),
    use('furnace', import('./furnace.ts')),
    use('crane', import('./crane.ts')),
    use('fire', import('./fire.ts'))
      .then((m) => m.createFire?.())
      .catch(
        (e: unknown) => (console.warn('stage: without the flames', e instanceof Error ? e.message : String(e)), null),
      ),
  ])
  if (id && !(gltf && bake && raw && dots && picture)) {
    for (const p of [picture, night, works, air, fire]) p?.dispose?.()
    releasePictures()
    throw new Error('the foundry did not come')
  }
  const pmrem = picture
      ? reflections(renderer, picture, bake)
      : blurred(renderer, (gen) => gen.fromScene(new THREE.Scene())),
    env = pmrem.texture,
    round = simple ? createRound(renderer) : null
  round?.draw(env)
  picture?.dispose()
  const redraw = () => {
    if (picture)
      fresh(picture)
        .then(() => {
          reflections(renderer, picture, bake, pmrem)
          round?.draw(env)
          picture.dispose()
        })
        .catch((e: unknown) =>
          console.warn('stage: without new reflections', e instanceof Error ? e.message : String(e)),
        )
  }
  renderer.domElement?.addEventListener?.('webglcontextrestored', redraw)
  const light = createLight({ raw, bake }),
    sky = createSky(night, works),
    steel = await createSteel({ bake, env, sky: sky.uniforms, light, quality, round: round?.texture }),
    floor = await createFloor({ steel, bake, reflection, renderer, quality }),
    nodes: StageNodes = {},
    drop: THREE.Material[] = []

  const place = gltf?.scene || new THREE.Group()
  group.add(place, sky.dome)
  const meshes: [Mesh, string][] = []
  place.traverse((o) => {
    const n = (typeof o.userData.name === 'string' && o.userData.name) || o.name
    if (isMesh(o)) meshes.push([o, n])
    else if (n && n !== 'Scene') nodes[n] = o
  })
  const box: Record<string, Box3> = {}
  place.updateMatrixWorld(true)
  for (const [o, n] of meshes) {
    const k = n.split('__')[0]
    if (!k.startsWith('static')) (box[k] ||= new THREE.Box3()).expandByObject(o, true)
  }
  for (const k in box) steel.places[k] = box[k].getCenter(new THREE.Vector3()).setZ(box[k].max.z + 0.22)
  for (const [o, n] of meshes) {
    const [node, mat, tag] = n.split('__'),
      g = o.geometry,
      fixed = node.startsWith('static'),
      at = bake?.dots?.[n],
      count = g.attributes.position.count,
      ok = at && dots && at[1] === count && at[0] + count * (fixed ? 6 : 1) <= dots.byteLength,
      short = lists?.get(n)
    if (tag && fixed) {
      const a = new Uint8Array(count * 4).fill(ok ? 0 : 90),
        b = new Uint8Array(count * 4).fill(ok ? 0 : 60)
      if (ok) {
        const s = new Uint8Array(dots, at[0], count * 6)
        for (let i = 0; i < count; i++)
          for (let k = 0; k < 3; k++) {
            a[i * 4 + k] = s[i * 6 + k]
            b[i * 4 + k] = s[i * 6 + 3 + k]
          }
      }
      g.setAttribute('cool', new THREE.BufferAttribute(a, 4, true))
      g.setAttribute('hot', new THREE.BufferAttribute(b, 4, true))
    }
    if (!fixed)
      g.setAttribute(
        'ao',
        new THREE.BufferAttribute(
          ok ? new Uint8Array(dots, at[0], count).slice() : new Uint8Array(count).fill(200),
          1,
          true,
        ),
      )
    if (short?.corners === count) grow(g, short)
    if (mat === 'floor') floor.lay(o)
    else if (mat === 'molten' && molten.moltenMaterial) {
      o.material =
        drop[0] || (drop[0] = molten.moltenMaterial({ heat: 1, crust: 0.45, vertexHeat: true, light: simple }))
    } else o.material = fixed ? steel.of(mat, tag ? 'dots' : 'mapped') : steel.of(mat, 'moving', node)
    if (mat === 'tread' && fixed && !tag) floor.level(o, steel.of(mat, 'level'))
    if (mat === 'mesh') o.renderOrder = 5
    o.name = n
    if (fixed) {
      o.updateMatrix()
      o.matrixAutoUpdate = false
    } else if (o.material instanceof THREE.ShaderMaterial && o.material.uniforms.uRest) {
      o.updateWorldMatrix(true, false)
      const rest: unknown = o.material.uniforms.uRest.value
      if (rest instanceof THREE.Matrix4) rest.copy(o.matrixWorld)
    }
  }

  if (!touch) {
    const solid: Mesh[] = []
    place.updateMatrixWorld(true)
    place.traverse((o) => {
      if (isMesh(o) && (Array.isArray(o.material) || !o.material.transparent) && !floor.meshes.includes(o))
        solid.push(o)
    })
    for (const o of solid)
      if (o.name.startsWith('static')) zones(o, !o.name.includes('__paint'))
      else turn(o, box[o.name.split('__')[0]].getCenter(new THREE.Vector3()).z)
    for (const o of floor.meshes) o.renderOrder = FLOOR
  }

  if (!floor.meshes.length) {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 9.2).rotateX(-Math.PI / 2), steel.of('steel', 'moving', ''))
    o.name = 'static__floor'
    place.add(o)
    floor.lay(o)
  }

  const slots: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[] = []
  for (const s of [-1, 1] as const) {
    const o = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.4, 7.62),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.011, 0.009, 0.008) }),
    )
    o.name = 'static__slot'
    o.position.set(s * 5.44, -0.24, 0.6)
    group.add(o)
    slots.push(o)
  }

  const key = new THREE.DirectionalLight(0xfff3e4, LIVE.key),
    pour = new THREE.SpotLight(0xffffff, LIVE.pour, 0, 0.54, 0.5, 0),
    door = new THREE.DirectionalLight(0xffffff, LIVE.door),
    moon = new THREE.DirectionalLight(0xdde9ff, LIVE.moon)
  moon.userData.back = true
  pour.color.fromArray(L.pour.colour)
  door.color.fromArray(L.furnace.colour)
  key.castShadow = true
  key.shadow.mapSize.setScalar(low ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -4.4, right: 4.4, top: 3.6, bottom: -2.4, near: 2, far: 22 })
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.012
  key.shadow.radius = 2.2
  pour.position.set(L.pour.lip[0], 2.5, L.pour.lip[2])
  pour.target.position.set(0, 0.7, 0)
  door.position.set(7.5, 2.6, -9)
  for (const l of [key, pour, door, moon]) group.add(l, l.target)

  const stream = molten.createPour?.({ quality }),
    crowd = await Promise.resolve(
      crowd_.createCrowd?.({ renderer, quality, light, env, simple, round: round?.texture, sort: !touch }),
    ).catch(
      (e: unknown) => (console.warn('stage: without the crowd', e instanceof Error ? e.message : String(e)), null),
    ),
    gears = gears_.createGears?.(nodes),
    flood = flood_.createFlood?.(nodes, { quality }),
    hammer = hammer_.createHammer?.(nodes, U),
    furnace = furnace_.createFurnace?.(nodes, U),
    crane = crane_.createCrane?.(nodes, U, { material: steel.of('steel', 'moving', 'crane_hook') })
  for (const p of [stream, air, flood, crowd, crane, fire]) if (p?.group) group.add(p.group)
  air?.group?.traverse((o) => o.layers.set(3))

  for (const [o, n] of meshes) {
    const short = lists?.get(n),
      [node, mat, tag] = n.split('__')
    if (!grown(o.geometry, short) || Array.isArray(o.material)) continue
    const kind = node.startsWith('static') ? (tag ? 'dots' : 'mapped') : 'moving'
    mirrorTwin(o, short.far, mat === 'molten' ? o.material : steel.of(mat, kind, kind === 'moving' ? node : '', true))
  }

  const lamps = L.lamps.map((l, i) => ({
    node: nodes[`lamp_${i}`],
    cord: l.cord,
    x: l.at[0],
    z: l.at[2],
    y: l.at[1] + l.cord,
    a: 0,
    b: 0,
    va: 0,
    vb: 0,
    w: Math.sqrt(9.81 / l.cord) * 1.5,
  }))
  const walls = {
    [-1]: { node: nodes.barrier_l, x: 0, v: 0, y: 0, home: nodes.barrier_l?.position.x },
    1: { node: nodes.barrier_r, x: 0, v: 0, y: 0, home: nodes.barrier_r?.position.x },
  }
  const MOODS = {
      fight: { sat: 1, gain: 1, cool: 1, hot: 1, key: 1, rim: 1, red: 0 },
      super: { sat: 0.66, gain: 0.46, cool: 0.95, hot: 0.6, key: 1, rim: 1.1, red: 0 },
      finish: { sat: 0.95, gain: 0.85, cool: 0.32, hot: 1.4, key: 0.72, rim: 1.2, red: 0.45 },
    },
    now = { ...MOODS.fight }
  let want = MOODS.fight,
    speed = 6,
    time = 0,
    flash = 1,
    shake = 0
  const cold = key.color.clone(),
    hot = new THREE.Color(0xff9a58)

  const stage: Stage = {
    place: 'foundry',
    group,
    env,
    field: light.field,
    ground: floor.meshes[0] || null,
    light,
    steel,
    floor,
    nodes,
    layout: L,
    lights: { key, pour, door, moon },
    update(dt = 0, real = dt, { camera, fighters = [], flashes = [], stroll = null }: StageFrame = {}) {
      time += dt
      U.uTime.value = time
      change(now, want, speed, real)
      stream?.update(dt, real)
      const f = stream
        ? stream.flicker
        : 1 + 0.05 * Math.sin(time * 9.7) + 0.04 * Math.sin(time * 23.1 + 1) + 0.03 * Math.sin(time * 4.3)
      flash = damp(flash, f, 20, Math.max(dt, 0.001))
      U.uHot.value = now.hot * flash
      U.uCool.value = now.cool
      U.uSat.value = now.sat
      U.uGain.value = now.gain
      U.uFogHot.value.copy(home).multiplyScalar(1 - 0.1 * now.red)
      U.uFogHot.value.x *= 1 + 0.25 * now.red
      mouths.forEach((c, i) =>
        U.uPitCol.value[i]
          .copy(c)
          .multiplyScalar(1 + 0.09 * Math.sin(time * 6.1 + i * 2.4) + 0.06 * Math.sin(time * 14.7 + i * 4.1)),
      )
      floor.update(dt, fighters)
      key.intensity = LIVE.key * now.key
      key.color.copy(cold).lerp(hot, now.red * 0.7)
      pour.intensity = LIVE.pour * now.rim * flash
      door.intensity = LIVE.door * now.rim * (0.5 + U.uDoor.value) * (0.9 + 0.1 * flash)
      moon.intensity = LIVE.moon * (0.4 + 0.6 * now.cool)
      light.mix(
        ...onFighters(now, flash, bake?.field?.share, {
          key: key.intensity / LIVE.key,
          pour: pour.intensity / LIVE.pour,
          furnace: door.intensity / LIVE.door / (0.5 + opened(D.motion)),
        }),
      )
      let x = 0
      for (const s of fighters) x += s.x / fighters.length
      const kx = stroll ? x : clamp(x, -3.6, 3.6),
        kz = stroll ? stroll.z : 0
      key.target.position.set(kx, 0.6, kz)
      key.position.set(kx - 4.6, 7.4, kz + 6.4)
      moon.target.position.set(kx, 0, kz)
      moon.position.set(kx, 0, kz).addScaledVector(U.uSkyDir.value, 12)
      flashesAt(U, flashes, true)
      lamps.forEach((l, i) => {
        if (!l.node) return
        const h = Math.min(dt, 0.033)
        l.va -= (l.a * l.w * l.w + l.va * 0.35) * h
        l.vb -= (l.b * l.w * l.w + l.vb * 0.35) * h
        l.a += l.va * h
        l.b += l.vb * h
        const a = l.a + 0.006 * Math.sin(time * 0.9 + i * 2),
          b = l.b + 0.005 * Math.sin(time * 0.7 + i)
        l.node.rotation.set(b, 0, a)
        U.uLampAt.value[i].set(
          l.x + Math.sin(a) * l.cord,
          l.y - Math.cos(a) * Math.cos(b) * l.cord,
          l.z - Math.sin(b) * l.cord,
        )
      })
      for (const s of [-1, 1] as const) {
        const w = walls[s]
        if (!w.node) continue
        const n = Math.max(1, Math.ceil(dt / 0.006))
        for (let i = 0; i < n; i++) {
          w.v += ((-w.x * 900 - w.v * 13) * dt) / n
          w.x += (w.v * dt) / n
        }
        w.node.rotation.x = -w.x
        w.node.position.x = w.home + s * Math.abs(w.x) * 0.1
      }
      shake = damp(shake, 0, 3, dt)
      gears?.update(dt)
      flood?.update(real)
      hammer?.update(dt)
      furnace?.update(dt)
      fire?.update(dt, furnace?.fire)
      crane?.update(dt)
      crowd?.update(dt, real, { x, camera })
      air?.update(dt, real, { camera })
    },
    slam({ x = 0, z = 0, power = 1 }: { x?: number; z?: number; power?: number } = {}) {
      const p = Math.min(power, 1.6)
      floor.ripple(x, z, p)
      air?.slam(x, p, z)
      crane?.shake?.(p * 0.6)
      lamps.forEach((l) => {
        const d = l.x - x,
          k = (p * 0.34) / (1 + Math.abs(d) * 0.16)
        l.va += Math.sign(d || 1) * k
        l.vb += k * 0.5
      })
      shake = Math.max(shake, p)
      crowd?.slam?.({ power: p })
    },
    wall({ side = 1, power = 1 }: { side?: number; y?: number; power?: number } = {}) {
      const s = side < 0 ? -1 : 1,
        p = Math.min(power, 3) / 3,
        w = walls[s]
      w.v += 5.2 * p
      crowd?.jolt?.(s, p)
      lamps.forEach((l) => {
        l.va += s * 0.1 * p
      })
      floor.ripple(s * 5, 0, p * 0.6)
      return 0
    },
    gust({ x = 0, dir = 1, power = 1 }: { x?: number; dir?: number; power?: number } = {}) {
      air?.gust?.(x, dir, power)
    },
    crowd(name: string, amount = 1) {
      crowd?.mood?.(name, amount)
    },
    mood(name = 'fight', amount = 1) {
      want = { ...MOODS.fight }
      mood(want, MOODS, name, amount)
      speed = name === 'super' ? 16 : name === 'finish' ? 5 : 6
    },
    props: { gears: gears?.api, hammer: hammer?.api, furnace: furnace?.api, crane: crane?.api, flood: flood?.api },
    reset() {
      want = MOODS.fight
      Object.assign(now, want)
      floor.still()
      for (const l of lamps) l.a = l.b = l.va = l.vb = 0
      for (const s of [-1, 1] as const) walls[s].x = walls[s].v = 0
      gears?.reset()
      flood?.reset()
      hammer?.reset()
      furnace?.reset()
      fire?.reset()
      crane?.reset()
      crowd?.reset()
      air?.reset()
    },
    dispose() {
      renderer.domElement?.removeEventListener?.('webglcontextrestored', redraw)
      releasePictures()
      group.removeFromParent()
      steel.dispose()
      sky.dispose()
      light.dispose()
      floor.dispose()
      stream?.dispose?.()
      air?.dispose?.()
      flood?.dispose()
      crowd?.dispose?.()
      crane?.dispose?.()
      fire?.dispose()
      drop[0]?.dispose()
      for (const s of slots) {
        s.geometry.dispose()
        s.material.dispose()
      }
      for (const l of [key, pour, door, moon]) l.dispose()
      pmrem.dispose()
      round?.dispose()
      place.traverse((o) => {
        if (isMesh(o)) o.geometry.dispose()
      })
    },
  }
  if (hammer)
    hammer.onHit = (p: number) => {
      stream?.strike?.(p)
      lamps.forEach((l) => {
        l.va += 0.05 * p * (Math.random() - 0.3)
      })
      air?.slam(L.hammer.at[0], 0.4 * p, L.hammer.at[2])
    }
  stage.update(0, 0)
  return stage
}
