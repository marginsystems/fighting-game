// @ts-nocheck
import * as T from 'three'
import { createLight } from '../light.ts'
import { loadCrossing, sky } from './load.ts'
import { createExpress } from './express.ts'
import { createFreight } from './freight.ts'
import { createBridge } from './bridge.ts'
import { createCanyon } from './canyon.ts'
import { createWind } from './wind.ts'

const { clamp, damp, lerp, smoothstep } = T.MathUtils
const moods = {
  fight: { gain: 1, cold: 1, warm: 1, rim: 1 },
  super: { gain: 0.43, cold: 0.45, warm: 0.31, rim: 1.18 },
  finish: { gain: 0.69, cold: 0.64, warm: 0.95, rim: 1.16 },
}

function deckLight(deck, textures, uniforms) {
  deck.envMapIntensity = 0.25
  deck.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, {
      skyMap: { value: textures['light-sky'] },
      sunMap: { value: textures['light-warm'] },
    })
    s.vertexShader =
      'varying vec3 board;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nboard=position;')
    s.fragmentShader =
      `
      varying vec3 board;
      uniform sampler2D skyMap,sunMap;
      uniform float blue,sunlight;
      uniform vec3 tracks[2];
      uniform vec4 uFlashAt[4];
      uniform vec3 uFlashCol[4];
      ` +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 st=vec2(board.x/16.,-board.z/4.)+.5;
      vec3 sky=texture2D(skyMap,st).rgb;
      vec3 bounce=texture2D(sunMap,st).rgb;
      outgoingLight*=vec3(.72,.62,.54);
      outgoingLight+=diffuseColor.rgb*3.5*(sky*sky*blue+bounce*bounce*sunlight);
      for(int i=0;i<4;i++){
        vec3 ray=uFlashAt[i].xyz-board;
        float r=uFlashAt[i].w;
        float d=dot(ray,ray)+.09;
        outgoingLight+=diffuseColor.rgb*uFlashCol[i]*max(0.,ray.y)*max(0.,1.-d/max(.001,r*r))/(3.14159*d*sqrt(d));
      }
      for(int i=0;i<2;i++){
        vec2 delta=(board.xz-tracks[i].xz)*vec2(1.8,3.9);
        outgoingLight*=1.-.42*exp(-dot(delta,delta)-3.*max(0.,tracks[i].y));
      }
      #include <opaque_fragment>`,
      )
  }
}

export function createRoute() {
  let tail = -38
  return {
    get tail() {
      return tail
    },
    get wake() {
      return smoothstep(tail, -10, 1) * (1 - smoothstep(tail, 1, 23))
    },
    move(distance) {
      tail = ((tail + distance * 0.44 + 161) % 271) - 161
    },
    reveal() {
      tail = -26.4
    },
    reset() {
      tail = -38
    },
  }
}

export async function createCrossing({ renderer, quality = 'high' }) {
  const low = quality === 'low' || !!globalThis.matchMedia?.('(pointer: coarse)').matches
  const group = new T.Group()
  group.name = 'The Crossing'
  const { textures, bake, raw, wood, metal, rock } = await loadCrossing(renderer, low)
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
  const key = new T.DirectionalLight(0xffe2bc)
  key.castShadow = true
  key.shadow.mapSize.setScalar(low ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5.8, bottom: -5.8, near: 1, far: 29 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00023
  key.shadow.normalBias = 0.006
  const moon = new T.DirectionalLight(0xb3d9ff)
  moon.userData.back = true
  moon.position.set(4, 3, -8)
  const door = new T.DirectionalLight(0xffc482)
  door.position.set(-4, 4, -7)
  const pour = new T.SpotLight(0xffebce, 1, 0, 1.06, 0.81, 0)
  pour.position.set(1.6, 3.1, 3.2)
  pour.target.position.set(0, 0.88, 0)
  const lights = { key, moon, door, pour }
  for (const l of Object.values(lights)) group.add(l, l.target)
  const now = { ...moods.fight },
    want = { ...now }
  const settings = { dust: 0.78, wind: 0.75, speed: 0.72, sun: 1 },
    air = { ...settings }
  let distance = 0,
    lens,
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
    update(dt = 0, real = dt, { fighters = [], flashes = [] } = {}) {
      const world = globalThis.window?.world
      if (!low && world?.stage === stage && world.post?.high) {
        const post = world.post
        if (!lens) {
          lens = post.lens
          lens.open = 2.8
          post.u.uGlow.value = 0.56
        }
        if (lens.open === 2.8 && post.behind.x > 0) lens.focus = post.behind.x + 0.12
      }
      for (const k in now) now[k] = damp(now[k], want[k], pace, real)
      for (const k in settings) air[k] = damp(air[k], settings[k], 6, real)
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
      key.target.position.set(0, 0.87, 0)
      key.position.set(-0.72564, 0.58269, 0.36595).multiplyScalar(14).add(key.target.position)
      key.intensity = 5.65 * hot
      moon.intensity = 0.63 * cool * now.rim
      door.intensity = 1.17 * hot * now.rim
      pour.intensity = 0.55 * cool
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
        uniforms.uFlashAt.value[i].set(a.x ?? a[0], a.y ?? a[1], a.z ?? a[2], f.radius || 4)
        colour.set(c.r ?? c[0], c.g ?? c[1], c.b ?? c[2]).multiplyScalar(f.power ?? 1)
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
    weather(options = {}) {
      for (const k in settings) if (Number.isFinite(options[k])) settings[k] = clamp(options[k], 0, 1)
    },
    reveal() {
      distance = (38 - 26.4) / 0.44
      route.reveal()
    },
    slam(hit) {
      wind.kick(hit)
    },
    wall({ side = 1, power = 1 } = {}) {
      const w = freight.walls[side < 0 ? 0 : 1]
      w.velocity += 0.69 * clamp(power, 0, 3)
      wind.kick({ x: w.side * 4.92, power })
      return 0
    },
    gust({ x = 0, power = 1 } = {}) {
      wind.kick({ x, power: power * 0.48 })
    },
    mood(name = 'fight', amount = 1) {
      const m = moods[name] || moods.fight
      for (const k in now) want[k] = lerp(moods.fight[k], m[k], amount)
      pace = name === 'super' ? 16 : 6
    },
    reset() {
      Object.assign(now, moods.fight)
      Object.assign(want, now)
      for (const w of freight.walls) w.wall.rotation.z = w.angle = w.velocity = 0
      distance = 0
      route.reset()
      wind.reset()
    },
    dispose() {
      group.removeFromParent()
      const used = new Set()
      group.traverse((o) => {
        o.geometry?.dispose()
        if (o.isInstancedMesh) o.dispose()
        if (o.material) used.add(o.material)
      })
      for (const m of used) {
        if (m.map?.isCanvasTexture) m.map.dispose()
        m.dispose()
      }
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
