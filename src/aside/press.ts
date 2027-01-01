import { smooth } from '../math.ts'

export interface Press {
  p: Float32Array
  nodes: { name: string; from: number; to: number }[]
  skin: Float64Array
  ways: Float64Array
  kin: Int32Array
  tall: number
  mouth: number[]
}

const CELL = 0.035,
  SIDES = ['thumb', 'index', 'middle', 'ring', 'pinky', 'hand', 'leg', 'arm'],
  bit = (k: string) => (k === 'trunk' ? 1 << 16 : 1 << (SIDES.indexOf(k.slice(0, -1)) * 2 + (k.endsWith('l') ? 1 : 0))),
  place = (x: number, y: number, z: number) =>
    ((Math.floor(x / CELL) + 512) << 20) | ((Math.floor(y / CELL) + 128) << 10) | (Math.floor(z / CELL) + 512)
function cells(at: Float64Array | Float32Array, use: Int32Array | null) {
  const n = at.length / 3,
    keys = new Int32Array(n),
    many = new Map<number, number>()
  let all = 0
  for (let i = 0; i < n; i++) {
    if (use && !use[i]) continue
    const k = (keys[i] = place(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]))
    many.set(k, (many.get(k) || 0) + 1)
    all++
  }
  const find = new Map<number, [number, number]>(),
    next = new Map<number, number>(),
    order = new Int32Array(all)
  let from = 0
  for (const [k, c] of many) {
    find.set(k, [from, from + c])
    next.set(k, from)
    from += c
  }
  for (let i = 0; i < n; i++) {
    if (use && !use[i]) continue
    const k = keys[i],
      q = next.get(k) ?? 0
    order[q] = i
    next.set(k, q + 1)
  }
  return { find, order }
}
export const side = (k: string): number => bit(k)

export function* press({
  p,
  nodes,
  skin: S,
  ways: N,
  kin: K,
  tall,
  mouth,
}: Press): Generator<undefined, void, unknown> {
  const skin = cells(S, K)
  yield
  const hold = skin.order.length,
    sx = new Float64Array(hold),
    sy = new Float64Array(hold),
    sz = new Float64Array(hold),
    sk = new Int32Array(hold)
  for (let q = 0; q < hold; q++) {
    const i = skin.order[q]
    sx[q] = S[i * 3]
    sy[q] = S[i * 3 + 1]
    sz[q] = S[i * 3 + 2]
    sk[q] = K[i]
  }
  const group = (name: string) => /^(thumb|index|middle|ring|pinky|hand)|^(arm|fore)/.exec(name),
    limb = new Uint8Array(p.length / 3),
    kinds = new Map<string, number>()
  for (const s of nodes) {
    const g = group(s.name)
    if (!g) continue
    const k = (g[1] || 'arm') + s.name.slice(-1)
    const id = kinds.get(k) ?? kinds.size + 1
    kinds.set(k, id)
    limb.fill(id, s.from, s.to)
  }
  for (let round = 0; round < 4; round++) {
    const all = cells(p, null),
      move = new Float32Array(p.length),
      best = new Float32Array(p.length / 3)
    yield
    for (const s of nodes) {
      const l = s.name.slice(-1).toLowerCase(),
        g = group(s.name),
        own = (
          g
            ? g[1] === 'hand'
              ? ['hand' + l, 'arm' + l]
              : g[1]
                ? [g[1] + l]
                : ['arm' + l, 'hand' + l]
            : /^(shin|foot|toe)/.test(s.name)
              ? ['leg' + l]
              : s.name.startsWith('thigh')
                ? ['leg' + l, 'trunk']
                : s.name === 'root'
                  ? ['trunk', 'legr', 'legl']
                  : ['trunk']
        ).reduce((m, k) => m | bit(k), 0)
      const keep =
          (/^(thumb|index|middle|ring|pinky|hand|toe)/.test(s.name)
            ? 0.0025
            : s.name === 'root'
              ? 0.014
              : /^shin/.test(s.name)
                ? 0.0075
                : s.name.startsWith('foot')
                  ? 0.004
                  : 0.0055) * tall,
        reach = /^(thumb|index|middle|ring|pinky)/.test(s.name) ? 0.014 : 0.034,
        face = s.name === 'head' || s.name === 'jaw'
      for (let i = s.from; i < s.to; i++) {
        if ((i & 255) === 255) yield
        const x = p[i * 3],
          y = p[i * 3 + 1],
          z = p[i * 3 + 2]
        if (face && Math.hypot(x - mouth[0], y - mouth[1], z - mouth[2]) < 0.04 * tall) continue
        let b = -1,
          far = 1
        let r = skin.find.get(place(x, y, z))
        for (let e = -1; e < 27; e++) {
          if (e >= 0) {
            if (e === 13) continue
            const u = x + (((e / 9) | 0) - 1) * CELL,
              v = y + ((((e / 3) | 0) % 3) - 1) * CELL,
              w = z + ((e % 3) - 1) * CELL,
              X = Math.floor(u / CELL) * CELL,
              Y = Math.floor(v / CELL) * CELL,
              Z = Math.floor(w / CELL) * CELL
            const dx = x < X ? X - x : x > X + CELL ? x - X - CELL : 0,
              dy = y < Y ? Y - y : y > Y + CELL ? y - Y - CELL : 0,
              dz = z < Z ? Z - z : z > Z + CELL ? z - Z - CELL : 0
            if (dx * dx + dy * dy + dz * dz > far + 1e-9) continue
            r = skin.find.get(place(u, v, w))
          }
          if (r)
            for (let q = r[0]; q < r[1]; q++) {
              if (!(sk[q] & own)) continue
              const d = (sx[q] - x) ** 2 + (sy[q] - y) ** 2 + (sz[q] - z) ** 2
              if (d < far) {
                far = d
                b = q
              }
            }
        }
        if (b < 0) continue
        const t = skin.order[b] * 3,
          m0 = N[t],
          m1 = N[t + 1],
          m2 = N[t + 2],
          deep = (sx[b] - x) * m0 + (sy[b] - y) * m1 + (sz[b] - z) * m2
        if (deep >= keep || deep < -0.05) continue
        const push = Math.min(keep - deep, 0.03),
          li = limb[i]
        for (let a = -1; a < 2; a++)
          for (let c = -1; c < 2; c++)
            for (let e = -1; e < 2; e++) {
              const r = all.find.get(place(x + a * CELL, y + c * CELL, z + e * CELL))
              if (!r) continue
              for (let q = r[0]; q < r[1]; q++) {
                const k = all.order[q]
                if (limb[k] !== li) continue
                const dx = p[k * 3] - x,
                  dy = p[k * 3 + 1] - y,
                  dz = p[k * 3 + 2] - z,
                  d = Math.sqrt(dx * dx + dy * dy + dz * dz) / reach
                if (d >= 1) continue
                const w = push * (1 - smooth(0.55, 1, d))
                if (w > best[k]) {
                  best[k] = w
                  move[k * 3] = -m0 * w
                  move[k * 3 + 1] = -m1 * w
                  move[k * 3 + 2] = -m2 * w
                }
              }
            }
      }
    }
    for (let i = 0; i < p.length; i++) p[i] += move[i]
  }
}
