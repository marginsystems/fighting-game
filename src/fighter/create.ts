import type { Cuts } from './shared/slice_types.ts'
import { illuminate, type Lighting } from './shared/effects.ts'
import { requiredJoint } from './shared/joints.ts'
import type { Wardrobe } from './shared/wardrobe.ts'
import { SkinnedBody, MARKS, type JointEye } from './shared/skinned.ts'
import type { Human, SolvedPose } from '../anim/bones.ts'
import type { Vec3 } from '../math.ts'
import type { Body } from './shared/load.ts'
import type { Kit } from './shared/kit.ts'
import { bodyUniforms, type BodyUniforms } from './shared/uniforms.ts'
import type { Quat } from '../math.ts'
import type { Skeleton } from 'three'
import type { GrowHair } from './shared/hair.ts'
import * as THREE from 'three'
import { loadBody } from './shared/load.ts'
import { roundBody } from './shared/refine.ts'
import { Flesh } from './shared/flesh.ts'
import { Joints } from './shared/joints.ts'
import { jointName } from './pack.ts'
import { Face, ballOf } from './shared/face.ts'
import { Sim, bodyShapes } from './shared/sim.ts'
import { Hurt } from './shared/hurt.ts'
import { Lamps } from './shared/lamps.ts'
import { Slice } from './shared/slice.ts'
import { dress } from './shared/materials.ts'
import { Burn } from './shared/burn.ts'
import { Craft } from './shared/craft.ts'
import { kitOf, BASE } from './shared/kit.ts'
import { disposeTexture } from './shared/images.ts'
import { growHair } from './shared/hair.ts'
import { Ground } from './actor/ground.ts'
import { jointOf } from '../anim/mocap/joints.ts'
import { Xray } from './shared/xray.ts'
import { add, sub, rot, qmul, qinv, Q0 } from '../math.ts'

export interface ModelOptions {
  renderer: THREE.WebGLRenderer
  quality?: string
  url?: string
}
interface FighterModel extends ModelOptions {
  who: string
  url: string
  skeleton: Human
  look?: Wardrobe
}
type Construction = Required<Omit<FighterModel, 'url'>> & { kit: Kit; body: Body }
export async function createFighter({
  who,
  url,
  skeleton,
  renderer,
  quality = 'high',
  look = {},
}: FighterModel): Promise<Fighter> {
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
const shadeOf = (f: Fighter) =>
  new Ground({
    group: f.group,
    get P() {
      return f.P
    },
    actor: { index: { get: (j) => f.index.get(jointName(OURS.get(j) ?? j)) } },
  })

function standing({ bones }: Human): SolvedPose {
  const p: Vec3[] = []
  for (const b of bones) p.push(b.up < 0 ? [...b.at] : add(p[b.up], b.at))
  return { p, q: bones.map(() => Q0) }
}

interface FittedEye extends JointEye {
  ball: ReturnType<typeof ballOf>
  at: Vec3
}
class Fighter extends SkinnedBody {
  declare sockets?: THREE.Vector4[]
  declare skeleton: Human
  declare fit: Body['fit']
  declare u: BodyUniforms & { uLook?: { value: THREE.Vector4 }; uBall?: { value: THREE.Vector4[] } }
  declare chain?: (on: boolean) => void
  declare shapes: ReturnType<typeof bodyShapes>
  declare eyes: ReturnType<Fighter['findEyes']>
  declare was: number
  declare rig: SolvedPose | null
  declare look: Xray
  declare sim: Sim
  declare cuts?: ReturnType<Slice['set']>
  declare cutter: Slice
  declare plainBones: Skeleton
  declare hair: GrowHair
  declare lids?: GrowHair['lids']
  declare gone: boolean
  constructor({ who, skeleton, renderer, quality, look, kit, body }: Construction) {
    super()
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
      home = { P: this.bones.map((b): Vec3 => [...b.p]), D: this.bones.map(() => Q0) }
    this.solve(standing(skeleton), home.P, home.D)
    this.P = home.P.map((p): Vec3 => [...p])
    this.D = home.D.slice()
    this.pose = new Float32Array(n * 4 * 4)
    this.tPose = new THREE.DataTexture(this.pose, n, 4, THREE.RGBAFormat, THREE.FloatType)
    this.tPose.needsUpdate = true
    this.flesh = new Flesh(skeleton, this.bones, this.index, home)
    this.u = {
      ...bodyUniforms(this.tPose, this.flesh.swell, () => this.lamps.points),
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
    this.look = new Xray(this)
    this.craft = new Craft(this, () => who === 'sable')
    this.extras = [this.wounds, this.fire, this.craft, this.cutter, this.look].filter(Boolean)
    for (const e of this.extras) Object.assign(this.u, e.u)
    this.plainBones = this.makeSkeleton()
    for (const part of this.parts) {
      this.flesh.mark(part)
      this.joints.share(part)
    }
    this.hair = growHair(this.parts, this.eyes, look, quality === 'low', this.bones)
    this.lids = this.hair.lids
    this.meshes = this.parts.map((part) => {
      const m = this.bindPart(part, dress(part, this, kit, quality, look), this.plainBones, !part.grown)
      m.renderOrder = part.kind === 'hair' ? 2 : 0
      return m
    })
    this.act = new Face(this.parts, who.charCodeAt(0) * 7 + 3)
    this.act.fit(this.lids || [])
    this.ground = shadeOf(this)
    this.rig = null
    this.lamps.add(this)
    this.reset()
  }
  peek(expression?: string): void {
    this.debug = expression
    this.key = expression || ''
    for (const m of this.meshes) m.material.needsUpdate = true
  }

  findEyes(): FittedEye[] {
    const out = [],
      head = requiredJoint(this.index, 'Head')
    for (const part of this.parts.filter((p) => p.kind === 'eyes')) {
      const p = part.geometry.attributes.position.array,
        n = p.length / 3
      for (const s of [1, -1]) {
        const lo = [9, 9, 9],
          hi = [-9, -9, -9],
          own: number[] = []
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
          mid: Vec3 = [
            hi[0] - lo[0] > r * 1.3 ? (hi[0] + lo[0]) / 2 : hi[0] - r,
            (hi[1] + lo[1]) / 2,
            (hi[2] + lo[2]) / 2,
          ],
          k = this.bones.length,
          ball = ballOf(
            own.map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]),
            mid,
            r,
          ),
          at: Vec3 = [mid[0] - ball.back, mid[1], mid[2]]
        this.bones.push({ name: s > 0 ? 'eyeR' : 'eyeL', up: head, p: at, q: Q0, eye: true })
        this.index.set(s > 0 ? 'eyeR' : 'eyeL', k)
        const eye = { k, mid, r, ball, at }
        out.push(eye)
        this.bindEye(part, own, eye)
      }
    }
    return out
  }

  setPose(rig: SolvedPose, facing: number, dt = 0): void {
    this.rig = rig
    this.facing = facing
    this.group.scale.x = facing
    const turned = this.was && this.was !== facing,
      old = turned ? this.P.map((p): Vec3 => [...p]) : null
    this.was = facing
    this.follow()
    if (old && this.sim.ready) this.sim.turn(this.P, this.D, old)
    this.flesh.tense(rig, dt)
    this.u.uWork.value.set(this.flesh.work)
  }
  solve(rig: SolvedPose, P: Vec3[], D: Quat[]): void {
    this.fit.pose(rig, P, D)
    for (let i = 0; i < this.fit.rest.length; i++) D[i] = qmul(D[i], this.back[i])
  }
  follow(): void {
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
  send(): void {
    this.writePose(this.plainBones, false)
    if (this.ground) {
      this.ground.update()
      if (!this.meshes.some((m) => m.visible)) this.ground.mesh.visible = false
    }
    this.tPose.needsUpdate = true
    if (this.plainBones?.boneTexture) this.plainBones.boneTexture.needsUpdate = true
  }
  *marks(): Generator<Vec3, void, unknown> {
    for (const n of MARKS) {
      const p = this.P[requiredJoint(this.index, jointName(n))]
      yield [
        p[0] * this.facing + this.group.position.x,
        p[1] + (n === 'head' ? 0.16 : 0) + this.group.position.y,
        p[2] + this.group.position.z,
      ]
    }
  }

  where(bone: string, off: number[] = [0, 0, 0]): Vec3 {
    const own = this.skeleton.index.get(bone),
      i = this.index.get(own === undefined ? bone : jointName(bone))
    if (i === undefined) throw new Error(`${this.who} has no bone ${bone}`)
    const v = add(this.P[i], rot(own === undefined || !this.rig ? this.D[i] : this.rig.q[own], off)),
      g = this.group.position
    return [v[0] * this.facing + g.x, v[1] + g.y, v[2] + g.z]
  }
  other(): Vec3 | null {
    for (const b of this.lamps.bodies)
      if (b !== this && b instanceof Fighter && b.rig && b.group.parent && b.group.parent === this.group.parent)
        return b.where('head', [0.08, 0.07, 0])
    return null
  }
  aim(): number[] {
    const at = this.target || (this.rig && this.other())
    if (!at || !this.rig) return [0, 0]
    return this.gazeAt(at)
  }
  light(options: Lighting = {}): void {
    illuminate(this, options, 1)
  }
  update(dt: number, real = dt): void {
    this.expression(real)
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
    this.finish(dt, real, this.facing)
  }
  async warm(
    renderer = this.renderer,
    scene: THREE.Scene | null = null,
    camera: THREE.Camera | null = null,
  ): Promise<void> {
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
    if (!scene) {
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
  hide(names: string[] = []): void {
    const set = new Set(names.map((x) => (this.skeleton.index.has(x) ? jointName(x) : x)))
    this.hideBranch((b) => set.has(this.bones[b].name))
  }
  xray(...a: Parameters<Xray['set']>): void {
    this.look.set(...a)
  }
  crack(...a: Parameters<Xray['crack']>): void {
    this.look.crack(...a)
  }
  slice(...a: Parameters<Slice['set']>): Cuts | null {
    return this.cutter.set(...a)
  }
  reset({ keep = false }: { keep?: boolean } = {}): void {
    this.act.reset()
    this.sim.ready = false
    this.was = 0
    this.flesh.fast = {}
    this.soak(0)
    if (!keep) this.sweat(0.12)
    this.hide([])
    this.flesh.still()
    for (const e of this.extras) e.reset?.(keep)
  }
  dispose(): void {
    this.gone = true
    this.release()
    const closed = new Set<ImageBitmap>()
    for (const p of this.parts) for (const t of [p.map, p.normalMap, p.orm, p.mask]) disposeTexture(t, closed)
    this.tPose.dispose()
    this.plainBones.dispose()
  }
}
export type { Fighter }
