import type { Wardrobe } from '../src/fighter/shared/wardrobe.ts'
import type { Fighter } from '../src/fighter/create.ts'
import type { Vec3 } from '../src/math.ts'
import type { Play } from '../src/anim/animator.ts'
import { isRecord, isList, finite } from '../src/data.ts'
import { readBake } from '../src/stage/bake.ts'
import { frameSeconds, canvasOf } from './page.ts'
import { createLight } from '../src/stage/light.ts'
import * as THREE from 'three'
import { createFighter } from '../src/fighter/create.ts'
import { Animator } from '../src/anim/animator.ts'
import * as MAKO from '../src/anim/mako.ts'
import * as SABLE from '../src/anim/sable.ts'
import { skeleton as makoBones } from '../src/fighter/mako/skeleton.ts'
import { skeleton as sableBones } from '../src/fighter/sable/skeleton.ts'
import { createMako } from '../src/fighter/mako/index.ts'
import { createSable } from '../src/fighter/sable/index.ts'
import { Post } from '../src/view/post.ts'

const ask = new URLSearchParams(location.search),
  who = ask.get('who') || 'pack',
  facing = +(ask.get('face') || 1),
  quality = ask.get('quality') || 'high',
  still = ask.has('still')
const canvas = canvasOf(),
  gl = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: still })
gl.toneMapping = THREE.NoToneMapping
gl.outputColorSpace = THREE.LinearSRGBColorSpace
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFSoftShadowMap
gl.setPixelRatio(1)
const scene = new THREE.Scene(),
  post = new Post(gl, { quality }),
  cam = new THREE.PerspectiveCamera(24, 16 / 9, 0.05, 60)

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x2c2c2c, roughness: 0.6, metalness: 0 }),
)
floor.receiveShadow = true
const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 20).translate(0, 8, -9),
  new THREE.ShaderMaterial({
    vertexShader:
      'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:
      'varying vec2 v; void main() { float d = length((v - vec2(.5, .22)) * vec2(3., 1.3)); gl_FragColor = vec4(mix(vec3(.052, .046, .040), vec3(.012, .012, .013), smoothstep(0., .55, d)), 1.); }',
  }),
)
scene.add(floor, wall)
let field = false
async function hall() {
  const get = <T>(n: string, read: (r: Response) => Promise<T>) =>
    fetch('/stage/' + n)
      .then((r) => (r.ok ? read(r) : null))
      .catch(() => null)
  const [raw, bake] = await Promise.all([
    get('field.bin', (r) => r.arrayBuffer()),
    get('bake.json', async (r) => readBake(await r.json())),
  ])
  return createLight({ raw, bake }).field
}
const LIGHT: Record<string, () => THREE.Light[]> = {
  film() {
    const key = lamp(0xfffaf4, 5.4, [2.4 * facing, 4.4, 4.4], true),
      back = lamp(0xffc79c, 1.6, [3.6 * facing, 2.2, -4.4]),
      cold = lamp(0xe4ecf6, 2.6, [-4.2 * facing, 3.6, -3.4])
    return [key, back, cold, new THREE.HemisphereLight(0xc4c8ce, 0x6c6863, 0.75)]
  },
  probes() {
    const key = lamp(0xfffaf4, 4.6, [2.4 * facing, 4.4, 4.4], true)
    field = true
    return [key, lamp(0xe4ecf6, 2.2, [-4.2 * facing, 3.6, -3.4])]
  },
  flat() {
    return [new THREE.HemisphereLight(0xffffff, 0x888888, 3)]
  },
  back() {
    return [lamp(0xfff6ea, 6, [2.6 * facing, 2.2, -3.6], true), new THREE.HemisphereLight(0x8a97a8, 0x4a3324, 0.25)]
  },
}
function lamp(c: number, k: number, at: Vec3, shadow = false) {
  const l = new THREE.DirectionalLight(c, k)
  l.position.set(...at)
  if (shadow) {
    l.castShadow = true
    l.shadow.mapSize.set(2048, 2048)
    Object.assign(l.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 14 })
    l.shadow.bias = -0.0005
    l.shadow.normalBias = 0.02
  }
  return l
}
for (const l of LIGHT[ask.get('light') || 'film']()) {
  scene.add(l)
  if (l instanceof THREE.DirectionalLight) scene.add(l.target)
}

export type View = [bone: string | null, at: Vec3, from: Vec3, fov: number]
const VIEWS: Record<string, View> = {
  body: [null, [0, 1.02, 0], [2.6, 1.25, 5.2], 24],
  side: [null, [0, 1.02, 0], [0, 1.2, 6], 24],
  back: [null, [0, 1.02, 0], [-3.4, 1.4, 4.6], 24],
  front: [null, [0, 1.02, 0], [5.8, 1.2, 0.6], 24],
  face: ['head', [0.02, 0.075, 0], [0.92, 0.02, 0.55], 20],
  profile: ['head', [0.02, 0.075, 0], [0.12, 0.02, 1.05], 20],
  eyes: ['head', [0.06, 0.09, 0], [0.42, 0.02, 0.17], 18],
  mouth: ['head', [0.06, 0.02, 0], [0.45, -0.02, 0.2], 18],
  ear: ['head', [-0.01, 0.08, 0], [-0.45, 0.05, 0.95], 18],
  chest: ['chest', [0, 0.2, 0], [1.35, 0.22, 0.85], 22],
  shoulder: ['armR', [0, 0.0, 0], [0.62, 0.16, 0.8], 22],
  arm: ['foreR', [0, 0, 0], [0.35, 0.08, 1.0], 24],
  hand: ['handR', [0, -0.08, 0], [0.3, 0.1, 0.55], 24],
  belly: ['waist', [0, 0.05, 0], [1.2, 0.1, 0.7], 24],
  legs: ['shinR', [0, 0, 0], [1.4, 0.3, 2.0], 24],
  feet: ['footR', [0, 0, 0], [1.0, 0.45, 1.2], 24],
}
function wardrobe(value: unknown): value is Wardrobe {
  if (!isRecord(value)) return false
  return Object.entries(value).every(([name, part]) => {
    if (!isRecord(part)) return false
    if (name === 'sim') return Object.values(part).every((v) => isRecord(v) && Object.values(v).every(finite))
    return Object.entries(part).every(([k, v]) => {
      if (k === 'grow') return typeof v === 'boolean'
      if (k === 'fine') return typeof v === 'string'
      if (['fade', 'orm', 'fuzz', 'tone', 'tip'].includes(k)) return isList(v) && v.every(finite)
      return finite(v)
    })
  })
}
function own(): Wardrobe {
  try {
    const data: unknown = JSON.parse(ask.get('look') || '{}')
    if (!wardrobe(data)) throw new TypeError('Invalid clothing options')
    return data
  } catch (e) {
    console.error('Invalid look options', e)
    return {}
  }
}
let fighter: Fighter,
  anim: Animator,
  now: Play & { live?: boolean } = { name: 'idle', t: 0, key: 'idle' },
  view = 'body',
  custom: View | null = null
window.ready = (async () => {
  const make = who === 'mako' ? createMako : who === 'sable' ? createSable : undefined
  fighter = make
    ? await make({ renderer: gl, quality })
    : await createFighter({
        who,
        url: ask.get('url') || `/fighters/base/${who === 'packf' ? 'sable' : 'mako'}.glb`,
        skeleton: who === 'packf' ? sableBones : makoBones,
        renderer: gl,
        quality,
        look: own(),
      })
  scene.add(fighter.group)
  anim = new Animator(fighter.skeleton, /sable|packf/.test(who) ? SABLE : MAKO)
  fighter.watch?.([facing * 1.6, 1.6, 0.25])
  if (field) fighter.light({ field: await hall() })
  size()
  step(1 / 60)
  draw()
  Object.assign(window, { fighter, anim, scene, gl, post, cam, THREE })
  addEventListener('resize', () => {
    size()
    if (still) draw()
  })
  if (!still) {
    let last = performance.now()
    const loop = (t: number) => {
      step(frameSeconds(t, last))
      last = t
      draw()
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  }
  return true
})()
function size() {
  const w = innerWidth,
    h = innerHeight
  gl.setSize(w, h, false)
  post.size(w, h)
  cam.aspect = w / h
}
function step(dt: number, real = dt) {
  if (now.live) now.t += dt * 60
  anim.play({ blend: 0, df: dt * 60, x: 0, y: now.y || 0, dt, ...now })
  fighter.setPose(anim.rig, facing, dt)
  fighter.update(dt, real)
  post.u.uTime.value += real
}
function draw() {
  const [bone, at, from, fov] = custom || VIEWS[view],
    b = bone ? fighter.where(bone, [0, 0, 0]) : [0, 0, 0],
    q: Vec3 = [b[0] + at[0] * facing, b[1] + at[1], b[2] + at[2]]
  cam.fov = fov
  cam.position.set(q[0] + from[0] * facing, bone ? q[1] + from[1] : from[1], q[2] + from[2])
  cam.lookAt(...q)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  post.motion?.cut()
  post.render(scene, cam)
}
export const views = {
  shot(name: string | View, settle = 0): void {
    if (Array.isArray(name)) custom = name
    else {
      view = name
      custom = null
    }
    for (let i = 0; i < settle; i++) step(1 / 60)
    draw()
  },
  pose(name: string, t = 0, settle = 1): void {
    now = { name, t, key: name + t }
    for (let i = 0; i < settle; i++) step(1 / 60)
    draw()
  },
  play(name: string, frames: number, from = 0): number {
    now = { name, t: from, key: name, live: true }
    for (let i = 0; i < frames; i++) step(1 / 60)
    draw()
    now.live = false
    return +now.t.toFixed(1)
  },
  run(frames: number, dt = 1 / 60, real = dt): void {
    now.live = true
    for (let i = 0; i < frames; i++) step(dt, real)
    now.live = false
    draw()
  },
  peek(e?: string): void {
    fighter.peek(e)
    draw()
  },
  time(n = 20): string {
    const t = performance.now()
    for (let i = 0; i < n; i++) {
      step(1 / 60)
      draw()
    }
    gl.getContext().finish()
    return ((performance.now() - t) / n).toFixed(1) + ' ms'
  },
}
const wound = (
  bone: string,
  off: number[],
  kind: number,
  R: number,
  drops = 0,
  amp = [1, 1, 1, 1],
  t = [0, 0.3, 1],
) => {
  const w = fighter.wounds,
    p = fighter.where(bone, off),
    m = w.meet(p, -facing, 'solid')
  if (!m) throw new Error('Wound misses ' + bone)
  w.stamp(kind, m.at, m.n, t, R, amp)
  if (drops) w.well(m.s, m.at, drops, 1)
  return m.at.map((x) => +x.toFixed(3))
}
const strike = (bone = 'head', power = 1, kind = 'heavy', off = [0, 0.06, 0]) => {
  const p = fighter.where(bone, off)
  fighter.hurt({ at: p, dir: -facing, power, kind })
}
Object.assign(window, views, { wound, strike })
