import type { Slice } from './slice.ts'
import type { Axis, Cell, Shell } from './slice_types.ts'
import type { Vec3 } from '../../math.ts'
import { PIECES } from './slice_types.ts'
import { requiredJoint } from './joints.ts'
import { piece } from './slice_motion.ts'
type Mark = (cell: Pick<Cell, 'tips'>, x: number, y: number, z: number) => void
type Weigh = (cell: Cell, a: Vec3, b: Vec3, d: Vec3) => void
interface End {
  key: number
  at: number[]
}
interface Link {
  from: End
  to: End
  used: boolean
}
interface Island {
  part: number
  size: number
  limbs: number
  lo: number[]
  hi: number[]
  mid: number[]
  n: number
  tris: number[][]
}
import { dot, cross, unit, mix3 } from '../../math.ts'
import { WAYS } from './slice_types.ts'
export function find(slice: Slice): void {
  const N = slice.planes.length,
    n = slice.body.bones.length,
    D = slice.data,
    plane = slice.planes.map((p): [number, number, number, number] => [...p.normal, dot(p.normal, p.at)]),
    cells = new Map<number, Cell>(),
    weight = slice.planes.map(() => new Map<number, number>())
  plane.forEach((p, i) => slice.v.uPlane.value[i].set(...p))
  for (let i = N; i < 8; i++) slice.v.uPlane.value[i].set(0, 0, 0, 0)
  slice.torn = 0
  const m = new Float32Array(n * 12)
  for (let i = 0; i < n; i++) {
    const x = D[i * 4],
      y = D[i * 4 + 1],
      z = D[i * 4 + 2],
      w = D[i * 4 + 3],
      t = (n + i) * 4
    m.set(
      [
        1 - 2 * (y * y + z * z),
        2 * (x * y - z * w),
        2 * (x * z + y * w),
        D[t],
        2 * (x * y + z * w),
        1 - 2 * (x * x + z * z),
        2 * (y * z - x * w),
        D[t + 1],
        2 * (x * z - y * w),
        2 * (y * z + x * w),
        1 - 2 * (x * x + y * y),
        D[t + 2],
      ],
      i * 12,
    )
  }
  const axes = slice.planes.map(({ normal: k }): Axis => {
    const u = unit(cross(Math.abs(k[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], k))
    return { u, v: cross(k, u), loops: [], from: [], span: 0, dot: 0, tile: [], lo: [9, 9], hi: [-9, -9] }
  })
  const cell = (code: number, limb: number) => {
    const key = code * 16 + limb
    let c = cells.get(key)
    if (!c) {
      c = {
        code,
        side: [],
        limbs: 1 << limb,
        up: null,
        area: 0,
        mid: [0, 0, 0],
        sq: [0, 0, 0, 0, 0, 0],
        tips: [{ limb, far: new Float64Array(WAYS.length).fill(-1e9), tip: WAYS.map(() => null) }],
        cut: 0,
        tris: slice.sets.map(() => []),
      }
      cells.set(key, c)
    }
    return c
  }
  const top = (c: Cell) => {
      while (c.up) c = c.up
      return c
    },
    join = (a: Cell, b: Cell) => {
      a = top(a)
      b = top(b)
      if (a !== b) b.up = a
      return a
    }
  const tip: Mark = (c, x: number, y: number, z: number) => {
    const t = c.tips[0]
    for (let k = 0; k < WAYS.length; k++) {
      const w = WAYS[k],
        d = x * w[0] + y * w[1] + z * w[2]
      if (d > t.far[k]) {
        t.far[k] = d
        t.tip[k] = [x, y, z]
      }
    }
  }
  const weigh: Weigh = (c, a, b, d) => {
    const x1 = b[0] - a[0],
      y1 = b[1] - a[1],
      z1 = b[2] - a[2],
      x2 = d[0] - a[0],
      y2 = d[1] - a[1],
      z2 = d[2] - a[2],
      s = Math.hypot(y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2) / 2,
      x = (a[0] + b[0] + d[0]) / 3,
      y = (a[1] + b[1] + d[1]) / 3,
      z = (a[2] + b[2] + d[2]) / 3
    c.area += s
    c.mid[0] += s * x
    c.mid[1] += s * y
    c.mid[2] += s * z
    c.sq[0] += s * x * x
    c.sq[1] += s * y * y
    c.sq[2] += s * z * z
    c.sq[3] += s * x * y
    c.sq[4] += s * x * z
    c.sq[5] += s * y * z
  }
  slice.sets.forEach((s, part) => {
    const g = s.mesh.geometry.attributes,
      p = g.position.array,
      si = g.skinIndex.array,
      sw = g.skinWeight.array,
      X = s.at,
      count = s.limb.length,
      all = (1 << N) - 1,
      ix = s.own,
      off = (v: number) => D[(n + si[v * 4]) * 4 + 3] > 0.5
    for (let v = 0; v < count; v++) {
      const x = p[v * 3],
        y = p[v * 3 + 1],
        z = p[v * 3 + 2]
      let a = 0,
        b = 0,
        c = 0,
        code = 0
      for (let k = v * 4; k < v * 4 + 4; k++) {
        const w = sw[k]
        if (w <= 0) continue
        const j = si[k] * 12
        a += w * (m[j] * x + m[j + 1] * y + m[j + 2] * z + m[j + 3])
        b += w * (m[j + 4] * x + m[j + 5] * y + m[j + 6] * z + m[j + 7])
        c += w * (m[j + 8] * x + m[j + 9] * y + m[j + 10] * z + m[j + 11])
      }
      X[v * 3] = a
      X[v * 3 + 1] = b
      X[v * 3 + 2] = c
      for (let i = 0; i < N; i++) {
        const q = plane[i],
          d = a * q[0] + b * q[1] + c * q[2] - q[3]
        if (d > 0) code |= 1 << i
        if (s.solid && Math.abs(d) < 0.03) {
          const j = slice.body.bones[si[v * 4]].helper ? slice.body.bones[si[v * 4]].up : si[v * 4]
          weight[i].set(j, (weight[i].get(j) || 0) + sw[v * 4])
        }
      }
      s.code[v] = code & all
      if (s.solid && !off(v)) tip(cell(code, s.limb[v]), a, b, c)
    }
    const at = (v: number): Vec3 => [X[v * 3], X[v * 3 + 1], X[v * 3 + 2]]
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t],
        b = ix[t + 1],
        c = ix[t + 2]
      if (off(a) && off(b) && off(c)) continue
      const ca = s.code[a],
        cb = s.code[b],
        cc = s.code[c],
        la = s.limb[a],
        lb = s.limb[b],
        lc = s.limb[c]
      const put = (code: number) => {
        let k = cell(code, la)
        if (lb !== la) k = join(k, cell(code, lb))
        if (lc !== la) k = join(k, cell(code, lc))
        return top(k)
      }
      if (ca === cb && cb === cc) {
        const k = put(ca)
        k.tris[part].push(t)
        if (s.solid) weigh(k, at(a), at(b), at(c))
        continue
      }
      if (s.solid) slice.torn |= (1 << la) | (1 << lb) | (1 << lc)
      let list = [{ cut: 0, code: 0, p: [at(a), at(b), at(c)] }]
      const diff = (ca ^ cb) | (cb ^ cc)
      for (let i = 0; i < N; i++) {
        if (!(diff & (1 << i))) {
          for (const l of list) l.code |= ca & (1 << i)
          continue
        }
        const next: { code: number; p: Vec3[]; cut: number }[] = [],
          q = plane[i],
          ax = axes[i]
        for (const l of list) {
          const d = l.p.map((x) => dot(x, q) - q[3]),
            plus: Vec3[] = [],
            minus: Vec3[] = []
          l.p.forEach((x, k) => {
            const j = (k + 1) % l.p.length
            ;(d[k] > 0 ? plus : minus).push(x)
            if (d[k] > 0 !== d[j] > 0) {
              const y = mix3(x, l.p[j], d[k] / (d[k] - d[j]))
              plus.push(y)
              minus.push(y)
              if (s.solid) {
                const u = dot(y, ax.u),
                  v = dot(y, ax.v)
                ax.lo[0] = Math.min(ax.lo[0], u)
                ax.hi[0] = Math.max(ax.hi[0], u)
                ax.lo[1] = Math.min(ax.lo[1], v)
                ax.hi[1] = Math.max(ax.hi[1], v)
              }
            }
          })
          if (plus.length > 2)
            next.push({ code: l.code | (1 << i), p: plus, cut: (l.cut || 0) | (minus.length > 2 ? 1 << i : 0) })
          if (minus.length > 2)
            next.push({ code: l.code, p: minus, cut: (l.cut || 0) | (plus.length > 2 ? 1 << i : 0) })
        }
        list = next
      }
      for (const l of list) {
        const k = put(l.code)
        k.tris[part].push(t)
        if (!s.solid) continue
        k.cut |= l.cut || 0
        for (const x of l.p) tip(k, ...x)
        for (let i = 2; i < l.p.length; i++) weigh(k, l.p[0], l.p[i - 1], l.p[i])
      }
    }
  })
  slice.planes.forEach((p, i) => {
    let best = 0
    p.joint = requiredJoint(slice.body.index, 'pelvis')
    for (const [j, w] of weight[i])
      if (w > best) {
        best = w
        p.joint = j
      }
  })
  let list: Cell[] = []
  for (const c of cells.values()) {
    const t = top(c)
    if (t === c) {
      c.side = slice.planes.map((_, i: number) => (c.code & (1 << i) ? 1 : -1))
      list.push(c)
    } else merge(t, c)
  }
  const over = (a: Pick<Cell, 'limbs' | 'side'>, b: Cell) =>
    a.limbs & b.limbs && a.side.every((s, i) => !s || !b.side[i] || s === b.side[i])
  let tries = 60
  while (tries-- > 0) {
    list.sort((a, b) => a.area - b.area)
    const small = list.filter((c) => c.area < 0.035 || list.length > PIECES)
    let done = false
    for (const c of small) {
      let best = null
      for (const o of list) {
        if (o === c) continue
        const d: number[] = []
        let ok = true
        c.side.forEach((s, i) => {
          if (s && o.side[i] && s !== o.side[i]) d.push(i)
          else if (!s !== !o.side[i]) ok = false
        })
        if (!ok || d.length !== 1 || !(c.cut & o.cut & (1 << d[0]))) continue
        const both = { limbs: c.limbs | o.limbs, side: c.side.map((s, i) => (i === d[0] ? 0 : s)) }
        if (list.some((x) => x !== c && x !== o && over(both, x))) continue
        if (!best || o.area > best.o.area) best = { o, both }
      }
      if (!best) continue
      merge(best.o, c)
      best.o.side = best.both.side
      list.splice(list.indexOf(c), 1)
      done = true
      break
    }
    if (!done) break
  }
  list = list
    .flatMap((c) => islands(slice, c, axes, plane, tip, weigh))
    .filter((c) => c.area > 0.0025)
    .sort((a, b) => b.area - a.area)
    .slice(0, PIECES)
  slice.homes = new Uint8Array(10)
  for (const c of list) for (let l = 0; l < 10; l++) if (c.limbs & (1 << l)) slice.homes[l]++
  slice.pieces = list.map((c) =>
    piece(
      slice,
      c,
      list.some((o) => o !== c && o.side.every((s, k) => !s || !c.side[k] || s === c.side[k])),
    ),
  )
  slice.sort(list)
  outlines(slice, axes, plane)
  slice.section(axes)
  slice.faces(axes)
  slice.skeleton()
}
function outlines(slice: Slice, axes: Axis[], plane: number[][]): void {
  const n = slice.body.bones.length,
    D = slice.data
  axes.forEach((a, i: number) => {
    const q = plane[i],
      bit = 1 << i,
      open: number[][][] = []
    a.loops = []
    const add = (parts: number[][][], cloth: boolean) => {
      const p = parts.flat()
      if (p.length < 3) return
      let area = 0
      for (let k = 0; k < p.length; k++) {
        const c = p[k],
          d = p[(k + 1) % p.length]
        area += (c[0] * d[1] - d[0] * c[1]) / 2
      }
      if (area < 0 && (cloth || area > -0.0016)) return
      if (Math.abs(area) > 2e-6) a.loops.push(p)
    }
    for (const s of slice.sets) {
      if (!s.solid) continue
      const X = s.at,
        ix = s.own,
        weld = s.weld,
        size = s.limb.length,
        si = s.mesh.geometry.attributes.skinIndex.array,
        off = (v: number) => D[(n + si[v * 4]) * 4 + 3] > 0.5,
        next = new Map<number, Link[]>(),
        into = new Set<number>(),
        all: Link[] = []
      const meet = (v: number, w: number) => {
        if (v > w) {
          const x = v
          v = w
          w = x
        }
        const A = v * 3,
          B = w * 3,
          d = X[A] * q[0] + X[A + 1] * q[1] + X[A + 2] * q[2] - q[3],
          e = X[B] * q[0] + X[B + 1] * q[1] + X[B + 2] * q[2] - q[3],
          t = Math.abs(d - e) > 1e-12 ? d / (d - e) : 0.5,
          x = X[A] + (X[B] - X[A]) * t,
          y = X[A + 1] + (X[B + 1] - X[A + 1]) * t,
          z = X[A + 2] + (X[B + 2] - X[A + 2]) * t
        return { key: v * size + w, at: [x * a.u[0] + y * a.u[1] + z * a.u[2], x * a.v[0] + y * a.v[1] + z * a.v[2]] }
      }
      for (let t = 0; t < ix.length; t += 3) {
        const v = [ix[t], ix[t + 1], ix[t + 2]],
          up = v.map((x) => s.code[x] & bit)
        if ((up[0] === up[1] && up[1] === up[2]) || (off(v[0]) && off(v[1]) && off(v[2]))) continue
        let from: End | undefined, to: End | undefined
        for (let k = 0; k < 3; k++) {
          const j = (k + 1) % 3
          if (up[k] && !up[j]) from = meet(weld[v[k]], weld[v[j]])
          else if (!up[k] && up[j]) to = meet(weld[v[k]], weld[v[j]])
        }
        if (!from || !to) continue
        const e = { from, to, used: false }
        all.push(e)
        into.add(to.key)
        const l = next.get(from.key)
        if (l) l.push(e)
        else next.set(from.key, [e])
      }
      const walk = (e: Link) => {
          const p = [e.from.at],
            first = e.from.key
          for (;;) {
            e.used = true
            if (e.to.key === first) return { p, closed: true }
            p.push(e.to.at)
            const f = next.get(e.to.key)?.find((x) => !x.used)
            if (!f) return { p, closed: false }
            e = f
          }
        },
        cloth = s.kind !== 'skin'
      for (const start of [true, false])
        for (const e of all) {
          if (e.used || (start && into.has(e.from.key))) continue
          const w = walk(e)
          if (w.closed) add([w.p], cloth)
          else open.push(w.p)
        }
    }
    const long = (p: number[][]) => {
      let l = 0
      for (let k = 1; k < p.length; k++) l += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])
      return l
    }
    if (open.length > 60) {
      open.sort((x, y) => long(y) - long(x))
      open.length = 60
    }
    const pairs: number[][] = []
    open.forEach((x, k) => {
      const e = x[x.length - 1]
      open.forEach((y, l) => pairs.push([Math.hypot(e[0] - y[0][0], e[1] - y[0][1]), k, l]))
    })
    pairs.sort((x, y) => x[0] - y[0])
    const go = open.map(() => -1),
      taken = new Set<number>()
    for (const [, k, l] of pairs)
      if (go[k] < 0 && !taken.has(l)) {
        go[k] = l
        taken.add(l)
      }
    const done = new Set<number>()
    open.forEach((_, k) => {
      if (done.has(k)) return
      const parts: number[][][] = []
      while (!done.has(k)) {
        done.add(k)
        parts.push(open[k])
        k = go[k]
      }
      add(parts, false)
    })
  })
}
export function attachDetails(
  groups: Pick<Island, 'limbs' | 'tris'>[],
  sets: Pick<Shell, 'solid' | 'limb' | 'own'>[],
  tris: number[][],
): void {
  const first = groups[0]
  if (!first) return
  sets.forEach((s, part) => {
    if (s.solid) return
    for (const t of tris[part]) {
      const group = groups.find((g) => g.limbs & (1 << s.limb[s.own[t]])) ?? first
      group.tris[part].push(t)
    }
  })
}

function islands(slice: Slice, c: Cell, axes: Axis[], plane: number[][], tip: Mark, weigh: Weigh): Cell[] {
  const inside = (code: number) => c.side.every((s: number, i: number) => !s || s > 0 === !!(code & (1 << i))),
    all: Island[] = [],
    loose: [number, number][] = []
  slice.sets.forEach((s, part) => {
    const tris = c.tris[part]
    if (!s.solid || !tris.length) return
    const { up, weld, own, code } = s,
      X = s.at,
      root = (v: number) => {
        while (up[v] !== v) {
          up[v] = up[up[v]]
          v = up[v]
        }
        return v
      },
      by = new Map<number, Island>()
    for (const t of tris)
      for (let k = 0; k < 3; k++) {
        const v = weld[own[t + k]]
        up[v] = v
      }
    for (const t of tris) {
      let f = -1
      for (let k = 0; k < 3; k++) {
        const v = own[t + k]
        if (!inside(code[v])) continue
        const r = root(weld[v])
        if (f < 0) f = r
        else if (r !== f) up[r] = f
      }
    }
    for (const t of tris) {
      let f = -1,
        n = 0
      for (let k = 0; k < 3; k++) {
        const v = own[t + k]
        if (inside(code[v])) {
          n++
          if (f < 0) f = root(weld[v])
        }
      }
      if (f < 0) {
        loose.push([part, t])
        continue
      }
      let g = by.get(f)
      if (!g) {
        by.set(
          f,
          (g = {
            part,
            size: 0,
            limbs: 0,
            lo: [9, 9, 9],
            hi: [-9, -9, -9],
            mid: [0, 0, 0],
            n: 0,
            tris: slice.sets.map(() => []),
          }),
        )
        all.push(g)
      }
      g.tris[part].push(t)
      g.size += n
      for (let k = 0; k < 3; k++) {
        const v = own[t + k]
        if (!inside(code[v])) continue
        g.limbs |= 1 << s.limb[v]
        g.n++
        for (let e = 0; e < 3; e++) {
          const x = X[v * 3 + e]
          g.mid[e] += x
          if (x < g.lo[e]) g.lo[e] = x
          if (x > g.hi[e]) g.hi[e] = x
        }
      }
    }
  })
  all.sort((a, b) => b.size - a.size)
  const groups: Island[] = []
  for (const g of all) {
    const m = g.mid.map((x: number) => x / g.n),
      home = groups.find((o) =>
        o.part === g.part ? m.every((x: number, e) => x > o.lo[e] - 0.01 && x < o.hi[e] + 0.01) : o.limbs & g.limbs,
      )
    if (!home) {
      groups.push(g)
      continue
    }
    home.limbs |= g.limbs
    for (let e = 0; e < 3; e++) {
      home.lo[e] = Math.min(home.lo[e], g.lo[e])
      home.hi[e] = Math.max(home.hi[e], g.hi[e])
    }
    g.tris.forEach((t, i) => {
      for (const x of t) home.tris[i].push(x)
    })
  }

  let gone = 0
  for (const [part, t] of loose) {
    const s = slice.sets[part],
      X = s.at,
      p = clip(
        [0, 1, 2].map((k) => {
          const v = s.own[t + k] * 3
          return [X[v], X[v + 1], X[v + 2]]
        }),
        c.side,
        plane,
      )
    if (p.length < 3) {
      gone++
      continue
    }
    const m = [0, 1, 2].map((e) => p.reduce((a, x) => a + x[e], 0) / p.length)
    let best = null,
      d = 0.025
    for (const g of groups) {
      const l = Math.hypot(...m.map((x, e) => Math.max(0, g.lo[e] - x, x - g.hi[e])))
      if (l < d) {
        d = l
        best = g
      }
    }
    if (best) best.tris[part].push(t)
    else gone++
  }
  if (groups.length < 2 && !gone) return [c]
  attachDetails(groups, slice.sets, c.tris)
  return groups.map((g) => {
    const o: Cell & Required<Pick<Cell, 'box'>> = {
        code: c.code,
        side: c.side,
        cut: 0,
        limbs: g.limbs,
        area: 0,
        mid: [0, 0, 0],
        sq: [0, 0, 0, 0, 0, 0],
        tips: [{ limb: 0, far: new Float64Array(WAYS.length).fill(-1e9), tip: WAYS.map(() => null) }],
        tris: g.tris,
        box: axes.map(() => ({ lo: [9, 9], hi: [-9, -9] })),
      },
      tips = new Map<number, Pick<Cell, 'tips'>>()
    slice.sets.forEach((s, part) => {
      if (!s.solid) return
      const X = s.at,
        at = (v: number): Vec3 => [X[v * 3], X[v * 3 + 1], X[v * 3 + 2]]
      for (const t of g.tris[part]) {
        const v = [s.own[t], s.own[t + 1], s.own[t + 2]],
          p = v.map(at),
          l = s.limb[v[0]]
        let q = tips.get(l)
        if (!q)
          tips.set(
            l,
            (q = { tips: [{ limb: l, far: new Float64Array(WAYS.length).fill(-1e9), tip: WAYS.map(() => null) }] }),
          )
        const poly = clip(p, c.side, plane)
        for (const x of poly) tip(q, ...x)
        for (let i = 2; i < poly.length; i++) weigh(o, poly[0], poly[i - 1], poly[i])
        const diff = (s.code[v[0]] ^ s.code[v[1]]) | (s.code[v[1]] ^ s.code[v[2]])
        if (!diff) continue
        axes.forEach((ax, i: number) => {
          if (!c.side[i] || !(diff & (1 << i))) return
          for (const x of poly)
            if (Math.abs(dot(x, plane[i]) - plane[i][3]) < 1e-5) {
              o.cut |= 1 << i
              const b = o.box[i],
                u = dot(x, ax.u),
                w = dot(x, ax.v)
              b.lo[0] = Math.min(b.lo[0], u)
              b.hi[0] = Math.max(b.hi[0], u)
              b.lo[1] = Math.min(b.lo[1], w)
              b.hi[1] = Math.max(b.hi[1], w)
            }
        })
      }
    })
    o.tips = [...tips.values()].map((q) => q.tips[0])
    return o
  })
}
function clip(p: Vec3[], side: number[], plane: number[][]): Vec3[] {
  side.forEach((s: number, j) => {
    if (!s || !p.length) return
    const b = plane[j],
      d = p.map((x) => s * (dot(x, b) - b[3])),
      next: Vec3[] = []
    p.forEach((x, k) => {
      const e = (k + 1) % p.length
      if (d[k] >= 0) next.push(x)
      if (d[k] >= 0 !== d[e] >= 0) next.push(mix3(x, p[e], d[k] / (d[k] - d[e])))
    })
    p = next
  })
  return p
}
function merge(a: Cell, b: Cell): void {
  a.limbs |= b.limbs
  a.area += b.area
  a.cut |= b.cut
  for (let i = 0; i < 3; i++) a.mid[i] += b.mid[i]
  for (let i = 0; i < 6; i++) a.sq[i] += b.sq[i]
  a.tips.push(...b.tips)
  b.tris.forEach((t, i) => {
    for (const x of t) a.tris[i].push(x)
  })
}
