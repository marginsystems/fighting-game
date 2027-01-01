// @ts-nocheck
import type { Human, BoneTransform } from '../anim/bones.ts'
import type { BodyUniforms, SkinMesh } from './shared/uniforms.ts'
import * as THREE from 'three'
import { loadBody } from './shared/load.ts'
import { roundBody } from './shared/refine.ts'
import { Flesh } from './shared/flesh.ts'
import { Joints } from './shared/joints.ts'
import { jointName } from './pack.ts'
import { Face, ballOf } from './shared/face.ts'
import { Sim, bodyShapes } from './shared/sim.ts'
import { Hurt } from './shared/hurt.ts'
import { Lamps, caster, noField } from './shared/lamps.ts'
import { Slice } from './shared/slice.ts'
import { dress } from './shared/materials.ts'
import { Burn } from './shared/burn.ts'
import { Craft } from './shared/craft.ts'
import { kitOf, BASE } from './shared/kit.ts'
import { growHair } from './shared/hair.ts'
import { Ground } from './actor/ground.ts'
import { jointOf } from '../anim/mocap/joints.ts'
import { Xray } from './shared/xray.ts'
import { add, sub, rot, qmul, qinv, Q0, clamp, unit } from '../math.ts'

export async function createFighter({ who, url, skeleton, renderer, quality = 'high', look = {} }) {
  const [kit, body] = await Promise.all([
    kitOf(renderer, quality),
    loadBody(/^(https?:|\/|blob:)/.test(url) ? url : BASE + url, skeleton),
  ])
  if (quality !== 'low') roundBody(body.meshes)
  const f = new Fighter({ who, skeleton, renderer, quality, look, kit, body })
  await f.look.preload()
  return f
}

const OURS = new Map(
  [
    'root',
    'chest',
    'neck',
    'head',
    ...['R', 'L'].flatMap((s) => ['foot', 'toe', 'shin', 'thigh', 'fore', 'hand'].map((n) => n + s)),
  ].map((n) => [jointOf(n), n]),
)
const shadeOf = (f) =>
  new Ground({
    group: f.group,
    get P() {
      return f.P
    },
    actor: { index: { get: (j) => f.index.get(jointName(OURS.get(j))) } },
  })

function standing({ bones }) {
  const p = []
  for (const b of bones) p.push(b.up < 0 ? b.at.slice() : add(p[b.up], b.at))
  return { p, q: bones.map(() => Q0) }
}

export interface ModelOptions {
  renderer: THREE.WebGLRenderer
  quality?: string
  url?: string
}
export interface BodyHit {
  at?: number[]
  dir?: number
  power?: number
  kind?: string
}
export interface RenderBody {
  who: string
  bones: BoneTransform[]
  parts: { geometry: THREE.BufferGeometry; kind: string; grown?: unknown }[]
  meshes: SkinMesh[]
  group: THREE.Group
  shade: THREE.Group
  pose: Float32Array
  u: BodyUniforms
  act: Face
  lamps: Lamps
  craft: Craft
  fire: Burn
  wounds: Hurt
}
interface Fighter extends RenderBody {}
class Fighter {
  declare look: Xray
  declare chain?: (on: boolean) => void
  declare chapters: NonNullable<Parameters<typeof caster>[3]>
  declare skeleton: Human
  declare plainBones: THREE.Skeleton
  constructor({ who, skeleton, renderer, quality, look, kit, body }) {
    Object.assign(this, {
      who,
      skeleton,
      renderer,
      quality,
      kit,
      parts: body.meshes,
      bones: body.bones,
      index: body.index,
    })
    this.group = new THREE.Group()
    this.group.name = who
    this.shade = new THREE.Group()
    this.facing = 1
    this.time = 0
    this.key = ''
    this.lamps = Lamps.of(renderer, quality)
    this.eyes = this.findEyes()
    this.mouth = { value: 0.35 }
    this.pupil = { value: 0.36 }
    this.lid = { value: 0 }
    this.shapes = bodyShapes(this.parts, this.bones, this.index)
    this.sim = new Sim(this.bones, skeleton, this.shapes, look.sim)
    this.fit = body.fit
    this.back = this.bones.map((b) => qinv(b.q))
    this.joints = new Joints(this.bones, this.index)
    const n = this.bones.length,
      home = { P: this.bones.map((b) => b.p.slice()), D: this.bones.map(() => Q0) }
    this.solve(standing(skeleton), home.P, home.D)
    this.P = home.P.map((p) => p.slice())
    this.D = home.D.slice()
    this.pose = new Float32Array(n * 4 * 4)
    this.tPose = new THREE.DataTexture(this.pose, n, 4, THREE.RGBAFormat, THREE.FloatType)
    this.tPose.needsUpdate = true
    this.flesh = new Flesh(skeleton, this.bones, this.index, home)
    const four = () => [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0))
    this.u = {
      uPose: { value: this.tPose },
      uDqs: { value: 0.82 },
      uSwell: { value: this.flesh.swell },
      uWork: { value: new Float32Array(24) },
      uWaveAt: { value: four() },
      uWaveGo: { value: four() },
      uWaveDir: { value: four() },
      uTime: { value: 0 },
      uWet: { value: 0 },
      uSweat: { value: 0 },
      uField: { value: new THREE.Vector4(0, 1, 1, 1) },
      ...noField(),
      uFlashAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
      uFlashCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
      uRim: { value: [new THREE.Vector4(-0.72, 0.38, -0.8, 1), new THREE.Vector4(0.8, 0.22, -0.72, 1)] },
      uRimCol: { value: [new THREE.Vector3(1.65, 2.0, 2.5), new THREE.Vector3(3.0, 1.75, 0.95)] },
    }
    const [e0, e1 = e0] = this.eyes
    if (e0)
      Object.assign(this.u, {
        uBall: { value: [e0, e1].map((e) => new THREE.Vector4(...e.at, e.ball.r)) },
        uLook: { value: new THREE.Vector4(1, 0, 0, Math.max(e0.ball.wide, e1.ball.wide) ** 2) },
        uBulge: { value: Math.max(e0.ball.out, e1.ball.out) },
      })
    this.flesh.u = this.u
    this.wounds = new Hurt(this, kit, renderer, quality)
    this.fire = new Burn(this)
    this.cutter = new Slice(this, kit, renderer, quality)
    this.look = new Xray(this, kit, renderer, quality)
    this.craft = new Craft(this, who === 'sable')
    this.extras = [this.wounds, this.fire, this.craft, this.cutter, this.look].filter(Boolean)
    for (const e of this.extras) Object.assign(this.u, e.u)
    this.chapters = [
      ...this.extras.map((e) => e.glsl || {}),
      { end: () => (this.debug ? `c = vec3(${this.debug});` : '') },
    ]
    const joints = this.bones.map((b) => {
      const o = new THREE.Bone()
      o.name = b.name
      return o
    })
    this.plainBones = new THREE.Skeleton(
      joints,
      joints.map(() => new THREE.Matrix4()),
    )
    this.plainBones.update = () => {}
    for (const part of this.parts) {
      this.flesh.mark(part)
      this.joints.share(part)
    }
    this.hair = growHair(this.parts, this.eyes, look, quality === 'low', this.bones)
    this.lids = this.hair.lids
    this.meshes = this.parts.map((part) => {
      const m = new THREE.SkinnedMesh(part.geometry, dress(part, this, kit, quality, look))
      m.name = part.name
      m.bindMode = 'detached'
      m.bind(this.plainBones, new THREE.Matrix4())
      m.receiveShadow = true
      m.frustumCulled = false
      m.customDepthMaterial = caster(m.material.userData.u, part.kind, true, this.chapters)
      m.renderOrder = part.kind === 'hair' ? 2 : 0
      m.userData.casts = part.kind !== 'eyes' && part.kind !== 'teeth' && !part.grown
      m.castShadow = m.userData.casts && quality === 'low'
      if (m.userData.casts) {
        const c = new THREE.Mesh(part.geometry, caster(m.material.userData.u, part.kind, false, this.chapters))
        c.frustumCulled = false
        c.morphTargetInfluences = m.morphTargetInfluences
        c.morphTargetDictionary = m.morphTargetDictionary
        this.shade.add(c)
      }
      m.onBeforeRender = (r, scene) => {
        if (this.ownRoom !== !scene.environment) {
          this.ownRoom = !scene.environment
          if (this.field) this.u.uField.value.z = this.ownRoom ? 0 : 0.72
        }
        if (!scene.environment && !m.material.envMap) {
          m.material.envMap = kit.env()
          m.material.envMapIntensity = 0.8
          m.material.needsUpdate = true
        } else if (scene.environment && m.material.envMap && m.material.envMap === kit.studio) {
          m.material.envMap = null
          m.material.needsUpdate = true
        }
      }
      this.group.add(m)
      part.weights = m.morphTargetInfluences
      return m
    })
    this.act = new Face(this.parts, who.charCodeAt(0) * 7 + 3)
    this.act.fit(this.lids || [])
    this.ground = shadeOf(this)
    this.rig = null
    this.lamps.add(this)
    this.reset()
  }
  peek(expression) {
    this.debug = expression
    this.key = expression || ''
    for (const m of this.meshes) m.material.needsUpdate = true
  }

  findEyes() {
    const out = [],
      head = this.index.get('Head')
    for (const part of this.parts.filter((p) => p.kind === 'eyes')) {
      const p = part.geometry.attributes.position.array,
        n = p.length / 3,
        si = part.geometry.attributes.skinIndex.array,
        sw = part.geometry.attributes.skinWeight.array,
        nr = part.geometry.attributes.normal.array
      for (const s of [1, -1]) {
        const lo = [9, 9, 9],
          hi = [-9, -9, -9],
          own = []
        for (let i = 0; i < n; i++)
          if (p[i * 3 + 2] * s > 0) {
            own.push(i)
            for (let c = 0; c < 3; c++) {
              lo[c] = Math.min(lo[c], p[i * 3 + c])
              hi[c] = Math.max(hi[c], p[i * 3 + c])
            }
          }
        if (!own.length) continue
        const r = Math.max(hi[1] - lo[1], hi[2] - lo[2]) / 2,
          mid = [hi[0] - lo[0] > r * 1.3 ? (hi[0] + lo[0]) / 2 : hi[0] - r, (hi[1] + lo[1]) / 2, (hi[2] + lo[2]) / 2],
          k = this.bones.length,
          ball = ballOf(
            own.map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]),
            mid,
            r,
          ),
          at = [mid[0] - ball.back, mid[1], mid[2]]
        this.bones.push({ name: s > 0 ? 'eyeR' : 'eyeL', up: head, p: at, q: Q0, eye: true })
        this.index.set(s > 0 ? 'eyeR' : 'eyeL', k)
        out.push({ k, mid, r, ball, at })
        for (const i of own) {
          si.set([k, 0, 0, 0], i * 4)
          sw.set([1, 0, 0, 0], i * 4)
          const d = unit(sub([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], mid))
          nr.set(d, i * 3)
        }
      }
    }
    return out
  }

  setPose(rig, facing, dt = 0) {
    this.rig = rig
    this.facing = facing
    this.group.scale.x = facing
    const turned = this.was && this.was !== facing,
      old = turned ? this.P.map((p) => p.slice()) : null
    this.was = facing
    this.follow()
    if (turned && this.sim.ready) this.sim.turn(this.P, this.D, old)
    this.flesh.tense(rig, dt)
    this.u.uWork.value.set(this.flesh.work)
  }
  solve(rig, P, D) {
    this.fit.pose(rig, P, D)
    for (let i = 0; i < this.fit.rest.length; i++) D[i] = qmul(D[i], this.back[i])
  }
  follow() {
    if (!this.rig) return
    const B = this.bones,
      { P, D } = this
    this.solve(this.rig, P, D)
    for (let i = 0; i < B.length; i++) {
      const b = B[i]
      if (!b.sim && !b.eye) continue
      const u = b.up
      P[i] = add(P[u], rot(D[u], sub(b.p, B[u].p)))
      D[i] = b.eye && this.act ? qmul(D[u], this.act.gaze) : D[u]
    }
    this.joints.solve(P, D)
  }
  send() {
    const B = this.bones,
      n = B.length,
      T = this.pose,
      M = this.plainBones?.boneMatrices
    for (let i = 0; i < n; i++) {
      const q = this.D[i],
        t = sub(this.P[i], rot(q, B[i].p))
      T[i * 4] = q[0]
      T[i * 4 + 1] = q[1]
      T[i * 4 + 2] = q[2]
      T[i * 4 + 3] = q[3]
      const o = (n + i) * 4
      T[o] = t[0]
      T[o + 1] = t[1]
      T[o + 2] = t[2]
      if (M) {
        const [x, y, z, w] = q,
          m = i * 16
        M[m] = 1 - 2 * (y * y + z * z)
        M[m + 1] = 2 * (x * y + z * w)
        M[m + 2] = 2 * (x * z - y * w)
        M[m + 3] = 0
        M[m + 4] = 2 * (x * y - z * w)
        M[m + 5] = 1 - 2 * (x * x + z * z)
        M[m + 6] = 2 * (y * z + x * w)
        M[m + 7] = 0
        M[m + 8] = 2 * (x * z + y * w)
        M[m + 9] = 2 * (y * z - x * w)
        M[m + 10] = 1 - 2 * (x * x + y * y)
        M[m + 11] = 0
        M[m + 12] = t[0]
        M[m + 13] = t[1]
        M[m + 14] = t[2]
        M[m + 15] = 1
      }
    }
    if (this.ground) {
      this.ground.update()
      if (!this.meshes.some((m) => m.visible)) this.ground.mesh.visible = false
    }
    this.tPose.needsUpdate = true
    if (this.plainBones?.boneTexture) this.plainBones.boneTexture.needsUpdate = true
  }
  *marks() {
    for (const n of [
      'head',
      'handR',
      'handL',
      'middle3R',
      'middle3L',
      'foreR',
      'foreL',
      'shinR',
      'shinL',
      'footR',
      'footL',
      'toeR',
      'toeL',
      'root',
    ]) {
      const p = this.P[this.index.get(jointName(n))]
      yield [
        p[0] * this.facing + this.group.position.x,
        p[1] + (n === 'head' ? 0.16 : 0) + this.group.position.y,
        p[2] + this.group.position.z,
      ]
    }
  }

  where(bone, off = [0, 0, 0]) {
    const own = this.skeleton.index.get(bone),
      i = this.index.get(own === undefined ? bone : jointName(bone))
    if (i === undefined) throw new Error(`${this.who} has no bone ${bone}`)
    const v = add(this.P[i], rot(own === undefined || !this.rig ? this.D[i] : this.rig.q[own], off)),
      g = this.group.position
    return [v[0] * this.facing + g.x, v[1] + g.y, v[2] + g.z]
  }
  watch(at) {
    this.target = at
  }
  other() {
    for (const b of this.lamps.bodies)
      if (b !== this && b.rig && b.group.parent && b.group.parent === this.group.parent)
        return b.where('head', [0.08, 0.07, 0])
    return null
  }
  aim() {
    const at = this.target || (this.rig && this.other())
    if (!at || !this.rig) return [0, 0]
    const h = this.index.get('Head'),
      g = this.group.position,
      eye = add(this.P[h], rot(this.D[h], [0.09, 0.08, 0])),
      to = [(at[0] - g.x) * this.facing - eye[0], at[1] - g.y - eye[1], at[2] - g.z - eye[2]],
      d = rot(qinv(this.D[h]), to),
      l = Math.hypot(...d)
    if (l < 0.05 || d[0] < 0) return [0, 0]
    return [Math.atan2(d[2], d[0]), Math.asin(clamp(d[1] / l, -1, 1))]
  }
  hurt(e: BodyHit = {}) {
    const { power = 0.5 } = e
    this.act.react('pain', clamp(0.45 + power * 0.6), 0.25 + power * 0.45)
    this.act.flinch(clamp(power))
    const m = this.wounds.blow(e)
    this.sweat(this.u.uSweat.value + power * 0.02)
    if (m) this.flesh.wave(m.at, rot(qinv(this.D[m.b]), [(e.dir || 1) * this.facing, 0, 0]), power)
  }
  face(name, amount = 1) {
    this.act.set(name, amount)
  }
  light({ field, flashes } = {}) {
    if (field !== undefined && field !== this.field) {
      this.field = field
      for (const [k, v] of Object.entries(field?.uniforms || {})) if (this.u[k]) this.u[k].value = v.value
      this.u.uField.value.set(field ? 1 : 0, field ? 0.72 : 1, field ? (this.ownRoom ? 0 : 0.72) : 1, 1)
    }
    if (flashes)
      flashes = flashes.filter(
        (f) =>
          !this.lamps.points.some(
            (p) =>
              p.intensity > 0 &&
              Math.hypot(p.position.x - f.at[0], p.position.y - f.at[1], p.position.z - f.at[2]) < 1e-3,
          ),
      )
    if (flashes)
      for (let i = 0; i < 4; i++) {
        const f = flashes[i],
          a = this.u.uFlashAt.value[i]
        if (!f || !(f.power > 0)) {
          a.w = 0
          continue
        }
        a.set(f.at[0], f.at[1], f.at[2], f.radius || 3)
        const c = f.colour ?? f.color ?? [1, 0.8, 0.55]
        if (c.isColor) this.u.uFlashCol.value[i].set(c.r, c.g, c.b).multiplyScalar(f.power)
        else if (typeof c === 'number') {
          const k = new THREE.Color(c)
          this.u.uFlashCol.value[i].set(k.r, k.g, k.b).multiplyScalar(f.power)
        } else this.u.uFlashCol.value[i].set(c[0], c[1], c[2]).multiplyScalar(f.power)
      }
  }
  update(dt, real = dt) {
    this.time += real
    this.u.uTime.value = this.time % 1000
    const work = this.flesh.work,
      i = this.flesh.index,
      hard = Math.max(work[i.tricepsR], work[i.tricepsL], work[i.quadR] * 0.6, work[i.quadL] * 0.6)
    this.act.update(real, this.aim(), hard)
    this.mouth.value = Math.min(1, 0.42 + this.act.x.jaw * 1.3)
    this.lid.value = this.act.lid || 0
    this.pupil.value = this.act.pupil
    if (this.u.uLook) {
      const [x, y, z] = rot(this.act.gaze, [1, 0, 0]),
        l = this.u.uLook.value
      l.set(x, y, z, l.w)
    }
    this.follow()
    if (!this.sim.empty) {
      this.sim.update(this.P, this.D, dt, real)
      this.sim.write(this.P, this.D)
    }
    this.flesh.follow(this.P, this.D, this.pose, dt, real, this.facing)
    this.send()
    for (const e of this.extras) e.update?.(dt, real)
    const s = this.u.uSweat
    if (dt > 0) s.value = Math.min(1, s.value + dt * (0.0035 + 0.011 * this.flesh.heat))
    this.lamps.ready(this)
  }
  async warm(renderer = this.renderer, scene = null, camera = null) {
    await this.look.preload()
    if (this.gone) return
    const own = !scene,
      r = renderer,
      old = r.getRenderTarget(),
      auto = r.autoClear,
      target = new THREE.WebGLRenderTarget(32, 32, {
        type: THREE.HalfFloatType,
        samples: this.quality === 'low' ? 0 : 4,
      }),
      seen = this.group.visible,
      up = this.group.parent
    if (own) {
      scene = new THREE.Scene()
      scene.add(this.group)
    }
    if (!camera) {
      camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50)
      camera.position.set(0, 1, 5)
      camera.lookAt(0, 1, 0)
    }
    this.group.visible = true
    try {
      for (const e of this.extras) e.warm?.(true)
      this.update(0, 0)
      r.autoClear = true
      r.setRenderTarget(target)
      r.render(scene, camera)
    } finally {
      r.setRenderTarget(old)
      r.autoClear = auto
      for (const e of this.extras) e.warm?.(false)
      this.group.visible = seen
      if (own) {
        scene.remove(this.group)
        up?.add(this.group)
      }
      target.dispose()
    }
  }
  soak(amount) {
    this.u.uWet.value = clamp(amount)
  }
  sweat(amount) {
    this.u.uSweat.value = clamp(amount)
  }
  hide(names = []) {
    const set = new Set(names.map((x) => (this.skeleton.index.has(x) ? jointName(x) : x))),
      n = this.bones.length
    for (let i = 0; i < n; i++) {
      let b = i,
        off = false
      while (b >= 0 && !off) {
        off = set.has(this.bones[b].name)
        b = this.bones[b].up
      }
      this.pose[(n + i) * 4 + 3] = off ? 1 : 0
    }
    this.tPose.needsUpdate = true
  }
  xray(...a) {
    this.look.set(...a)
  }
  crack(...a) {
    this.look.crack(...a)
  }
  slice(...a) {
    return this.cutter.set(...a)
  }
  burn(...a) {
    this.fire.set(...a)
  }
  reset({ keep = false } = {}) {
    this.act.reset()
    this.sim.ready = false
    this.was = 0
    this.flesh.last = null
    this.flesh.fast = {}
    this.soak(0)
    if (!keep) this.sweat(0.12)
    this.hide([])
    this.flesh.still()
    for (const e of this.extras) e.reset?.(keep)
  }
  dispose() {
    this.gone = true
    for (const e of this.extras) e.dispose?.()
    this.ground.dispose()
    this.lamps.remove(this)
    this.group.removeFromParent()
    for (const m of this.meshes) {
      m.geometry.dispose()
      m.material.dispose()
      m.customDepthMaterial.dispose()
    }
    for (const c of this.shade.children) c.material.dispose()
    for (const p of this.parts) for (const t of [p.map, p.normalMap, p.orm, p.mask]) t?.dispose()
    this.tPose.dispose()
    this.plainBones.dispose()
  }
}
