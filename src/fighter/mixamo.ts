import type { Lids } from './shared/face.ts'
import { illuminate, type Lighting } from './shared/effects.ts'
import { requiredJoint } from './shared/joints.ts'
import type { Look } from './actor/looks.ts'
import type { BodyPart } from './shared/load.ts'
import { SkinnedBody, MARKS, type JointEye } from './shared/skinned.ts'
import { bodyUniforms, type BodyUniforms } from './shared/uniforms.ts'
import type { Actor } from './recording.ts'
import type { Outfit } from './outfit.ts'
import type { Group, Skeleton, Vector4, WebGLRenderTarget } from 'three'
import type { PaintActor } from './actor/paint.ts'
import type { GrowStrands } from './actor/strands.ts'
import type { Quat, Vec3 } from '../math.ts'
import type { Player } from '../anim/mocap/player.ts'
import * as THREE from 'three'
import { jointOf } from '../anim/mocap/joints.ts'
import { turned } from '../anim/mocap/player.ts'
import { nameBones } from './actor/names.ts'
import { growStrands } from './actor/strands.ts'
import { mendSeams } from './actor/seams.ts'
import { Ground } from './actor/ground.ts'
import { splitActor, ball } from './actor/parts.ts'
import { steady } from './actor/grok-rigid.ts'
import { paintActor } from './actor/paint.ts'
import { bytes, through, type BuildSteps } from './actor/steps.ts'
import { bakeActor } from './actor/bake.ts'
import { insideOf } from './actor/inside.ts'
import { faceOf } from './actor/faces.ts'
import { Flesh } from './shared/flesh.ts'
import { Joints, turnTo } from './shared/joints.ts'
import { Face } from './shared/face.ts'
import { Hurt } from './shared/hurt.ts'
import { Burn } from './shared/burn.ts'
import { Xray } from './shared/xray.ts'
import { lidsOf, skinOf } from './shared/hair.ts'
import { Lamps } from './shared/lamps.ts'
import { dress, solid, socketsOf } from './shared/materials.ts'
import { CUTS } from './shared/cuts.ts'
import { Craft } from './shared/craft.ts'
import { lighten } from './shared/lighten.ts'
import { disposeTexture } from './shared/images.ts'
import { simplifierReady } from '../view/fewer.ts'
import { Swing } from './actor/swing.ts'
import { add, sub, rot, qmul, qinv, qx, Q0, smooth, unit } from '../math.ts'
import LAYOUT from '../stage/layout.json' with { type: 'json' }

export { loadActor } from './recording.ts'

const put = (t: THREE.Texture, closed?: Set<ImageBitmap>) => disposeTexture(t, closed)

const BLUSH: [string, Vec3, number][] = [
  ['shinR', [0.05, 0.02, 0], 0.05],
  ['shinL', [0.05, 0.02, 0], 0.05],
  ['foreR', [-0.03, 0, 0], 0.035],
  ['foreL', [-0.03, 0, 0], 0.035],
  ['index1R', [0, 0.01, 0], 0.03],
  ['index1L', [0, 0.01, 0], 0.03],
  ['ring1R', [0, 0.01, 0], 0.03],
  ['ring1L', [0, 0.01, 0], 0.03],
]

export class MocapBody extends SkinnedBody {
  declare u: BodyUniforms & {
    tZone: { value: THREE.Texture }
    tGlow: { value: THREE.Texture }
    uOwn2: { value: THREE.Vector4 }
    uBlush: { value: ReturnType<MocapBody['blush']> }
    uKin: THREE.IUniform<THREE.Vector4>
    uGrimy: THREE.IUniform<THREE.Vector3>
    uPour: { value: THREE.Vector3 }
    uBrim: { value: THREE.Vector3 }
    uFront: { value: THREE.Vector4 }
    uFace: { value: THREE.Vector4 }
    uFaceAt: { value: THREE.Vector4 }
    uMid: { value: THREE.Vector3 }
    uCalm: { value: number }
  }
  declare fill: number
  declare eyes: ReturnType<MocapBody['findEyes']>
  declare under: BodyPart
  declare side: number
  declare own: number[]
  declare actor: Actor
  declare player: Player
  declare count: number
  declare openness: (kind: string) => number
  declare hands: Group
  declare painted: PaintActor
  declare relief: WebGLRenderTarget
  declare lids: ReturnType<MocapBody['findLids']>
  declare sockets: Vector4[]
  declare swing: Swing
  declare ours: { index: Map<string, number> }
  declare inside: Xray
  declare shares: boolean
  declare skeleton: Skeleton
  declare loose: GrowStrands
  declare view: { q: Quat[] }
  declare went?: number
  declare nose: number[]
  declare gaze: Quat
  static async make(who: string, actor: Actor, player: Player, style: Outfit): Promise<MocapBody> {
    const body = new MocapBody()
    await through(body.rise(who, actor, player, style))
    return body
  }
  *rise(who: string, actor: Actor, player: Player, style: Outfit): BuildSteps {
    const { kit, renderer, quality, look } = style
    Object.assign(this, { who, actor, player, renderer, quality, kit, fill: look.fill ?? 1 })
    actor.who = who
    this.group = new THREE.Group()
    this.group.name = who
    this.shade = new THREE.Group()
    this.facing = 1
    this.side = 1
    this.hands = new THREE.Group()
    this.hands.name = 'hands'
    this.group.add(this.hands)
    this.time = 0
    this.key = ' ' + who
    this.count = actor.bones.length
    Object.assign(this, nameBones(actor.bones))
    if (look.shape && !actor.shaped) this.reshape(actor, look.shape)
    yield
    this.painted = yield* this.paint(actor, look)
    yield
    const shares = this.painted.shares
    if (!shares) throw new Error('Recorded model is missing its surface shares')
    const all = yield* splitActor(actor, quality === 'low' ? { ...look.plan, round: null } : look.plan, shares)
    this.painted.shares = undefined
    const under = all.find((p) => p.kind === 'under')
    if (!under) throw new Error('Recorded model is missing its base mesh')
    this.under = under
    this.parts = all.filter((p) => p !== this.under)
    yield
    this.relief = yield* bakeActor(
      renderer,
      this.parts,
      ['armR', 'foreR', 'handR', 'thighR', 'shinR', 'footR', 'root', 'chest', 'neck', 'head'].map(
        (n) => actor.bones[requiredJoint(actor.index, jointOf(n))].p,
      ),
      {
        normal: this.painted.normal,
        zone: this.painted.zone,
        mask: this.painted.mask,
        green: look.green,
        relief: look.relief,
        size: quality === 'low' ? 1024 : (look.size ?? 2048),
      },
    )
    const closed = new Set<ImageBitmap>()
    const usedNormal = this.painted.normal
    if (usedNormal) {
      put(usedNormal, closed)
      this.painted.normal = null
    }
    for (const p of actor.parts) {
      for (const t of [p.src.emissiveMap, p.src.aoMap, p.src.alphaMap])
        if (t && t !== this.painted.glow && t !== usedNormal) put(t, closed)
      p.geometry.dispose()
      p.src.dispose()
    }
    actor.parts.length = 0
    for (const p of this.parts)
      Object.assign(p, {
        map: this.painted.map,
        normalMap: this.relief.texture,
        orm: this.painted.orm,
        mask: this.painted.mask,
      })
    yield
    yield* this.loosen(look)
    yield
    yield* this.mend(look)
    yield
    this.lamps = Lamps.of(renderer, quality)
    this.eyes = this.findEyes()
    this.lids = this.findLids()
    yield
    const mouth = yield* faceOf(this.parts, this.eyes, this.lids, requiredJoint(this.index, 'Head'), who)
    if (mouth) this.parts.push(mouth)
    this.sockets = socketsOf(this.eyes)
    this.mouth = { value: 0.35 }
    this.pupil = { value: 0.34 }
    this.lid = { value: 0 }
    yield
    const home = this.hanging()
    this.joints = new Joints(this.bones, this.index)
    this.swing = new Swing(this, look.swing)
    const n = this.bones.length
    this.pose = new Float32Array(n * 4 * 4)
    this.P = this.bones.map((b): Vec3 => [...b.p])
    this.D = this.bones.map(() => Q0)
    this.tPose = new THREE.DataTexture(this.pose, n, 4, THREE.RGBAFormat, THREE.FloatType)
    this.tPose.needsUpdate = true
    this.flesh = new Flesh(this.ours, this.bones, this.index, home)
    this.u = {
      ...bodyUniforms(this.tPose, this.flesh.swell, () => this.lamps.points),
      uRimCol: {
        value: (
          look.rim || [
            [1.15, 1.45, 1.9],
            [2.3, 1.25, 0.62],
          ]
        ).map((c) => new THREE.Vector3(...c)),
      },
      tZone: { value: this.painted.zone },
      tGlow: { value: this.painted.glow || kit.black },
      uOwn2: { value: new THREE.Vector4(look.glow ?? 0, 0, 0, 0) },
      uBlush: { value: this.blush() },
      uKin: { value: new THREE.Vector4(look.sock ?? 0.3, look.sure ?? 0, look.mane ? 1 : 0, look.apart ? 1 : 0) },
      uGrimy: { value: new THREE.Vector3(...(look.soot ?? [1, 0.45, 0.66])) },
      uPour: { value: new THREE.Vector3(...LAYOUT.pour.hit) },
      uBrim: { value: new THREE.Vector3(...(look.edge || [0.1, 0.2, 3])) },
      uFront: { value: new THREE.Vector4(...(look.front || [0.75, 0.5, 0.7, 1.6])) },
      uFace: { value: new THREE.Vector4() },
      uFaceAt: {
        value: mouth
          ? new THREE.Vector4(
              this.eyes[0].mid[1],
              (this.eyes[0].mid[2] + this.eyes[1].mid[2]) / 2,
              Math.abs(this.eyes[0].mid[2] - this.eyes[1].mid[2]) / 2,
              1,
            )
          : new THREE.Vector4(0, 0, 1, 0),
      },
      uMid: { value: new THREE.Vector3(0, 1.3, 0) },
      uCalm: { value: 1 },
    }
    this.flesh.u = this.u
    this.wounds = new Hurt(this, kit, renderer, quality)
    this.fire = new Burn(this)
    this.inside = new Xray(insideOf(this, home))
    this.craft = new Craft(this, (kind) => !look.apart || kind !== 'cloth', !look.apart)
    this.extras = [
      { glsl: style.glsl },
      this.wounds,
      this.craft.lit,
      { glsl: style.after },
      this.fire,
      this.craft,
      this.inside,
      { glsl: CUTS, u: { uCutOn: { value: 0 } } },
    ]
    for (const e of this.extras) Object.assign(this.u, e.u)
    this.shares = !look.apart
    this.openness = (kind: string) => (who === 'mako' && kind === 'cloth' ? 0.35 : 0.9)
    this.skeleton = this.makeSkeleton()
    this.skeleton.computeBoneTexture()
    yield
    yield* this.flesh.marking(this.under)
    steady(who, this)
    this.joints.share(this.under)
    for (const part of this.parts) {
      yield
      yield* this.flesh.marking(part)
    }
    yield
    this.meshes = []
    if (quality === 'low') yield simplifierReady()
    for (const part of this.parts) {
      yield
      if (quality === 'low') lighten(part)
      this.joints.share(part)
      this.swing.share(part)
      if (part.kind === 'metal') {
        const f = part.geometry.attributes.flesh.array
        for (let i = 1; i < f.length; i += 4) f[i] = 0
      }
      const material = dress(part, this, kit, quality, look.look)
      material.alphaToCoverage = false
      solid(material, quality === 'low' && part.kind !== 'hair')
      if (part.kind === 'cloth') material.side = THREE.DoubleSide
      this.meshes.push(this.bindPart(part, material, this.skeleton))
    }
    this.ground = new Ground(this)
    this.act = new Face(this.parts, who.charCodeAt(0) * 7 + 3, look.moods)
    this.act.has = this.lids.some(Boolean)
    if (look.level) {
      this.act.fit(this.lids)
      if (this.act.room && look.level !== true) this.act.room[1] -= look.level
    }
    this.lamps.add(this)
    this.reset()
  }
  override *ripen(): Generator<undefined, void, unknown> {
    yield* this.player.ripen()
    yield* super.ripen()
  }
  charge(full: number, dt: number): void {
    const o = this.u.uOwn2.value
    o.y += (full - o.y) * Math.min(1, dt * 5)
  }
  peek(expression?: string): void {
    this.debug = expression
    this.key = ' ' + this.who + (expression || '')
    for (const m of this.meshes) m.material.needsUpdate = true
  }

  *loosen({ strands }: Look): BuildSteps {
    const part = this.parts.find((p) => p.kind === 'hair')
    if (!part || !strands || this.quality === 'low') return
    const { target } = this.painted,
      size = target.width,
      data = yield* bytes(this.renderer, target, size, 2),
      joint = requiredJoint(this.index, 'Head')
    yield
    this.loose = growStrands(part, { data, size }, this.bones[joint].p, { ...strands, joint })
  }
  *mend({ seams }: Look): BuildSteps {
    const part = this.parts.find((p) => p.kind === 'skin')
    if (!part || !seams) return
    const { target } = this.painted,
      size = target.width,
      data = yield* bytes(this.renderer, target, size)
    yield
    part.geometry.setAttribute('mend', new THREE.BufferAttribute(mendSeams(part, { data, size }), 3))
  }
  reshape(actor: Actor, shape: NonNullable<Look['shape']>): void {
    const i = requiredJoint(this.index, 'Head'),
      h = this.bones[i].p
    actor.shaped = true
    for (const { geometry: g } of actor.parts) {
      const P = g.attributes.position,
        N = g.attributes.normal,
        si = g.attributes.skinIndex,
        sw = g.attributes.skinWeight,
        uv = g.attributes.uv
      for (let k = 0; k < P.count; k++) {
        let w = 0
        for (let j = 0; j < 4; j++) if (si.getComponent(k, j) === i) w += sw.getComponent(k, j)
        if (w < 0.3) continue
        const p = shape(
          [P.getX(k) - h[0], P.getY(k) - h[1], P.getZ(k) - h[2]],
          [N.getX(k), N.getY(k), N.getZ(k)],
          uv.getX(k) * 1400,
          uv.getY(k) * 1400,
        )
        P.setXYZ(k, p[0] + h[0], p[1] + h[1], p[2] + h[2])
      }
    }
  }
  *paint(actor: Actor, look: Look): BuildSteps<PaintActor> {
    const best = actor.parts.find((p) => p.src.map && (p.src.transparent || p.src.alphaTest > 0)) || actor.parts[0],
      s = best.src,
      out = yield* paintActor(
        this.renderer,
        {
          map: s.map,
          spec: s instanceof THREE.MeshPhysicalMaterial ? s.specularColorMap || s.specularIntensityMap : null,
          gloss: s.roughnessMap,
          normal: s.normalMap,
          glow: s.emissiveMap,
        },
        look.recipe,
        { size: this.quality === 'low' ? 1024 : (look.size ?? 2048), green: look.green, tools: look.tools },
      )
    for (const p of actor.parts)
      for (const t of [
        p.src.map,
        ...(p.src instanceof THREE.MeshPhysicalMaterial ? [p.src.specularColorMap, p.src.specularIntensityMap] : []),
        p.src.roughnessMap,
        p.src.metalnessMap,
        p.src.normalMap,
      ])
        if (t && t !== out.glow && t !== s.normalMap) put(t)
    return out
  }
  hanging(): Pick<MocapBody, 'P' | 'D'> {
    const B = this.bones,
      H = B.map(() => Q0),
      at = (n: string) => requiredJoint(this.index, n),
      down = [0, -1, 0]
    for (const [e, s] of [
      ['_r', 1],
      ['_l', -1],
    ] as const) {
      const q = qx((s * Math.PI) / 2),
        way = (a: string, b: string) => unit(sub(B[at(b + e)].p, B[at(a + e)].p)),
        hang = (a: string, b: string, base: Quat) => qmul(turnTo(rot(base, way(a, b)), down), base),
        arm = hang('upperarm', 'lowerarm', q),
        fore = hang('lowerarm', 'hand', q),
        hand = hang('hand', 'middle_01', q)
      B.forEach((b, i) => {
        if (!b.name.endsWith(e)) return
        const n = b.name.slice(0, -2)
        if (n === 'upperarm') H[i] = arm
        else if (n === 'lowerarm') H[i] = fore
        else if (/^(hand|thumb|index|middle|ring|pinky)/.test(n)) H[i] = hand
        else if (n === 'thigh') H[i] = hang('thigh', 'calf', Q0)
        else if (n === 'calf') H[i] = hang('calf', 'foot', Q0)
      })
    }
    const P = B.map((b): Vec3 => [...b.p])
    B.forEach((b, i) => {
      if (b.up >= 0) P[i] = add(P[b.up], rot(H[b.up], sub(b.p, B[b.up].p)))
    })
    const names = [
        'root',
        'chest',
        ...['R', 'L'].flatMap((s) => ['arm', 'fore', 'hand', 'middle2', 'thigh', 'shin', 'foot'].map((n) => n + s)),
      ],
      own = names.map((n) => requiredJoint(this.actor.index, jointOf(n)))
    this.ours = { index: new Map(names.map((n, i) => [n, i])) }
    this.back = own.map((i) => qinv(H[i]))
    this.own = own
    this.view = { q: own.map(() => Q0) }
    return { P, D: H }
  }
  blush(): Vector4[] {
    const at = (n: string) => this.bones[requiredJoint(this.actor.index, jointOf(n))].p,
      head = at('head'),
      out = BLUSH.map(([n, o, r]) => {
        const p = add(at(n), o)
        return new THREE.Vector4(p[0], p[1], p[2], 1 / (r * r))
      })
    let tip = null
    const skin = this.parts.find((p) => p.kind === 'skin')
    if (skin) {
      const p = skin.geometry.attributes.position.array
      for (let i = 0; i < p.length; i += 3)
        if (
          Math.abs(p[i + 2] - head[2]) < 0.012 &&
          p[i + 1] > head[1] - 0.02 &&
          p[i + 1] < head[1] + 0.12 &&
          (!tip || p[i] > tip[0])
        )
          tip = [p[i], p[i + 1], p[i + 2]]
    }
    tip ||= add(head, [0.1, 0.05, 0])
    this.nose = tip
    for (const s of [1, -1])
      out.push(new THREE.Vector4(tip[0] - 0.03, tip[1] - 0.004, tip[2] + 0.032 * s, 1 / 0.024 ** 2))
    return out
  }
  findEyes(): JointEye[] {
    const out = [],
      head = requiredJoint(this.index, 'Head')
    this.gaze = Q0
    for (const part of this.parts.filter((p) => p.kind === 'eyes')) {
      const a = part.geometry.attributes,
        p = a.position.array,
        n = p.length / 3,
        mid = this.bones[head].p[2]
      for (const s of [1, -1]) {
        const own: number[] = []
        for (let i = 0; i < n; i++) if ((p[i * 3 + 2] - mid) * s > 0) own.push(i)
        if (!own.length) continue
        const b = ball(p, own),
          k = this.bones.length
        this.bones.push({ name: s > 0 ? 'eyeR' : 'eyeL', up: head, p: b.mid, q: Q0, ours: 'head', eye: true })
        this.index.set(s > 0 ? 'eyeR' : 'eyeL', k)
        const eye = { k, ...b }
        out.push(eye)
        this.bindEye(part, own, eye)
      }
    }
    return out
  }

  findLids(): (Lids | null)[] {
    if (!this.eyes.length) return []
    const m = this.eyes.map((e) => e.mid),
      lo = [0, 1, 2].map((c) => Math.min(...m.map((x) => x[c])) - 0.05),
      hi = [0, 1, 2].map((c) => Math.max(...m.map((x) => x[c])) + 0.05)
    const face = skinOf(
      this.parts
        .filter((p) => p.kind !== 'eyes' && p.kind !== 'hair')
        .map((p) => ({ kind: 'skin', geometry: p.geometry })),
      lo,
      hi,
    )
    return this.eyes.map((e) => lidsOf(face, e))
  }

  follow(): void {
    const { P, D, bones: B, player } = this
    if (this.side < 0) turned(player, P, D)
    else
      for (let i = 0; i < this.count; i++) {
        P[i] = player.P[i]
        D[i] = player.D[i]
      }
    for (const { k } of this.eyes) {
      const b = B[k]
      P[k] = add(P[b.up], rot(D[b.up], sub(b.p, B[b.up].p)))
      D[k] = qmul(D[b.up], this.act ? this.act.gaze : Q0)
    }
    this.joints.solve(P, D)
    this.swing.show(P, D)
  }
  send(): void {
    this.writePose(this.skeleton, true)
    this.tPose.needsUpdate = true
    if (this.skeleton.boneTexture) this.skeleton.boneTexture.needsUpdate = true
    this.ground?.update()
  }
  setPose(_rig: Player['rig'], side: number, dt = 0): void {
    const old = this.side !== side && !this.swing.empty ? this.P.map((p): Vec3 => [...p]) : null
    this.side = side
    this.hands.scale.x = side
    this.follow()
    if (old) {
      this.swing.turn(this.P, this.D, old)
      this.swing.show(this.P, this.D)
    }
    this.own.forEach((i, k) => {
      this.view.q[k] = qmul(this.D[i], this.back[k])
    })
    this.flesh.tense(this.view, dt)
    this.u.uWork.value.set(this.flesh.work)
    this.send()
  }
  *marks(): Generator<Vec3, void, unknown> {
    for (const n of MARKS) {
      const p = this.P[requiredJoint(this.actor.index, jointOf(n))]
      yield this.out([p[0], p[1] + (n === 'head' ? 0.2 : 0), p[2]])
    }
  }
  out([a, y, z]: Vec3): Vec3 {
    const g = this.group.position,
      h = this.group.rotation.y,
      x = a * this.facing
    if (!h) return [x + g.x, y + g.y, z + g.z]
    const c = Math.cos(h),
      s = Math.sin(h)
    return [x * c + z * s + g.x, y + g.y, z * c - x * s + g.z]
  }
  put(x: number): void {
    this.group.position.x = x
  }
  where(bone: string, off: number[] = [0, 0, 0]): Vec3 {
    const i = this.joint(bone)
    if (i === undefined) throw new Error(`${this.who} has no bone ${bone}`)
    return this.out(add(this.P[i], rot(this.D[i], this.side < 0 ? [off[0], off[1], -off[2]] : off)))
  }
  joint(bone: string): number | undefined {
    const i = this.actor.index.get(jointOf(bone)) ?? this.index.get(bone)
    return this.side < 0 && i !== undefined ? (this.player.pair[i] ?? i) : i
  }
  named(bone: string): string {
    return this.side < 0 ? bone.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) : bone
  }
  aim(): number[] {
    if (!this.target || this.group.rotation.y) return [0, 0]
    const [turn, lift] = this.gazeAt(this.target),
      k = 1 - smooth(0.55, 1.15, Math.abs(turn))
    return [0.3 * Math.tanh(turn / 0.3) * k, 0.1 * Math.tanh(lift / 0.1) * k]
  }
  light(options: Lighting = {}): void {
    this.u.uMid.value.set(...this.where('chest'))
    illuminate(this, options, this.fill)
  }
  update(dt: number, real = dt): void {
    this.expression(real)
    {
      const x = this.act.x
      this.u.uFace.value.set(x.brow_down, Math.max(x.snarl, x.mouth_wide * 0.8, x.smile * 0.8), x.brow_up, x.jaw)
    }
    this.follow()
    this.swing.update(this.P, this.D, dt, real, this.went ?? this.group.position.x, this.facing)
    this.finish(dt, real, this.side)
  }
  hide(names: string[] = []): void {
    const set = new Set(names.map((n) => this.joint(n)))
    this.hideBranch((b) => set.has(b))
  }
  xray(...a: Parameters<Xray['set']>): void {
    const [amount, bone] = a
    this.inside.set(amount, typeof bone === 'string' ? this.named(bone) : bone)
  }
  crack(...a: Parameters<Xray['crack']>): void {
    const [name, amount, at] = a
    this.inside.crack(this.named(name), amount, at)
  }
  reset({ keep = false }: { keep?: boolean } = {}): void {
    this.act.reset()
    this.flesh.fast = {}
    this.soak(0)
    if (!keep) this.sweat(0.12)
    this.hide([])
    this.flesh.still()
    this.swing.still()
    this.follow()
    this.send()
    for (const e of this.extras) e.reset?.(keep)
  }
  dispose(): void {
    this.release()
    this.under?.geometry.dispose()
    this.painted.target.dispose()
    this.relief.dispose()
    if (this.painted.glow) put(this.painted.glow)
    for (const p of this.parts) if (p.tooth && p.map) put(p.map)
    this.tPose.dispose()
    this.skeleton.dispose()
  }
}
