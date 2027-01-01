import { frameSeconds, canvasOf } from './page.ts'
import { RAD, clamp, type Vec3 } from '../src/math.ts'
import type { ClipDraft, HandShape } from '../src/anim/pose.ts'
import type { Fighter } from '../src/fighter/create.ts'
import * as THREE from 'three'
import { createSable } from '../src/fighter/sable/index.ts'
import { Animator } from '../src/anim/animator.ts'
import * as SABLE from '../src/anim/sable.ts'
import { Post } from '../src/view/post.ts'

const ask = new URLSearchParams(location.search),
  canvas = canvasOf()
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
gl.toneMapping = THREE.NoToneMapping
gl.outputColorSpace = THREE.LinearSRGBColorSpace
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFSoftShadowMap
gl.setPixelRatio(1)
const scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(24, 1, 0.05, 60),
  post = new Post(gl, { quality: ask.get('quality') || 'high' })
scene.background = new THREE.Color(0.055, 0.056, 0.058)

function hall() {
  const walls: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[] = []
  const s = new THREE.Scene(),
    box = (x: number, y: number, z: number, w: number, h: number, d: number, c: Vec3, k: number) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(k), side: THREE.DoubleSide }),
      )
      m.position.set(x, y, z)
      s.add(m)
      walls.push(m)
    }
  box(0, 4, 0, 24, 12, 24, [0.05, 0.055, 0.065], 1)
  box(0, -1.9, 0, 24, 0.1, 24, [0.035, 0.03, 0.026], 1)
  box(-9, 3, 9, 3, 5, 0.3, [0.55, 0.72, 1], 7)
  box(10, 1, -6, 0.3, 4, 5, [1, 0.48, 0.16], 9)
  box(-10, 2, -5, 0.3, 3, 6, [0.5, 0.68, 1], 5)
  box(3, 9.2, 4, 5, 0.2, 1.4, [1, 0.92, 0.8], 10)
  box(9, 5, 8, 2, 3, 0.2, [1, 0.85, 0.66], 5)
  const p = new THREE.PMREMGenerator(gl)
  try {
    return p.fromScene(s, 0.03).texture
  } finally {
    p.dispose()
    for (const m of walls) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}
scene.environment = hall()
scene.environmentIntensity = 0.8
const sun = (c: number, k: number, map = 0) => {
  const l = new THREE.DirectionalLight(c, k)
  if (map) {
    l.castShadow = true
    l.shadow.mapSize.set(map, map)
    Object.assign(l.shadow.camera, { left: -1.3, right: 1.3, top: 1.4, bottom: -1.3, near: 0.5, far: 9 })
    l.shadow.bias = -0.0002
    l.shadow.normalBias = 0.006
    l.shadow.radius = 3
  }
  scene.add(l, l.target)
  return l
}
const key = sun(0xfff1e2, 5.2, 4096),
  rim = sun(0xcfe0f6, 3.0, 1024),
  back = sun(0xffb884, 2.0),
  sky = new THREE.HemisphereLight(0xb4bac2, 0x5c5046, 0.62)
scene.add(sky)
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(9, 48).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x2b2927, roughness: 0.6, metalness: 0.1 }),
)
floor.receiveShadow = true
scene.add(floor)

const LOOKS: Record<
  string,
  [angle: number, pitch: number, distance: number, fov: number, bone: string | null, offset: number]
> = {
  front: [0, 3, 6.2, 18, 'root', -0.1],
  side: [90, 3, 6.2, 18, 'root', -0.1],
  back: [180, 3, 6.2, 18, 'root', -0.1],
  left: [-90, 3, 6.2, 18, 'root', -0.1],
  three: [42, 4, 6.2, 18, 'root', -0.1],
  threeL: [-42, 4, 6.2, 18, 'root', -0.1],
  face: [14, 0, 1.25, 16, 'head', 0.015],
  face3: [48, 1, 1.25, 16, 'head', 0.015],
  faceL: [-48, 1, 1.25, 16, 'head', 0.015],
  profile: [90, 0, 1.25, 16, 'head', 0.015],
  eyes: [16, 0, 0.62, 14, 'head', 0.045],
  mouth: [24, 0, 0.55, 14, 'head', -0.03],
  ear: [-88, 2, 0.7, 16, 'head', 0.02],
  scalp: [150, 18, 1.4, 18, 'head', 0],
  bust: [30, 2, 2.4, 17, 'neck', -0.08],
  bustL: [-34, 2, 2.4, 17, 'neck', -0.08],
  bustB: [170, 4, 2.6, 18, 'chest', 0.1],
  hands: [60, 2, 1.0, 20, 'handR', -0.06],
  handL: [-20, 2, 1.0, 20, 'handL', -0.06],
  arm: [80, 4, 1.7, 18, 'foreR', 0.05],
  hips: [40, 2, 2.2, 20, 'root', -0.12],
  boots: [55, 12, 1.5, 20, 'footR', 0.06],
  bootsB: [200, 12, 1.5, 20, 'footR', 0.06],
  game: [90, 2.2, 7.4, 24, null, 1.0],
}
const shape = (h: HandShape, tw = 0): ClipDraft => ({
    loop: true,
    keys: [
      [0, { from: 'stance', aL: [0.62, 2, -16, 30], hL: [h, tw, 0, 0], aR: [0.58, 10, 40, 40], hR: [h, tw, 0, 0] }],
      [40, {}],
    ],
  }),
  LIB = {
    ...SABLE,
    CLIPS: {
      ...SABLE.CLIPS,
      fists: shape('fist', 20),
      spread: shape('spread', 60),
      grip: shape('grip', 20),
      claw: shape('claw', 40),
    },
  }
interface View {
  yaw: number
  pitch: number
  d: number
  fov: number
  at: Vec3
}
let her: Fighter,
  anim: Animator,
  now: View = { yaw: 30, pitch: 3, d: 6.2, fov: 18, at: [0, 0.95, 0] },
  time = 0,
  faceOf = 1
const at = (clip: string, t: number, blend = 0, df = 1, dt = 1 / 60, x = 0, y = 0) => {
  anim.play({ name: clip, t, key: clip, blend, df, dt, x, y })
  her.setPose(anim.rig, faceOf, dt)
  her.update(dt, dt)
}
function aim(v: View) {
  const y = v.yaw * RAD,
    p = v.pitch * RAD,
    a = v.at
  cam.fov = v.fov
  cam.position.set(
    a[0] + Math.cos(y) * Math.cos(p) * v.d,
    Math.max(0.05, a[1] + Math.sin(p) * v.d),
    a[2] + Math.sin(y) * Math.cos(p) * v.d,
  )
  cam.lookAt(...a)
  cam.aspect = innerWidth / innerHeight
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  const put = (l: THREE.DirectionalLight, side: number, up: number, front: number, far = 4) => {
    const r = [Math.sin(y), -Math.cos(y)],
      f = [Math.cos(y), Math.sin(y)]
    l.target.position.set(...her.where('chest'))
    l.position.set(
      l.target.position.x + (r[0] * side + f[0] * front) * far,
      l.target.position.y + up * far,
      l.target.position.z + (r[1] * side + f[1] * front) * far,
    )
  }
  put(key, -0.62, 0.8, 0.85)
  put(rim, 0.85, 0.62, -0.8)
  put(back, -0.9, 0.3, -0.85)
}
function draw() {
  const w = innerWidth,
    h = innerHeight
  if (gl.domElement.width !== w || gl.domElement.height !== h) {
    gl.setSize(w, h, false)
    post.size(w, h)
  }
  aim(now)
  post.u.uTime.value = time
  post.motion?.cut()
  post.lens = { focus: now.d, open: now.d < 2.6 ? 9 : 0 }
  post.render(scene, cam, { real: 1 / 60 })
}
const view = (name: string) => {
  const [yaw, pitch, d, fov, bone, up] = LOOKS[name],
    c = bone ? her.where(bone) : [0, 0, 0]
  now = { yaw, pitch, d, fov, at: [c[0], c[1] + up, c[2]] }
}

const look = (name = 'front', clip = 'idle', t = 0, face = 'neutral', amount = 1) => {
  her.reset()
  anim.cut()
  her.face(face, amount)
  for (let i = 0; i < 40; i++) at(clip, t)
  view(name)
  if (LOOKS[name][5] === -0.1) now.at[1] = 0.92
  draw()
  return name
}
const pose = (clip: string, t: number, name = 'game', from = 0) => {
  her.reset()
  anim.cut()
  for (let i = 0; i < 20; i++) at(anim.clips[clip].loop ? clip : 'idle', 0)
  for (let f = from; f <= t; f++) at(clip, f, 4)
  view(name)
  if (name === 'game') {
    const c = her.where('root')
    now.at = [c[0], Math.max(0.98, c[1]), 0]
    now.d = 5.4
  }
  draw()
  return clip + ' ' + t
}
const mirror = (on = true) => {
  faceOf = on ? -1 : 1
  return faceOf
}

window.ready = (async () => {
  her = await createSable({ renderer: gl, quality: ask.get('quality') || 'high', url: ask.get('file') || undefined })
  scene.add(her.group)
  anim = new Animator(her.skeleton, LIB)
  Object.assign(window, { her, anim, scene, THREE, LOOKS, draw, look, pose, mirror, now: () => now })
  look('three')
  if (ask.has('still')) return true
  let drag: [number, number] | null = null,
    last = performance.now()
  addEventListener('pointerdown', (e) => {
    drag = [e.clientX, e.clientY]
  })
  addEventListener('pointerup', () => {
    drag = null
  })
  addEventListener('pointermove', (e) => {
    if (!drag) return
    now.yaw += (e.clientX - drag[0]) * 0.3
    now.pitch = clamp(now.pitch + (e.clientY - drag[1]) * 0.2, -10, 80)
    drag = [e.clientX, e.clientY]
  })
  addEventListener('wheel', (e) => {
    now.d = clamp(now.d * Math.exp(e.deltaY * 0.001), 0.5, 12)
  })
  const names = Object.keys(anim.clips)
  let n = Math.max(0, names.indexOf(ask.get('clip') || 'idle')),
    clip = names[n],
    t = 0
  addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowLeft: names.length - 1 }[e.key]
    if (by) {
      n = (n + by) % names.length
      clip = names[n]
      t = 0
    }
  })
  const loop = (ms: number) => {
    const dt = frameSeconds(ms, last)
    last = ms
    time += dt
    t += dt * 60
    const c = anim.clips[clip]
    if (!c.loop && t > c.end + 20) t = 0
    at(clip, t, 5, dt * 60, dt)
    draw()
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  return true
})()
