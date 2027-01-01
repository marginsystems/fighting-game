import { frameSeconds, canvasOf, immediate } from './page.ts'
import type { Vec3 } from '../src/math.ts'
import type { Stage, StageFlash } from '../src/stage/options.ts'
type StageView = { a: number; b: number; ya?: number } | [from: Vec3, to: Vec3, lens: number]
const page: Window & { sparks?: StageFlash[] } = window
import * as THREE from 'three'
import { createStage } from '../src/stage/index.ts'
import { Lamps } from '../src/fighter/shared/lamps.ts'
import { Post } from '../src/view/post.ts'
import { Director } from '../src/view/camera.ts'

const ask = new URLSearchParams(location.search),
  running = ask.has('run'),
  canvas = canvasOf(),
  gl = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: !running,
  })
gl.toneMapping = THREE.NoToneMapping
gl.outputColorSpace = THREE.LinearSRGBColorSpace
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFSoftShadowMap
gl.setPixelRatio(1)
const scene = new THREE.Scene(),
  post = new Post(gl, { quality: ask.get('quality') || 'high' }),
  director = new Director(),
  VIEWS: Record<string, StageView> = {
    fight: { a: -1.3, b: 1.3 },
    left: { a: -4.4, b: -2.6 },
    right: { a: 2.6, b: 4.4 },
    wide: { a: -3.6, b: 3.6 },
    high: { a: -1.2, b: 1.2, ya: 1.4 },
    floor: [[1.6, 0.32, 3.4], [-0.6, 0.55, -4], 38],
    pour: [[1.4, 1.7, -4.4], [0, 2.1, -10.2], 34],
    ladle: [[2.6, 2.6, -5.2], [-0.8, 3.6, -10.3], 40],
    gears: [[-3.4, 1.9, -5.0], [-4.0, 2.4, -8.9], 46],
    nip: [[-2.4, 2.3, -6.9], [-2.95, 2.5, -8.8], 36],
    hammer: [[1.9, 1.5, -4.3], [3.15, 1.6, -7.5], 46],
    furnace: [[5.65, 1.6, -7.0], [5.4, 1.35, -9.6], 58],
    crane: [[0.7, 2.6, -0.4], [1.75, 3.15, -3.1], 38],
    vent: [[2.6, 0.55, -0.6], [3.1, 0.25, -3.7], 30],
    crowdl: [[-1.6, 1.3, -1.8], [-4.2, 0.9, -5.6], 34],
    crowdr: [[1.9, 1.3, -1.6], [5.0, 0.9, -5.4], 34],
    side: [[-3.8, 1.5, 2.6], [5.4, 1.0, -1.2], 40],
    back: [[0, 1.4, -3.6], [0, 1.6, 10], 50],
    top: [[-5, 7.2, 8.5], [0.5, 0.8, -4], 48],
    roof: [[0, 1.2, 1.5], [0, 7.4, -10], 52],
  }
let time = 0,
  view = 'fight',
  stage: Stage,
  dolls: THREE.Group[] = []
const size = () => {
  const w = innerWidth,
    h = innerHeight
  gl.setSize(w, h, false)
  post.size(w, h)
  director.cam.aspect = w / h
  director.cam.updateProjectionMatrix()
}
const spots = () => {
  const v = VIEWS[view]
  return Array.isArray(v)
    ? [
        { x: -1.2, y: 0 },
        { x: 1.2, y: 0 },
      ]
    : [
        { x: v.a, y: v.ya || 0 },
        { x: v.b, y: 0 },
      ]
}
function draw(dt = 0, real = dt) {
  const v = VIEWS[view],
    s = spots(),
    c = director.cam
  time += dt
  if (Array.isArray(v)) {
    c.fov = v[2]
    c.position.set(...v[0])
    c.up.set(0, 1, 0)
    c.lookAt(...v[1])
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  } else {
    if (!dt) director.reset(s[0], s[1])
    director.update(dt, s[0], s[1])
  }
  dolls.forEach((d, i) => {
    d.position.set(s[i].x, s[i].y, 0)
  })
  stage.update(dt, real, { camera: c, fighters: s, flashes: page.sparks || [] })
  post.u.uTime.value = time
  post.render(scene, c, { ground: stage.ground, real: real || 1 / 60 })
}
function doll(h: number, face: number) {
  const g = new THREE.Group(),
    m = new THREE.MeshStandardMaterial({ color: 0x8a6f5e, roughness: 0.55 }),
    k = h / 1.8,
    put = (r: number, l: number, x: number, y: number, z = 0, rx = 0, rz = 0) => {
      const o = new THREE.Mesh(new THREE.CapsuleGeometry(r * k, l * k, 6, 16), m)
      o.position.set(x * k, y * k, z * k)
      o.rotation.set(rx, 0, rz)
      o.castShadow = o.receiveShadow = true
      g.add(o)
    }
  put(0.085, 0.36, 0.16, 0.28, 0.14, 0, 0.12)
  put(0.1, 0.34, 0.1, 0.72, 0.12, 0, -0.18)
  put(0.085, 0.36, -0.22, 0.28, -0.12, 0, -0.15)
  put(0.1, 0.34, -0.12, 0.72, -0.1, 0, 0.2)
  put(0.17, 0.22, -0.02, 1.02)
  put(0.21, 0.24, 0, 1.3, 0, 0, -0.1)
  put(0.06, 0.26, 0.22, 1.28, 0.22, 0, 1.0)
  put(0.05, 0.22, 0.4, 1.4, 0.18, 0, -2.6)
  put(0.06, 0.26, 0.18, 1.26, -0.22, 0, 0.9)
  put(0.05, 0.22, 0.34, 1.42, -0.16, 0, -2.5)
  put(0.1, 0.06, 0.06, 1.66)
  g.scale.x = face
  return g
}
const aim = (from: Vec3, to: Vec3, lens = 40) => {
  VIEWS.own = [from, to, lens]
  return look('own')
}
const look = (name: string, steps = 1) =>
  immediate(() => {
    view = name
    draw(0)
    for (let i = 0; i < steps; i++) draw(1 / 60)
    return view
  })
const pan = (x: number) => {
  VIEWS.pan = { a: x - 1.3, b: x + 1.3 }
  view = 'pan'
  draw(0)
  return x
}
const go = (sec: number) => {
  for (let i = Math.round(sec * 60); i > 1; i--) {
    time += 1 / 60
    stage.update(1 / 60, 1 / 60, { camera: director.cam, fighters: spots() })
  }
  draw(1 / 60)
  return time
}
const slow = (sec: number, rate = 0.15) => {
  for (let i = Math.round(sec * 60); i > 1; i--) {
    time += rate / 60
    stage.update(rate / 60, 1 / 60, { camera: director.cam, fighters: spots() })
  }
  draw(rate / 60, 1 / 60)
  return time
}
const film = (n = 1) => {
  for (let i = 0; i < n; i++) draw(1 / 60)
}
Object.assign(window, { look, aim, pan, slow, go, film })
window.ready = (async () => {
  if (ask.has('fast')) post.optics.main.samples = post.optics.mirror.samples = 0
  const lamps = Lamps.of(gl, ask.get('quality') || 'high')
  if (!lamps.u.tOwnFar.value && !lamps.low) {
    const target = gl.getRenderTarget()
    try {
      gl.setRenderTarget(lamps.make())
      gl.clear()
    } finally {
      gl.setRenderTarget(target)
    }
  }
  stage = await createStage({ renderer: gl, quality: ask.get('quality') || 'high', reflection: post.reflection })
  scene.add(stage.group)
  if (stage.env) scene.environment = stage.env
  if (ask.has('dolls')) {
    dolls = [doll(1.76, 1), doll(1.98, -1)]
    scene.add(...dolls)
  }
  size()
  addEventListener('resize', () => {
    if (canvas.width === innerWidth && canvas.height === innerHeight) return
    size()
    if (!running) draw(0)
  })
  Object.assign(window, {
    stage,
    scene,
    gl,
    post,
    THREE,
    info: () => ({ calls: gl.info.render.calls, tris: gl.info.render.triangles }),
  })
  draw(0)
  if (running) {
    let last = performance.now()
    const loop = (t: number) => {
      draw(frameSeconds(t, last))
      last = t
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  }
  return true
})()
