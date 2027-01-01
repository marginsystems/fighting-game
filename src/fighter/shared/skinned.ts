import * as THREE from 'three'
import type { DataTexture, Group } from 'three'
import { isMesh } from '../../geometry.ts'
import { add, sub, rot, qinv, clamp, unit, type Quat, type Vec3 } from '../../math.ts'
import type { Ground } from '../actor/ground.ts'
import type { Burn } from './burn.ts'
import type { Craft } from './craft.ts'
import type { Lighting, SurfaceEffect } from './effects.ts'
import type { Eye, Face } from './face.ts'
import type { Flesh } from './flesh.ts'
import type { Chapter } from './glsl.ts'
import type { Blow, Hurt } from './hurt.ts'
import { requiredJoint, type Joints } from './joints.ts'
import type { Kit } from './kit.ts'
import { caster, type Lamps } from './lamps.ts'
import type { Body, BodyPart } from './load.ts'
import { uniforms, type BodyUniforms, type SkinMesh } from './uniforms.ts'

export interface JointEye extends Eye {
  k: number
}

export const MARKS = [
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
]

export abstract class SkinnedBody {
  declare field?: Lighting['field']
  declare extras: SurfaceEffect[]
  declare chapters: Chapter[]
  declare who: string
  declare renderer: THREE.WebGLRenderer
  declare quality: string
  declare kit: Kit
  declare index: Body['index']
  declare parts: Body['meshes']
  declare bones: Body['bones']
  declare meshes: SkinMesh[]
  declare u: BodyUniforms
  declare P: Vec3[]
  declare D: Quat[]
  declare key: string
  declare facing: number
  declare back: Quat[]
  declare lamps: Lamps
  declare debug?: string
  declare target?: number[] | null
  declare group: Group
  declare shade: Group
  declare time: number
  declare mouth: { value: number }
  declare pupil: { value: number }
  declare lid: { value: number }
  declare joints: Joints
  declare pose: Float32Array
  declare tPose: DataTexture
  declare flesh: Flesh
  declare wounds: Hurt
  declare fire: Burn
  declare craft: Craft
  declare ownRoom: boolean
  declare act: Face
  declare ground: Ground

  abstract aim(): number[]
  abstract send(): void
  abstract marks(): Generator<Vec3, void, unknown>

  protected makeSkeleton(): THREE.Skeleton {
    this.chapters = [
      ...this.extras.map((e) => e.glsl || {}),
      { end: () => (this.debug ? `c = vec3(${this.debug});` : '') },
    ]
    const joints = this.bones.map((b) => {
      const o = new THREE.Bone()
      o.name = b.name
      return o
    })
    const skeleton = new THREE.Skeleton(
      joints,
      joints.map(() => new THREE.Matrix4()),
    )
    skeleton.update = () => {}
    return skeleton
  }

  protected bindPart(
    part: BodyPart,
    material: THREE.MeshPhysicalMaterial,
    skeleton: THREE.Skeleton,
    shadow = true,
  ): SkinMesh {
    const kit = this.kit,
      m = new THREE.SkinnedMesh(part.geometry, material)
    m.name = part.name
    m.bindMode = THREE.DetachedBindMode
    m.bind(skeleton, new THREE.Matrix4())
    m.receiveShadow = true
    m.frustumCulled = false
    const u: unknown = m.material.userData.u
    if (!uniforms(u)) throw new Error('Missing shader uniforms on ' + part.name)
    m.customDepthMaterial = caster(u, part.kind, true, this.chapters)
    const casts = part.kind !== 'eyes' && part.kind !== 'teeth' && shadow
    m.userData.casts = casts
    m.castShadow = casts && this.quality === 'low'
    if (casts) {
      const c = new THREE.Mesh(part.geometry, caster(u, part.kind, false, this.chapters))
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
    if (part.tooth) {
      const tooth = u.uTooth?.value
      if (!(tooth instanceof THREE.Vector2)) throw new Error('Missing jaw coordinates on ' + part.name)
      tooth.set(...part.tooth)
    }
    return m
  }

  protected bindEye(part: BodyPart, own: number[], { k, mid }: JointEye): void {
    const { skinIndex, skinWeight, normal, position } = part.geometry.attributes,
      p = position.array
    for (const i of own) {
      skinIndex.array.set([k, 0, 0, 0], i * 4)
      skinWeight.array.set([1, 0, 0, 0], i * 4)
      const d = unit(sub([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], mid))
      normal.array.set(d, i * 3)
    }
  }

  protected writePose(skeleton: THREE.Skeleton | undefined, collapse: boolean): void {
    const B = this.bones,
      n = B.length,
      T = this.pose,
      M = skeleton?.boneMatrices
    for (let i = 0; i < n; i++) {
      const q = this.D[i],
        t = sub(this.P[i], rot(q, B[i].p)),
        o = (n + i) * 4,
        m = i * 16,
        [x, y, z, w] = q
      T[i * 4] = x
      T[i * 4 + 1] = y
      T[i * 4 + 2] = z
      T[i * 4 + 3] = w
      T[o] = t[0]
      T[o + 1] = t[1]
      T[o + 2] = t[2]
      if (!M) continue
      if (collapse && T[o + 3] > 0.5) {
        M.fill(0, m, m + 16)
        M[m + 12] = this.P[i][0]
        M[m + 13] = this.P[i][1]
        M[m + 14] = this.P[i][2]
        M[m + 15] = 1
        continue
      }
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

  watch(at: number[] | null): void {
    this.target = at
  }

  protected gazeAt(at: number[]): [turn: number, lift: number] {
    const h = requiredJoint(this.index, 'Head'),
      g = this.group.position,
      eye = add(this.P[h], rot(this.D[h], [0.09, 0.08, 0])),
      to = [(at[0] - g.x) * this.facing - eye[0], at[1] - g.y - eye[1], at[2] - g.z - eye[2]],
      d = rot(qinv(this.D[h]), to),
      l = Math.hypot(...d)
    if (l < 0.05 || d[0] < 0) return [0, 0]
    return [Math.atan2(d[2], d[0]), Math.asin(clamp(d[1] / l, -1, 1))]
  }

  hurt(e: Blow = {}): void {
    const { power = 0.5 } = e
    this.act.react('pain', clamp(0.45 + power * 0.6), 0.25 + power * 0.45)
    this.act.flinch(clamp(power))
    const m = this.wounds.blow(e)
    this.sweat(this.u.uSweat.value + power * 0.02)
    if (m) this.flesh.wave(m.at, rot(qinv(this.D[m.b]), [(e.dir || 1) * this.facing, 0, 0]), power)
  }
  face(name: string, amount = 1): void {
    this.act.set(name, amount)
  }

  protected expression(real: number): void {
    this.time += real
    this.u.uTime.value = this.time % 1000
    const work = this.flesh.work,
      i = this.flesh.index,
      hard = Math.max(work[i.tricepsR], work[i.tricepsL], work[i.quadR] * 0.6, work[i.quadL] * 0.6)
    this.act.update(real, this.aim(), hard)
    this.mouth.value = Math.min(1, 0.42 + this.act.x.jaw * 1.3)
    this.lid.value = this.act.lid || 0
    this.pupil.value = this.act.pupil
  }

  protected finish(dt: number, real: number, side: number): void {
    this.flesh.follow(this.P, this.D, this.pose, dt, real, side)
    this.send()
    for (const e of this.extras) e.update?.(dt, real)
    const s = this.u.uSweat
    if (dt > 0) s.value = Math.min(1, s.value + dt * (0.0035 + 0.011 * this.flesh.heat))
    this.lamps.ready(this)
  }

  soak(amount: number): void {
    this.u.uWet.value = clamp(amount)
  }
  sweat(amount: number): void {
    this.u.uSweat.value = clamp(amount)
  }

  protected hideBranch(hidden: (bone: number) => boolean): void {
    const n = this.bones.length
    for (let i = 0; i < n; i++) {
      let b = i,
        off = false
      while (b >= 0 && !off) {
        off = hidden(b)
        b = this.bones[b].up
      }
      this.pose[(n + i) * 4 + 3] = off ? 1 : 0
    }
    this.tPose.needsUpdate = true
  }

  *ripen(): Generator<undefined, void, unknown> {
    yield* this.fire.ripen()
  }
  burn(...a: Parameters<Burn['set']>): void {
    this.fire.set(...a)
  }

  protected release(): void {
    for (const e of this.extras) e.dispose?.()
    this.ground.dispose()
    this.lamps.remove(this)
    this.group.removeFromParent()
    for (const m of this.meshes) {
      m.geometry.dispose()
      m.material.dispose()
      m.customDepthMaterial?.dispose()
    }
    for (const c of this.shade.children) if (isMesh(c) && c.material instanceof THREE.Material) c.material.dispose()
  }
}
