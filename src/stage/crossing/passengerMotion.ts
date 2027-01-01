import { DataTexture, FloatType, Matrix4, Quaternion, RGBAFormat, Vector3 } from 'three'
import { clamp, lerp, smooth } from '../../math.ts'
import { cushion, sunward, ledgeEdge, tableTop } from './coachLayout.ts'
import {
  blendHand,
  body,
  copyBody,
  drift,
  express,
  hash,
  perform,
  pulse,
  react,
  shown,
  steps,
} from './passengerActs.ts'
import type { Body, Hand, Stage } from './passengerActs.ts'
import { tieHand } from './passengerHold.ts'
import { frame, Skeleton, turn } from './passengerPose.ts'
import type { Frame, Limb } from './passengerPose.ts'
import { FACES } from './passengerRig.ts'
import type { PassengerRig } from './passengerRig.ts'
import type { Traveller } from './seating.ts'

const EXTRA = 3
const LAG = 0.16

interface Alarm {
  time: number
  strength: number
  x: number
}

interface Seat {
  p: Traveller
  f: Frame
  base: Matrix4
  back: Matrix4
  st: Stage
  alarm: Alarm
  seed: number
}

interface PassengerMotion {
  texture: DataTexture
  data: Float32Array
  stride: number
  update: (dt: number, tail: number, focus?: number, height?: number, range?: number) => void
  startle: (tail: number, x: number, power: number) => void
  reset: () => void
}

const v = () => new Vector3()
const q = () => new Quaternion()

function blink(t: number, seed: number) {
  const span = 3.4
  const i = Math.floor(t / span)
  let w = 0
  for (let k = i - 1; k <= i; k++) {
    const at = (k + 0.15 + 0.7 * hash(k, seed)) * span
    w = Math.max(w, pulse(t - at, 0.07, 0.03, 0.14))
    if (hash(k, seed + 1) < 0.18) w = Math.max(w, pulse(t - at - 0.32, 0.07, 0.02, 0.13))
  }
  return w
}

export function passengerMotion(rig: PassengerRig, people: Traveller[]): PassengerMotion {
  const frames = rig.models.map((m) => frame(rig, m))
  const sk = new Skeleton(rig, frames[0])
  const stride = rig.count + EXTRA
  const data = new Float32Array(stride * 16 * Math.max(1, people.length))
  const texture = new DataTexture(data, stride * 4, Math.max(1, people.length), RGBAFormat, FloatType)
  const now = body(),
    late = body(),
    jolt = body()
  const m = new Matrix4(),
    qa = q(),
    qb = q(),
    qd = q()
  const a = v(),
    b = v(),
    c = v(),
    d = v(),
    e = v(),
    g = v(),
    target = v(),
    pole = v(),
    elbow = v()
  let time = 0

  const seats: Seat[] = people.map((p) => {
    const f = frames[p.type]
    const base = new Matrix4().compose(
      new Vector3(p.x, cushion + 0.1, p.z),
      turn(q(), 0, p.yaw, 0),
      v().setScalar(p.size),
    )
    const back = base.clone().invert()
    const local = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(back)
    const edge = local(p.x, tableTop, p.z)
    const out = local(p.x, cushion + 0.1, p.z + 1).x > 0 ? 1 : -1
    const seed = Math.round(p.x * 100) + p.car * 977
    const mate = people.find((o) => o !== p && o.car === p.car && o.bay === p.bay)
    const other = mate ? local(mate.x - mate.side * 0.08, cushion + 0.8, mate.z + 0.03) : new Vector3(0, 0.7, 2)
    return {
      p,
      f,
      base,
      back,
      seed,
      alarm: { time: -10, strength: 0, x: 0 },
      st: {
        t: 0,
        beat: 0,
        seed,
        held: !p.beat,
        near: out > 0 ? 0 : 1,
        out,
        table: edge.y,
        rise: f.rise,
        front: f.chest.z - f.hip.z,
        wide: f.rest[f.arms[0].upper].x,
        other,
        outside: new Vector3(),
        fight: new Vector3(),
        onTable: (along, deep, up, out) =>
          out.set(p.x + p.side * (0.12 - along), tableTop + up, ledgeEdge + deep).applyMatrix4(back),
      },
    }
  })

  function act(s: Seat, t: number, into: Body, focus: number, tail: number, height: number) {
    const { p, st, alarm, seed } = s
    st.t = t * p.speed + (p.beat ? p.timing * 20 : 3.2)
    st.beat = t * 0.95 + p.beat + 1.2
    const scan = (t * 0.22 + p.timing * 7) % 1
    const sweep = lerp(-2.5, 3.5, scan < 0.85 ? scan / 0.85 : 1 - smooth(0.85, 1, scan))
    st.outside
      .set(p.x + sweep * 0.6 + 0.8 * drift(t * 0.3, seed), 1.45 + 0.3 * drift(t * 0.2, seed + 4), p.z + 5)
      .applyMatrix4(s.back)
    st.fight.set(focus - tail, height, 6.6).applyMatrix4(s.back)
    perform(p.idle.name, st, into, p.side < 0)
    const rel = p.x + tail - focus
    const curious =
      p.idle.name === 'doze' ? 0.1 : p.partner >= 0 ? 0.05 + 0.6 * hash(21, seed) : 0.3 + 0.6 * hash(21, seed)
    const notice =
      smooth(-5 + 2.5 * p.timing, -3.8 + 2.5 * p.timing, rel) * (1 - smooth(1.5 + 2 * p.timing, 3 + 2 * p.timing, rel))
    const watch = p.beat ? notice * smooth(0.3, 0.7, curious + 0.3 * drift(t * 0.4, seed + 40)) : 0
    into.gaze.lerp(st.fight, watch)
    into.twist += 0.1 * st.out * watch
    const age = t - alarm.time
    const len = p.reaction.time
    let flinch = 0
    if (age > 0 && age < len && alarm.strength > 0) {
      const k = alarm.strength
      const seen = smooth(0, 0.06, age) * (1 - smooth(len * 0.62, len, age)) * Math.min(1, k * 1.6)
      flinch = k * smooth(0.04, 0.3, age) * (1 - smooth(len * 0.4, len * 0.85, age))
      copyBody(jolt, into)
      react(p.reaction.name, st, jolt, age)
      a.set(alarm.x - tail, 1.0, 6.6).applyMatrix4(s.back)
      into.gaze.lerp(a, seen)
      const w = flinch
      into.lean = lerp(into.lean, jolt.lean, w)
      into.twist = lerp(into.twist, jolt.twist, w)
      into.tilt = lerp(into.tilt, jolt.tilt, w)
      into.shrug = lerp(into.shrug, jolt.shrug, w)
      into.nod = lerp(into.nod, jolt.nod, w)
      into.cock = lerp(into.cock, jolt.cock, w)
      into.shake = lerp(into.shake, jolt.shake, w)
      into.follow = lerp(into.follow, jolt.follow, w)
      for (let i = 0; i < 7; i++) into.face[i] = lerp(into.face[i], jolt.face[i], Math.max(w, seen * 0.8))
    }
    return flinch
  }

  function angles(from: Vector3, to: Vector3, out: Vector3) {
    d.subVectors(to, from)
    return out.set(Math.atan2(-d.y, Math.hypot(d.x, d.z)), Math.atan2(d.x, d.z), 0)
  }

  function resolve(s: Seat, h: Hand, l: Limb) {
    const f = s.f
    if (h.tie > 0) {
      tieHand(sk, h, l, f.arms[l.side > 0 ? 1 : 0])
      return
    }
    if (h.hold > 0) {
      const bone = h.hold > 1 ? f.head : f.spine[3]
      c.copy(h.at).add(h.hold > 1 ? f.chin : f.hip)
      sk.carry(bone, c, h.at)
      h.point.applyQuaternion(sk.rot[bone])
      h.palm.applyQuaternion(sk.rot[bone])
    }
    const sh = sk.place(l.upper)
    if (h.prop > 0) {
      elbow.copy(h.elbow)
      elbow.y = s.st.table + 0.045
      const drop = clamp(sh.y - elbow.y, 0.05, l.a * 0.97)
      g.set(elbow.x - sh.x, 0, elbow.z - sh.z)
      if (g.lengthSq() < 1e-6) g.set(0, 0, 1)
      g.setLength(Math.sqrt(l.a * l.a - drop * drop))
      elbow.set(sh.x + g.x, sh.y - drop, sh.z + g.z)
      if (h.hold > 1) {
        g.subVectors(h.at, elbow)
        const gap = g.length() - l.b
        if (gap > 0) elbow.addScaledVector(g.normalize(), gap)
      }
      h.at.sub(elbow).setLength(l.b).add(elbow)
      h.elbow.copy(elbow)
      h.pole.subVectors(elbow, sh).normalize()
    } else h.elbow.copy(h.at).addScaledVector(h.pole, 0.25)
    h.hold = 0
    keep(s, h)
  }

  function keep(s: Seat, h: Hand) {
    const { p } = s
    c.copy(h.at).applyMatrix4(s.base)
    e.copy(h.point).transformDirection(s.base)
    const tipX = c.x + e.x * 0.16,
      tipZ = c.z + e.z * 0.16
    if (p.partner >= 0) {
      const room = Math.min((c.x - p.centre - sunward) * p.side, (tipX - p.centre - sunward) * p.side) - 0.055
      if (room < 0) c.x -= room * p.side
    }
    const over = Math.max(c.z, tipZ) - 1.21
    if (over > 0) c.z -= over
    h.at.copy(c).applyMatrix4(s.back)
  }

  function pose(s: Seat, tail: number, focus: number, height: number) {
    const { p, f, seed, alarm } = s
    sk.f = f
    act(s, time - LAG - 0.08 * p.timing, late, focus, tail, height)
    const flinch = act(s, time, now, focus, tail, height)
    const breath = Math.sin(time * (1.5 + 0.4 * p.timing) + seed) * 0.5 + 0.5
    const rock = Math.sin(time * 2.1 + p.x * 0.35) * 0.008 + Math.sin(time * 3.3 + 1) * 0.004
    const jiggle = 0.004 * drift(time * 6, 7)

    const [pelvis, s1, s2, s3] = f.spine
    const lean = now.lean + jiggle
    const tilt = now.tilt + rock
    turn(sk.rot[pelvis], -0.12 + lean * 0.3, now.twist * 0.15, tilt * 0.3)
    sk.at[pelvis].subVectors(f.rest[pelvis], f.hip).applyQuaternion(sk.rot[pelvis])
    sk.bend(s1, turn(qa, 0.1 + lean * 0.3, now.twist * 0.25, tilt * 0.3))
    sk.bend(s2, turn(qa, 0.06 + lean * 0.25 - 0.012 * breath, now.twist * 0.3, tilt * 0.25))
    sk.bend(s3, turn(qa, 0.02 + lean * 0.15 - 0.015 * breath, now.twist * 0.3, tilt * 0.15))

    for (const l of f.arms) {
      const lift = 0.015 * breath + 0.1 * now.shrug - 0.1
      const h = now.hands[l.side > 0 ? 0 : 1]
      const fwd = h.tie > 0 ? 0.24 : 0.06 + (h.hold > 1 ? 0.3 : 0.3 * clamp(h.at.z - 0.1, 0, 0.3))
      sk.bend(l.root, turn(qa, 0, -l.side * fwd, l.side * lift))
    }
    for (const l of f.legs) {
      sk.reach(l, target.set(l.side * 0.13, -0.42, 0.4), pole.set(l.side * 0.15, 0.6, 1))
      sk.plant(l, l.side * 0.12)
    }

    sk.place(f.neck)
    b.subVectors(f.face, f.rest[f.neck]).applyQuaternion(sk.rot[s3]).add(sk.at[f.neck])
    angles(b, late.gaze, g)
    const chestYaw = now.twist
    const yaw = chestYaw + clamp(g.y - chestYaw, -1.1, 1.1) * now.follow + now.shake
    const pitch = clamp(g.x, -0.5, 0.6) * 0.7 * now.follow + now.nod + 0.01 * breath
    turn(qb, pitch, yaw, now.cock + tilt * 0.5)
    sk.rot[f.neck].copy(sk.rot[s3]).slerp(qb, 0.45)
    sk.place(f.head)
    sk.rot[f.head].copy(qb)

    sk.carry(f.head, f.face, b)
    const dart = time * 1.3 + p.timing * 9
    qd.copy(qb).invert()
    d.subVectors(now.gaze, b).applyQuaternion(qd)
    const ey = clamp(Math.atan2(d.x, d.z) + 0.02 * steps(dart, seed + 50, 0.06), -0.34, 0.34)
    const ep = clamp(Math.atan2(-d.y, Math.hypot(d.x, d.z)) + 0.012 * steps(dart, seed + 51, 0.06), -0.18, 0.3)
    for (const eye of f.eyes) sk.bend(eye, turn(qa, ep, ey, 0))

    const first = now.hands[0].tie > 1 ? 1 : 0
    for (let k = 0; k < 2; k++) {
      const i = k ? 1 - first : first
      const h = now.hands[i],
        l = f.arms[i]
      resolve(s, h, l)
      if (flinch > 0) {
        resolve(s, jolt.hands[i], l)
        blendHand(h, jolt.hands[i], flinch)
      }
      sk.reach(l, h.at, h.pole)
      sk.grip(l, h.point, h.palm)
      sk.fingers(l, h.curl, h.spread, h.thumb)
    }

    const age = time - alarm.time
    const startle = alarm.strength > 0 ? pulse(age, 0.05, 0.08, 0.15) * Math.min(1, alarm.strength * 1.5) : 0
    express(now, 'blink', Math.max(blink(time + p.timing * 13, seed + 60) * (p.beat || time > 1 ? 1 : 0), startle))
    express(now, 'down', 0.26 - 0.12 * shown(now, 'alarm') + clamp(ep / 0.4) * 0.7)
    const shut = shown(now, 'blink')

    const row = p.index * stride * 16
    for (let j = 0; j < rig.count; j++) {
      c.copy(f.rest[j]).applyQuaternion(sk.rot[j]).negate().add(sk.at[j])
      m.makeRotationFromQuaternion(sk.rot[j]).setPosition(c).premultiply(s.base)
      m.transpose().toArray(data, row + j * 16)
    }
    const x = row + rig.count * 16
    for (let i = 0; i < FACES.length; i++) data[x + i] = clamp(now.face[i])
    data[x + 5] *= 1 - shut
    data[x + 3] *= 1 - shut * 0.8
    data[x + 7] = breath
    data[x + 8] = p.dye[0]
    data[x + 9] = p.dye[1]
    data[x + 10] = p.dye[2]
    data[x + 11] = flinch
  }

  return {
    texture,
    data,
    stride,
    update(dt, tail, focus = 0, height = 1.22, range = 24) {
      time += dt
      let posed = false
      for (const s of seats)
        if (Math.abs(s.p.x + tail) < range) {
          pose(s, tail, focus, height)
          posed = true
        }
      if (posed) texture.needsUpdate = true
    },
    startle(tail, x, power) {
      for (const { p, alarm, seed } of seats) {
        const dist = Math.abs(p.x + tail - x)
        if (dist > 12 || time - alarm.time < p.reaction.time * 0.8) continue
        const slow = p.idle.name === 'doze' ? 0.3 : p.idle.name === 'gaze' || p.idle.name === 'watch' ? 0 : 0.05
        alarm.time = time + 0.03 + slow + (p.beat ? 0.2 * hash(90, seed) : p.side < 0 ? 0.02 : 0.16) + dist * 0.012
        alarm.strength = clamp(power * 0.9, 0, 1) * (1 - smooth(4, 12, dist)) * (0.75 + 0.25 * hash(91, seed))
        alarm.x = x
      }
    },
    reset() {
      time = 0
      for (const { alarm } of seats) {
        alarm.time = -10
        alarm.strength = 0
      }
    },
  }
}
