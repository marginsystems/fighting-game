import { canvasOf } from './page.ts'
import { isRecord, isList } from '../src/data.ts'
import type { Vec3 } from '../src/math.ts'
import type { Stage } from '../src/stage/options.ts'
type Crowd = Pick<Awaited<ReturnType<typeof createCrowd>>, 'group' | 'people' | 'clips' | 'update'>
type Person = Crowd['people'][number]
function isCrowd(c: unknown): c is Crowd {
  return (
    isRecord(c) &&
    c.group instanceof THREE.Group &&
    isList(c.people) &&
    isList(c.clips) &&
    typeof c.update === 'function'
  )
}
const page: Window & { home?: Person[] | null } = window
import * as THREE from 'three'
import { Post } from '../src/view/post.ts'
import { Director } from '../src/view/camera.ts'
import { U, AIR, LIT } from '../src/stage/shade.ts'
import { createCrowd } from '../src/stage/crowd.ts'
import { createStage } from '../src/stage/index.ts'

const real = location.search.includes('stage')
let stage: Stage | undefined
const canvas = canvasOf('c'),
  gl = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
gl.toneMapping = THREE.NoToneMapping
gl.outputColorSpace = THREE.LinearSRGBColorSpace
gl.setPixelRatio(1)
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFSoftShadowMap
const scene = new THREE.Scene(),
  post = new Post(gl),
  dir = new Director(),
  cam = dir.cam
let crowd: Crowd,
  x = 0
const stand = (colour: THREE.ColorRepresentation, rough: number, metal = 0) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, c: { value: new THREE.Color(colour) }, r: { value: rough }, me: { value: metal } },
    side: THREE.DoubleSide,
    vertexShader:
      'out vec3 vAt, vN; void main() { vec4 p = modelMatrix * vec4(position, 1.); vAt = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `precision highp float; in vec3 vAt, vN; out vec4 o; uniform vec3 c; uniform float r, me; ${AIR}${LIT} void main() { vec3 v = normalize(cameraPosition - vAt), n = normalize(vN); if (dot(n, v) < 0.) n = -n; o = vec4(air(lit(vAt, n, v, c, r, me, .8), vAt), 1.); }`,
  })
const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    if (real) return null
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    b.position.set(x, y, z)
    scene.add(b)
    return b
  },
  floor = stand('#3b3a39', 0.5, 0.4),
  dark = stand('#2a2725', 0.85),
  steel = stand('#4a4644', 0.5, 0.6)
box(10.4, 0.1, 8.2, 0, -0.05, -0.5, floor)
box(40, 0.1, 40, 0, -0.5, -6, floor)
box(32, 9, 0.3, 0, 4, -18.5, dark)
box(27, 0.12, 1.5, 0, 2.39, -12.6, steel)
box(27, 0.05, 0.05, 0, 3.5, -11.95, steel)
box(27, 0.05, 0.05, 0, 3.0, -11.95, steel)
for (const s of [-1, 1]) {
  box(0.08, 0.09, 6.4, s * 5.45, 1.02, -1.1, steel)
  box(0.08, 0.06, 6.4, s * 5.45, 0.5, -1.1, steel)
  box(7, 0.08, 0.08, s * 5.3, 0.62, -4.85, steel)
  box(7, 0.06, 0.06, s * 5.3, 0.15, -4.85, steel)
  for (let i = 0; i < 5; i++) box(0.06, 1.1, 0.06, s * (2.1 + i * 1.6), 0.1, -4.85, steel)
}
const hot = new THREE.Mesh(
  new THREE.CylinderGeometry(0.12, 0.12, 2.7, 12),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 7.6, 2.8) }),
)
hot.position.set(0.12, 1.96, -10.2)
if (!real) scene.add(hot)
const men = [-1, 1].map((s) => {
  const g = new THREE.Group(),
    m = stand('#8a6a58', 0.5)
  const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.25, 6, 16), m)
  c.position.y = 0.92
  g.add(c)
  g.position.set(s * 0.75, 0, 0)
  scene.add(g)
  return g
})

function size() {
  const w = innerWidth,
    h = innerHeight
  gl.setSize(w, h, false)
  post.size(w, h)
  cam.aspect = w / h
  cam.updateProjectionMatrix()
}
function draw() {
  if (stage) stage.update(0, 0, { camera: cam, fighters: men.map((g) => g.position), flashes: [] })
  gl.setClearColor(0x020202, 1)
  post.render(scene, cam)
}
const aim = (from: Vec3, to: Vec3, fov: number) => {
  cam.fov = fov
  cam.position.set(...from)
  cam.up.set(0, 1, 0)
  cam.lookAt(...to)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}
const VIEWS: Record<string, (...args: number[]) => void> = {
  fight: () => fight(0),
  left: () => fight(-3.2),
  right: () => fight(3.2),
  wide: () => fight(0, 5.2),
  close: () => aim([-3.6, 0.95, -2.9], [-3.7, 0.72, -5.45], 34),
  tele: (x = 4.6, f = 15) => aim([x * 0.25, 1.42, 6.2], [x, 0.95, -5.6], f),
  corner: () => aim([2.6, 1.4, 1.0], [5.2, 0.85, -5.0], 36),
  sideR: () => aim([2.0, 1.45, 1.6], [6.3, 0.95, -1.6], 40),
  crowdr: () => aim([1.9, 1.3, -1.6], [5.0, 0.9, -5.4], 34),
  crowdl: () => aim([-1.6, 1.3, -1.8], [-4.2, 0.9, -5.6], 34),
  closeR: () => aim([4.2, 0.95, -2.9], [4.4, 0.72, -5.45], 34),
  side: () => aim([-3.2, 1.35, -0.6], [-6.15, 1.0, -1.4], 40),
  walk: () => aim([0.5, 2.6, -4.4], [-2.6, 3.2, -12.2], 34),
  one: (n = 0, d = 2.6, up = 1) => {
    const m = crowd.people[n]
    aim([m.x + Math.sin(m.yaw) * d, m.y + up, m.z + Math.cos(m.yaw) * d], [m.x, m.y + 0.98, m.z], 46)
  },
}
function fight(mid: number, gap = 1.5) {
  x = mid
  men.forEach((g, i) => g.position.setX(mid + ((i ? 1 : -1) * gap) / 2))
  dir.reset({ x: mid - gap / 2, y: 0 }, { x: mid + gap / 2, y: 0 })
  dir.update(1 / 60, { x: mid - gap / 2, y: 0 }, { x: mid + gap / 2, y: 0 })
}
const run = (s: number) => {
  for (let t = 0; t < s; t += 1 / 30) {
    U.uTime.value += 1 / 30
    crowd.update(1 / 30, 1 / 30, { x })
  }
}
const look = (name = 'fight', ...a: number[]) => {
  men.forEach((g) => {
    g.visible = ['fight', 'left', 'right', 'wide'].includes(name)
  })
  VIEWS[name](...a)
  draw()
}
const film = (name: string, s = 0.5, ...a: number[]) => {
  run(s)
  look(name, ...a)
}
const studio = (move: string, t = 0, view = 0, zoom: [number, number, number, number?] | null = null) => {
  const p = crowd.people,
    list = [0, 1, 2, 3, 4].map((k) =>
      [p.findIndex((m) => m.type === k && m.near), p.findIndex((m) => m.type === k)].find((i) => i >= 0),
    )
  for (const i of list)
    if (i === undefined || !crowd.clips[p[i].type][move]) throw new Error('Missing crowd take: ' + move)
  if (!page.home) page.home = p.map((m) => ({ ...m }))
  p.forEach((m) => {
    m.y = -50
  })
  list.forEach((i, k) => {
    if (i === undefined) throw new Error('Missing worker ' + k)
    const m = p[i]
    Object.assign(m, {
      x: (k - 2) * 1.05,
      y: 0,
      z: 0,
      yaw: view,
      flip: 1,
      size: 1,
      clip: crowd.clips[m.type][move],
      now: move,
      t,
      from: null,
      next: null,
      wait: 99,
      mob: true,
      look: 0,
      tilt: 0,
      pace: 0,
    })
  })
  const k = U.uAmbUp.value.clone(),
    d = U.uAmbDown.value.clone(),
    at = U.uFlashAt.value[0].clone(),
    colour = U.uFlashCol.value[0].clone()
  try {
    U.uAmbUp.value.set(0.16, 0.17, 0.19)
    U.uAmbDown.value.set(0.08, 0.07, 0.06)
    U.uFlashAt.value[0].set(3.2, 3.6, 5.5, 40)
    U.uFlashCol.value[0].set(150, 142, 130)
    crowd.update(0, 0, { x: 0 })
    men.forEach((g) => {
      g.visible = false
    })
    if (zoom) aim([zoom[0], zoom[1] + 0.06, zoom[2]], [zoom[0], zoom[1], 0], zoom[3] || 30)
    else aim([0, 1.15, 9], [0, 1.02, 0], 16.5)
    draw()
    draw()
  } finally {
    U.uFlashAt.value[0].copy(at)
    U.uFlashCol.value[0].copy(colour)
    U.uAmbUp.value.copy(k)
    U.uAmbDown.value.copy(d)
  }
}
const back = () => {
  const home = page.home
  if (!home) return
  crowd.people.forEach((m, i) => {
    Object.assign(m, home[i], { pose: m.pose })
  })
  page.home = null
}
Object.assign(window, { VIEWS, run, look, film, studio, back, U })
const ready = (
  real
    ? createStage({ renderer: gl, quality: 'high' }).then((s) => {
        stage = s
        Object.assign(window, { stage })
        scene.add(s.group)
        if (s.env) scene.environment = s.env
        let c: Crowd | undefined
        s.group.traverse((o) => {
          const candidate: unknown = o.userData.crowd
          if (!c && isCrowd(candidate)) c = candidate
        })
        if (!c) throw new Error('No crowd in this stage')
        return c
      })
    : createCrowd({ renderer: gl, quality: new URLSearchParams(location.search).get('q') || 'high' })
).then((c) => {
  crowd = c
  Object.assign(window, { crowd })
  if (!real) scene.add(c.group)
  size()
  addEventListener('resize', size)
  run(2)
  look('fight')
  if (!location.search.includes('still')) {
    let was = performance.now()
    const tick = (now: number) => {
      run(Math.min(0.1, (now - was) / 1000))
      was = now
      draw()
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  return { people: c.people.length, calls: gl.info.render.calls, triangles: gl.info.render.triangles }
})
Object.assign(window, { ready })
