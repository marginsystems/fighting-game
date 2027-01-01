import type { Slice } from './slice.ts'
import type { Cell, Chain, Piece, Rope } from './slice_types.ts'
import type { Vec3, Quat } from '../../math.ts'
import { requiredJoint } from './joints.ts'
import * as THREE from 'three'
import { BONES, ALL, WAYS } from './slice_types.ts'
import {
  add,
  sub,
  mad,
  dot,
  cross,
  unit,
  len,
  rot,
  qmul,
  qinv,
  qunit,
  nlerp,
  mix3,
  clamp,
  smooth,
  Q0,
} from '../../math.ts'

const STEP = 1 / 240,
  G = 9.81
export function piece(slice: Slice, c: Cell, shared: boolean): Piece {
  const s = c.sq.map((x: number) => x / c.area),
    points: Vec3[] = []
  let centre = c.mid.map((x: number) => x / c.area)
  const [x, y, z] = centre
  let xx = s[0] - x * x,
    yy = s[1] - y * y,
    zz = s[2] - z * z,
    xy = s[3] - x * y,
    xz = s[4] - x * z,
    yz = s[5] - y * z
  const { ropes, core } = makeRopes(slice, c.limbs),
    hard = c.tips.filter((t) => core & (1 << t.limb)),
    hull = ropes.length ? hard.flatMap((t) => t.tip.filter((p) => p !== null)) : []
  if (hull.length) {
    const lo = [0, 1, 2].map((k) => Math.min(...hull.map((p) => p[k]))),
      hi = [0, 1, 2].map((k) => Math.max(...hull.map((p) => p[k])))
    centre = lo.map((a, k) => (a + hi[k]) / 2)
    ;[xx, yy, zz] = lo.map((a, k) => (hi[k] - a) ** 2 / 10)
    xy = xz = yz = 0
  }
  WAYS.forEach((_, k) => {
    let best = null
    for (const t of hard) if (t.tip[k] && (!best || t.far[k] > best.far[k])) best = t
    const t = best?.tip[k]
    if (t && !points.some((q) => len(sub(q, sub(t, centre))) < 0.012)) points.push(sub(t, centre))
  })
  const size = Math.max(0.02, ...points.map(len)),
    mass = Math.max(0.15, 1000 * c.area * Math.sqrt(xx + yy + zz) * 0.3),
    f = mass * 0.62,
    add1 = mass * 4e-5,
    I = [f * (yy + zz) + add1, f * (xx + zz) + add1, f * (xx + yy) + add1, -f * xy, -f * xz, -f * yz],
    balls: { r: Vec3; size: number }[] = []
  const away = (p: Vec3) => {
      let r = 9
      slice.planes.forEach((q, j) => {
        if (c.side[j]) r = Math.min(r, c.side[j] * (dot(p, q.normal) - dot(q.at, q.normal)))
      })
      return r
    },
    ball = (p: Vec3, size: number, near: number) => {
      const r = Math.min(size, away(p))
      if (r > 0.014 && !balls.some((b) => len(sub(b.r, sub(p, centre))) < Math.max(b.size, r) * near))
        balls.push({ r: sub(p, centre), size: r })
    }
  for (const s of slice.body.shapes) {
    if (!(core & (1 << slice.limbs[s.bone]))) continue
    const e = s.place(slice.P, slice.D),
      a = e.slice(0, 3),
      d = sub(e.slice(3), a),
      L = len(d)
    slice.planes.forEach((q, i: number) => {
      if (!c.side[i] || !(c.cut & (1 << i))) return
      const down = dot(d, q.normal),
        t = Math.abs(down) > 1e-6 ? dot(sub(q.at, a), q.normal) / down : -1
      if (t < -0.1 || t > 1.1) return
      const R = s.r[0] + (s.r[1] - s.r[0]) * clamp(t),
        r = Math.min(0.042, R * 0.8),
        mid = mad(mad(a, d, t), q.normal, c.side[i] * r),
        u = unit(cross(Math.abs(q.normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], q.normal)),
        v = cross(q.normal, u)
      ball(mid, r * 1.02, 0.5)
      if (R > 0.055)
        for (let k = 0; k < 6; k++)
          ball(mad(mad(mid, u, Math.cos(k * 1.0472) * (R - r)), v, Math.sin(k * 1.0472) * (R - r)), r * 1.02, 0.8)
    })
    for (let i = 0, m = Math.max(1, Math.ceil(L / Math.max(0.05, s.r[0]))); i <= m; i++)
      ball(mad(a, d, i / m), (s.r[0] + ((s.r[1] - s.r[0]) * i) / m) * 0.92, 0.75)
  }
  const reach = [0, 1, 2].map((c) => {
      let lo = 9,
        hi = -9
      for (const q of points) {
        lo = Math.min(lo, q[c])
        hi = Math.max(hi, q[c])
      }
      return hi - lo
    }),
    far = [...reach].sort((x, y) => y - x),
    tall = far[0] > far[1] * 1.12 ? reach.map((x) => (x === far[0] ? 1 : 0)) : null
  const M = new THREE.Matrix4(),
    self = slice
  ;[0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => {
    M.elements[i] = c.side[i] || 0
  })
  M.elements[8] = shared ? c.limbs : ALL
  M.elements[9] = shared ? 1 : 0
  return {
    centre,
    place: [0, 0, 0],
    turn: Q0,
    speed: [0, 0, 0],
    spin: [0, 0, 0],
    size,
    floor: 0,
    free: true,
    mass,
    inv: inverse(I),
    points,
    tall,
    balls,
    ropes,
    side: c.side,
    cut: c.cut,
    box: c.box,
    limbs: c.limbs,
    area: c.area,
    M,
    rest: 0,
    asleep: false,
    was: { place: [0, 0, 0], turn: Q0 },
    X: [0, 0, 0],
    R: [],
    W: [],
    im: 0,
    set: false,
    B: balls.map(({ r, size }) => ({ r, size, x: 0, y: 0, z: 0 })),
    touch: 0,
    at() {
      const p = new THREE.Vector3(...add(this.centre, this.place)).applyMatrix4(self.world)
      return [p.x, p.y, p.z]
    },
  }
}
function makeRopes(slice: Slice, limbs: number) {
  const whole = (l: number) => !!(limbs & (1 << l)) && !(slice.torn & (1 << l)) && slice.homes[l] === 1,
    at = (s: string) => slice.P[requiredJoint(slice.body.index, s)],
    own = (s: string) => (slice.body.rig ? slice.body.rig.q[requiredJoint(slice.body.skeleton.index, s)] : Q0),
    chains: Chain[] = []
  let core = limbs
  for (const [t, S, e] of [
    ['_r', 'R', 1],
    ['_l', 'L', -1],
  ] as const)
    for (const leg of [false, true]) {
      const u = (leg ? 6 : 2) + (e > 0 ? 0 : 2),
        names = leg ? ['thigh' + t, 'calf' + t, 'foot' + t] : ['upperarm' + t, 'lowerarm' + t, 'middle_01' + t]
      if (!whole(u + 1) || !(limbs & (1 << u))) continue
      const both = whole(u) && !!(limbs & 1),
        p = names.map(at).slice(both ? 0 : 1),
        front = rot(own((leg ? 'thigh' : 'arm') + S), [leg ? -1 : 1, 0, 0])
      chains.push({
        kind: leg ? 'leg' : 'arm',
        side: e,
        limbs: both ? [u, u + 1] : [u + 1],
        home: p,
        front,
        thick: leg ? (both ? [0.062, 0.058] : [0.058]) : both ? [0.045, 0.04] : [0.04],
        base: slice.D[requiredJoint(slice.body.index, leg ? 'pelvis' : 'spine_03')],
        bent: at(names[0]),
      })
      core &= ~(both ? (1 << u) | (2 << u) : 2 << u)
    }
  if (whole(1) && limbs & 1) {
    const h = requiredJoint(slice.body.index, 'Head')
    chains.push({
      kind: 'head',
      side: 0,
      limbs: [1],
      home: [at('neck_01'), add(slice.P[h], rot(slice.D[h], [0.012, 0.085, 0]))],
      front: [1, 0, 0],
      thick: [0.092],
      base: slice.D[requiredJoint(slice.body.index, 'spine_03')],
    })
    core &= ~2
  }
  const ropes = chains.map((r): Rope => {
    const x = r.home.slice(1)
    return {
      ...r,
      long: x.map((p, i) => len(sub(p, r.home[i]))),
      ways: x.map((p, i) => unit(sub(p, r.home[i]))),
      x,
      old: x,
      v: x.map(() => [0, 0, 0]),
    }
  })
  return { ropes, core }
}
export function update(slice: Slice, dt: number): void {
  if (slice.state !== 'open' || !(dt > 0)) return
  slice.left += Math.min(dt, 0.1)
  while (slice.left >= STEP) {
    slice.left -= STEP
    slice.time += STEP
    for (const p of slice.pieces) {
      p.was.place = p.place
      p.was.turn = p.turn
      for (const r of p.ropes) r.old = r.x
    }
    step(slice, STEP)
    for (const p of slice.pieces) if (p.ropes.length) swing(slice, p, STEP)
  }
  slice.v.uBleed.value = clamp((slice.time + slice.left) / 2.4)
  lay(slice, slice.left / STEP)
  char(slice)
}
function char(slice: Slice): void {
  const f = slice.body.fire,
    front = f?.on ? f.u.uFire.value.x : -9,
    x = slice.v.uChar.value
  slice.lines.slice(0, BONES).forEach((l, k) => {
    x[k] = front > -9 ? smooth(-0.02, 0.16, front - f.way(...mix3(l.a, l.b, 0.5))) : 0
  })
}
export function lay(slice: Slice, part: number): void {
  for (let k = 1; k <= slice.pieces.length; k++) {
    const p = slice.pieces[k - 1],
      place = p.free ? mix3(p.was.place, p.place, part) : p.place,
      turn = p.free ? nlerp(p.was.turn, p.turn, part) : p.turn,
      at = sub(add(p.centre, place), rot(turn, p.centre))
    for (const s of [...slice.sets, slice.caps])
      for (const m of [s.near[k], s.far[k]])
        if (m?.visible) {
          m.position.set(...at)
          m.quaternion.set(...turn)
        }
  }
  limp(slice, part)
}
function step(slice: Slice, h: number): void {
  const P = slice.pieces,
    grow = 0.72 + 0.28 * clamp(slice.time / 0.5)
  for (const p of P) {
    if (!p.free || p.asleep) {
      p.X = add(p.centre, p.place)
      p.R = matrix(p.turn)
      if (!p.free) {
        p.speed = [0, 0, 0]
        p.spin = [0, 0, 0]
      }
      p.W = [0, 0, 0, 0, 0, 0]
      p.im = 0
      continue
    }
    p.speed = [p.speed[0], p.speed[1] - G * h, p.speed[2]]
    p.X = add(p.centre, p.place)
    p.R = matrix(p.turn)
    p.W = turned(p.R, p.inv)
    p.im = 1 / p.mass
    if (p.fall && slice.time < 2.2) {
      const up = p.R[4]
      if (up > 0.62) {
        p.speed = mad(p.speed, p.fall, 1.1 * h)
        const s = 2.6 * h * Math.min(1, 0.35 + slice.time)
        p.spin = add(p.spin, [p.fall[2] * s, 0, -p.fall[0] * s])
      }
    }
  }
  for (const p of P) {
    if (!p.set || p.im !== 0 || !p.free || grow < 1)
      p.balls.forEach((b, i) => {
        const q = p.B[i],
          r = (q.r = turnBy(p.R, b.r))
        q.x = p.X[0] + r[0]
        q.y = p.X[1] + r[1]
        q.z = p.X[2] + r[2]
        q.size = b.size * grow
      })
    p.set = grow >= 1
  }
  for (let i = 0; i < P.length; i++)
    for (let j = i + 1; j < P.length; j++) {
      const a = P[i],
        b = P[j]
      if ((a.im === 0 && b.im === 0) || len(sub(a.X, b.X)) > a.size + b.size) continue
      for (const s of a.B) {
        const ex = s.x - b.X[0],
          ey = s.y - b.X[1],
          ez = s.z - b.X[2],
          far = s.size + b.size
        if (ex * ex + ey * ey + ez * ez > far * far) continue
        for (const t of b.B) {
          const dx = t.x - s.x,
            dy = t.y - s.y,
            dz = t.z - s.z,
            both = s.size + t.size,
            l2 = dx * dx + dy * dy + dz * dz
          if (l2 >= both * both || l2 < 1e-10) continue
          const l = Math.sqrt(l2),
            deep = both - l,
            n = [dx / l, dy / l, dz / l],
            ra = mad(s.r, n, s.size),
            rb = mad(t.r, n, -t.size),
            rel = sub(add(b.speed, cross(b.spin, rb)), add(a.speed, cross(a.spin, ra))),
            vn = dot(rel, n)
          if (vn < -0.35) {
            for (const q of [a, b])
              if (q.asleep) {
                q.asleep = false
                q.rest = 0
                q.R = matrix(q.turn)
                q.W = turned(q.R, q.inv)
                q.im = 1 / q.mass
              }
          }
          const hold = Math.min(1.2, deep * 12)
          if (vn < hold) {
            const ka = cross(ra, n),
              kb = cross(rb, n),
              k = a.im + b.im + dot(ka, sym(a.W, ka)) + dot(kb, sym(b.W, kb))
            if (k > 1e-9) {
              const J = (hold - vn) / k,
                tx = mad(rel, n, -vn),
                tl = len(tx),
                jt = tl > 1e-4 ? -Math.min(J * 0.35, tl / (k * 2.5)) / tl : 0,
                imp = mad(mad([0, 0, 0], n, J), tx, jt)
              kick(b, rb, imp, 1)
              kick(a, ra, imp, -1)
            }
          }
        }
      }
    }
  for (const p of P) {
    if (p.im === 0) continue
    let low = 0,
      hits = 0,
      hard = 0,
      tips = false
    for (let turn = 0; turn < 3; turn++)
      for (const q of p.points) {
        const y = p.X[1] + p.R[3] * q[0] + p.R[4] * q[1] + p.R[5] * q[2] - p.floor
        if (y > 0.002) continue
        const r = turnBy(p.R, q),
          v = add(p.speed, cross(p.spin, r)),
          a = cross(r, [0, 1, 0]),
          k = p.im + dot(a, sym(p.W, a)),
          want = v[1] < -1.1 ? -v[1] * 0.16 : 0
        if (turn === 0) {
          hits++
          low = Math.min(low, y)
          hard = Math.max(hard, -v[1])
        }
        if (v[1] < want) {
          const J = (want - v[1]) / k,
            t = [v[0], 0, v[2]],
            l = len(t),
            jt = l > 1e-5 ? -Math.min(J * 0.62, l / (k * 1.6)) / l : 0
          kick(p, r, [t[0] * jt, J, t[2] * jt], 1)
        }
      }
    if (hits) {
      const s = Math.exp(-h * (3.2 + 5 * clamp(slice.time - 1.6)))
      p.spin = p.spin.map((x: number) => x * s)
      if (hard > 1.2 && slice.time - p.touch > 0.12 && slice.cuts?.land) {
        const at = p.at()
        slice.cuts.land([at[0], p.floor, at[2]], hard, p)
      }
      p.touch = slice.time
    }
    if (hits && p.tall && slice.time > 0.25) {
      const a = turnBy(p.R, p.tall)
      if (Math.abs(a[1]) > 0.5) {
        const e = Math.sign(a[1]),
          l = Math.hypot(a[0], a[2]),
          [x, z] = l > 0.02 ? [(a[0] * e) / l, (a[2] * e) / l] : [1, 0]
        tips = true
        p.spin = add(p.spin, [z * 18 * h, 0, -x * 18 * h])
      }
    }
    p.speed = p.speed.map((x: number) => clamp(x, -14, 14))
    p.spin = p.spin.map((x: number) => clamp(x, -18, 18))
    p.place = mad(p.place, p.speed, h)
    if (low < -0.0008) p.place = [p.place[0], p.place[1] + Math.min(0.012, -low * 0.4), p.place[2]]
    const w = p.spin,
      q = p.turn,
      d = qmul([(w[0] * h) / 2, (w[1] * h) / 2, (w[2] * h) / 2, 0], q)
    p.turn = qunit([q[0] + d[0], q[1] + d[1], q[2] + d[2], q[3] + d[3]])
    if (hits && !tips && len(p.speed) < 0.09 && len(p.spin) < 0.45) {
      p.rest += h
      if (p.rest > 0.3) {
        p.asleep = true
        p.speed = [0, 0, 0]
        p.spin = [0, 0, 0]
      }
    } else p.rest = 0
  }
}

function swing(slice: Slice, p: Piece, h: number): void {
  const X = add(p.centre, p.place),
    R = matrix(p.turn),
    T = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]
  let feet = 0
  for (const r of p.ropes) {
    const from = add(X, turnBy(R, sub(r.home[0], p.centre))),
      keep = Math.exp(-h * (r.kind === 'head' ? 5 : 1.4)),
      y = r.x.map((x, i): Vec3 => {
        const v = r.v[i]
        return [x[0] + v[0] * keep * h, x[1] + (v[1] * keep - G * h) * h, x[2] + v[2] * keep * h]
      })
    for (let turn = 0; turn < 4; turn++) {
      let a = from
      y.forEach((_, i: number) => {
        let d = turnBy(T, unit(sub(y[i], a)))
        d = i === 0 ? limit(r, d) : bend(r, unit(turnBy(T, sub(y[0], from))), d)
        const to = add(
          a,
          turnBy(
            R,
            d.map((k) => k * r.long[i]),
          ),
        )
        if (i === 1) {
          const back = sub(y[1], to)
          y[0] = mad(y[0], back, 0.3)
        }
        y[i] = to
        a = y[i]
      })
      y.forEach((q, i: number) => {
        if (r.kind !== 'head' && !(i === 0 && r.limbs.length === 2))
          for (const b of p.B || []) {
            const dx = q[0] - b.x,
              dy = q[1] - b.y,
              dz = q[2] - b.z,
              need = b.size * 0.92 + r.thick[i] * 0.8,
              l2 = dx * dx + dy * dy + dz * dz
            if (l2 >= need * need || l2 < 1e-10) continue
            const k = need / Math.sqrt(l2)
            y[i] = q = [b.x + dx * k, b.y + dy * k, b.z + dz * k]
          }
        const low = p.floor + r.thick[i]
        if (q[1] < low) {
          const s = 0.45
          y[i] = [q[0] + (r.x[i][0] - q[0]) * s, low, q[2] + (r.x[i][2] - q[2]) * s]
          if (r.kind === 'leg' && i === r.thick.length - 1) feet++
        }
      })
    }
    let a = from
    y.forEach((q, i) => {
      y[i] = mad(a, unit(sub(q, a)), r.long[i])
      a = y[i]
    })
    r.v = y.map((q, i) => {
      const v = sub(q, r.x[i]).map((k) => k / h),
        l = len(v)
      return l > 9 ? v.map((k) => (k * 9) / l) : v
    })
    r.x = y
  }
  if (feet && p.R[4] > 0.5 && X[1] > 0.45)
    p.speed[1] += Math.min(1, feet / 8) * G * h * clamp(0.86 - slice.time * 1.1, 0.3, 1)
}
function limit(r: Rope, d: Vec3) {
  if (r.kind === 'arm') return d
  const q = rot(qinv(r.base), d)
  if (r.kind === 'head') {
    if (q[1] < 0.62) {
      const l = Math.hypot(q[0], q[2]) || 1,
        k = Math.sqrt(1 - 0.62 * 0.62) / l
      return rot(r.base, [q[0] * k, 0.62, q[2] * k])
    }
    return d
  }
  const z = q[2] * r.side
  return unit(rot(r.base, [Math.max(q[0], -0.3), Math.min(q[1], 0.25), clamp(z, -0.18, 0.7) * r.side]))
}
function bend(r: Rope, up: Vec3, d: number[]) {
  const s = toward(r.ways[0], up),
    front = unit(sub(rot(s, r.front), mad([0, 0, 0], up, dot(rot(s, r.front), up)))),
    axis = cross(up, front),
    a = Math.max(dot(d, up), -0.72),
    f = Math.max(dot(d, front), 0.04),
    t = clamp(dot(d, axis), -0.16, 0.16)
  return unit(mad(mad(mad([0, 0, 0], up, a), front, f), axis, t))
}
function limp(slice: Slice, part: number): void {
  const n = slice.body.bones.length,
    T = slice.now,
    D = slice.data
  let moved = false
  for (const p of slice.pieces)
    for (const r of p.ropes) {
      if (!moved) {
        T.set(D)
        moved = true
      }
      const at = p.free ? mix3(p.was.place, p.place, part) : p.place,
        q = qinv(p.free ? nlerp(p.was.turn, p.turn, part) : p.turn),
        from = r.home[0],
        x = r.x.map((k, i) => add(rot(q, sub(mix3(r.old[i], k, part), add(p.centre, at))), p.centre))
      const s = toward(r.ways[0], unit(sub(x[0], from))),
        go: [Quat, Vec3][] = [[s, sub(from, rot(s, from))]]
      if (x.length > 1) {
        const e = toward(r.ways[1], rot(qinv(s), unit(sub(x[1], x[0])))),
          b = r.home[1],
          m = sub(b, rot(e, b))
        go.push([qmul(s, e), add(rot(s, m), go[0][1])])
      }
      for (let i = 0; i < n; i++) {
        const l = r.limbs.indexOf(slice.limbs[i])
        if (l < 0) continue
        const [w, m] = go[l],
          o = (n + i) * 4
        T.set(qmul(w, [D[i * 4], D[i * 4 + 1], D[i * 4 + 2], D[i * 4 + 3]]), i * 4)
        T.set(add(rot(w, [D[o], D[o + 1], D[o + 2]]), m), o)
      }
    }
  if (moved) slice.tNow.needsUpdate = true
}

function toward(a: number[], b: Vec3): Quat {
  const c = cross(a, b),
    w = 1 + dot(a, b)
  if (w < 1e-4) {
    const s = Math.abs(a[0]) < 0.8 ? unit(cross(a, [1, 0, 0])) : unit(cross(a, [0, 1, 0]))
    return [s[0], s[1], s[2], 0]
  }
  return qunit([c[0], c[1], c[2], w])
}
const matrix = ([x, y, z, w]: Quat) => [
  1 - 2 * (y * y + z * z),
  2 * (x * y - z * w),
  2 * (x * z + y * w),
  2 * (x * y + z * w),
  1 - 2 * (x * x + z * z),
  2 * (y * z - x * w),
  2 * (x * z - y * w),
  2 * (y * z + x * w),
  1 - 2 * (x * x + y * y),
]
const turnBy = (R: number[], v: number[]): Vec3 => [
  R[0] * v[0] + R[1] * v[1] + R[2] * v[2],
  R[3] * v[0] + R[4] * v[1] + R[5] * v[2],
  R[6] * v[0] + R[7] * v[1] + R[8] * v[2],
]
const sym = (m: number[], v: Vec3): Vec3 => [
  m[0] * v[0] + m[3] * v[1] + m[4] * v[2],
  m[3] * v[0] + m[1] * v[1] + m[5] * v[2],
  m[4] * v[0] + m[5] * v[1] + m[2] * v[2],
]
const kick = (p: Piece, r: number[], j: number[], s: number) => {
  if (p.im === 0) return
  p.speed = mad(p.speed, j, p.im * s)
  p.spin = mad(p.spin, sym(p.W, cross(r, j)), s)
}
function inverse([a, b, c, d, e, f]: number[]) {
  const A = b * c - f * f,
    B = e * f - d * c,
    C = d * f - b * e,
    det = a * A + d * B + e * C,
    k = Math.abs(det) > 1e-18 ? 1 / det : 0
  return [A * k, (a * c - e * e) * k, (a * b - d * d) * k, B * k, C * k, (d * e - a * f) * k]
}
function turned(R: number[], m: number[]) {
  const row = (i: number) => sym(m, [R[i], R[i + 1], R[i + 2]]),
    a = row(0),
    b = row(3),
    c = row(6),
    at = (r: number[], i: number) => r[0] * R[i] + r[1] * R[i + 1] + r[2] * R[i + 2]
  return [at(a, 0), at(b, 3), at(c, 6), at(a, 3), at(a, 6), at(b, 6)]
}
