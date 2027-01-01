import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { clamp } from '../../math.ts'
import type { Model, PassengerRig } from './passengerRig.ts'

const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb']
const CURL = [1.3, 1.4, 1.2]
const THUMB = [0.3, 0.5, 1.1]

export interface Limb {
  side: number
  root: number
  upper: number
  lower: number
  end: number
  tip: number
  digits: number[][]
  along: Vector3
  reach: Vector3
  hinge: Vector3
  point: Vector3
  palm: Vector3
  curl: Vector3[]
  a: number
  b: number
  hand: number
}

export interface Frame {
  model: Model
  rest: Vector3[]
  arms: Limb[]
  legs: Limb[]
  eyes: number[]
  spine: number[]
  neck: number
  head: number
  hip: Vector3
  face: Vector3
  chin: Vector3
  chest: Vector3
  belly: Vector3
  rise: number
}

const v = () => new Vector3()
const q = () => new Quaternion()
const basis = new Matrix4()
const inverse = new Matrix4()
const t1 = v(),
  t2 = v(),
  t3 = v(),
  t4 = v(),
  t5 = v(),
  t6 = v(),
  t7 = v(),
  t8 = v()
const q1 = q(),
  q2 = q(),
  q3 = q()
const euler = new Euler(0, 0, 0, 'YXZ')

function frameOf(m: Matrix4, x: Vector3, y: Vector3) {
  t4.copy(x).normalize()
  t6.crossVectors(t4, y)
  if (t6.lengthSq() < 1e-10) t6.set(t4.y, t4.z, t4.x).cross(t4)
  t6.normalize()
  t5.crossVectors(t6, t4)
  return m.makeBasis(t4, t5, t6)
}

function align(out: Quaternion, x0: Vector3, y0: Vector3, x: Vector3, y: Vector3): Quaternion {
  frameOf(inverse, x0, y0).transpose()
  return out.setFromRotationMatrix(frameOf(basis, x, y).multiply(inverse))
}

export function turn(out: Quaternion, pitch: number, yaw: number, roll: number): Quaternion {
  return out.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ'))
}

function limb(rig: PassengerRig, rest: Vector3[], s: 'l' | 'r', arm: boolean): Limb {
  const side = s === 'l' ? 1 : -1
  const [upper, lower, end, tip] = (
    arm ? ['upperarm', 'lowerarm', 'hand', 'twist'] : ['thigh', 'calf', 'foot', 'ball']
  ).map((b) => rig.bone(`${b}_${s}`))
  const root = arm ? rig.bone(`clavicle_${s}`) : rig.bone('pelvis')
  const along = v().subVectors(rest[lower], rest[upper]),
    reach = v().subVectors(rest[end], rest[lower])
  const a = along.length(),
    b = reach.length()
  along.normalize()
  reach.normalize()
  const hinge = v()
    .crossVectors(along, arm ? new Vector3(0, 0, 1) : new Vector3(0, 0, -1))
    .normalize()
  const digits = arm ? FINGERS.map((f) => [1, 2, 3].map((i) => rig.bone(`${f}_0${i}_${s}`))) : []
  const palm = new Vector3(0, -1, 0)
  const point = arm ? v().subVectors(rest[digits[1][0]], rest[end]).setY(0).normalize() : new Vector3(0, 0, 1)
  const curl = digits.map((d, i) => {
    const way = v().subVectors(rest[d[2]], rest[d[0]]).normalize()
    const into = i === 4 ? new Vector3(0.15 * side, -0.55, -0.8).normalize() : palm
    return v().crossVectors(way, into).normalize()
  })
  return {
    side,
    root,
    upper,
    lower,
    end,
    tip,
    digits,
    along,
    reach,
    hinge,
    point,
    palm,
    curl,
    a,
    b,
    hand: arm ? rest[digits[1][0]].distanceTo(rest[end]) : 0.1,
  }
}

export function frame(rig: PassengerRig, model: Model): Frame {
  const rest = model.joints
  const legs = [limb(rig, rest, 'l', false), limb(rig, rest, 'r', false)]
  const arms = [limb(rig, rest, 'l', true), limb(rig, rest, 'r', true)]
  const eyes = [rig.bone('eye_l'), rig.bone('eye_r')]
  const spine = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map(rig.bone)
  const hip = v().addVectors(rest[legs[0].upper], rest[legs[1].upper]).multiplyScalar(0.5)
  const face = v().addVectors(rest[eyes[0]], rest[eyes[1]]).multiplyScalar(0.5)
  return {
    model,
    rest,
    arms,
    legs,
    eyes,
    spine,
    neck: rig.bone('neck_01'),
    head: rig.head,
    hip,
    face,
    chin: new Vector3(0, face.y - 0.118, face.z + 0.012),
    chest: new Vector3(0, rest[spine[3]].y, model.chest[0]),
    belly: new Vector3(0, rest[spine[1]].y, model.waist[1]),
    rise: rest[arms[0].upper].y - hip.y,
  }
}

export class Skeleton {
  readonly at: Vector3[]
  readonly rot: Quaternion[]
  readonly rig: PassengerRig
  f: Frame

  constructor(rig: PassengerRig, f: Frame) {
    this.rig = rig
    this.f = f
    this.at = rig.parent.map(v)
    this.rot = rig.parent.map(q)
  }

  place(j: number): Vector3 {
    const p = this.rig.parent[j],
      rest = this.f.rest
    return this.at[j].subVectors(rest[j], rest[p]).applyQuaternion(this.rot[p]).add(this.at[p])
  }

  bend(j: number, local: Quaternion): void {
    this.place(j)
    this.rot[j].multiplyQuaternions(this.rot[this.rig.parent[j]], local)
  }

  carry(j: number, rest: Vector3, out: Vector3): Vector3 {
    return out.subVectors(rest, this.f.rest[j]).applyQuaternion(this.rot[j]).add(this.at[j])
  }

  reach(l: Limb, target: Vector3, pole: Vector3): void {
    const s = this.place(l.upper)
    const way = t1.subVectors(target, s)
    const far = clamp(way.length(), Math.abs(l.a - l.b) + 0.06, (l.a + l.b) * 0.98)
    way.normalize()
    const along = (l.a * l.a - l.b * l.b + far * far) / (2 * far)
    const out = Math.sqrt(Math.max(l.a * l.a - along * along, 0))
    const side = t2.copy(pole).addScaledVector(way, -pole.dot(way)).normalize()
    const joint = this.at[l.lower].copy(s).addScaledVector(way, along).addScaledVector(side, out)
    this.at[l.end].copy(s).addScaledVector(way, far)
    const hinge = t3.crossVectors(side, way).normalize()
    align(this.rot[l.upper], l.along, l.hinge, t7.subVectors(joint, s).normalize(), hinge)
    align(this.rot[l.lower], l.reach, l.hinge, t8.subVectors(this.at[l.end], joint).normalize(), hinge)
  }

  grip(l: Limb, point: Vector3, palm: Vector3, limit = 1.15): void {
    const fore = this.rot[l.lower],
      hand = align(this.rot[l.end], l.point, l.palm, point, palm)
    const rel = q1.copy(fore).invert().multiply(hand)
    if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w)
    const d = rel.x * l.reach.x + rel.y * l.reach.y + rel.z * l.reach.z
    const twist = q2.set(l.reach.x * d, l.reach.y * d, l.reach.z * d, rel.w).normalize()
    const angle = 2 * Math.atan2(d, rel.w)
    const held = clamp(angle, -1.75, 1.75)
    const swing = q1.premultiply(twist.invert())
    const bent = 2 * Math.acos(clamp(Math.abs(swing.w), 0, 1))
    if (bent > limit) swing.slerp(q3.identity(), 1 - limit / bent)
    hand.copy(fore).multiply(q2.setFromAxisAngle(l.reach, held)).multiply(swing)
    this.at[l.tip].copy(this.at[l.end])
    this.rot[l.tip].copy(fore).multiply(q2.setFromAxisAngle(l.reach, held * 0.75))
  }

  plant(l: Limb, yaw: number): void {
    turn(this.rot[l.end], 0, yaw, 0)
    this.bend(l.tip, q1.identity())
  }

  fingers(l: Limb, curl: ArrayLike<number>, spread: number, thumb: number): void {
    for (let i = 0; i < 5; i++) {
      const d = l.digits[i]
      const c = i === 4 ? thumb : curl[i]
      for (let k = 0; k < 3; k++) {
        q1.setFromAxisAngle(l.curl[i], c * (i === 4 ? THUMB[k] : CURL[k]))
        if (k === 0 && i < 4) q1.premultiply(q2.setFromAxisAngle(l.palm, (1.3 - i) * spread * l.side))
        this.bend(d[k], q1)
      }
    }
  }
}
