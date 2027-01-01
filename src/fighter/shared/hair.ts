// @ts-nocheck
import * as THREE from 'three'
import { chance, clamp, smooth, lerp, add, sub, mad, dot, cross, unit, len } from '../../math.ts'

const STYLE = {
  scalp: { density: 46, length: 0.0075, width: 0.000085, lift: 0.62, coat: 0.97, step: 0.0045, soft: 0.007 },
  beard: { density: 62, length: 0.0085, width: 0.00009, lift: 0.62, coat: 0.78, step: 0.0045, soft: 0.0065 },
  brow: { density: 250, length: 0.0095, width: 0.00006, lift: 0.3, coat: 0.62, step: 0.0026, soft: 0.003 },
  lash: { density: 1, length: 0.0088, width: 0.00007, lift: 0.5, coat: 0, step: 1, soft: 0 },
}
const ROWS = [0, 0.36, 0.7, 1],
  THIN = [0.8, 1, 0.74, 0.16]

class Net {
  constructor(P, T, cell = 0.01) {
    this.P = P
    this.T = T
    this.c = cell
    this.seen = new Uint32Array(T.length)
    this.mark = 0
    const n = T.length,
      lo = [9, 9, 9],
      hi = [-9, -9, -9]
    for (const t of T)
      for (const i of t)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], P[i][c])
          hi[c] = Math.max(hi[c], P[i][c])
        }
    this.lo = lo
    const D = (this.dim = [0, 1, 2].map((c) => Math.max(1, Math.floor((hi[c] - lo[c]) / cell) + 1))),
      many = D[0] * D[1] * D[2],
      box = new Int32Array(n * 6),
      count = (this.start = new Int32Array(many + 1)),
      E = (this.E = new Float64Array(n * 9))
    this.N = T.map((t, i) => {
      const [A, B, C] = t.map((j) => P[j])
      E.set([A[0], A[1], A[2], B[0] - A[0], B[1] - A[1], B[2] - A[2], C[0] - A[0], C[1] - A[1], C[2] - A[2]], i * 9)
      for (let c = 0; c < 3; c++) {
        box[i * 6 + c] = Math.floor((Math.min(A[c], B[c], C[c]) - lo[c]) / cell)
        box[i * 6 + 3 + c] = Math.min(D[c] - 1, Math.floor((Math.max(A[c], B[c], C[c]) - lo[c]) / cell))
      }
      const q = cross(sub(B, A), sub(C, A))
      return len(q) > 1e-12 ? unit(q) : [0, 0, 0]
    })
    const each = (i, tell) => {
      for (let x = box[i * 6]; x <= box[i * 6 + 3]; x++)
        for (let y = box[i * 6 + 1]; y <= box[i * 6 + 4]; y++)
          for (let z = box[i * 6 + 2]; z <= box[i * 6 + 5]; z++) tell((x * D[1] + y) * D[2] + z)
    }
    for (let i = 0; i < n; i++)
      each(i, (k) => {
        count[k + 1]++
      })
    for (let k = 0; k < many; k++) count[k + 1] += count[k]
    const fill = count.slice()
    this.items = new Int32Array(count[many])
    for (let i = 0; i < n; i++)
      each(i, (k) => {
        this.items[fill[k]++] = i
      })
  }
  meet(o, d, far, tell) {
    const { c, lo, dim: D, start, items, E, seen } = this,
      m = ++this.mark,
      n = Math.ceil(far / (c * 0.5)),
      [ox, oy, oz] = o,
      [dx, dy, dz] = d
    let last = -1
    for (let s = 0; s <= n; s++) {
      const w = Math.min(s * c * 0.5, far),
        x = Math.floor((ox + dx * w - lo[0]) / c),
        y = Math.floor((oy + dy * w - lo[1]) / c),
        z = Math.floor((oz + dz * w - lo[2]) / c)
      if (x < 0 || y < 0 || z < 0 || x >= D[0] || y >= D[1] || z >= D[2]) continue
      const k = (x * D[1] + y) * D[2] + z
      if (k === last) continue
      last = k
      for (let j = start[k]; j < start[k + 1]; j++) {
        const i = items[j]
        if (seen[i] === m) continue
        seen[i] = m
        const e = i * 9,
          e1x = E[e + 3],
          e1y = E[e + 4],
          e1z = E[e + 5],
          e2x = E[e + 6],
          e2y = E[e + 7],
          e2z = E[e + 8],
          px = dy * e2z - dz * e2y,
          py = dz * e2x - dx * e2z,
          pz = dx * e2y - dy * e2x,
          det = e1x * px + e1y * py + e1z * pz
        if (det < 1e-14 && det > -1e-14) continue
        const sx = ox - E[e],
          sy = oy - E[e + 1],
          sz = oz - E[e + 2],
          u = (sx * px + sy * py + sz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = sy * e1z - sz * e1y,
          qy = sz * e1x - sx * e1z,
          qz = sx * e1y - sy * e1x,
          v = (dx * qx + dy * qy + dz * qz) / det
        if (v < 0 || u + v > 1) continue
        const f = (e2x * qx + e2y * qy + e2z * qz) / det
        if (f >= 0 && f <= far) tell(f, i, u, v)
      }
    }
  }
  first(o, d, far, near = 0) {
    let best = far + 1
    this.meet(o, d, far, (f) => {
      if (f < best && f >= near) best = f
    })
    return best <= far ? best : -1
  }
}

export function lookAt(texture) {
  if (!texture?.image || !(texture.image.width > 0)) return null
  if (texture.userData.seen) return texture.userData.seen
  try {
    const c = document.createElement('canvas')
    c.width = c.height = 48
    const x = c.getContext('2d', { willReadFrequently: true })
    x.drawImage(texture.image, 0, 0, 48, 48)
    const d = x.getImageData(0, 0, 48, 48).data
    let r = 0,
      g = 0,
      b = 0,
      w = 0,
      clear = 0,
      n = 48 * 48
    for (let i = 0; i < n * 4; i += 4) {
      const a = d[i + 3] / 255
      if (a < 0.75) clear++
      r += d[i] * a
      g += d[i + 1] * a
      b += d[i + 2] * a
      w += a
    }
    w = Math.max(w, 1)
    r /= w * 255
    g /= w * 255
    b /= w * 255
    return (texture.userData.seen = {
      mean: [r, g, b],
      grey: Math.max(r, g, b) - Math.min(r, g, b) < 0.06 && Math.max(r, g, b) > 0.28,
      clear: clear / n > 0.01,
    })
  } catch {
    return null
  }
}

export function skinOf(parts, lo, hi) {
  const P = [],
    N = [],
    from = [],
    T = []
  for (const part of parts) {
    if (part.kind !== 'skin') continue
    const g = part.geometry,
      p = g.attributes.position.array,
      n = g.attributes.normal.array,
      ix = g.index.array,
      own = new Map(),
      inside = (i) =>
        p[i * 3] > lo[0] &&
        p[i * 3] < hi[0] &&
        p[i * 3 + 1] > lo[1] &&
        p[i * 3 + 1] < hi[1] &&
        p[i * 3 + 2] > lo[2] &&
        p[i * 3 + 2] < hi[2]
    const across = (a, b, c) =>
      [0, 1, 2].every(
        (k) =>
          Math.max(p[a * 3 + k], p[b * 3 + k], p[c * 3 + k]) > lo[k] &&
          Math.min(p[a * 3 + k], p[b * 3 + k], p[c * 3 + k]) < hi[k],
      )
    const at = (i) => {
      let j = own.get(i)
      if (j === undefined) {
        j = P.length
        own.set(i, j)
        P.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]])
        N.push([n[i * 3], n[i * 3 + 1], n[i * 3 + 2]])
        from.push([part, i])
      }
      return j
    }
    for (let t = 0; t < ix.length; t += 3)
      if (inside(ix[t]) || inside(ix[t + 1]) || inside(ix[t + 2]) || across(ix[t], ix[t + 1], ix[t + 2]))
        T.push([at(ix[t]), at(ix[t + 1]), at(ix[t + 2])])
  }
  const all = [],
    name = from.map(([q, i]) => {
      let k = all.indexOf(q)
      if (k < 0) k = all.push(q) - 1
      return (q.twin ? q.twin.id[i] : i) + 1048576 * k
    }),
    sum = new Map()
  name.forEach((k, j) => {
    const o = sum.get(k)
    if (o) for (let c = 0; c < 3; c++) o[c] += N[j][c]
    else sum.set(k, [...N[j]])
  })
  name.forEach((k, j) => {
    const o = sum.get(k)
    if (len(o) > 1e-3) N[j] = unit(o)
  })
  return { P, N, from, name, T, net: new Net(P, T) }
}

function pieces(part) {
  const { id, count } = part.twin,
    ix = part.geometry.index.array,
    up = Uint32Array.from({ length: count }, (_, i) => i),
    top = (i) => {
      while (up[i] !== i) {
        up[i] = up[up[i]]
        i = up[i]
      }
      return i
    }
  for (let t = 0; t < ix.length; t += 3) {
    up[top(id[ix[t]])] = top(id[ix[t + 1]])
    up[top(id[ix[t + 1]])] = top(id[ix[t + 2]])
  }
  const all = new Map()
  for (let t = 0; t < ix.length; t += 3) {
    const k = top(id[ix[t]])
    if (!all.has(k)) all.set(k, [])
    all.get(k).push([ix[t], ix[t + 1], ix[t + 2]])
  }
  const p = part.geometry.attributes.position.array
  return [...all.values()].map((T) => {
    const lo = [9, 9, 9],
      hi = [-9, -9, -9]
    for (const t of T)
      for (const i of t)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], p[i * 3 + c])
          hi[c] = Math.max(hi[c], p[i * 3 + c])
        }
    return { T, lo, hi, mid: lo.map((x, c) => (x + hi[c]) / 2), size: hi.map((x, c) => x - lo[c]) }
  })
}
function styleOf(piece, eyes) {
  const e = eyes.find((x) => x.mid[2] * piece.mid[2] > 0) || eyes[0]
  if (!e) return 'scalp'
  const up = piece.mid[1] - e.mid[1],
    side = Math.abs(piece.mid[2] - e.mid[2]),
    small = piece.size[1] < 0.036 && piece.size[2] < 0.075 && side < 0.03
  if (small && Math.abs(up) < e.r * 0.72) return 'lash'
  if ((small || (piece.size[1] < 0.036 && piece.size[2] < 0.15)) && up > 0 && up < 0.05) return 'brow'
  return up < -0.02 ? 'beard' : 'scalp'
}

const CARDS = {
  scalp: { length: 0.68, density: 62, width: 0.0001, lift: 1 },
  beard: { length: 1.13, density: 80 },
  brow: { length: 1 },
}
const many = (part) => pieces(part).length > 12,
  middle = (part) => {
    const a = pieces(part)
      .map((x) => len(x.size))
      .sort((x, y) => x - y)
    return a[a.length >> 1]
  }
function cardsOf(part) {
  const all = pieces(part)
  if (all.length <= 12) return all
  const kind = /brow/i.test(part.name) ? 'brow' : /beard|stache/i.test(part.name) ? 'beard' : 'scalp',
    by = new Map(),
    seen = holes(part.map)
  for (const x of all) {
    const k = kind === 'brow' ? Math.sign(x.mid[2]) : 0
    if (!by.has(k)) by.set(k, { T: [], lo: [9, 9, 9], hi: [-9, -9, -9], kind, seen })
    const o = by.get(k)
    o.T.push(...x.T)
    for (let c = 0; c < 3; c++) {
      o.lo[c] = Math.min(o.lo[c], x.lo[c])
      o.hi[c] = Math.max(o.hi[c], x.hi[c])
    }
  }
  return [...by.values()].map((o) => ({
    ...o,
    mid: o.lo.map((x, c) => (x + o.hi[c]) / 2),
    size: o.hi.map((x, c) => x - o.lo[c]),
  }))
}
function holes(texture) {
  if (!texture?.image?.width) return null
  try {
    const n = 512,
      c = document.createElement('canvas')
    c.width = c.height = n
    const x = c.getContext('2d', { willReadFrequently: true })
    x.drawImage(texture.image, 0, 0, n, n)
    const d = x.getImageData(0, 0, n, n).data
    return (u, v) =>
      d[((Math.floor((v - Math.floor(v)) * n) % n) * n + (Math.floor((u - Math.floor(u)) * n) % n)) * 4 + 3] / 255
  } catch {
    return null
  }
}

export const LIDS = 24,
  WIDE = 1.45
export function lidsOf(skin, eye) {
  const s = Math.sign(eye.mid[2]) || 1,
    way = (a, h) => [Math.cos(h) * Math.cos(a), Math.sin(h), Math.cos(h) * Math.sin(a) * s],
    shut = (a, h) => skin.net.first(eye.mid, way(a, h), eye.r * 1.75, eye.r * 0.97) > 0,
    out = []
  const at = (i) => ((i / (LIDS - 1)) * 2 - 1) * WIDE,
    column = (i, was) => {
      const a = at(i),
        mid = was ? (was[0] + was[1]) / 2 : 0
      let from = null
      for (const h of [0, 0.07, -0.07, 0.14, -0.14, 0.22, -0.22, 0.32, -0.32]) {
        const x = mid + h
        if ((!was || (x > was[0] && x < was[1])) && !shut(a, x)) {
          from = x
          break
        }
      }
      if (from === null) return null
      const edge = (dir) => {
          let h = from
          for (let k = 0; k < 30; k++) {
            h += dir * 0.035
            if (shut(a, h)) {
              let lo = h - dir * 0.035,
                hi = h
              for (let j = 0; j < 5; j++) {
                const m = (lo + hi) / 2
                if (shut(a, m)) hi = m
                else lo = m
              }
              return hi
            }
          }
          return null
        },
        lo = edge(-1),
        hi = edge(1)
      return lo === null || hi === null || hi - lo < 0.05 ? null : [lo, hi]
    }
  out.length = LIDS
  out.fill(null)
  const c = Math.floor(LIDS / 2)
  out[c] = column(c, null)
  for (const dir of [1, -1])
    for (let i = c + dir; i >= 0 && i < LIDS && out[i - dir]; i += dir) out[i] = column(i, out[i - dir])
  const open = out.map((x, i) => (x ? i : -1)).filter((i) => i >= 0)
  if (open.length < 5) return null
  const first = open[0],
    last = open.at(-1),
    end = (i) => {
      const x = out[i]
      return (x[0] + x[1]) / 2
    }
  return {
    edges: out.map(
      (x, i) =>
        x || (i < first ? [end(first), end(first)] : i > last ? [end(last), end(last)] : [end(first), end(first)]),
    ),
    from: ((first / (LIDS - 1)) * 2 - 1) * WIDE,
    to: ((last / (LIDS - 1)) * 2 - 1) * WIDE,
    way,
  }
}
const lidAt = (lids, a) => {
  const x = clamp(((a / WIDE + 1) / 2) * (LIDS - 1), 0, LIDS - 1.001),
    i = Math.floor(x),
    f = x - i
  return [lerp(lids.edges[i][0], lids.edges[i + 1][0], f), lerp(lids.edges[i][1], lids.edges[i + 1][1], f)]
}

class Coat {
  constructor(skin) {
    this.skin = skin
    this.coat = []
    this.tris = []
    this.hairs = []
  }
  under(tri, bary, p, n, flow, thick) {
    this.coat.push({ tri, bary, p, n, flow, thick })
    return this.coat.length - 1
  }
  hair(tri, bary, rows, ways, n, width, id, long) {
    this.hairs.push({ tri, bary, rows, ways, n, width, id, long })
  }
  build(part, rand) {
    const { skin, coat, tris, hairs } = this,
      H = hairs.length,
      nc = coat.length,
      R = ROWS.length,
      per = R * 2 - 1,
      n = nc + H * per
    for (let i = H - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[hairs[i], hairs[j]] = [hairs[j], hairs[i]]
    }
    const P = new Float32Array(n * 3),
      N = new Int8Array(n * 4),
      U = new Uint16Array(n * 2),
      A = new Int8Array(n * 4),
      K = new Uint16Array(n * 4),
      I = new Uint16Array(n * 4),
      W = new Uint8Array(n * 4),
      F = new Float32Array(n * 4),
      M = new Float32Array(n * 4),
      ix = new Uint32Array(tris.length * 3 + H * (R * 2 - 3) * 3)
    const names = new Set()
    for (const t of new Set([...coat, ...hairs].map((x) => x.tri)))
      for (const j of skin.T[t]) {
        const [q, i] = skin.from[j]
        ;(q.shapes || []).forEach((s, k) => {
          const d = q.geometry.morphAttributes.position[k].array
          if (Math.abs(d[i * 3]) + Math.abs(d[i * 3 + 1]) + Math.abs(d[i * 3 + 2]) > 1e-4) names.add(s)
        })
      }
    const shapes = [...names],
      S = shapes.map(() => new Float32Array(n * 3))
    const marks = (v, tri, b) => {
      const t = skin.T[tri]
      let big = 0
      for (let k = 1; k < 3; k++) if (b[k] > b[big]) big = k
      if (!shapes.length) {
        const [q, i] = skin.from[t[0]],
          si = q.geometry.attributes.skinIndex.array,
          sw = q.geometry.attributes.skinWeight.array
        if (
          sw[i * 4] > 0.998 &&
          [t[1], t[2]].every((j) => {
            const [r, h] = skin.from[j],
              g = r.geometry.attributes
            return g.skinIndex.array[h * 4] === si[i * 4] && g.skinWeight.array[h * 4] > 0.998
          })
        ) {
          I[v * 4] = si[i * 4]
          W[v * 4] = 255
          for (let k = 0; k < 3; k++) {
            const [r, h] = skin.from[t[k]],
              g = r.geometry.attributes,
              fl = g.flesh.array
            for (let j = 0; j < 4; j++) F[v * 4 + j] += fl[h * 4 + j] * b[k]
            if (k === big) for (let j = 0; j < 4; j++) M[v * 4 + j] = g.muscle.array[h * 4 + j]
          }
          return
        }
      }
      const sum = new Map()
      for (let k = 0; k < 3; k++) {
        const [q, i] = skin.from[t[k]],
          g = q.geometry.attributes,
          si = g.skinIndex.array,
          sw = g.skinWeight.array
        for (let j = 0; j < 4; j++)
          if (sw[i * 4 + j] > 0) sum.set(si[i * 4 + j], (sum.get(si[i * 4 + j]) || 0) + sw[i * 4 + j] * b[k])
        for (let j = 0; j < 4; j++) F[v * 4 + j] += g.flesh.array[i * 4 + j] * b[k]
        if (k === big) for (let j = 0; j < 4; j++) M[v * 4 + j] = g.muscle.array[i * 4 + j]
      }
      const top = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4)
      let all = 0
      for (const x of top) all += x[1]
      let left = 255
      for (let j = top.length - 1; j >= 0; j--) {
        const w = j ? Math.round((top[j][1] / all) * 255) : left
        I[v * 4 + j] = top[j][0]
        W[v * 4 + j] = w
        left -= w
      }
      shapes.forEach((s, x) => {
        for (let k = 0; k < 3; k++) {
          const [q, i] = skin.from[t[k]],
            j = q.dict?.[s]
          if (j === undefined) continue
          const d = q.geometry.morphAttributes.position[j].array
          for (let c = 0; c < 3; c++) S[x][v * 3 + c] += d[i * 3 + c] * b[k]
        }
      })
    }
    const same = (v, w) => {
      for (let j = 0; j < 4; j++) {
        I[v * 4 + j] = I[w * 4 + j]
        W[v * 4 + j] = W[w * 4 + j]
        F[v * 4 + j] = F[w * 4 + j]
        M[v * 4 + j] = M[w * 4 + j]
      }
      for (const s of S) for (let c = 0; c < 3; c++) s[v * 3 + c] = s[w * 3 + c]
    }
    const put = (v, p, nn, u, t, way, side, w, kind, chance_, long) => {
      P.set(p, v * 3)
      for (let c = 0; c < 3; c++) {
        N[v * 4 + c] = Math.round(clamp(nn[c], -1, 1) * 127)
        A[v * 4 + c] = Math.round(clamp(way[c], -1, 1) * 127)
      }
      A[v * 4 + 3] = side * 127
      U[v * 2] = Math.round(clamp(u) * 65535)
      U[v * 2 + 1] = Math.round(clamp(t) * 65535)
      K[v * 4] = Math.round(clamp(w / 0.0005) * 65535)
      K[v * 4 + 1] = kind * 65535
      K[v * 4 + 2] = Math.round(clamp(chance_) * 65535)
      K[v * 4 + 3] = Math.round(clamp(long / 0.02) * 65535)
    }
    coat.forEach((x, v) => {
      put(v, mad(x.p, x.n, 0.00022), x.n, x.thick, 0, x.flow, 0, 0, 0, 0, 0)
      marks(v, x.tri, x.bary)
    })
    let o = 0
    for (const t of tris) {
      ix[o++] = t[0]
      ix[o++] = t[1]
      ix[o++] = t[2]
    }
    hairs.forEach((h, k) => {
      const v = nc + k * per
      marks(v, h.tri, h.bary)
      for (let r = 0; r < R; r++)
        for (let s = 0; s < (r === R - 1 ? 1 : 2); s++) {
          const w = v + r * 2 + s
          put(
            w,
            h.rows[r],
            h.n,
            h.id,
            ROWS[r],
            h.ways[r],
            r === R - 1 ? 0 : s * 2 - 1,
            h.width * THIN[r],
            1,
            h.id,
            h.long,
          )
          if (w !== v) same(w, v)
        }
      for (let r = 0; r < R - 1; r++) {
        const a = v + r * 2
        ix[o++] = a
        ix[o++] = a + 1
        ix[o++] = a + 2
        if (r < R - 2) {
          ix[o++] = a + 1
          ix[o++] = a + 3
          ix[o++] = a + 2
        }
      }
    })
    const g = new THREE.BufferGeometry(),
      set = (name, a, k, unit_) => g.setAttribute(name, new THREE.BufferAttribute(a, k, unit_))
    set('position', P, 3)
    set('normal', N, 4, true)
    set('uv', U, 2, true)
    set('along', A, 4, true)
    set('hair', K, 4, true)
    set('skinIndex', I, 4)
    set('skinWeight', W, 4, true)
    set('flesh', F, 4)
    set('muscle', M, 4)
    g.setIndex(new THREE.BufferAttribute(ix, 1))
    if (shapes.length) {
      g.morphTargetsRelative = true
      g.morphAttributes.position = S.map((s) => new THREE.BufferAttribute(s, 3))
    }
    part.geometry = g
    part.shapes = shapes.length ? shapes : null
    part.dict = shapes.length ? Object.fromEntries(shapes.map((s, i) => [s, i])) : null
    part.grown = { coat: tris.length * 3, per: (R * 2 - 3) * 3, count: H }
  }
}

const isShell = (part, bones) => !many(part) && !swings(part, bones)
function swings(part, bones) {
  const g = part.geometry.attributes,
    si = g.skinIndex.array,
    sw = g.skinWeight.array
  if (bones) for (let i = 0; i < si.length; i++) if (sw[i] > 0 && bones[si[i]]?.sim) return true
  return false
}

export function growHair(parts, eyes, look = {}, low = false, bones = null) {
  const from = performance.now()
  const shells = parts.filter((p) => {
    if (p.kind !== 'hair' || p.grown) return false
    const own = look[p.name] || look.hair || {}
    if (own.grow === false) return false
    const seen = lookAt(p.map)
    if (own.grow === true) return true
    if (many(p)) return !low && !!seen && middle(p) < 0.03 && !swings(p, bones)
    return (p.map ? seen && !seen.clear : !p.extras?.cards) && isShell(p, bones)
  })
  if (!shells.length && !eyes.length) return {}
  const lo = [9, 9, 9],
    hi = [-9, -9, -9]
  for (const p of shells) {
    const a = p.geometry.attributes.position.array
    for (let i = 0; i < a.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], a[i])
      hi[i % 3] = Math.max(hi[i % 3], a[i])
    }
  }
  for (const e of eyes)
    for (let c = 0; c < 3; c++) {
      lo[c] = Math.min(lo[c], e.mid[c] - e.r * 2)
      hi[c] = Math.max(hi[c], e.mid[c] + e.r * 2)
    }
  const skin = skinOf(
    parts,
    lo.map((x) => x - 0.03),
    hi.map((x) => x + 0.03),
  )
  if (!skin.T.length) return {}
  const lids = eyes.map((e) => lidsOf(skin, e)),
    balls = parts.find((p) => p.kind === 'eyes')
  if (balls) wetRim(balls, skin, eyes, lids)
  shells.forEach((part, number) => {
    const rand = chance(91 + number * 17),
      all = cardsOf(part),
      p = part.geometry.attributes.position.array,
      uv = part.geometry.attributes.uv?.array,
      coat = new Coat(skin),
      cards = !!all[0]?.kind,
      long = cards ? middle(part) : 0
    for (const piece of all) {
      const kind = piece.kind || styleOf(piece, eyes),
        own = {
          ...STYLE[kind],
          ...(cards ? { ...CARDS[kind], length: clamp(long * CARDS[kind].length, 0.005, 0.022) } : {}),
          ...(look.hair || {}),
          ...(look[part.name] || {}),
          ...(look[kind] || {}),
        }
      if (low) {
        own.density *= kind === 'brow' ? 0.7 : 0.42
        own.width *= kind === 'brow' ? 1.2 : 1.5
      }
      if (kind === 'lash') {
        const k = eyes.findIndex((e) => e.mid[2] * piece.mid[2] > 0)
        if (k >= 0 && lids[k]) lashes(coat, eyes[k], lids[k], own, rand, low)
        continue
      }
      const V = new Map(),
        Q = [],
        T = piece.T.map((t) =>
          t.map((i) => {
            let j = V.get(i)
            if (j === undefined) {
              j = Q.length
              V.set(i, j)
              Q.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]])
            }
            return j
          }),
        ),
        net = new Net(Q, T, cards ? 0.005 : 0.01),
        reach = cards ? 0.033 : 0.043
      const solid = (i, u, v) => {
        const [a, b, c] = piece.T[i]
        return (
          piece.seen(
            uv[a * 2] * (1 - u - v) + uv[b * 2] * u + uv[c * 2] * v,
            uv[a * 2 + 1] * (1 - u - v) + uv[b * 2 + 1] * u + uv[c * 2 + 1] * v,
          ) > 0.4
        )
      }
      const over = (at, n) => {
        let top = -1
        net.meet(mad(at, n, -0.003), n, reach, (f, i, u, v) => {
          const lean = dot(net.N[i], n)
          if ((piece.kind ? Math.abs(lean) : lean) > 0.08 && f > top && (!piece.seen || solid(i, u, v))) top = f
        })
        return top < 0 ? -1 : Math.max(0, top - 0.003)
      }
      grow(coat, skin, piece, kind, own, over, rand, eyes)
    }
    if (coat.hairs.length > 20) {
      coat.build(part, rand)
      part.cards = cards
      part.style = all.length ? all[0].kind || styleOf(all[0], eyes) : 'scalp'
    }
  })
  return { lids, ms: performance.now() - from }
}

function grow(coat, skin, piece, kind, own, over, rand, eyes) {
  const { P, N, T } = skin,
    pad = 0.012,
    near = (a, b, c) =>
      [0, 1, 2].every(
        (k) => Math.max(a[k], b[k], c[k]) > piece.lo[k] - pad && Math.min(a[k], b[k], c[k]) < piece.hi[k] + pad,
      ),
    eye = eyes.find((e) => e.mid[2] * piece.mid[2] > 0) || eyes[0],
    s = Math.sign(piece.mid[2]) || 1
  const crown = [piece.mid[0] - piece.size[0] * 0.22, piece.hi[1], 0.012]
  let nose = null
  if (kind === 'beard') {
    for (const v of P)
      if (Math.abs(v[2]) < 0.012 && v[0] > piece.mid[0] + piece.size[0] * 0.2) {
        const f = over(v, unit([1, 0, 0]))
        if (f > 0 && (!nose || v[1] > nose[1])) nose = v
      }
  }
  const flowAt = (p, n) => {
    let f
    if (kind === 'scalp') {
      const o = sub(p, crown),
        l = len(o) || 1
      f = add([o[0] / l, o[1] / l, o[2] / l], [0, -0.35 * smooth(0.02, 0.1, piece.hi[1] - p[1]), 0])
    } else if (kind === 'beard') {
      const o = nose ? sub(p, add(nose, [0, 0.008, 0])) : [0, -1, 0],
        l = len(o) || 1,
        k = nose ? smooth(0.05, 0.022, l) : 0
      f = [(o[0] / l) * k * 0.3 + 0.1, -1 * (1 - k) + (o[1] / l) * k - 0.25, (o[2] / l) * k * 1.3]
    } else {
      const t = clamp(
          (p[2] * s - Math.min(Math.abs(piece.lo[2]), Math.abs(piece.hi[2]))) / Math.max(piece.size[2], 0.001),
        ),
        h = clamp((p[1] - piece.lo[1]) / Math.max(piece.size[1], 0.001))
      f = [
        -0.35 * t,
        lerp(1.1, -0.3, smooth(0, 0.42, t)) + (0.42 - h) * 0.8 * (1 - t * 0.4),
        s * lerp(0.45, 1, smooth(0, 0.3, t)),
      ]
    }
    f = mad(f, n, -dot(f, n))
    return len(f) > 1e-4 ? unit(f) : unit(cross(n, [0, 0, 1]))
  }
  const soft = kind === 'brow' ? Math.max(own.soft, Math.min(0.0052, piece.size[1] * 0.2)) : own.soft
  const mix = (a, b, c, w) => [0, 1, 2].map((k) => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]),
    small = [],
    areas = []
  let area = 0
  const ring = Array.from({ length: 6 }, (_, i) => [
    Math.cos(i * 1.0472 + 0.3) * (i % 2 ? 1 : 0.55),
    Math.sin(i * 1.0472 + 0.3) * (i % 2 ? 1 : 0.55),
  ])
  const look_ = (t, w) => {
    const at = mix(P[t[0]], P[t[1]], P[t[2]], w),
      nn = unit(mix(N[t[0]], N[t[1]], N[t[2]], w)),
      x = unit(cross(nn, Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      y = cross(nn, x),
      high = over(at, nn)
    let hit = high >= 0 ? 2 : 0
    for (const [u, v] of ring)
      if (
        over(
          [
            at[0] + (x[0] * u + y[0] * v) * soft,
            at[1] + (x[1] * u + y[1] * v) * soft,
            at[2] + (x[2] * u + y[2] * v) * soft,
          ],
          nn,
        ) >= 0
      )
        hit++
    if (hit && kind === 'beard' && skin.net.first(mad(at, nn, 0.0008), nn, 0.009) > 0) hit = 0
    if (hit && kind === 'brow' && eye && len(sub(at, eye.mid)) < eye.r * 1.45) hit = 0
    return [at, nn, smooth(kind === 'brow' ? 0.34 : 0.12, kind === 'brow' ? 1 : 0.92, hit / 8), Math.max(high, 0)]
  }
  const plan = T.map((t) => {
    const [A, B, C] = t.map((j) => P[j])
    if (!near(A, B, C)) return 0
    const e = Math.max(len(sub(A, B)), len(sub(B, C)), len(sub(C, A))),
      test = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [1 / 3, 1 / 3, 1 / 3],
        [0.5, 0.5, 0],
        [0, 0.5, 0.5],
        [0.5, 0, 0.5],
      ]
        .slice(0, e > own.step ? 7 : 4)
        .map((w) => look_(t, w)[2])
    return test.every((x) => x <= 0)
      ? 0
      : Math.max(1, Math.min(14, Math.ceil(e / (test.every((x) => x >= 0.999) ? own.step * 3 : own.step))))
  })
  const edge = (a, b) => {
      const x = skin.name[a],
        y = skin.name[b]
      return x < y ? x * 67108864 + y : y * 67108864 + x
    },
    steps = new Map()
  T.forEach((t, i) => {
    if (plan[i])
      for (const [a, b] of [
        [0, 1],
        [0, 2],
        [1, 2],
      ]) {
        const k = edge(t[a], t[b])
        steps.set(k, Math.min(steps.get(k) ?? 99, plan[i]))
      }
  })
  T.forEach((t, i) => {
    const n = plan[i]
    if (!n) return
    const snap = (x, a, b) => {
        const k = steps.get(edge(t[a], t[b]))
        return Math.round(x * k) / k
      },
      id = [],
      put = []
    let any = false
    for (let a = 0; a <= n; a++)
      for (let b = 0; b <= n - a; b++) {
        let x = a / n,
          y = b / n
        if (b === 0) x = snap(x, 0, 1)
        else if (a === 0) y = snap(y, 0, 2)
        else if (a + b === n) {
          y = snap(y, 1, 2)
          x = 1 - y
        }
        const w = [1 - x - y, x, y],
          [at, nn, thick, high] = look_(t, w)
        if (thick > 0) any = true
        put.push([a, b, w, at, nn, thick, high])
      }
    if (!any) return
    for (const [a, b, w, at, nn, thick] of put)
      id[a * 32 + b] = coat.under(i, w, at, nn, flowAt(at, nn), (kind === 'brow' ? thick * thick : thick) * own.coat)
    const by = new Map(put.map((q) => [q[0] * 32 + q[1], q])),
      tri = (a, b, c) => {
        const q = [a, b, c].map((k) => by.get(k))
        if (own.coat > 0) coat.tris.push([id[a], id[b], id[c]])
        const size = len(cross(sub(q[1][3], q[0][3]), sub(q[2][3], q[0][3]))) / 2,
          k = (q[0][5] + q[1][5] + q[2][5]) / 3
        if (size * k > 0) {
          small.push([i, q])
          area += size * k
          areas.push(area)
        }
      }
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n - a; b++) {
        tri(a * 32 + b, (a + 1) * 32 + b, a * 32 + b + 1)
        if (b < n - a - 1) tri((a + 1) * 32 + b, (a + 1) * 32 + b + 1, a * 32 + b + 1)
      }
  })
  const count = Math.min(30000, Math.round(area * 1e4 * own.density))
  for (let k = 0; k < count; k++) {
    const x = rand() * area
    let a = 0,
      b = areas.length - 1
    while (a < b) {
      const m = (a + b) >> 1
      if (areas[m] < x) a = m + 1
      else b = m
    }
    const [i, q] = small[a]
    let u = rand(),
      v = rand()
    if (u + v > 1) {
      u = 1 - u
      v = 1 - v
    }
    const w = [1 - u - v, u, v],
      thick = q[0][5] * w[0] + q[1][5] * w[1] + q[2][5] * w[2]
    if (rand() > thick * 1.15) continue
    const at = mix(q[0][3], q[1][3], q[2][3], w),
      n = unit(mix(q[0][4], q[1][4], q[2][4], w)),
      high = q[0][6] * w[0] + q[1][6] * w[1] + q[2][6] * w[2],
      bary = mix(q[0][2], q[1][2], q[2][2], w),
      f = flowAt(at, n),
      side = cross(n, f)
    let long = own.length * lerp(0.62, 1.12, rand()) * lerp(0.5, 1, thick),
      lift = own.lift * lerp(0.6, 1.35, rand())
    if (kind === 'beard') {
      long *= lerp(0.8, 1.75, smooth(0.007, 0.024, high))
      if (nose) long *= lerp(1, 0.58, smooth(0.034, 0.02, len(sub(at, nose))))
    }
    if (kind === 'brow') {
      const t = clamp(
        (at[2] * s - Math.min(Math.abs(piece.lo[2]), Math.abs(piece.hi[2]))) / Math.max(piece.size[2], 0.001),
      )
      long *= lerp(1, 0.72, t)
    }
    if (own.fade && kind === 'scalp' && eye) {
      const h = smooth(own.fade[0], own.fade[1], at[1] - eye.mid[1])
      long *= lerp(own.fade[2] ?? 0.3, 1, h)
    }
    hair(
      coat,
      i,
      bary,
      at,
      n,
      f,
      side,
      long,
      lift,
      kind === 'beard' ? 0.42 : 0.24,
      own.width * lerp(0.8, 1.2, rand()),
      rand,
      kind !== 'scalp',
    )
  }
}
function hair(coat, tri, bary, at, n, f, side, long, lift, wild, width, rand, low) {
  const yaw = (rand() - 0.5) * 2 * wild,
    dir = unit(add(mad(f, side, yaw), [n[0] * lift, n[1] * lift, n[2] * lift])),
    bend = add(
      [0, 1, 2].map((c) => f[c] * 0.22 - n[c] * lift * 0.36),
      [side[0] * (rand() - 0.5) * wild, side[1] * (rand() - 0.5) * wild, side[2] * (rand() - 0.5) * wild],
    ),
    rows = [],
    ways = []
  for (const t of ROWS) {
    rows.push([0, 1, 2].map((c) => at[c] - n[c] * 0.0003 + long * (dir[c] * t + bend[c] * t * t)))
    ways.push(unit([0, 1, 2].map((c) => dir[c] + 2 * bend[c] * t)))
  }
  if (low)
    for (let r = 1; r < rows.length; r++) {
      const up = coat.skin.net.first(rows[r], n, 0.006)
      if (up > 0.0035) return
      if (up >= 0) rows[r] = mad(rows[r], n, up + 0.0002 + 0.0005 * ROWS[r])
    }
  if (low)
    for (let r = 0; r < rows.length; r++) {
      const a = rows[Math.max(0, r - 1)],
        b = rows[Math.min(rows.length - 1, r + 1)]
      ways[r] = unit(sub(b, a))
    }
  coat.hair(tri, bary, rows, ways, n, width, rand(), long)
}
function lashes(coat, eye, lids, own, rand, low) {
  const { skin } = coat,
    s = Math.sign(eye.mid[2]) || 1,
    many = own.count ?? (low ? 60 : 120)
  for (const up of [1, -1])
    for (let k = 0; k < (up > 0 ? many : many * 0.62); k++) {
      const all = up > 0 ? many : many * 0.62,
        group = up > 0 ? 4 : 3,
        pull = Math.floor(k / group) * group + group / 2,
        t = clamp((lerp(k, pull, up > 0 ? 0.45 : 0.3) + rand() * (up > 0 ? 1.1 : 1.9)) / all),
        a = lerp(lids.from, lids.to, lerp(0.14, 0.985, t)),
        e = lidAt(lids, a)[up > 0 ? 1 : 0] + up * 0.035,
        d = lids.way(a, e)
      const in_ = skin.net.first(eye.mid, d, eye.r * 1.9, eye.r * 0.97)
      let f = -1,
        tri = -1
      if (in_ < 0) continue
      skin.net.meet(eye.mid, d, in_ + 0.0075, (w, i) => {
        if (w > f) {
          f = w
          tri = i
        }
      })
      if (tri < 0) continue
      const at = mad(eye.mid, d, f + 0.0002),
        out = unit([Math.cos(a), 0, Math.sin(a) * s * 1.25]),
        fan = lerp(-0.25, 0.85, smooth(0.05, 1, t)),
        long =
          own.length *
          (up > 0 ? lerp(0.55, 1.06, smooth(0, 0.72, t)) * lerp(1, 0.84, smooth(0.85, 1, t)) : lerp(0.2, 0.34, t)) *
          lerp(up > 0 ? 0.74 : 0.55, 1.1, rand()),
        j = (rand() - 0.5) * 0.34
      const dir = unit([out[0], (up > 0 ? 0.1 : -0.62) + (rand() - 0.5) * 0.16, out[2] + s * (fan * 0.55 + j)]),
        bend = up > 0 ? [-0.1, 0.52 + rand() * 0.22, s * fan * 0.14] : [-0.04, 0.1, s * fan * 0.1],
        rows = [],
        ways = []
      for (const q of ROWS) {
        rows.push([0, 1, 2].map((c) => at[c] + long * (dir[c] * q + bend[c] * q * q)))
        ways.push(unit([0, 1, 2].map((c) => dir[c] + 2 * bend[c] * q)))
      }
      coat.hair(
        tri,
        [1 / 3, 1 / 3, 1 / 3],
        rows,
        ways,
        unit([d[0], d[1] * 0.4, d[2]]),
        own.width * (up > 0 ? 1 : 0.42),
        0.02 + rand() * 0.2,
        long,
      )
    }
}
function wetRim(part, skin, eyes, lids) {
  const g = part.geometry,
    n0 = g.attributes.position.count,
    N = 40,
    pos = [],
    nor = [],
    uv = [],
    from = [],
    ix = []
  eyes.forEach((eye, k) => {
    const l = lids[k]
    if (!l) return
    for (const up of [-1, 1]) {
      const row = []
      for (let i = 0; i <= N; i++) {
        const a = lerp(l.from - 0.05, l.to + 0.05, i / N),
          ends = smooth(0, 0.14, i / N) * smooth(1, 0.9, i / N),
          e = lidAt(l, a)[up > 0 ? 1 : 0],
          d = l.way(a, e + up * 0.02)
        let f = -1,
          tri = -1
        const close = skin.net.first(eye.mid, d, eye.r * 1.8, eye.r * 0.97)
        if (close > 0)
          skin.net.meet(eye.mid, d, close + 1e-5, (w, t) => {
            if (Math.abs(w - close) < 2e-5) {
              f = w
              tri = t
            }
          })
        if (tri < 0) {
          row.push(-1)
          continue
        }
        const A = mad(eye.mid, d, f - 0.00012),
          into = l.way(a, e - up * 0.022),
          ball_ = mad(eye.mid, into, eye.r * 1.002),
          B = [0, 1, 2].map((x) => lerp(A[x], ball_[x], 0.02 + 0.98 * ends)),
          out = l.way(a, 0),
          v = skin.T[tri]
        let best = v[0],
          far = 9
        for (const j of v) {
          const q = len(sub(skin.P[j], A))
          if (q < far) {
            far = q
            best = j
          }
        }
        row.push(n0 + pos.length)
        for (const t of [0, 0.5, 1]) {
          const c = [0, 1, 2].map((x) => lerp(A[x], B[x], t))
          c[1] += up * 0.00035 * (t === 0.5 ? 1 : 0)
          pos.push(c)
          const m = lerp(0.3, 0.92, t * t)
          nor.push(unit([out[0] * m, -up * (1 - m * 0.62), out[2] * m]))
          uv.push([up < 0 ? -1 : -2, t])
          from.push(best)
        }
      }
      for (let i = 0; i < N; i++)
        if (row[i] >= 0 && row[i + 1] >= 0)
          for (const t of [0, 1]) {
            const a = row[i] + t,
              b = row[i + 1] + t
            ix.push(a, a + 1, b, b, a + 1, b + 1)
          }
    }
  })
  if (!pos.length) return
  const n = n0 + pos.length,
    out = new THREE.BufferGeometry(),
    wide = { position: 3, normal: 3, uv: 2, skinIndex: 4, skinWeight: 4, flesh: 4, muscle: 4 }
  for (const [name, k] of Object.entries(wide)) {
    const old = g.attributes[name].array,
      a = new old.constructor(n * k)
    a.set(old)
    from.forEach((j, i) => {
      const v = (n0 + i) * k,
        [q, w] = skin.from[j]
      a.set(
        name === 'position'
          ? pos[i]
          : name === 'normal'
            ? nor[i]
            : name === 'uv'
              ? uv[i]
              : q.geometry.attributes[name].array.subarray(w * k, w * k + k),
        v,
      )
    })
    out.setAttribute(name, new THREE.BufferAttribute(a, k))
  }
  const names = new Set(part.shapes || [])
  for (const j of new Set(from)) {
    const [q, w] = skin.from[j]
    ;(q.shapes || []).forEach((s, k) => {
      const d = q.geometry.morphAttributes.position[k].array
      if (Math.abs(d[w * 3]) + Math.abs(d[w * 3 + 1]) + Math.abs(d[w * 3 + 2]) > 1e-4) names.add(s)
    })
  }
  if (names.size) {
    const shapes = [...names]
    out.morphTargetsRelative = true
    out.morphAttributes.position = shapes.map((s) => {
      const a = new Float32Array(n * 3),
        k = part.dict?.[s]
      if (k !== undefined) a.set(g.morphAttributes.position[k].array)
      from.forEach((j, i) => {
        const [q, w] = skin.from[j],
          m = q.dict?.[s]
        if (m !== undefined)
          a.set(q.geometry.morphAttributes.position[m].array.subarray(w * 3, w * 3 + 3), (n0 + i) * 3)
      })
      return new THREE.BufferAttribute(a, 3)
    })
    part.shapes = shapes
    part.dict = Object.fromEntries(shapes.map((s, i) => [s, i]))
  }
  const all = new Uint32Array(g.index.count + ix.length)
  all.set(g.index.array)
  all.set(ix, g.index.count)
  out.setIndex(new THREE.BufferAttribute(all, 1))
  part.geometry = out
}
