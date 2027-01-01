import type { Kit } from './foresight-kit.ts'
import type { Blows } from './foresight-blows.ts'
import { FREE } from './foresight-bits.ts'
import { SHOCK, PUNCH } from './warp.ts'

const MOST = 16,
  ROW = 6

export class Swing {
  declare at: Float32Array
  declare n: number
  declare head: number
  constructor() {
    this.at = new Float32Array(MOST * ROW)
    this.n = 0
    this.head = 0
  }
  clear(): void {
    this.n = this.head = 0
  }
  slot(back: number): number {
    return ((this.head - 1 - back + MOST * 2) % MOST) * ROW
  }
  add(x: number, y: number, z: number, cx: number, cy: number, cz: number): void {
    const d = this.at
    if (this.n) {
      const o = this.slot(0),
        gap = Math.hypot(x - d[o], y - d[o + 1], z - d[o + 2])
      if (gap < 0.04) return
      if (gap > 1.2) this.clear()
    }
    const o = this.head * ROW
    d[o] = x
    d[o + 1] = y
    d[o + 2] = z
    d[o + 3] = cx
    d[o + 4] = cy
    d[o + 5] = cz
    this.head = (this.head + 1) % MOST
    if (this.n < MOST) this.n++
  }
  length(): number {
    const d = this.at
    let l = 0
    for (let i = 1; i < this.n; i++) {
      const a = this.slot(i),
        b = this.slot(i - 1)
      l += Math.hypot(d[b] - d[a], d[b + 1] - d[a + 1], d[b + 2] - d[a + 2])
    }
    return l
  }
}

export type Sweeps = ReturnType<typeof sweeps>
export const createSweeps = (K: Kit, B: Blows): Sweeps => sweeps(K, B)

function sweeps(K: Kit, { core, punch, lamp, way }: Blows) {
  const { ctx, r, bell, some, mood, S, M, shape, shards, spike } = K,
    { warp } = ctx,
    P = new Float32Array((MOST + 8) * ROW)

  function fallback(x: number, y: number, dir: number, cx: number) {
    const R = Math.min(1.1, Math.max(0.7, Math.abs(x - cx)))
    for (let i = 0; i < 8; i++) {
      const t = -1.9 + (i / 7) * 2.1,
        o = i * ROW
      P[o] = cx + dir * Math.cos(t) * R
      P[o + 1] = y - 0.25 + Math.sin(t) * 0.8 + 0.1
      P[o + 2] = -0.5 * Math.sin((i / 7) * 3.14) - 0.1
      P[o + 3] = cx
      P[o + 4] = y - 0.25
      P[o + 5] = 0
    }
    return 8
  }

  function gather(path: Swing | null, x: number, y: number, z: number, dir: number, cx: number, most = 2.2): number {
    if (!path || path.n < 3 || path.length() < 0.4) return fallback(x, y, dir, cx)
    let n = 0,
      run = 0,
      first = path.n - 1
    const d = path.at
    for (let i = 1; i < path.n; i++) {
      const a = path.slot(i),
        b = path.slot(i - 1)
      run += Math.hypot(d[b] - d[a], d[b + 1] - d[a + 1], d[b + 2] - d[a + 2])
      if (run > most) {
        first = i
        break
      }
    }
    for (let i = first; i >= 0; i--) {
      const o = path.slot(i)
      for (let k = 0; k < ROW; k++) P[n * ROW + k] = d[o + k]
      n++
    }
    const e = (n - 1) * ROW,
      gap = Math.hypot(x - P[e], y - P[e + 1])
    if (gap > 0.08 && gap < 0.8 && (x - P[e]) * dir > -0.05) {
      P.copyWithin(n * ROW, e, e + ROW)
      P[n * ROW] = x
      P[n * ROW + 1] = y
      P[n * ROW + 2] = z
      n++
    }
    return n
  }

  function extend(n: number, dir: number, far: number): number {
    const e = (n - 1) * ROW,
      q = (n - 3) * ROW
    let tx = P[e] - P[q],
      ty = P[e + 1] - P[q + 1],
      tz = P[e + 2] - P[q + 2]
    const l = Math.hypot(tx, ty, tz) || 1
    tx = (tx / l) * 0.6 + dir * 0.5
    ty = (ty / l) * 0.7 + 0.1
    tz = (tz / l) * 0.5 - 0.25
    const m = Math.hypot(tx, ty, tz) || 1
    tx /= m
    ty /= m
    tz /= m
    let px = P[e],
      py = P[e + 1],
      pz = P[e + 2]
    for (let i = 0; i < 4; i++) {
      const s = far / 4,
        o = n++ * ROW
      px += tx * s
      py = Math.max(0.15, py + ty * s)
      pz += tz * s
      P[o] = px
      P[o + 1] = py
      P[o + 2] = pz
      P[o + 3] = P[e + 3] + dir * s * (i + 1) * 0.6
      P[o + 4] = P[e + 4]
      P[o + 5] = P[e + 5]
      const bend = 0.16 * dir,
        c = Math.cos(bend),
        sn = Math.sin(bend),
        nx = tx * c - ty * sn
      ty = tx * sn + ty * c
      tx = nx
    }
    return n
  }

  function lay(n: number, hitAt: number, dir: number, p: number, kick: number) {
    const scale = Math.max(p, 0.7),
      every = Math.max(1, Math.round((n * 0.8) / some(11 * p))),
      gaps = r() * 6
    for (let i = 1; i < n; i++) {
      const o = i * ROW,
        q = o - ROW,
        u = i <= hitAt ? i / hitAt : 1,
        past = i > hitAt ? (i - hitAt) / (n - 1 - hitAt) : 0,
        thick = past ? 1 - past * 0.6 : 0.3 + 0.7 * u
      let tx = P[o] - P[q],
        ty = P[o + 1] - P[q + 1],
        tz = P[o + 2] - P[q + 2]
      const l = Math.hypot(tx, ty, tz) || 1
      tx /= l
      ty /= l
      tz /= l
      let ox = P[o] - P[o + 3],
        oy = P[o + 1] - P[o + 4],
        oz = P[o + 2] - P[o + 5]
      const ol = Math.hypot(ox, oy, oz) || 1
      ox /= ol
      oy /= ol
      oz /= ol
      const wait = past * 0.08 + (past ? 0 : u * 0.02),
        v = kick * (0.6 + r() * 0.8)
      if ((i % every === 0 && u > 0.3) || i === hitAt) {
        const out = 0.05 + r() * 0.18,
          b = S.add(
            P[o] + ox * out,
            P[o + 1] + oy * out,
            Math.min(P[o + 2] + oz * out, 0.1) - 0.15 - r() * 0.2,
            tx,
            ty,
            tz,
            (0.07 + r() * 0.08) * (0.6 + thick * 0.7) * scale,
            0.35 + r() * 0.25,
          )
        S.hang(b, 0.08 + r() * 0.14, 0.14 + u * 0.1, FREE, 14)
        b.wait = wait
        b.kx = tx * v + ox * 1.5 + dir * kick * 0.5
        b.ky = ty * v + oy * 1.2 + bell()
        b.kz = Math.min(tz * v, 0) - 0.6
        shape(b, 1.5, i % 3 === 0 ? 4 : i % 3 === 1 ? 1 : 2)
        b.kind = 1
        b.heat = 1.25
        b.keep = 0.8 + r() * 0.2
        b.drop = 4
        b.free = mood.free
      }
      for (let j = 0; j < 3; j++) {
        const f = r(),
          inset = -r() * 0.25,
          m = M.add(
            P[q] + tx * l * f + ox * inset,
            P[q + 1] + ty * l * f + oy * inset,
            P[q + 2] + tz * l * f + oz * inset - 0.1,
            tx,
            ty,
            tz,
            0.005 + r() ** 2 * 0.008,
            0.25 + r() * 0.35,
          )
        M.hang(m, 0.1 + r() * 0.3, 0.1 + r() * 0.15, FREE, 10)
        m.wait = wait
        m.kx = tx * v + dir * 2
        m.ky = ty * v + bell()
        m.kz = -1
        m.tail = 0.03
        m.heat = 1.1
        m.power = (0.7 + r() * 0.7) * (0.5 + thick * 0.5)
        m.drop = 2.5
        m.thick = 1
        m.free = mood.free
      }
      if (i % 2 === 0 && Math.sin(i * 1.7 + gaps) > -0.75) {
        const s0 = Math.max(0, i - 2) * ROW
        for (let lane = 0; lane < (p > 0.9 ? 3 : p > 0.7 ? 2 : 1); lane++) {
          const off = lane === 2 ? 0.14 + r() * 0.06 : lane ? -0.18 - r() * 0.08 : 0.03 + r() * 0.05,
            sx = P[s0] + ox * off,
            sy = P[s0 + 1] + oy * off,
            sz = P[s0 + 2] + oz * off - 0.05,
            ex = P[o] + ox * off - sx,
            ey = P[o + 1] + oy * off - sy,
            ez = P[o + 2] + oz * off - sz,
            el = Math.hypot(ex, ey)
          if (el < 0.08) continue
          const mid = q,
            bulge = ((P[mid] + ox * off - sx) * -ey + (P[mid + 1] + oy * off - sy) * ex) / (el * el)
          const b = spike(
            sx,
            sy,
            sz,
            ex,
            ey,
            ez,
            (0.016 + 0.026 * thick) * (lane ? 0.6 : 1),
            0.22 + r() * 0.12,
            0.95 + r() * 0.25,
            1.3,
          )
          b.dx = ex * 1.15
          b.dy = ey * 1.15
          b.dz = ez * 1.15
          b.bend = Math.max(-0.3, Math.min(0.3, bulge))
          b.wait = wait
        }
      }
    }
  }

  function arc(x: number, y: number, z: number, dir: number, p: number, cx: number, path: Swing | null = null) {
    const n = gather(path, x, y, z, dir, cx),
      e = (n - 1) * ROW,
      q = Math.max(0, n - 4) * ROW,
      rise = Math.max(-0.4, Math.min(0.9, Math.atan2(P[e + 1] - P[q + 1], Math.max(0.2, (P[e] - P[q]) * dir))))
    core(x, y, z, way(dir, rise * 0.6), p)
    punch(x, y, z, way(dir, rise * 0.7), p * 0.9, 0.5, 1.5)
    const all = extend(n, dir, 0.9 * p)
    lay(all, n - 1, dir, p, 5)
    shards(x + dir * 0.15, y, z, {
      n: 14 * p,
      a: way(dir, rise * 0.7),
      spread: 0.5,
      reach: 1.0,
      size: 0.1,
      hold: 0.12,
      kick: 6,
      life: 0.42,
      long: 1.5,
      even: 0.35,
      from: 0.15,
    })
    warp.add(SHOCK, x - dir * 0.2, y, z, dir, 0.2, 0, 0.2, 0.4, 1.5 * p, 0.9)
    warp.add(PUNCH, x + dir * 0.3, y, z, dir, rise * 0.5, 0, 0.12, 0.4, 0.8, 0.7)
    lamp(x, y, z, dir, p)
  }

  function trace(path: Swing, dir: number, p: number) {
    if (path.n < 3) return
    if (path.length() < 0.4) return
    const e = path.slot(0),
      n = gather(path, path.at[e], path.at[e + 1], path.at[e + 2], dir, path.at[e + 3], 1.0)
    lay(n, n - 1, dir, p, 3)
  }

  return { arc, trace }
}
