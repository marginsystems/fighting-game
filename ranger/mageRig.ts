import type { Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import type { Joint } from '../src/fighter/pack.ts'
import type { SolvedPose } from '../src/anim/bones.ts'
import type { SavedPose } from '../src/anim/mocap/types.ts'
import type { MeetTarget } from '../src/anim/mocap/aim.ts'
import type { Fighter } from '../src/sim/fighter.ts'
import type { Quat, Vec3 } from '../src/math.ts'
import { clamp as unit, ease } from '../src/math.ts'
import type { WeightState } from './blow.ts'
import type { Mage } from './mageWardrobe.ts'
import { Group, Bone, Vector3 as V, Quaternion as Q } from 'three'
import { fitPack, jointName } from '../src/fighter/pack.ts'
import { boxer, driver } from './ranger.ts'
import { skeleton } from './skeleton.ts'
import { createMageMotion } from './mageMotion.ts'
import calibration from './runtime/calibration.json' with { type: 'json' }
import { Ground } from '../src/fighter/actor/ground.ts'
import { jointOf } from '../src/anim/mocap/joints.ts'
import { Balls } from '../src/anim/mocap/apart.ts'
import { Weight, Jolt, mark, lead, punchOf, kickOf } from './blow.ts'

interface Calibration {
  name: string
  matrix?: number[]
  rotation?: number[]
  translation?: number[]
  scale?: number[]
  children?: Calibration[]
}

interface JointPose {
  at: Vector3
  delta: Quaternion
}

interface NativeJoint extends JointPose {
  b: Object3D
  p: Vector3
  q: Quaternion
  turn: Quaternion
}

interface ReferenceJoint extends JointPose {
  index: number
  rest: Vector3
  inv: Quaternion
}

interface MageFrame extends SavedPose {
  L: Float32Array
  S: Float32Array
  shift: number
  x: number
  y: number
}
type Side = 'L' | 'R'
type Bend = Partial<WeightState> & { roll?: number }

const axis = new V(0, 1, 0),
  forward = new Q().setFromAxisAngle(axis, Math.PI / 2)
const lateral = new V(0, 0, 1)
const HEAD = 0.86
const BENT = 0.025,
  AIR = 0.022
const soft = (x: number, most: number) => most * Math.tanh(x / most)
const sub = (p: Vector3, q: Vector3) => p.clone().sub(q)
function reference() {
  const root = new Group(),
    joints: Joint[] = []
  function put(parent: Bone | Group, r: Calibration, up: number) {
    const bone = new Bone()
    bone.name = r.name
    if (r.matrix) bone.matrix.fromArray(r.matrix).decompose(bone.position, bone.quaternion, bone.scale)
    if (r.rotation) bone.quaternion.fromArray(r.rotation)
    if (r.translation) bone.position.fromArray(r.translation)
    if (r.scale) bone.scale.fromArray(r.scale)
    parent.add(bone)
    const i =
      joints.push({
        name: r.name,
        parent: up,
        p: bone.getWorldPosition(new V()).toArray(),
        q: bone.getWorldQuaternion(new Q()).toArray(),
      }) - 1
    for (const c of r.children || []) put(bone, c, i)
  }
  for (const r of calibration) put(root, r, -1)
  const fit = fitPack(skeleton, joints)
  return { fit, anim: boxer({ fit }, root) }
}

export type MageRig = ReturnType<typeof buildRig>
export function mageRig(mage: Mage): MageRig {
  return buildRig(mage)
}

function buildRig({ scene, bones }: Mage) {
  const { fit, anim } = reference(),
    group = new Group()
  group.add(scene)
  const scale = 1.24
  scene.scale.setScalar(scale)
  scene.quaternion.copy(forward)
  group.updateMatrixWorld(true)
  const nodes: Record<string, NativeJoint> = {},
    side: Side[] = ['L', 'R'],
    fingers = ['index', 'middle', 'ring', 'pinky', 'thumb']
  const v = new V(),
    quat = new Q(),
    back = forward.clone().invert()
  const base = scene.getObjectByName('rig')
  if (!base) throw Error('Missing native rig')
  for (const [name, b] of bones) {
    const p = b.getWorldPosition(new V()),
      q = b.getWorldQuaternion(new Q())
    nodes[name.slice(4)] = { b, p, q, at: p.clone(), turn: q.clone(), delta: new Q() }
  }
  const skull = nodes.spine006,
    strands = Object.keys(nodes).filter((k) => k.startsWith('hair') && nodes[k].b.parent === base)
  const nape = base.worldToLocal(skull.p.clone())
  for (const k of strands) nodes[k].b.position.sub(nape).multiplyScalar(HEAD).add(nape)
  for (const k of ['spine006', ...strands]) nodes[k].b.scale.setScalar(HEAD)
  group.updateMatrixWorld(true)
  const rest = new Map<Object3D, Matrix4>()
  scene.traverse((o) => rest.set(o, o.matrixWorld.clone()))
  const motion = createMageMotion(scene),
    P: Vec3[] = []
  const mapping: Record<string, ReferenceJoint> = {},
    byName = new Map<string, number>()
  for (const { name } of skeleton.bones) {
    const index = fit.index.get(jointName(name))
    if (index === undefined) throw Error('Missing calibration joint ' + name)
    mapping[name] = {
      index,
      rest: new V().fromArray(fit.rest[index].p),
      inv: new Q().fromArray(fit.rest[index].q).invert(),
      at: new V(),
      delta: new Q(),
    }
    byName.set(jointOf(name), index)
  }
  const shadow = new Ground({ group, P, actor: { index: byName } })
  const actor = driver('ranger', anim, { where: (n) => mapping[n]?.at.toArray() })
  const frame = nodes.spine
  const named = (s: string, n: string, i: number) => (n === 'thumb' ? '' : 'f_') + n + '0' + i + s
  function set(key: string, p: Vector3, d: Quaternion) {
    const o = nodes[key],
      parent = o.b.parent
    o.at.copy(p)
    o.delta.copy(d)
    o.turn.multiplyQuaternions(o.delta, o.q)
    const up = !parent || parent === base ? null : nodes[parent.name.substring(4)]
    const inv = up ? quat.copy(up.turn).invert() : back
    o.b.position.copy(p)
    if (up) o.b.position.sub(up.at)
    o.b.position.applyQuaternion(inv).multiplyScalar(1 / scale)
    o.b.quaternion.multiplyQuaternions(inv, o.turn).normalize()
  }
  const follow = (key: string, piece: NativeJoint, d = piece.delta) => {
    const p = sub(nodes[key].p, piece.p).applyQuaternion(piece.delta).add(piece.at)
    set(key, p, d)
  }
  const distance = (a: string, b: string) => nodes[a].p.distanceTo(nodes[b].p)
  function chain(s: Side, arm: boolean) {
    const n = (arm ? ['upper_arm', 'forearm', 'hand'] : ['thigh', 'shin', 'foot']).map((k) => k + s)
    const ref = (arm ? ['arm', 'fore', 'hand'] : ['thigh', 'shin', 'foot']).map((k) => mapping[k + s])
    const [a, b, e] = n
    const end = arm ? named(s, 'middle', 1) : 'toe' + s
    const dir = [sub(nodes[b].p, nodes[a].p).normalize(), sub(nodes[e].p, nodes[b].p).normalize()]
    const corr = dir.map((d, i) => new Q().setFromUnitVectors(d, sub(ref[i + 1].rest, ref[i].rest).normalize()))
    const palm = new Q()
    if (arm)
      palm.setFromUnitVectors(
        sub(nodes[end].p, nodes[e].p).normalize(),
        sub(mapping['middle1' + s].rest, ref[2].rest).normalize(),
      )
    return {
      s,
      arm,
      n,
      ref,
      end,
      tip: arm ? 1.2 : 1,
      goal: new V(),
      home: new V(),
      to: new V(),
      off: new V(),
      slip: new V(),
      count: -1,
      last: -1,
      a: distance(a, b),
      b: distance(b, e),
      dir,
      corr,
      palm,
    }
  }
  type Chain = ReturnType<typeof chain>
  const chains = side.flatMap((s) => [chain(s, true), chain(s, false)])
  let ready = 1,
    shift = 0,
    lane = 0,
    aim: { c: Chain; at: Vector3; along: number } | null = null,
    weight: WeightState | null = null,
    peak = -1
  function stance(dt: number) {
    if (actor.roams) return
    ready = unit(ready + dt * (actor.clip === 'idle' ? 5 : -16))
    if (!ready) return
    const w = ease(ready),
      m = mapping,
      t = actor.clock / 60
    const breath = Math.sin(t * 2.16),
      beat = t * 5.08 + 0.28 * breath
    const rock = Math.sin(beat),
      turn = Math.sin(beat - 0.36),
      lift = Math.sin(beat * 2 - 0.78)
    const dx = w * (0.017 * rock + 0.004 * breath),
      dy = w * (0.007 * lift + 0.004 * breath),
      dz = w * -0.009 * turn
    m.root.at.x += dx
    m.root.at.y += dy
    m.root.at.z += dz
    m.root.delta.premultiply(quat.setFromAxisAngle(axis, -0.021 * w * turn))
    m.waist.delta.premultiply(quat.setFromAxisAngle(lateral, -0.018 * w * rock))
    m.spine.delta.premultiply(quat.setFromAxisAngle(lateral, -0.024 * w * turn))
    m.chest.delta.premultiply(quat.setFromAxisAngle(axis, 0.04 * w * turn))
    m.chest.delta.premultiply(quat.setFromAxisAngle(lateral, 0.018 * w * breath))
    m.head.delta.premultiply(quat.setFromAxisAngle(lateral, -0.022 * w * Math.sin(beat - 0.55)))
    for (const s of side) {
      const lead = s === 'L',
        hand = m['hand' + s].at
      hand.x += dx + w * (lead ? 0.022 : 0.007) * Math.sin(beat - 0.7)
      hand.y += dy + w * (lead ? 0.011 : -0.006) * Math.sin(beat * 2 - 1.22)
      hand.z += dz
      for (const k of ['arm', 'fore']) {
        const p = m[k + s].at
        p.x += dx
        p.y += dy
        p.z += dz
      }
    }
  }
  function retreat(t: number, distance: number) {
    if (t < 0 || t >= 13) return
    const u = unit(t / 13),
      air = 4 * u * (1 - u)
    const lift = 0.041 * air * air
    for (const k of ['root', 'armL', 'armR', 'handL', 'handR', 'foreL', 'foreR']) mapping[k].at.y += lift
    for (const s of side) {
      const rear = s === 'R',
        phase = unit((t - (rear ? 0 : 2)) / 11)
      const x = distance * (ease(u) - ease(phase)),
        y = (rear ? 0.063 : 0.052) * 4 * phase * (1 - phase)
      for (const k of ['foot', 'toe']) {
        const p = mapping[k + s].at
        p.x += x
        p.y += y
      }
    }
  }
  const turned = new Q(),
    part = new Q(),
    pivot = new V()
  const twist = (q: Quaternion, yaw: number, lean: number, roll: number) =>
    q
      .setFromAxisAngle(axis, (yaw * Math.PI) / 180)
      .multiply(quat.setFromAxisAngle(lateral, (-lean * Math.PI) / 180))
      .multiply(quat.setFromAxisAngle(ahead, (roll * Math.PI) / 180))
  const ahead = new V(1, 0, 0)
  const TRUNK: [string, number][] = [
    ['root', 0.22],
    ['waist', 0.5],
    ['spine', 0.75],
    ['chest', 1],
    ['collarL', 1],
    ['collarR', 1],
    ['neck', 0.85],
  ]
  const swing = new Q(),
    free = new V()
  function bend({ yaw = 0, lean = 0, roll = 0, x = 0, y = 0, ...hands }: Bend, head: Vec3 | null) {
    const m = mapping
    if (!yaw && !lean && !roll && !x && !y && !head) return
    for (const [k, w] of TRUNK) m[k].delta.premultiply(twist(part, yaw * w, lean * w, roll * w))
    const [hy, hl, hr] = head || [yaw * 0.25, lean * 0.35, roll * 0.35]
    m.head.delta.premultiply(twist(part, hy, hl, hr))
    pivot.copy(m.waist.at)
    m.root.at.x += x
    m.root.at.y += y
    twist(turned, yaw, lean, roll)
    for (const s of side)
      for (const k of ['arm', 'fore', 'hand']) {
        const o = m[k + s],
          own = (k === 'hand' && hands[`own${s}`]) || 0
        free.copy(o.at)
        swing.identity()
        if (own) {
          swing.setFromAxisAngle(axis, ((hands[`sweep${s}`] || 0) * Math.PI) / 180)
          free.sub(pivot).applyQuaternion(swing).add(pivot)
          free.x += x
          free.y += hands[`rise${s}`] || 0
        }
        o.at.sub(pivot).applyQuaternion(turned).add(pivot)
        o.at.x += x
        o.at.y += y
        if (own) {
          const a = m['arm' + s].at,
            e = m['fore' + s].at,
            was = sub(o.at, a).normalize()
          o.at.lerp(free, own)
          e.sub(a)
            .applyQuaternion(part.setFromUnitVectors(was, sub(o.at, a).normalize()))
            .add(a)
        }
        if (k === 'hand') {
          const q = part.copy(turned).slerp(swing, own)
          o.delta.premultiply(q)
          for (const n of fingers) for (const i of [1, 2, 3]) m[n + i + s]?.delta.premultiply(q)
        }
      }
  }
  function solve(c: Chain) {
    const {
      s,
      arm,
      n: [a, b, e],
      ref: [A, B, E],
    } = c
    const landing = aim?.c === c ? aim : null
    const start = new V(),
      goal = E.at.clone(),
      endTurn = E.delta.clone(),
      tip = new V(),
      middle = new V(),
      end = new V()
    let upper: Quaternion | undefined, lower: Quaternion | undefined
    if (arm) {
      const shoulder = nodes['shoulder' + s]
      start.copy(nodes[a].p).sub(shoulder.p).applyQuaternion(shoulder.delta).add(shoulder.at)
      start.lerp(A.at, 0.44)
      endTurn.multiply(c.palm)
      goal.addScaledVector(sub(E.at, B.at).normalize(), 0.021)
      const stretch = weight?.[s] || 0
      if (stretch > 0) {
        const ray = sub(goal, start),
          far = ray.length(),
          full = (c.a + c.b) * Math.min(0.985, stretch)
        if (full > far) goal.addScaledVector(ray.normalize(), (full - far) * unit(stretch * 2 - 0.6))
      }
    } else {
      start.copy(nodes[a].p).sub(frame.p).applyQuaternion(frame.delta).add(frame.at)
      goal.copy(mapping['toe' + s].at).sub(sub(nodes['toe' + s].p, nodes[e].p).applyQuaternion(endTurn))
      goal.y = Math.max(goal.y, 0.068)
      if (E.at.y > 0.16) goal.lerp(E.at, 0.65)
    }
    const turn0 = endTurn.clone(),
      along = arm ? Math.max(unit(weight?.[s] || 0), landing?.along || 0) : 0
    for (let pass = landing ? 0 : 1; pass < 2; pass++) {
      if (landing) {
        tip.copy(nodes[c.end].p).sub(nodes[e].p).applyQuaternion(endTurn).multiplyScalar(c.tip)
        goal.copy(landing.at).sub(tip)
        const ray = sub(goal, start),
          more = ray.length() - (c.a + c.b - 0.004)
        if (arm && more > 0) start.addScaledVector(ray.normalize(), Math.min(more, pass ? 0.02 : 0.035))
      }
      const dir = sub(goal, start),
        dist = dir.length()
      dir.normalize()
      const length = Math.min(c.a + c.b - 0.00035, Math.max(Math.abs(c.a - c.b) + 0.001, dist))
      const x = (c.a * c.a - c.b * c.b + length * length) / (2 * length)
      const line = sub(E.at, A.at).normalize(),
        pole = sub(B.at, A.at).projectOnPlane(line)
      const vague = 1 - unit(pole.length() / 0.05)
      if (vague > 0)
        pole.addScaledVector(
          v
            .set(arm ? -0.5 : 1, arm ? -1 : 0.5, s === 'L' ? -0.2 : 0.2)
            .projectOnPlane(line)
            .normalize(),
          0.05 * vague,
        )
      pole.applyQuaternion(part.setFromUnitVectors(line, dir))
      middle
        .copy(start)
        .addScaledVector(dir, x)
        .addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, c.a * c.a - x * x)))
      end.copy(start).addScaledVector(dir, length)
      const orient = (i: number, source: ReferenceJoint, from: Vector3, to: Vector3) => {
        const q = source.delta.clone().multiply(c.corr[i])
        return q.premultiply(new Q().setFromUnitVectors(c.dir[i].clone().applyQuaternion(q), sub(to, from).normalize()))
      }
      upper = orient(0, A, start, middle)
      lower = orient(1, B, middle, end)
      if (arm && along)
        endTurn
          .copy(turn0)
          .premultiply(
            new Q().slerp(lower.clone().multiply(part.copy(B.delta).multiply(c.corr[1]).invert()), 0.85 * along),
          )
    }
    if (!upper || !lower) throw Error('Unsolved Mage limb')
    set(a, start, upper)
    set(a + '001', v.lerpVectors(start, middle, 0.5), upper)
    set(b, middle, lower)
    set(b + '001', v.lerpVectors(middle, end, 0.5), lower)
    set(e, end, endTurn)
    if (!arm) {
      follow('toe' + s, nodes[e], mapping['toe' + s].delta)
      return
    }
    const fold = quat.copy(endTurn).multiply(part.copy(turn0).invert()).clone()
    for (const name of fingers) {
      let prior = nodes[e]
      for (let i = 1; i <= 3; i++) {
        const k = named(s, name, i)
        if (!nodes[k]) continue
        follow(k, prior, mapping[name + i + s].delta.clone().premultiply(fold).multiply(c.palm))
        prior = nodes[k]
      }
    }
  }
  function dress(rig: SolvedPose, w: WeightState | null, shaken: Jolt | null, extra?: () => void) {
    const p: Vec3[] = [],
      q: Quat[] = []
    fit.pose(rig, p, q)
    for (const r of Object.values(mapping)) {
      r.at.fromArray(p[r.index])
      r.delta.fromArray(q[r.index]).multiply(r.inv).normalize()
    }
    const m = mapping
    extra?.()
    weight = w
    if (w) bend(w, null)
    if (shaken) {
      const j = shaken.at
      bend({ yaw: j.yaw, lean: j.lean, roll: j.roll, x: j.x, y: j.y }, [
        j.yaw * 0.4 + j.headYaw,
        j.lean * 0.4 + j.headLean,
        j.headRoll,
      ])
      for (const s of side) {
        const h = m['hand' + s].at,
          out = s === 'L' ? -1 : 1
        h.y += j.hands
        h.x -= Math.abs(j.hands) * 0.45
        h.z += out * j.open
      }
    }
    set('spine', m.root.at, m.root.delta)
    for (const [i, k] of ['waist', 'spine', 'chest', 'neck', 'neck', 'head'].entries()) {
      follow('spine00' + (i + 1), i ? nodes['spine00' + i] : frame, m[k].delta)
    }
    for (const s of side) {
      follow('shoulder' + s, nodes.spine003, m['collar' + s].delta)
      follow('pelvis' + s, frame)
      follow('breast' + s, nodes.spine003)
      follow('breast' + s + '001', nodes.spine003)
    }
    for (const k of strands)
      set(k, sub(nodes[k].p, skull.p).multiplyScalar(HEAD).applyQuaternion(skull.delta).add(skull.at), skull.delta)
    for (const c of chains) solve(c)
    return p
  }
  const HER = [
    ['Hips', 'spine'],
    ['Spine1', 'spine002'],
    ['Neck', 'spine004'],
    ['Head', 'spine006'],
    ...side.flatMap((s) => {
      const l = s === 'L' ? 'Left' : 'Right'
      return [
        [l + 'Shoulder', 'shoulder' + s],
        [l + 'Arm', 'upper_arm' + s],
        [l + 'ForeArm', 'forearm' + s],
        [l + 'Hand', 'hand' + s],
        [l + 'HandMiddle2', named(s, 'middle', 1)],
        [l + 'UpLeg', 'thigh' + s],
        [l + 'Leg', 'shin' + s],
        [l + 'Foot', 'foot' + s],
        [l + 'ToeBase', 'toe' + s],
      ]
    }),
  ]
  const index = new Map(HER.map(([n], i) => [n, i]))
  index.set('HeadTop_End', HER.length)
  const outline = (): Vec3[] => Array.from({ length: HER.length + 1 }, (): Vec3 => [0, 0, 0])
  function trace(out: Vec3[], x0: number) {
    HER.forEach(([, k], i) => {
      const p = nodes[k].at
      out[i][0] = p.x - x0
      out[i][1] = p.y
      out[i][2] = p.z + lane
    })
    const up = new V(0, 0.19 * HEAD, 0).applyQuaternion(nodes.spine006.delta),
      h = out[index.get('Head')!],
      t = out[HER.length]
    t[0] = h[0] + up.x
    t[1] = h[1] + up.y
    t[2] = h[2] + up.z
    return out
  }
  const balls = new Balls({ index, P: outline() }, 0.95),
    ghost = new Balls({ index, P: outline() }, 0.95)
  for (const b of [balls, ghost]) for (const l of b.list) if (l[4] === 'Head') l[3] *= HEAD
  const effort = new Weight(),
    jolt = new Jolt()
  let stroke = -1
  const calm = () => {
    for (const c of chains) {
      c.off.set(0, 0, 0)
      c.slip.set(0, 0, 0)
      c.to.set(0, 0, 0)
      c.count = c.last = -1
    }
  }
  function pose(f: Fighter, facing: number, a: number, dt: number, df: number, frozen: number, scene: boolean) {
    if (replayed) {
      replayed = false
      motion.reset()
      effort.clear()
      jolt.clear()
      calm()
    }
    if (group.scale.x !== facing) {
      group.scale.x = facing
      group.updateMatrixWorld(true)
      motion.reset()
      effort.clear()
      calm()
    }
    const t = f.pf + (f.f - f.pf) * a - 1,
      x0 = actor.place * facing
    motion.restore()
    aim = null
    if (scene) {
      effort.clear()
      jolt.clear()
      calm()
    }
    const blow = !scene && f.state === 'attack' && f.def?.hits.length ? f.count : -1
    if (blow !== stroke) {
      stroke = blow
      if (blow >= 0 && f.def) {
        dress(anim.peek(f.def), effort.peak(f), null)
        trace(ghost.p.P, 0)
        for (const c of chains) c.goal.copy(nodes[c.end].at)
        peak = f.count
      }
    }
    jolt.step(frozen || dt)
    P.length = 0
    P.push(
      ...dress(
        anim.rig,
        scene ? null : effort.step(f, f.def && punchOf(f) ? lead(f.def, t) : t, df, frozen),
        jolt.alive ? jolt : null,
        () => {
          stance(dt)
          if (f.id === 'bS' && f.def?.signature && f.def.retreat !== undefined) retreat(t, f.def.retreat)
        },
      ),
    )
    trace(balls.p.P, x0)
  }
  function meet(f: Fighter, B: Balls, dir: number, { x, n, guarded }: MeetTarget) {
    const c = striking(f)
    if (!c || f.y > 0 || f.hitDone || peak !== f.count) return 0
    const p = c.goal,
      y = p.y,
      z = p.z + lane,
      at = mark(B, dir, f, y, z, guarded)
    if (!at) return 0
    const way = v.set((at[0] - x) * group.scale.x - p.x - AIR, at[1] - y, at[2] - z),
      short = -way.x - BENT
    const bent = c.arm && !punchOf(f)?.reach ? 0.45 : 1
    way.set(soft(way.x, way.x < 0 ? BENT * 1.4 : 0.03), soft(way.y, 0.12 * bent), soft(way.z, 0.1 * bent))
    if (c.count !== f.count) {
      c.count = f.count
      c.home.copy(nodes[c.end].at)
      c.home.x -= actor.place * group.scale.x
      c.to.copy(way).multiplyScalar(unit(n / 3))
    } else c.to.lerp(way, 0.5)
    return Math.max(0, short)
  }
  const striking = (f: Fighter) => {
    const p = punchOf(f),
      k = p ? null : kickOf(f),
      s = p ? p.side : k
    return s ? chains.find((c) => c.arm === !!p && c.s === s) : null
  }
  const from = new V(),
    span = new V()
  function land(f: Fighter, df: number) {
    const now = striking(f),
      x0 = actor.place * group.scale.x
    let moved = false
    for (const c of chains) {
      const live = c === now && c.count === f.count,
        at = nodes[c.end].at
      let out = 0
      if (live) {
        from.copy(at).sub(c.home)
        from.x -= x0
        span.copy(c.goal).sub(c.home)
        out = unit(from.dot(span) / Math.max(0.01, span.lengthSq()))
      }
      const id = live ? c.count : -1
      if (id !== c.last) {
        c.last = id
        c.slip.copy(c.off).addScaledVector(c.to, -out)
      }
      c.slip.multiplyScalar(Math.exp(-0.3 * df))
      c.off.copy(c.slip).addScaledVector(c.to, out)
      if (c.off.lengthSq() < 1e-7) continue
      aim = { c, at: at.clone().add(c.off), along: out * unit(c.off.length() / 0.05) }
      solve(c)
      moved = true
    }
    if (moved) trace(balls.p.P, x0)
  }
  const joints: Object3D[] = []
  scene.traverse((o) => {
    if (o instanceof Bone || o === base) joints.push(o)
  })
  const names = new Map(index)
  names.set('Spine2', HER.length + 1)
  const seen = [...HER, ['HeadTop_End', 'spine006'], ['Spine2', 'spine003']]
  let replayed = false,
    showing = false
  const tape = {
    index: names,
    slot: (): MageFrame => ({
      L: new Float32Array(joints.length * 7),
      S: new Float32Array(fit.rest.length * 3),
      P: new Float32Array(seen.length * 3),
      D: new Float32Array(seen.length * 4),
      shift: 0,
      x: 0,
      y: 0,
    }),
    keep(o: MageFrame) {
      joints.forEach((b, i) => {
        b.position.toArray(o.L, i * 7)
        b.quaternion.toArray(o.L, i * 7 + 3)
      })
      P.forEach((p, i) => o.S.set(p, i * 3))
      seen.forEach(([, k], i) => {
        const n = nodes[k],
          x0 = actor.place * group.scale.x
        o.P[i * 3] = n.at.x - x0
        o.P[i * 3 + 1] = n.at.y
        o.P[i * 3 + 2] = n.at.z + lane
        n.delta.toArray(o.D, i * 4)
      })
      o.shift = shift
      o.x = actor.place + shift
      o.y = 0
    },
    show([a, b, w]: [MageFrame, MageFrame, number], face: number) {
      if (group.scale.x !== face) group.scale.x = face
      joints.forEach((j, i) => {
        i *= 7
        j.position.fromArray(a.L, i).lerp(v.fromArray(b.L, i), w)
        j.quaternion.fromArray(a.L, i + 3).slerp(quat.fromArray(b.L, i + 3), w)
      })
      P.length = 0
      const component = (i: number) => a.S[i] + (b.S[i] - a.S[i]) * w
      for (let i = 0; i < a.S.length; i += 3) P.push([component(i), component(i + 1), component(i + 2)])
      shift = a.shift + (b.shift - a.shift) * w
      const x0 = (a.x + (b.x - a.x) * w - shift) * face,
        mix = (o: keyof SavedPose, i: number) => a[o][i] + (b[o][i] - a[o][i]) * w
      seen.forEach(([, k], i) => {
        nodes[k].at.set(mix('P', i * 3) + x0, mix('P', i * 3 + 1), mix('P', i * 3 + 2) - lane)
      })
      replayed = showing = true
    },
  }
  function finish(dt: number, elapsed: number) {
    if (showing) {
      showing = false
      scene.updateMatrixWorld(true)
      shadow.update()
      return
    }
    scene.updateMatrixWorld(true)
    motion.update(dt > 0 ? dt : elapsed * 0.55)
    for (const s of side) for (const k of ['toe', 'foot', 'shin']) P[mapping[k + s].index] = nodes[k + s].at.toArray()
    shadow.update()
  }
  function put(x: number) {
    if (!showing) shift = x - actor.place
    group.position.x = shift
    group.position.z = lane
  }
  const HERS: Record<string, string> = {
    root: 'spine',
    waist: 'spine001',
    spine: 'spine002',
    chest: 'spine003',
    neck: 'spine004',
    head: 'spine006',
    ...Object.fromEntries(
      side.flatMap((s) => [
        ['arm' + s, 'upper_arm' + s],
        ['fore' + s, 'forearm' + s],
        ['middle1' + s, named(s, 'middle', 1)],
        ['index1' + s, named(s, 'index', 1)],
      ]),
    ),
  }
  const where = (k: string): Vec3 | undefined => {
    const p = (nodes[HERS[k] || k] || mapping[k])?.at
    if (!p) return undefined
    const h = group.rotation.y,
      x = p.x * group.scale.x
    if (!h && !actor.roams) return [x + shift, p.y, p.z + lane]
    const c = Math.cos(h),
      s = Math.sin(h),
      g = group.position
    return [x * c + p.z * s + g.x, p.y + g.y, p.z * c - x * s + g.z]
  }
  const reset = () => {
    replayed = showing = false
    ready = 1
    shift = 0
    stroke = peak = -1
    calm()
    aim = weight = null
    group.position.x = 0
    effort.clear()
    jolt.clear()
    motion.reset()
    actor.stepDir = 0
    actor.walkX = null
  }
  const setLane = (z: number) => {
    lane = z
  }
  return { group, actor, where, pose, meet, land, finish, put, reset, jolt, balls, ghost, setLane, tape, rest }
}
