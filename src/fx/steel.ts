import { chainAxis } from './chain.ts'
import type { FxUniforms, FadingMesh } from './uniforms.ts'
import type { BufferGeometry, ShaderMaterial, TubeGeometry } from 'three'
import * as THREE from 'three'
import { HEAD, SHARED, HEAT, NOISE, LIT } from './glsl.ts'

const LINKS = 46,
  GHOSTS = 14,
  PLACES = 180,
  SPENT = 9,
  FLAT = Math.PI / 2
const VERT =
  HEAD +
  SHARED +
  `
in vec4 iFade; out vec3 vN, vPos, vAt, vFade;
void main() {
#ifdef FAR
  if (iFade.x < .5 || iFade.z > .5) { gl_Position = GONE; return; }
#endif
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); vN = mat3(modelMatrix * instanceMatrix) * normal; vPos = p.xyz; vAt = position; vFade = iFade.xyz; gl_Position = projectionMatrix * viewMatrix * p;
}`
const FRAG =
  HEAD +
  SHARED.split('\n')[1] +
  HEAT +
  NOISE +
  LIT +
  `
uniform float uRust; in vec3 vN, vPos, vAt, vFade; out vec4 o;
void main() {
#ifdef FAR
  o = vec4(1.); return;
#endif
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vPos); if (dot(n, eye) < 0.) n = -n;
  float worn = fbm(vAt.xy * 60. + vAt.z * 31.), dirt = smoothstep(.35, .75, worn) * uRust; vec3 r = reflect(-eye, n), base = mix(vec3(.50, .52, .55), vec3(.14, .075, .045), dirt), room = mix(uGround, uSky, r.y * .5 + .5) * .5 + uLampCol[1] * .30 * pow(max(dot(r, uLampDir[1]), 0.), 3.) + uLampCol[2] * .4 * pow(max(dot(r, uLampDir[2]), 0.), 4.) + uLampCol[0] * .10 * pow(max(dot(r, uLampDir[0]), 0.), 3.);
  vec3 near = lit(vPos, n, 0.) * .06, c = base * (room + near / (1. + 2.5 * max(near.x, max(near.y, near.z)))), gleam = shine(vPos, n, eye, mix(130., 26., dirt)) * base * mix(.60, .22, dirt); gleam /= 1. + .7 * max(gleam.x, max(gleam.y, gleam.z)); float heat = vFade.y, a = vFade.x;
#ifdef BLADE
  float thick = min(abs(vAt.z) / .0032, 1.), smear = vFade.z; gleam *= 1. - .85 * smear; a *= 1. - .5 * smear * step(vAt.x, -.050); heat *= smoothstep(-.035, .045, vAt.x) * mix(mix(1.5, .30, thick * (2. - thick)), .95, smear); a *= mix(1., smoothstep(0., .8, thick), smear);
#endif
  float h = heat * (.72 + .5 * worn); c = (c + gleam) * (1. - .6 * min(heat, 1.)) + glow(h) * h * (1.2 + 7. * h * h * h); o = vec4(c * a, a);
}`
interface Blade {
  transparent: boolean
  premultipliedAlpha: boolean
  depthWrite: boolean
  defines: { BLADE: number }
}
const mat = (shared: FxUniforms, rust: number, more?: Blade) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { ...shared, uRust: { value: rust } },
    side: THREE.DoubleSide,
    ...more,
  })

function blade() {
  const out = [
      [0.1, 0],
      [0.062, 0.0135],
      [0.016, 0.0165],
      [-0.02, 0.006],
      [-0.052, 0.0055],
    ],
    v: number[] = [],
    n = out.length - 1,
    h = 0.0032,
    tri = (a: number[], b: number[], c: number[]) => v.push(...a, ...b, ...c)
  for (const s of [1, -1])
    for (const z of [1, -1])
      for (let i = 0; i < n; i++) {
        const a = out[i],
          b = out[i + 1],
          A = [a[0], a[1] * s, 0],
          B = [b[0], b[1] * s, 0],
          C = [a[0], 0, h * z * (i ? 1 : 0)],
          D = [b[0], 0, h * z]
        tri(A, B, D)
        tri(A, D, C)
      }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.computeVertexNormals()
  const ring = new THREE.TorusGeometry(0.0125, 0.0032, 6, 16).translate(-0.0645, 0, 0).toNonIndexed(),
    join = (k: string) => new THREE.Float32BufferAttribute([...g.attributes[k].array, ...ring.attributes[k].array], 3),
    out2 = new THREE.BufferGeometry()
  out2.setAttribute('position', join('position'))
  out2.setAttribute('normal', join('normal'))
  g.dispose()
  ring.dispose()
  return out2
}
export class Oval extends THREE.Curve<THREE.Vector3> {
  constructor() {
    super()
  }

  override getPoint(t: number, p = new THREE.Vector3()): THREE.Vector3 {
    const a = t * Math.PI * 2,
      s = 0.017
    return p.set(
      Math.cos(a) * 0.0155 + Math.sign(Math.cos(a)) * Math.min(1, Math.abs(Math.cos(a)) * 4) * s * 0.6,
      Math.sin(a) * 0.0165,
      0,
    )
  }
}

const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(1, 1, 1),
  X = new THREE.Vector3(),
  Z = new THREE.Vector3(),
  orient = chainAxis(0, 0.3)

const spentBlade = () => ({
  left: 0,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  angle: 0,
  turn: 0,
  tilt: 0,
  roll: 0,
  size: 1,
  heat: 0,
})
export class Steel {
  declare spent: ReturnType<typeof spentBlade>[]
  declare n: number
  declare thrown: number
  declare meshes: FadingMesh[]
  declare blades: FadingMesh
  declare chain: FadingMesh
  declare next: number
  declare line: Float32Array
  declare old: Float32Array
  declare out: number
  declare time: number
  declare fresh: boolean
  constructor(shared: FxUniforms) {
    const make = (g: BufferGeometry | TubeGeometry, n: number, m: ShaderMaterial, name: string) => {
      const i = new THREE.InstancedMesh(g, m, n)
      i.frustumCulled = false
      i.name = name
      i.visible = false
      i.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      const f = new THREE.InstancedBufferAttribute(
        new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)),
        4,
      ).setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('iFade', f)
      return Object.assign(i, { fade: f })
    }
    this.blades = make(
      blade(),
      PLACES,
      mat(shared, 0.15, { transparent: true, premultipliedAlpha: true, depthWrite: false, defines: { BLADE: 1 } }),
      'fx blades',
    )
    this.blades.renderOrder = 8
    this.chain = make(new THREE.TubeGeometry(new Oval(), 18, 0.0052, 6, true), LINKS, mat(shared, 1.1), 'fx chain')
    this.chain.castShadow = true
    this.meshes = [this.blades, this.chain]
    this.n = this.thrown = this.next = 0
    this.spent = Array.from({ length: SPENT }, () => spentBlade())
    this.line = new Float32Array(LINKS * 3 + 3)
    this.old = new Float32Array(LINKS * 3 + 3)
    this.out = 0
    this.time = 0
    this.fresh = true
  }
  begin(): void {
    this.n = this.thrown = 0
  }
  fly(
    x: number,
    y: number,
    z: number,
    wx: number,
    wy: number,
    wz: number,
    angle: number,
    turn: number,
    tilt: number,
    size = 1.5,
    heat = 0,
    whole = 1,
  ): void {
    const n = Math.min(GHOSTS, 1 + Math.ceil((Math.abs(turn) * 0.11 + Math.hypot(wx, wy, wz) / size) * 140)),
      soft = 1 - Math.pow(0.02, 1 / n)
    if (this.n + n > PLACES) return
    for (let g = n - 1; g >= 0; g--) {
      const f = g / n
      Q.setFromAxisAngle(Z.set(0, 0, 1), angle - turn * f)
      Q.premultiply(q1.setFromAxisAngle(X.set(1, 0, 0), tilt))
      M.compose(P.set(x - wx * f, y - wy * f, z - wz * f), Q, S.setScalar(size))
      this.blades.setMatrixAt(this.n, M)
      this.blades.fade.setXYZ(this.n, (g ? soft * (1 - f * f) : 0.92) * whole, heat, g ? 1 : 0)
      this.n++
    }
  }
  drop(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    angle: number,
    turn: number,
    tilt: number,
    size: number,
    heat: number,
  ): void {
    const q = this.spent[this.next]
    this.next = (this.next + 1) % SPENT
    q.left = 3.2
    q.x = x
    q.y = y
    q.z = z
    q.vx = vx
    q.vy = vy
    q.vz = vz
    q.angle = angle
    q.turn = turn
    q.tilt = tilt
    q.roll = turn * 0.22
    q.size = size
    q.heat = heat
  }
  loose(dt: number, shut: number, ring: (x: number, y: number, z: number, hard: number) => void): void {
    this.n = this.thrown
    for (const q of this.spent) {
      if (q.left <= 0) continue
      const slow = Math.exp(-dt * 1.7)
      q.left -= dt
      q.vx *= slow
      q.vz *= slow
      q.vy -= 13 * dt
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.z += q.vz * dt
      q.angle += q.turn * dt
      q.tilt += q.roll * dt
      q.heat *= Math.exp(-dt * 0.8)
      q.size += (1.6 - q.size) * (1 - Math.exp(-dt * 5))
      const low = 0.008 * q.size,
        flat = FLAT + Math.PI * Math.round((q.tilt - FLAT) / Math.PI)
      if (q.y < low) {
        q.y = low
        if (q.vy < -1.1) {
          ring(q.x, low, q.z, -q.vy)
          q.vy *= -0.34
          q.vx *= 0.55
          q.vz *= 0.55
          q.turn *= -0.7
          q.roll = ((flat - q.tilt) * 13) / (2 * q.vy)
        } else {
          const k = Math.exp(-dt * 8)
          q.vy = q.roll = 0
          q.vx *= k
          q.vz *= k
          q.turn *= k
          q.tilt = flat + (q.tilt - flat) * k * k
        }
      }
      this.fly(
        q.x,
        q.y,
        q.z,
        q.vx * shut,
        q.vy * shut,
        q.vz * shut,
        q.angle,
        q.turn * shut,
        q.tilt,
        q.size,
        q.heat,
        Math.max(0, Math.min(1, q.left / 0.4)),
      )
    }
  }
  lash(on: boolean, a: number[], b: number[], dt: number): void {
    if (on && this.fresh) this.out = Math.max(this.out, 0.45)
    this.out = on ? Math.min(1, this.out + dt * 24) : Math.max(0, this.out - dt * 7)
    this.time += dt
    this.chain.visible = this.out > 0.02 && !!a && !!b
    if (!this.chain.visible) {
      this.fresh = true
      return
    }
    const L = this.line,
      n = LINKS,
      first = this.fresh
    this.fresh = false
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      t = this.time,
      o = this.out
    this.old.set(L)
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        w = Math.sin(u * 7.5 - t * 34) * 0.13 * u * (1.15 - u * 0.75) * o,
        s = Math.sin(u * 5.1 - t * 27 + 1.3) * 0.11 * u,
        sag = -0.16 * Math.sin(Math.PI * u) * (1.2 - o)
      L[i * 3] = a[0] + dx * u * o
      L[i * 3 + 1] = Math.max(0.03, a[1] + dy * u * o + w + sag)
      L[i * 3 + 2] = a[2] + dz * u * o + s
    }
    if (first) this.old.set(L)
    for (let i = 0; i < n; i++) {
      const l = orient(M, i, L[i * 3 + 3] - L[i * 3], L[i * 3 + 4] - L[i * 3 + 1], L[i * 3 + 5] - L[i * 3 + 2])
      M.scale(S.set(Math.max(0.75, l / 0.04), 1.75, 1.75))
      M.setPosition((L[i * 3] + L[i * 3 + 3]) / 2, (L[i * 3 + 1] + L[i * 3 + 4]) / 2, (L[i * 3 + 2] + L[i * 3 + 5]) / 2)
      this.chain.setMatrixAt(i, M)
      this.chain.fade.setY(i, (Math.max(0, i / n - 0.42) / 0.58) * (0.62 + 0.36 * o))
    }
    this.chain.instanceMatrix.needsUpdate = true
    this.chain.fade.needsUpdate = true
  }
  strike(): void {
    if (!this.fresh || this.out > 0) this.out = 1
    else this.out = 0.97
  }
  flush(): void {
    this.blades.visible = this.n > 0
    if (this.n) {
      this.blades.count = this.n
      this.blades.instanceMatrix.needsUpdate = true
      this.blades.fade.needsUpdate = true
    }
  }
  clear(): void {
    this.n = this.thrown = 0
    for (const q of this.spent) q.left = 0
    this.out = 0
    this.fresh = true
    this.blades.visible = this.chain.visible = false
  }
  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose()
      m.material.dispose()
      m.dispose()
      m.removeFromParent()
    }
  }
}
const q1 = new THREE.Quaternion()
