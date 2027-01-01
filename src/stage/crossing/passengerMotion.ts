import { clamp } from '../../math.ts'
import { DataTexture, Euler, FloatType, MathUtils, Matrix4, Quaternion, RGBAFormat, Vector3 } from 'three'
import type { PassengerRig, Motion } from './passengerRig.ts'
import type { Traveller } from './seating.ts'

const { smoothstep } = MathUtils

function sample(motion: Motion, time: number, count: number) {
  const point = ((motion.once ? clamp(time, 0, motion.time) : time % motion.time) * motion.frames) / motion.time
  const first = Math.min(motion.frames - 1, Math.floor(point))
  const t = point - first,
    stride = count * 4,
    offset = first * stride
  return { t, offset, stride, turn: motion.rotations, first }
}

function angleAt(out: Quaternion, other: Quaternion, frame: ReturnType<typeof sample>, bone: number) {
  const offset = frame.offset + bone * 4
  return out
    .fromArray(frame.turn, offset)
    .normalize()
    .slerp(other.fromArray(frame.turn, offset + frame.stride).normalize(), frame.t)
}

interface PassengerMotion {
  texture: DataTexture
  update: (dt: number, tail: number, focus?: number, height?: number) => void
  startle: (tail: number, x: number, power: number) => void
  reset: () => void
}
export function passengerMotion(rig: PassengerRig, seats: Traveller[]): PassengerMotion {
  const { head, spine, count } = rig
  const pixels = new Float32Array(count * 16 * seats.length)
  const texture = new DataTexture(pixels, count * 4, seats.length, RGBAFormat, FloatType)
  const points = rig.parent.map(() => new Vector3()),
    turns = rig.parent.map(() => new Quaternion())
  const other = new Quaternion(),
    gesture = new Quaternion(),
    angle = new Euler()
  const base = new Matrix4(),
    transform = new Matrix4(),
    point = new Vector3(),
    scale = new Vector3()
  const alarms = seats.map(() => ({ time: -10, strength: 0 }))
  let time = 0

  function pose(p: Traveller, worldX: number, focus: number, height: number) {
    const alarm = alarms[p.index],
      age = time - alarm.time
    const blend =
      alarm.strength *
      (p.reaction.name === 'back' ? 0.42 : 1) *
      smoothstep(age, 0, 0.24) *
      (1 - smoothstep(age, p.reaction.time * 0.53, p.reaction.time * 0.93))
    const phase = p.timing * 6.28 + time * p.speed
    const sway = Math.sin(phase * 1.53) * 0.019 + Math.sin(4.17 * time + p.x * 0.2) * 0.008
    const look = Math.atan2(focus - worldX, 5.8)
    const notice =
      smoothstep(worldX - focus, -6.2 + p.timing * 3.1, -3.9 + p.timing * 3.1) *
      (1 - smoothstep(worldX - focus, 2.3, 6.5))
    const attention = (0.28 + 0.55 * p.timing) * notice
    const pitch = 0.008 + Math.atan2(p.seat - height, Math.hypot(worldX - focus, 5.8)) * 0.81
    const yaw = p.yaw * (0.94 - 0.28 * attention) + look * 0.2 * attention
    const rest = rig.joints[p.type]
    const idle = sample(p.idle, time * p.speed + p.idle.time * p.timing, count)
    const reaction = blend > 0 ? sample(p.reaction, age, count) : null
    const roots = p.idle.roots[p.type],
      k = 4 * idle.first
    const rootY = roots[k + 1] * (1 - idle.t) + roots[k + 5] * idle.t
    const bounce = clamp((rootY - rest[0].y) * 0.4, -0.032, 0.032) + 0.005 * Math.sin(time * 15 + p.x * 0.28)
    base
      .makeRotationY(yaw)
      .scale(scale.setScalar(p.size))
      .setPosition(p.x, p.seat - (rest[head].y + 0.06) * p.size + bounce, p.z)
    for (let j = 0; j < count; j++) {
      const parent = rig.parent[j],
        q = turns[j],
        v = points[j]
      angleAt(q, other, idle, j)
      if (reaction) q.slerp(angleAt(gesture, other, reaction, j), blend)
      if (parent < 0) {
        v.copy(rest[j])
      } else {
        v.subVectors(rest[j], rest[parent]).applyQuaternion(turns[parent]).add(points[parent])
        q.premultiply(turns[parent])
      }
      if (j === spine) {
        q.premultiply(
          gesture.setFromEuler(
            angle.set(0.017 + 0.03 * Math.sin(phase) - 0.1 * blend, (look - yaw) * 0.2 * attention, sway, 'YXZ'),
          ),
        )
      }
      if (j === head) {
        gesture.setFromEuler(
          angle.set(
            pitch + 0.045 * Math.sin(phase * 3.1),
            clamp(look - yaw, -1, 1) + 0.045 * Math.sin(phase * 2),
            sway,
            'YXZ',
          ),
        )
        q.slerp(gesture, Math.min(0.94, attention + 0.09) * (1 - 0.68 * blend))
      }
      point.copy(rest[j]).applyQuaternion(q).negate().add(v)
      transform.makeRotationFromQuaternion(q).setPosition(point).premultiply(base)
      transform.transpose().toArray(pixels, (p.index * count + j) * 16)
    }
    pixels[p.index * count * 16 + 12] = roots[k + 3] * (1 - idle.t) + roots[k + 7] * idle.t
  }

  function update(dt: number, tail: number, focus = 0, height = 1.22) {
    time += dt
    let posed = false
    for (const p of seats) {
      const x = p.x + tail
      if (Math.abs(x) < 24) {
        pose(p, x, focus, height)
        posed = true
      }
    }
    if (posed) texture.needsUpdate = true
  }

  function startle(tail: number, x: number, power: number) {
    for (const p of seats) {
      const d = Math.abs(p.x + tail - x),
        alarm = alarms[p.index]
      if (d > 12 || time - alarm.time < 1.6) continue
      alarm.time = time + 0.035 + 0.15 * p.timing + d * 0.016
      alarm.strength = clamp(power * 0.84, 0, 1) * (1 - smoothstep(d, 4, 12))
    }
  }

  function reset() {
    time = 0
    for (const alarm of alarms) alarm.time = -10
  }
  return { texture, update, startle, reset }
}
