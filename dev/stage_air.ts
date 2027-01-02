import { canvasOf, immediate } from './page.ts'
import type { Vec3 } from '../src/math.ts'
import * as THREE from 'three'
import { Post } from '../src/view/post.ts'
import { U, AIR, LIT } from '../src/stage/shade.ts'
import L from '../src/stage/layout.json' with { type: 'json' }
import { createPour, moltenMaterial, hotColour } from '../src/stage/molten.ts'
import * as Air from '../src/stage/air.ts'

const ask = new URLSearchParams(location.search),
  only = ask.get('only'),
  quality = ask.get('q') || 'high',
  canvas = canvasOf()
const gl = new THREE.WebGLRenderer({ canvas, antialias: false })
gl.toneMapping = THREE.NoToneMapping
gl.outputColorSpace = THREE.LinearSRGBColorSpace
gl.setPixelRatio(1)
gl.info.autoReset = false
const post = new Post(gl),
  scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 400)
scene.background = new THREE.Color(0, 0, 0)

const plain = (colour: Vec3, rough = 0.6, metal = 0) =>
  new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uC: { value: new THREE.Color().setRGB(...colour) },
      uR: { value: new THREE.Vector2(rough, metal) },
    },
    side: THREE.DoubleSide,
    vertexShader:
      'varying vec3 vP, vN; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `${AIR} ${LIT} uniform vec3 uC; uniform vec2 uR; varying vec3 vP, vN; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.) n = -n; gl_FragColor = vec4(air(lit(vP, n, v, uC, uR.x, uR.y, 1.), vP), 1.); }`,
  })
const put = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m)
    o.position.set(x, y, z)
    scene.add(o)
    return o
  },
  steel = plain([0.09, 0.085, 0.08], 0.5, 0.7),
  dark = plain([0.05, 0.045, 0.04], 0.8),
  wall = plain([0.1, 0.085, 0.07], 0.9)
const ground = [
  put(new THREE.BoxGeometry(24, 0.45, 8), plain([0.07, 0.066, 0.062], 0.35, 0.6), 0, -0.225, -0.6),
  put(new THREE.PlaneGeometry(40, 20).rotateX(-Math.PI / 2), dark, 0, L.low, -10),
]
put(new THREE.PlaneGeometry(40, 16), wall, 0, 6, L.hall.back)
for (let i = -3; i < 4; i++) {
  put(new THREE.BoxGeometry(0.5, 11, 0.5), steel, i * 4.6, 5, -14.2)
  put(new THREE.BoxGeometry(0.25, 11, 0.25), dark, i * 3.1 + 1, 5, -17.6)
}
put(new THREE.BoxGeometry(28, 0.18, L.walk.deep), steel, 0, L.walk.y, L.walk.z)
put(new THREE.BoxGeometry(28, 0.5, 0.3), steel, 0, 5.6, -4.8)
put(new THREE.BoxGeometry(28, 0.5, 0.3), steel, 0, 6, -8.8)
const wet = L.moulds.x.map((x, i) => {
  put(new THREE.BoxGeometry(1.4, L.moulds.y - L.low + 0.04, 1.4), steel, x, (L.moulds.y + L.low) / 2 - 0.02, L.moulds.z)
  return put(
    new THREE.PlaneGeometry(...L.moulds.size).rotateX(-Math.PI / 2),
    moltenMaterial({ heat: L.moulds.heat[i] }),
    x,
    L.moulds.y + 0.005,
    L.moulds.z,
  )
})
put(
  new THREE.BoxGeometry(6, 0.02, 0.34),
  moltenMaterial({ heat: 0.82, flow: [0.35, 0, 0], crust: 0.4 }),
  4.9,
  L.moulds.y - 0.3,
  -9.3,
)
{
  const g = new THREE.CylinderGeometry(L.ladle.radius, L.ladle.radius * 0.86, L.ladle.height, 40, 1, true),
    o = put(g, steel, ...L.ladle.at)
  o.rotation.z = (-L.ladle.tilt * Math.PI) / 180
  const face = (27 * Math.PI) / 180,
    dip = ((L.ladle.tilt + 6) * Math.PI) / 180 - Math.atan2(0.33, 0.63),
    spout = new THREE.Group()
  spout.position.fromArray(L.pour.lip)
  spout.rotation.y = -face
  const floor_ = new THREE.Group()
  floor_.rotation.z = -dip
  spout.add(floor_)
  scene.add(spout)
  for (const [w, h, x, y, z] of [
    [0.8, 0.1, -0.5, -0.1, 0],
    [0.8, 0.24, -0.5, 0.02, 0.24],
    [0.8, 0.24, -0.5, 0.02, -0.24],
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, z ? 0.09 : 0.56), steel)
    m.position.set(x, y, z)
    floor_.add(m)
  }
}
{
  const d = L.furnace,
    o = put(new THREE.PlaneGeometry(...d.door), moltenMaterial({ heat: 0.72, crust: 0.3, scale: 0.7 }), ...d.at)
  o.rotation.y = (d.yaw * Math.PI) / 180
  const f = put(new THREE.BoxGeometry(4.4, 4.4, 1.6), dark, d.at[0], d.at[1], d.at[2] - 1)
  f.rotation.y = o.rotation.y
}
for (const g of L.gears.list) {
  const r = (g.teeth * g.module) / 2,
    o = put(new THREE.CylinderGeometry(r, r, g.depth, g.teeth), steel, ...g.at)
  o.rotation.x = Math.PI / 2
}
L.lamps.forEach((l) => {
  const o = put(new THREE.ConeGeometry(0.28, 0.26, 24, 1, true), steel, l.at[0], l.at[1] + 0.1, l.at[2]),
    b = put(
      new THREE.SphereGeometry(0.07, 12, 8),
      new THREE.ShaderMaterial({
        uniforms: U,
        vertexShader:
          'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
        fragmentShader: `${AIR} uniform vec3 uLampCol; varying vec3 vP; void main() { gl_FragColor = vec4(air(uLampCol * .8 * uCool, vP), 1.); }`,
      }),
      ...l.at,
    )
  o.renderOrder = b.renderOrder = 0
})
for (const c of L.crowd.slice(0, 4))
  for (let i = 0; i < c.n; i++) {
    const k = i / (c.n - 1)
    put(
      new THREE.CapsuleGeometry(0.22, 1.3, 4, 10),
      dark,
      c.from[0] + (c.to[0] - c.from[0]) * k,
      c.from[1] + 0.87,
      c.from[2],
    )
  }
const men = new THREE.Group(),
  skin = plain([0.3, 0.2, 0.14], 0.45)
scene.add(men)
for (const x of [-1.05, 1.05]) {
  const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.75, 6, 20), skin),
    b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), skin),
    c = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.85, 4, 12), dark),
    d = c.clone()
  a.position.set(x, 1.2, 0)
  b.position.set(x, 1.85, 0)
  c.position.set(x - 0.16, 0.5, 0)
  d.position.set(x + 0.18, 0.5, 0.1)
  men.add(a, b, c, d)
}

{
  const g = new THREE.PlaneGeometry(6, 0.8, 48, 1),
    c = new Uint8Array(g.attributes.position.count * 4)
  for (let i = 0; i < c.length / 4; i++) c[i * 4 + 2] = Math.round((g.attributes.position.getX(i) / 6 + 0.5) * 255)
  g.setAttribute('color', new THREE.BufferAttribute(c, 4, true))
  put(g, moltenMaterial({ vertexHeat: true }), 0, 9.2, -3)
}
const pour = only === 'air' ? null : createPour({ quality }),
  air = only === 'pour' ? null : await Air.createAir({ quality })
if (pour) scene.add(pour.group)
if (air) scene.add(air.group)
let speed = 1
function size() {
  const w = innerWidth,
    h = innerHeight
  gl.setSize(w, h, false)
  post.size(w, h)
  cam.aspect = w / h
  cam.updateProjectionMatrix()
}
function step(real: number) {
  const dt = real * speed
  U.uTime.value += dt
  pour?.update(dt, real)
  if (pour) U.uHot.value = pour.flicker
  air?.update(dt, real, { camera: cam })
  post.u.uTime.value += real
}
function draw() {
  gl.info.reset()
  post.render(scene, cam)
  Object.assign(window, { calls: gl.info.render.calls, triangles: gl.info.render.triangles })
}
const from = (p: Vec3, at: Vec3, fov: number) => {
    cam.fov = fov
    cam.position.set(...p)
    cam.up.set(0, 1, 0)
    cam.lookAt(...at)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  },
  [hx, , hz] = L.pour.hit
if (ask.has('warm')) {
  U.uPourCol.value.set(30, 12, 3.4)
  U.uFogHot.value.set(0.3, 0.095, 0.022)
}
const VIEW = {
  fight: () => from([0, 1.4, 4.95], [0, 1.09, 0], 32),
  pour: () => from([1.0, 2.0, hz + 3.6], [hx, 2.0, hz], 46),
  stream: () => from([0.7, 1.9, hz + 1.9], [hx, 1.95, hz], 24),
  lip: () => from([0.9, 3.1, hz + 2.4], [hx - 0.1, 3.1, hz], 24),
  splash: () => from([0.75, 1.25, hz + 1.75], [hx, 0.78, hz], 40),
  wide: () => from([0, 2.2, -2.2], [0, 1.6, hz], 40),
  shafts: () => from([-1, 1.7, 6], [-0.6, 3.3, -6], 42),
  steam: () => from([-1.6, 1.0, -3.6], [-2.2, 0.7, -8.4], 44),
  furnace: () => from([2.6, 1.7, -4.2], [5.2, 1.4, -9.6], 40),
  low: () => from([0.4, 0.35, 5.5], [0, 0.75, -4], 34),
  top: () => from([1.5, 7, 3], [0, 0.5, -7], 40),
  pools: () => from([1.7, 1.9, hz + 1.7], [2.3, 0.62, hz], 40),
  slag: () => from([-1.1, 1.75, hz + 1.25], [-1.44, 0.62, hz], 40),
  cold: () => from([3.0, 1.75, hz + 1.25], [3.24, 0.62, hz], 40),
  white: () => from([0.75, 1.9, hz + 1.15], [0.35, 0.62, hz + 0.2], 40),
  scale: () => from([0, 9.2, 1.5], [0, 9.2, -3], 38),
  close: () => from([0.35, 1.0, hz + 1.15], [hx, 0.8, hz], 34),
}
const film = (n = 1) =>
  immediate(() => {
    for (let i = 0; i < n; i++) step(1 / 60)
    draw()
  })
const look = async (name: keyof typeof VIEW, n = 1) => {
  if (VIEW[name]) VIEW[name]()
  await film(n)
}
const slow = (k: number) => {
  speed = k
}
const showMen = (on: boolean) => {
  men.visible = on
}
const stage = { gl, scene, cam, post, pour, air, U, wet, hotColour, THREE, from, draw }
const fill = (name: keyof typeof VIEW) =>
  immediate(() => {
    VIEW[name]?.()
    step(1 / 60)
    const w = 480,
      h = 270,
      rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }),
      px = new Float32Array(w * h * 4),
      all = [...(pour?.group.children || []), ...(air?.group.children || [])],
      out: Record<string, number> = {},
      target = gl.getRenderTarget(),
      visible = all.map((o) => o.visible)
    let sum = 0
    try {
      for (const m of all) m.visible = false
      for (const m of all) {
        if (!(m instanceof THREE.Mesh) || !(m.material instanceof THREE.ShaderMaterial))
          throw new Error('Expected a shader mesh: ' + m.name)
        const real: THREE.ShaderMaterial = m.material,
          flat = new THREE.ShaderMaterial({
            uniforms: real.uniforms,
            vertexShader: real.vertexShader,
            fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
            side: real.side,
            transparent: true,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
          })
        let a = 0,
          b = 0
        try {
          gl.setRenderTarget(rt)
          gl.clear()
          gl.render(scene, cam)
          gl.readRenderTargetPixels(rt, 0, 0, w, h, px)
          for (let i = 3; i < px.length; i += 4) a += px[i]
          m.visible = true
          m.material = flat
          gl.clear()
          gl.render(scene, cam)
          gl.readRenderTargetPixels(rt, 0, 0, w, h, px)
          for (let i = 3; i < px.length; i += 4) b += px[i]
        } finally {
          m.visible = false
          m.material = real
          flat.dispose()
        }
        out[m.name] = +((b - a) / (w * h)).toFixed(3)
        sum += (b - a) / (w * h)
      }
    } finally {
      all.forEach((m, i) => {
        m.visible = visible[i]
      })
      gl.setRenderTarget(target)
      rt.dispose()
    }
    draw()
    return { ...out, sum: +sum.toFixed(2), calls: gl.info.render.calls }
  })
const mirror = (name: keyof typeof VIEW) =>
  immediate(() => {
    VIEW[name]()
    step(1 / 60)
    const visible = ground.map((g) => g.visible),
      target = gl.getRenderTarget()
    try {
      for (const g of ground) g.visible = false
      const v = cam.clone()
      v.layers.set(0)
      v.position.y *= -1
      const at = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position)
      at.y *= -1
      v.up.set(0, -1, 0)
      v.lookAt(at)
      v.updateMatrixWorld()
      gl.setRenderTarget(post.main)
      gl.clear()
      gl.render(scene, v)
      post.finish(v, null, 1 / 60, null)
    } finally {
      ground.forEach((g, i) => {
        g.visible = visible[i]
      })
      gl.setRenderTarget(target)
    }
  })
addEventListener('resize', size)
size()
VIEW.fight()
Object.assign(window, { film, look, slow, men: showMen, stage, fill, mirror })
window.ready = immediate(() => {
  for (let i = 0; i < 90; i++) step(1 / 60)
  draw()
  return true
})
if (ask.has('live')) {
  let t = performance.now()
  const go = (now: number) => {
    const real = Math.min((now - t) / 1000, 0.05)
    t = now
    step(real)
    draw()
    requestAnimationFrame(go)
  }
  requestAnimationFrame(go)
}
