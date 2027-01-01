import type { FxUniforms, LightOptions } from './uniforms.ts'
import type { Group, PointLight, Vector3 } from 'three'
import type { Vec3 } from '../math.ts'
import { isList, isRecord } from '../data.ts'
import * as THREE from 'three'

export interface FlashLight {
  at: Vec3
  colour: Vec3
  power: number
  radius: number
}
interface Source extends FlashLight, Required<LightOptions> {
  fade: number
  taken?: boolean
}
type StaticLight = THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight
interface Hall {
  uPourAt: THREE.IUniform<Vector3>
  uDoorAt: THREE.IUniform<Vector3>
  uHot: THREE.IUniform<number>
  uDoor: THREE.IUniform<number>
}
interface Room {
  a: THREE.Vector4[]
  c: Vector3[]
}
function hall(u: Record<string, THREE.IUniform<unknown>>): u is Hall & Record<string, THREE.IUniform<unknown>> {
  return (
    u.uPourAt?.value instanceof THREE.Vector3 &&
    u.uDoorAt?.value instanceof THREE.Vector3 &&
    typeof u.uHot?.value === 'number' &&
    typeof u.uDoor?.value === 'number'
  )
}
const value = (slot: unknown) => (isRecord(slot) ? slot.value : undefined)
function fieldVector(slot: unknown) {
  const v = value(slot)
  return isList(v) && v[0] instanceof THREE.Vector3 ? v[0] : undefined
}
function field(uniforms: unknown) {
  return isRecord(uniforms) && value(uniforms.tField) instanceof THREE.Data3DTexture ? uniforms : null
}
const v = new THREE.Vector3(),
  w = new THREE.Vector3(),
  c = new THREE.Color(),
  CHEST = new THREE.Vector3(0, 1.1, 0)
const SPARE = [
  [
    [-0.42, 0.72, 0.56],
    [3.0, 2.55, 2.1],
  ],
  [
    [0.45, 0.3, -0.84],
    [2.6, 1.25, 0.5],
  ],
  [
    [-0.5, 0.62, -0.6],
    [0.55, 0.85, 1.25],
  ],
]

export class Lamps {
  declare best: (StaticLight | null)[]
  declare u: FxUniforms
  declare found: StaticLight[]
  declare sky: (THREE.HemisphereLight | THREE.AmbientLight)[]
  declare rooms: Room[]
  declare hall: Hall | null
  declare field: ReturnType<typeof field>
  declare look: (o: THREE.Object3D) => void
  declare flashes: FlashLight[]
  declare time: number
  declare age: number
  declare up: Vector3
  declare down: Vector3
  declare open: number
  declare tries: number
  declare wet: boolean
  declare src: Source[]
  declare group: Group
  declare points: PointLight[]
  constructor(shared: FxUniforms) {
    this.u = shared
    this.time = 0
    this.found = []
    this.best = [null, null, null]
    this.sky = []
    this.age = 1e9
    this.rooms = []
    this.hall = this.field = null
    this.up = new THREE.Vector3()
    this.down = new THREE.Vector3()
    this.open = this.tries = 0
    this.wet = false
    this.look = (o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
        if (o.material instanceof THREE.ShaderMaterial) this.room(o.material.uniforms)
        if (!this.field) this.field = field(o.material.userData.u)
      }
      if (o.userData.fx) return
      if (o instanceof THREE.HemisphereLight || o instanceof THREE.AmbientLight) this.sky.push(o)
      else if (o instanceof THREE.DirectionalLight || o instanceof THREE.PointLight || o instanceof THREE.SpotLight)
        this.found.push(o)
    }
    this.src = Array.from({ length: 12 }, () => ({
      at: [0, 1, 0],
      colour: [1, 1, 1],
      power: 0,
      radius: 4,
      fade: 10,
      real: true,
      key: 0,
      flick: 0,
    }))
    this.flashes = []
    this.group = new THREE.Group()
    this.group.name = 'fx lamps'
    this.points = Array.from({ length: 4 }, () => {
      const p = new THREE.PointLight(0xffffff, 0, 5, 2)
      p.userData.fx = true
      p.castShadow = false
      this.group.add(p)
      return p
    })
  }
  measure(): void {
    this.up.set(0, 0, 0)
    this.down.set(0, 0, 0)
    this.open = 0
    if (!this.field) return
    const texture = value(this.field.tField),
      o = fieldVector(this.field.uFieldAt),
      s = fieldVector(this.field.uFieldStep),
      n = fieldVector(this.field.uFieldN),
      weights = value(this.field.uWarm)
    if (!(texture instanceof THREE.Data3DTexture) || !o || !s || !n) return
    const warm = weights instanceof THREE.Vector2 ? weights : null,
      d = texture.image.data
    if (!d) return
    const place = (p: number, a: number, b: number, m: number) => Math.max(0, Math.min(m - 1, Math.round((p - a) / b))),
      many = n.x * n.y * n.z,
      at = place(0, o.x, s.x, n.x) + place(0.4, o.y, s.y, n.y) * n.x + place(0, o.z, s.z, n.z) * n.x * n.y
    if (d.length < many * 48) return
    for (let k = 0; k < 6; k++)
      for (let j = 0; j < 3; j++) {
        const q =
          THREE.DataUtils.fromHalfFloat(d[(k * many + at) * 4 + j]) * (warm?.x ?? 1) +
          THREE.DataUtils.fromHalfFloat(d[((k + 6) * many + at) * 4 + j]) * (warm?.y ?? 1)
        if (!Number.isFinite(q)) continue
        if (k === 2) this.up.setComponent(j, this.up.getComponent(j) + q * 0.6)
        else if (k === 3) this.down.setComponent(j, this.down.getComponent(j) + q * 0.7)
        else {
          this.up.setComponent(j, this.up.getComponent(j) + q * 0.1)
          this.down.setComponent(j, this.down.getComponent(j) + q * 0.075)
        }
      }
    this.open =
      THREE.MathUtils.smoothstep(this.up.z, 0.3, 0.6) *
      THREE.MathUtils.smoothstep(this.up.z / Math.max(this.up.x, 1e-3), 1.4, 2.2)
  }
  room(u: Record<string, THREE.IUniform<unknown>>): void {
    if (hall(u)) this.hall = u
    if (typeof u.rain?.value === 'number') this.wet = true
    const a = u.uFlashAt?.value,
      c = u.uFlashCol?.value
    if (
      u.uFlashAt !== this.u.uFlashAt &&
      isList(a) &&
      a.length === 4 &&
      a.every((v) => v instanceof THREE.Vector4) &&
      isList(c) &&
      c.length === 4 &&
      c.every((v) => v instanceof THREE.Vector3) &&
      !this.rooms.some((q) => q.c === c)
    )
      this.rooms.push({ a, c })
  }
  read(scene: THREE.Object3D | null): void {
    this.found.length = 0
    this.sky.length = 0
    this.rooms.length = 0
    this.hall = this.field = null
    this.wet = false
    scene?.traverseVisible(this.look)
    this.age = 0
    for (let i = 0; i < 3; i++) {
      let k = -1,
        m = 0.05
      for (let j = 0; j < this.found.length; j++) {
        const p = this.power(this.found[j])
        if (p > m) {
          m = p
          k = j
        }
      }
      this.best[i] = k < 0 ? null : this.found.splice(k, 1)[0]
    }
  }
  power(l: StaticLight): number {
    l.getWorldPosition(v)
    if (l instanceof THREE.DirectionalLight) {
      l.target.getWorldPosition(w)
      v.sub(w).normalize()
      return l.visible ? l.intensity : 0
    }
    v.sub(CHEST)
    const d = v.length()
    v.divideScalar(d || 1)
    let p = l.visible ? l.intensity / Math.max(d ** (l.decay ?? 2), 0.01) : 0
    if (l.distance > 0) p *= Math.max(0, 1 - (d / l.distance) ** 4) ** 2
    if (l instanceof THREE.SpotLight) {
      l.target.getWorldPosition(w)
      l.getWorldPosition(c0)
      w.sub(c0).normalize()
      const a = -w.dot(v),
        out = Math.cos(l.angle),
        inn = Math.cos(l.angle * (1 - l.penumbra))
      p *= THREE.MathUtils.smoothstep(a, out, Math.max(inn, out + 1e-3))
    }
    return p
  }
  cast(
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    power: number,
    radius: number,
    fade: number,
    { real = true, key = 0, flick = 0 }: LightOptions = {},
  ): void {
    if (!Number.isFinite(x + y + z + power)) return
    let s: Source | null = null
    if (key) for (const q of this.src) if (q.key === key) s = q
    if (!s) {
      s = this.src[0]
      for (const q of this.src) if (q.power < s.power) s = q
    }
    s.at[0] = x
    s.at[1] = y
    s.at[2] = z
    s.colour[0] = r
    s.colour[1] = g
    s.colour[2] = b
    s.power = power
    s.radius = radius
    s.fade = fade
    s.real = real
    s.key = key
    s.flick = flick
  }
  update(scene: THREE.Object3D | null, dt: number, real: number): void {
    this.age += real
    if (this.age > 2 || (!this.field && this.tries++ < 40)) this.read(scene)
    this.measure()
    const u = this.u
    for (let i = 0; i < 3; i++) {
      const l = this.best[i],
        d = u.uLampDir.value[i],
        k = u.uLampCol.value[i]
      if (l) {
        const p = Math.min(this.power(l), 6)
        d.copy(v)
        c.copy(l.color)
        k.set(c.r, c.g, c.b).multiplyScalar(p)
      } else {
        d.fromArray(SPARE[i][0]).normalize()
        k.fromArray(SPARE[i][1])
      }
    }
    this.time += real
    const s = u.uSky.value.set(0.1, 0.12, 0.16),
      g = u.uGround.value.set(0.08, 0.06, 0.045),
      most = Math.max(this.up.x, this.up.y, this.up.z),
      k = 0.55 / Math.max(1, most / 0.9)
    s.x = Math.max(s.x, this.up.x * k)
    s.y = Math.max(s.y, this.up.y * k)
    s.z = Math.max(s.z, this.up.z * k)
    g.x = Math.max(g.x, Math.min(this.down.x, 0.4))
    g.y = Math.max(g.y, Math.min(this.down.y, 0.4))
    g.z = Math.max(g.z, Math.min(this.down.z, 0.4))
    u.uOpen.value = this.open
    for (const l of this.sky) {
      c.copy(l.color)
      s.x += c.r * l.intensity
      s.y += c.g * l.intensity
      s.z += c.b * l.intensity
      if (l instanceof THREE.HemisphereLight) c.copy(l.groundColor)
      g.x += c.r * l.intensity
      g.y += c.g * l.intensity
      g.z += c.b * l.intensity
    }
    this.flashes.length = 0
    for (const q of this.src) {
      if (q.power > 0) {
        q.power *= Math.exp(-q.fade * (q.real ? real : dt))
        if (q.power < 0.02) {
          q.power = 0
          q.key = 0
        }
      }
      q.taken = false
    }
    for (let i = 0; i < 4; i++) {
      let b: Source | null = null
      for (const q of this.src) if (!q.taken && q.power > 0 && (!b || q.power > b.power)) b = q
      const p = this.points[i],
        at = u.uFlashAt.value[i],
        k = u.uFlashCol.value[i]
      if (b) {
        b.taken = true
        this.flashes.push(b)
        p.position.fromArray(b.at)
        p.color.setRGB(b.colour[0], b.colour[1], b.colour[2])
        const f =
          b.power *
          (1 +
            b.flick *
              (Math.sin(this.time * 83 + b.at[0] * 31) * 0.55 + Math.sin(this.time * 131 + b.at[1] * 17) * 0.45))
        p.intensity = f
        p.distance = b.radius
        at.set(b.at[0], b.at[1], b.at[2], b.radius)
        k.fromArray(b.colour).multiplyScalar(f)
      } else {
        p.intensity = 0
        k.set(0, 0, 0)
        at.w = 0
      }
      for (const q of this.rooms) {
        q.a[i].copy(at)
        q.c[i].copy(k)
      }
    }
  }
  clear(): void {
    for (const q of this.src) {
      q.power = 0
      q.key = 0
    }
    this.age = 1e9
    this.tries = 0
  }
  dispose(): void {
    for (const p of this.points) p.dispose()
    this.group.removeFromParent()
  }
}
const c0 = new THREE.Vector3()
