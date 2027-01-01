import type { Vec3 } from '../math.ts'
import type { Mesh, Scene, Object3D, TubeGeometry, MeshStandardMaterial } from 'three'
import type { Touch } from './touch.ts'
import type { ColorRepresentation, InstancedMesh, Matrix4, ShaderMaterial, Vector3 } from 'three'
import * as THREE from 'three'
import { add, sub, rot, len, qmul, qz, mix3, clamp, lerp } from '../math.ts'

export { blade } from './blade.ts'

export function inHand(
  body: Touch,
  side: string,
  thing: Object3D,
  { along = 0.045, turn = 0, back = false }: { along?: number; turn?: number; back?: boolean } = {},
): void {
  const h = body.h,
    room = ('hands' in h.body && h.body.hands) || h.body.group
  if (thing.parent !== room) room.add(thing)
  const i = body.index('hand' + side),
    size = len(body.rig.bones[body.index('middle1' + side)].at),
    q = qmul(body.rig.q[i], qz((back ? Math.PI : 0) + turn))
  thing.position.set(...add(body.rig.p[i], rot(body.rig.q[i], [0, -size * 0.92, (side === 'R' ? -1 : 1) * 0.018])))
  const a = rot(q, [along, 0, 0])
  thing.position.x += a[0]
  thing.position.y += a[1]
  thing.position.z += a[2]
  thing.quaternion.set(...q)
  thing.visible = true
}

type ChainPath = (distance: number) => number[]
export function swingChain(hand: Vec3, angle: number, curve: number, out: number): ChainPath {
  return (x) => {
    const b = angle + x * curve * out
    return [hand[0] + Math.cos(b) * x, Math.max(0.03, hand[1] + Math.sin(b) * x), hand[2] + 0.1 * Math.sin(x * 2)]
  }
}
export function wrappedChain(
  hand: Vec3,
  first: Vec3,
  reach: number,
  round: number,
  wrap: ChainPath,
  bend: (p: Vec3, u: number, e: number) => number[],
): ChainPath {
  return (x) => {
    if (x > reach) return wrap((x - reach) / round)
    const u = x / reach
    return bend(mix3(hand, first, u), u, Math.sin(Math.PI * u))
  }
}
interface Drape {
  long?: number
  floor?: number
  damp?: number
  stiff?: number
}
type Pin = [position: number, point: number[]]
export class Chain {
  declare o: number[][]
  declare n: number
  declare size: number
  declare mesh: InstancedMesh<TubeGeometry, MeshStandardMaterial>
  declare p: number[][]
  declare long: number
  declare M: Matrix4
  declare on: boolean
  constructor(
    scene: Scene,
    { links = 64, size = 0.046, wire = 0.0072 }: { links?: number; size?: number; wire?: number } = {},
  ) {
    this.n = links
    this.size = size
    const a = size * 0.3,
      b = size * 0.52,
      pts: Vector3[] = []
    for (let i = 0; i < 24; i++) {
      const u = (i / 24) * Math.PI * 2
      pts.push(
        new THREE.Vector3(
          Math.sign(Math.cos(u)) * Math.abs(Math.cos(u)) ** 0.7 * a,
          Math.sin(u) * b + Math.sign(Math.sin(u)) * size * 0.16,
          0,
        ),
      )
    }
    this.mesh = new THREE.InstancedMesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 28, wire, 7, true),
      new THREE.MeshStandardMaterial({ color: 0x8b8984, metalness: 1, roughness: 0.38 }),
      links,
    )
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    scene.add(this.mesh)
    this.p = Array.from({ length: links + 1 }, () => [0, 0, 0])
    this.o = this.p.map((x) => x.slice())
    this.long = size * 0.92
    this.M = new THREE.Matrix4()
    this.on = false
  }
  lay(a: number[], b: number[]): void {
    for (let i = 0; i <= this.n; i++) {
      this.p[i] = mix3(a, b, i / this.n)
      this.o[i] = this.p[i].slice()
    }
    this.on = true
    this.mesh.visible = true
  }
  hide(): void {
    this.on = false
    this.mesh.visible = false
  }
  along(fn: ChainPath, long: number): void {
    const seg = this.long,
      k = Math.max(1, Math.min(this.n, Math.floor(long / seg)))
    this.on = true
    this.mesh.visible = true
    for (let i = 0; i <= this.n; i++) {
      this.o[i] = this.p[i]
      this.p[i] = fn(Math.min(i, k) * seg)
    }
    this.draw(k)
  }
  update(dt: number, pins: Pin[], { long, floor = 0.02, damp = 0.985, stiff = 14 }: Drape = {}): void {
    if (!this.on) return
    const n = this.n,
      seg = (long ?? this.long * n) / n,
      fix = new Map(pins.map(([k, p]) => [Math.round(k * n), p])),
      steps = Math.max(1, Math.ceil(dt / 0.009)),
      h = dt / steps
    for (let s = 0; s < steps && dt > 0; s++) {
      const last = [...fix].map(([i, to]) => ({ i, from: this.p[i].slice(), to }))
      for (let i = 0; i <= n; i++) {
        const p = this.p[i],
          o = this.o[i]
        if (fix.has(i)) continue
        const v = [(p[0] - o[0]) * damp, (p[1] - o[1]) * damp - 9.8 * h * h, (p[2] - o[2]) * damp]
        this.o[i] = p.slice()
        for (let c = 0; c < 3; c++) p[c] += clamp(v[c], -0.35, 0.35)
      }
      for (const { i, from, to } of last) this.p[i] = mix3(from, to, (s + 1) / steps)
      for (let k = 0; k < stiff; k++)
        for (let i = 0; i < n; i++) {
          const a = this.p[i],
            b = this.p[i + 1],
            d = sub(b, a),
            l = len(d) || 1e-6,
            e = (l - seg) / l,
            wa = fix.has(i) ? 0 : 1,
            wb = fix.has(i + 1) ? 0 : 1,
            w = wa + wb
          if (!w || (e < 0 && l > seg * 0.55)) continue
          for (let c = 0; c < 3; c++) {
            a[c] += (d[c] * e * wa) / w
            b[c] -= (d[c] * e * wb) / w
          }
        }
      for (const p of this.p)
        if (p[1] < floor) {
          p[1] = floor
        }
    }
    if (!(dt > 0)) for (const [i, p] of fix) this.p[i] = p.slice()
    this.draw()
  }
  draw(count = this.n): void {
    this.mesh.count = count
    const M = this.M,
      X = new THREE.Vector3(),
      Y = new THREE.Vector3(),
      Z = new THREE.Vector3(),
      ref = new THREE.Vector3(0.2, 0.3, 1).normalize()
    for (let i = 0; i < count; i++) {
      const a = this.p[i],
        b = this.p[i + 1]
      Y.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      const l = Y.length() || 1
      Y.divideScalar(l)
      Z.copy(ref).addScaledVector(Y, -ref.dot(Y))
      if (Z.lengthSq() < 1e-4) Z.set(1, 0, 0).addScaledVector(Y, -Y.x)
      Z.normalize()
      ref.copy(Z)
      X.crossVectors(Y, Z)
      if (i % 2) {
        const t = X.clone()
        X.copy(Z)
        Z.copy(t).negate()
      }
      M.makeBasis(X, Y, Z)
      M.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
      this.mesh.setMatrixAt(i, M)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

interface Shape {
  rx: number
  rz: number
  y: number
  slope: number
  from: number
  to: number
  wide: number
  seg: number
}
interface SeamOptions extends Partial<Shape> {
  colour?: ColorRepresentation
}
export class Seam {
  declare mesh: Mesh
  declare def: Shape
  declare mat: ShaderMaterial
  constructor({
    rx = 0.19,
    rz = 0.25,
    y = 0.12,
    slope = 0.1,
    from = -80,
    to = 80,
    wide = 0.0055,
    seg = 40,
    colour = 0x3a0604,
  }: SeamOptions = {}) {
    this.def = { rx, rz, y, slope, from, to, wide, seg }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((seg + 1) * 2 * 3), 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((seg + 1) * 2 * 2), 2))
    const ix: number[] = []
    for (let i = 0; i < seg; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setIndex(ix)
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uC: { value: new THREE.Color(colour) }, uK: { value: 0 }, uGo: { value: 0 }, uOpen: { value: 0 } },
      vertexShader:
        'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform vec3 uC; uniform float uK, uGo, uOpen;
      void main() { float w = mix(.16, .62, uOpen) * (.8 + .2 * sin(v.x * 61.) * sin(v.x * 23.)), d = abs(v.y - .5) * 2., tip = smoothstep(0., .1, v.x) * smoothstep(0., .1, uGo - v.x) * smoothstep(0., .1, 1. - v.x);
        float cut = 1. - smoothstep(w * tip * .7, w * tip + .06, d), wet = smoothstep(w * tip * .5, w * tip, d) * cut; gl_FragColor = vec4(uC + vec3(.55, .30, .26) * wet, cut * min(1., uK) * step(.01, tip)); }`,
    })
    this.mesh = new THREE.Mesh(g, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.shape()
  }
  shape(o: Partial<Shape> = {}): void {
    const d = Object.assign(this.def, o),
      P = this.mesh.geometry.attributes.position,
      U = this.mesh.geometry.attributes.uv
    for (let i = 0; i <= d.seg; i++) {
      const u = i / d.seg,
        a = (lerp(d.from, d.to, u) * Math.PI) / 180,
        x = Math.cos(a) * d.rx,
        z = Math.sin(a) * d.rz,
        y = d.y + d.slope * Math.sin(a),
        w = d.wide * 5
      P.setXYZ(i * 2, x, y + w, z)
      P.setXYZ(i * 2 + 1, x, y - w, z)
      U.setXY(i * 2, u, 1)
      U.setXY(i * 2 + 1, u, 0)
    }
    P.needsUpdate = U.needsUpdate = true
  }
  on(body: Touch, bone: string, k: number, go = 1.1, open = 0): void {
    const actor = body.h.body,
      g = ('hands' in actor && actor.hands) || actor.group
    if (this.mesh.parent !== g) g.add(this.mesh)
    const i = body.index(bone)
    this.mesh.position.set(...body.rig.p[i])
    this.mesh.quaternion.set(...body.rig.q[i])
    this.mat.uniforms.uK.value = k
    this.mat.uniforms.uGo.value = go
    this.mat.uniforms.uOpen.value = open
    this.mesh.visible = k > 0.002
  }
  off(): void {
    this.mesh.visible = false
    this.mesh.removeFromParent()
  }
}
