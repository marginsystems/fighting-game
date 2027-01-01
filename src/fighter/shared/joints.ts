import type { BodyJoint, BodyPart } from './load.ts'
import type { Quat, Vec3 } from '../../math.ts'
import { sub, rot, dot, cross, unit, len, qmul, qinv, qunit, qaxis, smooth } from '../../math.ts'

export const turnTo = (a: Vec3, b: number[]): Quat => {
  const c = cross(a, b),
    w = 1 + dot(a, b)
  return w < 1e-5 ? [1, 0, 0, 0] : qunit([c[0], c[1], c[2], w])
}
const apart = (r: Quat, axis: Vec3): [Quat, number] => {
  const s = turnTo(axis, rot(r, axis)),
    t = qmul(qinv(s), r)
  let a = 2 * Math.atan2(t[0] * axis[0] + t[1] * axis[1] + t[2] * axis[2], t[3])
  if (a > Math.PI) a -= 2 * Math.PI
  else if (a < -Math.PI) a += 2 * Math.PI
  return [s, a]
}

export function requiredJoint(index: ReadonlyMap<string, number>, name: string): number {
  const i = index.get(name)
  if (i === undefined) throw new Error('Missing fighter joint ' + name)
  return i
}

interface Twist {
  i: number
  up: number
  end?: number
  axis: Vec3
  long: number
  stops: Vec3
  to: [number, number, number]
}
export class Joints {
  declare bones: BodyJoint[]
  declare list: Twist[]
  declare of: Map<number, Twist>
  constructor(bones: BodyJoint[], index: Map<string, number>) {
    this.bones = bones
    this.list = []
    this.of = new Map()
    const more = (name: string, i: number) => {
      const b = bones[i],
        k = bones.length
      bones.push({ name, up: i, p: b.p, q: b.q, ours: b.ours, helper: true })
      index.set(name, k)
      return k
    }
    for (const e of ['_r', '_l'])
      for (const [name, next, last] of [
        ['upperarm', 'lowerarm'],
        ['thigh', 'calf'],
        ['lowerarm', 'hand', 'hand'],
      ]) {
        const i = requiredJoint(index, name + e),
          way = sub(bones[requiredJoint(index, next + e)].p, bones[i].p),
          top = more(name + e + '_top', i),
          other = more(name + e + (last ? '_end' : '_mid'), i)
        const one: Twist = {
          i,
          up: bones[i].up,
          end: last ? requiredJoint(index, last + e) : undefined,
          axis: unit(way),
          long: len(way),
          stops: last ? [0.05, 0.5, 0.96] : [0.08, 0.46, 0.92],
          to: last ? [top, i, other] : [top, other, i],
        }
        this.list.push(one)
        this.of.set(i, one)
      }
  }

  share(mesh: Pick<BodyPart, 'geometry'>): void {
    const g = mesh.geometry,
      p = g.attributes.position.array,
      si = g.attributes.skinIndex.array,
      sw = g.attributes.skinWeight.array,
      n = p.length / 3,
      big = new Map<number, number>(),
      put = (b: number, w: number) => {
        if (w > 1e-4) big.set(b, (big.get(b) || 0) + w)
      }
    for (let v = 0; v < n; v++) {
      let influenced = false
      for (let j = 0; j < 4; j++) if (sw[v * 4 + j] > 0 && this.of.has(si[v * 4 + j])) influenced = true
      if (!influenced) continue
      big.clear()
      const at = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]
      for (let j = 0; j < 4; j++) {
        const w = sw[v * 4 + j],
          b = si[v * 4 + j],
          one = this.of.get(b)
        if (!w) continue
        if (!one) {
          put(b, w)
          continue
        }
        const t = dot(sub(at, this.bones[b].p), one.axis) / one.long,
          [a, m, e] = one.stops,
          f = t < m ? smooth(a, m, t) : 1 + smooth(m, e, t),
          k = Math.min(1, Math.floor(f))
        put(one.to[k], w * (1 - (f - k)))
        put(one.to[k + 1], w * (f - k))
      }
      const top = [...big].sort((x, y) => y[1] - x[1]).slice(0, 4)
      let sum = 0
      for (const x of top) sum += x[1]
      for (let j = 0; j < 4; j++) {
        si[v * 4 + j] = top[j] ? top[j][0] : 0
        sw[v * 4 + j] = top[j] ? top[j][1] / sum : 0
      }
    }
  }

  solve(P: Vec3[], D: Quat[]): void {
    for (const o of this.list) {
      const [s, a] = apart(qmul(qinv(D[o.up]), D[o.i]), o.axis),
        base = qmul(D[o.up], s),
        [x, y, z] = o.axis
      P[o.to[0]] = P[o.i]
      if (o.end) {
        D[o.to[0]] = base
        P[o.to[2]] = P[o.i]
        D[o.to[2]] = qmul(D[o.i], qaxis(x, y, z, apart(qmul(qinv(D[o.i]), D[o.end]), o.axis)[1]))
      } else {
        D[o.to[0]] = qmul(base, qaxis(x, y, z, a * 0.12))
        P[o.to[1]] = P[o.i]
        D[o.to[1]] = qmul(base, qaxis(x, y, z, a * 0.56))
      }
    }
  }
}
