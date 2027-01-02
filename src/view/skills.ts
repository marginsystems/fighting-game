import type { EventMap } from '../events.ts'
import type { Fighter } from '../sim/fighter.ts'
import type { Events } from '../events.ts'
import type {
  DataTexture,
  Group,
  Skeleton,
  Scene,
  Vector4,
  MeshPhysicalMaterial,
  Material,
  SkinnedMesh,
  BufferGeometry,
} from 'three'
import type { CastMember, RecordedMember, FreeMember, MageMember } from '../fighter/cast.ts'
import type { Vec3 } from '../math.ts'
import type { Fx } from '../fx/index.ts'
import type { SceneOverrides } from '../cinema/overrides.ts'
import type { CameraTarget } from './camera.ts'
import type { LiveDrop } from '../sim/types.ts'
import { materialDefines, uniforms } from '../fighter/shared/uniforms.ts'
import type { ClipChoice } from '../anim/choose.ts'
import type { Choose } from '../anim/mocap/choose.ts'
import type { Match } from '../sim/match.ts'
import * as THREE from 'three'
import { bodyMesh } from '../geometry.ts'
import { FIGHTERS } from '../sim/moves.ts'
import { away, comesOut } from '../sim/fighter.ts'
import { mixes, solid } from '../fighter/shared/materials.ts'
import { caster } from '../fighter/shared/lamps.ts'
import { harden, SHARDS } from '../fighter/shared/craft.ts'
import { clamp, lerp, smooth } from '../math.ts'

export const ashAt = (f: Fighter, t: number): number => {
  const gone = f.state === 'attack' && f.def?.gone
  return gone ? clamp(t < gone[1] ? (t - gone[0]) / FADE + 1 : 1 - (t - gone[1]) / BACK) : 0
}
type Choice = Choose | ClipChoice

export function pick(h: CastMember, f: Fighter, a: number, df: number, foe: Fighter, stop: number): Choice {
  if (h.mocap) return h.choose(h, f, a, df, foe, stop)
  if (h.tape) return h.choose(h, f, a, df, foe, stop)
  return h.choose(h, f, a, df)
}

export function second<T extends Choice>(p: T, f: Fighter, clips?: Record<string, unknown>): T {
  const d = f.state === 'attack' && f.def
  if (!d) return p
  const at = d.statue?.at ?? (d.shots[1] ? d.shots[0].at + 1 : 99)
  if (f.f > at && clips?.[p.name + 'go']) {
    p.name += 'go'
    p.key += 'go'
    p.blend = d.statue ? 3.5 : 9
  }
  return p
}
const FADE = 9,
  BACK = 6,
  ARRIVE = 20,
  PIECES = 0.95,
  PARK = -40

export const leaves = (id: string | number): boolean => Object.values(FIGHTERS[id]?.moves || {}).some((d) => d.statue)

type StoneBody = (RecordedMember | FreeMember)['body']
type Double = SkinnedMesh<BufferGeometry, MeshPhysicalMaterial>
type StoneUniforms = Pick<StoneBody['u'], 'uPose' | 'uSwell' | 'uWork' | 'uWaveAt' | 'uWet' | 'uSweat'> &
  Record<'uMid' | 'uBreak', THREE.IUniform<THREE.Vector3>> &
  Record<'uAsh' | 'uStone', THREE.IUniform<THREE.Vector2>>
class Statue {
  declare readonly body: StoneBody
  declare readonly pose: Float32Array
  readonly meshes: Double[] = []
  private readonly sources = new Map<Double, SkinnedMesh>()
  private readonly casters: THREE.ShaderMaterial[] = []
  private points: Vec3[] = []
  declare private rock?: boolean
  declare readonly u: StoneUniforms
  rich = false
  x = 0
  declare tPose: DataTexture
  declare group: Group
  declare shade: Group
  declare on: boolean
  declare drawn: number
  declare age: number
  declare off: number
  declare skeleton: Skeleton
  declare broken: number
  constructor(body: StoneBody, scene: Scene, quality: string) {
    const n = body.bones.length,
      own = (o: Vector4[]) => o.map((m) => m.clone().multiplyScalar(0))
    this.body = body
    this.pose = new Float32Array(body.pose.length)
    this.tPose = new THREE.DataTexture(this.pose, n, 4, THREE.RGBAFormat, THREE.FloatType)
    this.tPose.needsUpdate = true
    this.u = {
      uPose: { value: this.tPose },
      uSwell: { value: body.u.uSwell.value.slice() },
      uWork: { value: body.u.uWork.value.slice() },
      uWaveAt: { value: own(body.u.uWaveAt.value) },
      uWet: { value: 0 },
      uSweat: { value: 0 },
      uMid: { value: new THREE.Vector3(0, 1.3, 0) },
      uAsh: { value: new THREE.Vector2(0, 1) },
      uStone: { value: new THREE.Vector2(0, 1.7) },
      uBreak: { value: new THREE.Vector3(0, 0, 1) },
    }
    this.group = new THREE.Group()
    this.group.name = 'statue of ' + body.who
    this.shade = new THREE.Group()
    this.on = false
    this.drawn = 0
    this.age = 0
    this.off = 0
    const joints = body.bones.map(() => new THREE.Bone())
    this.skeleton = new THREE.Skeleton(
      joints,
      joints.map(() => new THREE.Matrix4()),
    )
    this.skeleton.update = () => {}
    this.skeleton.computeBoneTexture()
    body.meshes.forEach((m, i) => {
      const part = body.parts[i],
        base = m.material
      if (('grown' in part && part.grown) || part.kind === 'teeth') return
      const c = solid(
        new THREE.MeshPhysicalMaterial({ side: base.side, transparent: base.transparent, depthWrite: base.depthWrite }),
        mixes(base),
      )
      c.name = base.name
      const defines = { ...materialDefines(base) }
      delete defines.BURN
      Object.assign(c, { defines })
      c.shadowSide = base.shadowSide
      c.forceSinglePass = base.forceSinglePass
      c.onBeforeCompile = (s, r) => {
        base.onBeforeCompile(s, r)
        Object.assign(s.uniforms, this.u)
      }
      c.customProgramCacheKey = () => base.customProgramCacheKey.call(c)
      const original: unknown = base.userData.u
      const o = bodyMesh(part.geometry, c),
        u = { ...(uniforms(original) ? original : {}), ...this.u }
      o.name = 'statue ' + m.name
      if (m.morphTargetInfluences) {
        o.morphTargetInfluences = m.morphTargetInfluences.slice()
        o.morphTargetDictionary = m.morphTargetDictionary
      }
      o.bindMode = 'detached'
      o.bind(this.skeleton, new THREE.Matrix4())
      o.frustumCulled = false
      o.receiveShadow = true
      o.castShadow = false
      this.sources.set(o, m)
      if (m.castShadow) o.customDepthMaterial = caster(u, part.kind, true, SHARDS)
      if (quality === 'low') o.layers.set(3)
      o.onBeforeRender = () => {
        if (c.envMap !== base.envMap) {
          c.envMap = base.envMap
          c.envMapIntensity = base.envMapIntensity
          c.needsUpdate = true
        }
      }
      if (m.userData.casts) {
        const k = new THREE.Mesh(part.geometry, caster(u, part.kind, false, SHARDS))
        k.material.side = THREE.DoubleSide
        k.visible = false
        k.frustumCulled = false
        k.morphTargetInfluences = o.morphTargetInfluences
        k.morphTargetDictionary = o.morphTargetDictionary
        this.casters.push(k.material)
        this.shade.add(k)
      }
      this.group.add(o)
      this.meshes.push(o)
    })
    const last = this.meshes.at(-1)
    if (last)
      last.onAfterRender = () => {
        this.drawn++
      }
    this.group.position.y = PARK
    this.copy()
    scene.add(this.group)
    body.lamps.add(this)
  }
  dress(rich: boolean): void {
    if (this.rich === rich || this.on) return
    this.rich = rich
    this.drawn = 0
    this.throws(rich)
  }
  shadows(): Material[] {
    const all: Material[] = [...this.casters]
    for (const m of this.meshes) if (m.customDepthMaterial) all.push(m.customDepthMaterial)
    return all
  }
  throws(on: boolean): void {
    for (const c of this.shade.children) c.visible = on
    for (const m of this.meshes) m.castShadow = on && !!this.sources.get(m)?.castShadow
  }
  wear(): void {
    const rock = this.rich && (!this.on || this.u.uStone.value.x >= 0.5)
    if (this.rock === rock) return
    this.rock = rock
    for (const m of this.meshes) harden(m.material, rock)
  }
  copy(): void {
    const { body } = this
    this.pose.set(body.pose)
    this.tPose.needsUpdate = true
    const skeleton = 'plainBones' in body ? body.plainBones : body.skeleton
    this.skeleton.boneMatrices.set(skeleton.boneMatrices)
    if (this.skeleton.boneTexture) this.skeleton.boneTexture.needsUpdate = true
    this.u.uSwell.value.set(body.u.uSwell.value)
    this.u.uWork.value.set(body.u.uWork.value)
    for (const o of this.meshes) {
      const from = this.sources.get(o)?.morphTargetInfluences
      if (from && o.morphTargetInfluences) for (let i = 0; i < from.length; i++) o.morphTargetInfluences[i] = from[i]
    }
    this.points = [...body.marks()].map((p) => [p[0] - body.group.position.x, p[1], p[2]])
  }
  raise(s: Pick<EventMap['statue'], 'x'>): void {
    this.copy()
    const { group } = this.body
    this.on = true
    this.broken = -1
    this.age = 0
    this.x = s.x
    this.off = clamp(group.position.x - s.x, -0.3, 0.3)
    this.group.scale.x = group.scale.x
    this.group.position.set(s.x + this.off, 0, group.position.z)
    this.u.uStone.value.x = 0
    this.u.uBreak.value.set(0, 0, 1)
    this.u.uMid.value.set(s.x, 1.3, 0)
  }
  shatter(dir: number, p: number): void {
    if (!this.on || this.broken >= 0) return
    if (!this.rich) return this.hide()
    this.broken = 0
    this.u.uStone.value.x = 1
    this.u.uBreak.value.set(1e-3, dir * this.group.scale.x, p)
  }
  update(dt: number, real: number): void {
    this.step(dt, real)
    this.wear()
  }
  step(dt: number, real: number): void {
    if (!this.on) {
      this.group.visible = this.drawn < 3
      this.group.position.y = PARK
      return
    }
    this.group.visible = true
    this.age += dt
    this.off *= Math.exp(-dt * 9)
    this.group.position.x = this.x + this.off
    this.group.position.y = 0
    if (this.broken < 0) {
      this.u.uStone.value.x = clamp(this.age / 0.2)
      return
    }
    this.broken += dt || real * 0.1
    this.u.uBreak.value.x = Math.max(1e-3, this.broken)
    if (this.broken > PIECES) this.hide()
  }
  hide(): void {
    this.on = false
    this.broken = -1
    this.group.position.y = PARK
    this.group.visible = this.drawn < 3
  }
  *marks(): Generator<Vec3> {
    if (this.on) for (const p of this.points) yield [p[0] + this.group.position.x, p[1], p[2]]
  }
  dispose(): void {
    this.body.lamps.remove(this)
    this.group.removeFromParent()
    for (const m of this.meshes) {
      m.material.dispose()
      m.customDepthMaterial?.dispose()
    }
    for (const material of this.casters) material.dispose()
    this.tPose.dispose()
    this.skeleton.dispose()
  }
}

interface Condition {
  x: number | null
  stone: number
  was: boolean
  ash: number
  still: Choice | null

  gone?: boolean
}
interface SkillActor extends Pick<CastMember, 'id' | 'bone'> {
  anim: Pick<CastMember['anim'], 'clips'>
  body: StoneBody | Pick<MageMember['body'], 'group' | 'craft'>
}
interface StageCast {
  scene: Scene
  fx: Fx
  cast: SkillActor[]
  quality: string
}

type Falling = Pick<LiveDrop, 'id' | 'x' | 'y' | 'k' | 'fall' | 'wide' | 'hot'> & { age: number }

interface Follow {
  since: number
  left?: number | null
  lag?: number | null
  seen?: number | null
}
export class SkillCamera {
  private readonly eye: [CameraTarget, CameraTarget] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ]
  private readonly one: Follow[] = [{ since: 0 }, { since: 0 }]
  reset(): void {
    for (const o of this.one) {
      o.left = null
      o.seen = null
      o.lag = null
      o.since = 0
    }
  }
  eyes(m: Match, a: number, spots: CameraTarget[]): [CameraTarget, CameraTarget] {
    const now = m.tick + a
    for (let i = 0; i < 2; i++) {
      const f = m.f[i],
        o = this.one[i],
        e = this.eye[i],
        s = spots[i],
        g = f.def?.gone
      Object.assign(e, s)
      if (g && away(f)) {
        e.x = lerp(o.left ?? s.x, comesOut(f, m.f[1 - i]), smooth(g[0], g[1], lerp(f.pf, f.f, a)))
        o.seen = e.x
        o.lag = null
        continue
      }
      if (o.seen != null) {
        o.lag = o.seen - s.x
        o.since = now
        o.seen = null
      }
      o.left = s.x
      if (o.lag) {
        const k = 1 - smooth(0, ARRIVE, now - o.since)
        if (k > 0) e.x += o.lag * k
        else o.lag = null
      }
    }
    return this.eye
  }
}
export class Skills {
  declare private readonly scene: Scene
  declare private readonly fx: Fx
  declare private readonly cast: SkillActor[]
  declare private readonly quality: string
  private readonly held: Falling[] = []
  private readonly camera = new SkillCamera()
  private readonly of: (SkillActor | null)[] = [null, null]
  private readonly one: Condition[] = [0, 1].map(() => ({
    x: null,
    stone: 0,
    was: false,
    ash: 0,
    still: null,
  }))
  private readonly raised: (EventMap['statue'] | null)[] = [null, null]
  readonly statue: (Statue | null)[] = [null, null]
  private trod = 0
  constructor({ scene, fx, cast, quality }: StageCast) {
    this.scene = scene
    this.fx = fx
    this.cast = cast
    this.quality = quality
  }
  listen(events: Events): void {
    const { craft } = this.fx,
      where = (i: number) => this.cast[i]?.bone ?? (() => undefined)
    events.on('vanish', (e) => craft.vanish(where(e.side), e.dir, e.hot))
    events.on('appear', (e) => craft.appear(e.x, e.dir, e.hot))
    events.on('statue', (e) => {
      this.raised[e.side] = e
      craft.statue(e.x, e.face)
    })
    events.on('chip', (e) => craft.chip(e.x, e.y, e.dir))
    events.on('crumble', (e) => {
      const s = this.statue[e.side],
        struck = /^(body|touched|shot|own)$/.test(e.why),
        dir = e.why === 'time' || e.why === 'end' ? 0 : -e.face
      if (this.raised[e.side]) this.raised[e.side] = null
      if (e.why !== 'old') s?.shatter(dir, struck ? 1.1 : 0.35)
      craft.crumble(e.x, dir, struck ? 1.1 : 0.35, struck)
    })
    events.on('drop', (e) => this.fx.forge.loose(e.side, e.x))
    events.on('crash', (e) => this.fx.forge.crash(e))
    events.on('haul', (e) => this.fx.deck.pull(e.side, e.x, e.face, e.reach, e.hot))
    events.on('tow', (e) => this.fx.deck.tow(e.side, e.from, e.by))
    events.on('swing', (e) => this.fx.casts?.(e.side, FIGHTERS[e.kit]?.moves[e.id]?.shots[0]))
    events.on('grow', (e) => {
      const { [e.id]: m, bS } = FIGHTERS[e.kit].moves,
        s = m.shots[0]
      if (bS.keep) this.fx.casts?.(e.side, s, bS.keep[0] / s.at)
    })
    events.on('coals', (e) => this.fx.coals.lay(e.side, e))
    events.on('scorch', (e) => {
      this.fx.coals.scorch(e)
      this.trod = e.x
    })
    events.on('quench', (e) => this.fx.coals.quench(e.side, e.why, this.trod))
    events.on('petrify', (e) => craft.crust(where(e.side), 0, 0))
    events.on('hit', (e) => {
      if (e.stone) craft.crust(where(e.side), 0.9, e.dir || 1)
    })
  }
  pose(i: number, f: Fighter, choose: () => Choice): Choice {
    const o = this.one[i]
    if (!f.stone || !o.still) {
      return second((o.still = choose()), f, this.cast[i].anim.clips)
    }
    o.still.y = lerp(f.prevY, f.y, 1)
    o.still.reactionStep = 0
    return o.still
  }
  eyes(m: Match, a: number, spots: CameraTarget[]): [CameraTarget, CameraTarget] {
    return this.camera.eyes(m, a, spots)
  }
  update(m: Match, a: number, dt: number, real: number, over: SceneOverrides): void {
    if (!over[0]) this.crane(m, a, dt)
    this.cast.forEach((h, i) => {
      if (this.of[i] !== h) {
        this.of[i] = h
        this.statue[i]?.dispose()
        this.statue[i] =
          'parts' in h.body && h.body.craft && leaves(h.id) ? new Statue(h.body, this.scene, this.quality) : null
        Object.assign(this.one[i], { x: null, stone: 0, was: false, still: null })
      }
      const f = m.f[i],
        o = this.one[i],
        s = this.statue[i],
        { body } = h,
        clip = over[i],
        tape = clip?.tape ? clip : null,
        scene = clip && !tape
      s?.dress(!!body.craft?.ready)
      if (this.raised[i] && !over[i]) {
        s?.raise(this.raised[i])
        this.raised[i] = null
      }
      s?.update(over[i] && !tape ? 0 : dt, real)
      const gone = !over[i] && f.state === 'attack' && f.def?.gone,
        t = gone ? lerp(f.pf, f.f, a) : 0,
        ash = gone ? ashAt(f, t) : 0,
        jump = o.x !== null && Math.abs(f.x - o.x) > 0.5
      o.x = f.x
      const hidden = tape ? tape.gone : !clip && (away(f) || (!!gone && jump))
      if (hidden !== o.gone) body.group.visible = !hidden
      if ('shade' in body && body.shade) body.shade.visible = body.group.visible && (tape ? tape.craft[0] : ash) < 0.5
      o.gone = hidden
      if (gone && !hidden && ash > 0 && dt > 0) this.fx.craft.ashes(h.bone, dt, 1 - ash, t > gone[0], f.face)
      const to = !over[i] && f.stone ? 1 : 0
      if (o.was && !f.stone && !over[i] && f.state !== 'hit' && f.state !== 'float') this.fx.craft.crust(h.bone, 0, 0)
      o.was = f.stone
      o.stone = scene ? 0 : to ? Math.min(1, o.stone + (real || 0) * 7) : Math.max(0, o.stone - (real || 0) * 4.5)
      o.ash = tape ? tape.craft[0] : ash
      const k = tape ? tape.craft[1] : o.stone
      body.craft?.ash(o.ash, 1)
      body.craft?.stone(k)
    })
  }
  crane(m: Match, a: number, dt: number): void {
    const { forge } = this.fx
    m.f.forEach((f, i) => {
      const d = f.state === 'attack' && f.def?.drops
      if (d && d.length && f.f >= d[0].mark - 3 && f.f < d[d.length - 1].at + 5) this.fx.haul(i, this.cast[i].bone)
    })
    m.f.forEach((f, i) => {
      const h = f.state === 'attack' && f.def?.hits[0]
      if (!h || !h.haul || !f.def) return
      const t = lerp(f.pf, f.f, a)
      if (f.f < h.from) this.fx.deck.warm(i, f.x, f.face, h.box[2], clamp((t - 3) / (h.from - 4)), f.def.hot)
      else this.fx.deck.hold(i, Math.max(0, t - h.from))
    })
    m.f.forEach((f, i) => {
      const c = f.state === 'attack' && f.def?.coals
      if (!c || dt <= 0 || f.f < f.def.hits[0].from - 2 || f.f > c.at + 1) return
      const [p, q] = ['footR', 'footL'].map((n) => this.cast[i].bone(n))
      if (!p || !q) return
      this.fx.coals.strike(i, (p[0] - q[0]) * f.face > 0 ? p : q, f.face, f.def.hot, dt)
    })
    for (const s of m.coals || []) if (s) this.fx.coals.hold(s.side, Math.max(0, s.t - 1 + a))
    let n = 0
    for (const s of m.drops) {
      const q = (this.held[n++] ||= {
        id: s.id,
        x: s.x,
        y: s.y,
        k: s.k,
        age: 0,
        fall: s.fall,
        wide: s.wide,
        hot: s.hot,
      })
      q.id = s.id
      q.x = s.x
      q.y = lerp(s.prevY, s.y, a)
      q.k = s.k < 0 ? -1 : Math.max(0, s.k - 1 + a)
      q.age = s.t - 1 + a
      q.fall = s.fall
      q.wide = s.wide
      q.hot = s.hot
    }
    this.held.length = n
    forge.fall(this.held, dt)
  }
  state(i: number, to: number[]): boolean {
    const o = this.one[i]
    to[0] = o.ash
    to[1] = o.stone
    return !!o.gone
  }
  clear(): void {
    this.camera.reset()
    this.raised.fill(null)
    for (const o of this.one)
      Object.assign(o, {
        x: null,
        stone: 0,
        was: false,
        ash: 0,
        still: null,
        gone: false,
      })
    for (const s of this.statue) s?.hide()
    for (const h of this.cast) {
      h.body.group.visible = true
      h.body.craft?.reset()
    }
  }
  dispose(): void {
    for (const s of this.statue) s?.dispose()
  }
}
