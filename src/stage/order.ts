import { isMesh } from '../geometry.ts'
import type { Matrix4 } from 'three'
import type { BufferGeometry, TypedArray, InstancedBufferGeometry, Mesh, Object3D } from 'three'
import * as THREE from 'three'

const EDGES = [-5.5, -9, -12.4],
  HOME = 5.2,
  LEAST = 0.1
const STEP = 0.5,
  STEPS = 128,
  TURN = [-0.8, -0.6, -0.5, -0.4],
  UNDER = -0.02,
  DEEP = -0.1,
  EYE = 1.2
export const FLOOR = -0.7

const stepOf = (z: number, near: number) => Math.min(STEPS - 1, Math.max(0, Math.floor((near - z) / STEP + 1e-3)))

const zoneOf = (z: number) => {
  let e = 0
  while (e < EDGES.length && z < EDGES[e]) e++
  return e
}
const turnOf = (e: number, z: number) => {
  const near = e ? EDGES[e - 1] : HOME
  return TURN[e] + 0.08 * Math.min(1, Math.max(0, (near - z) / (near - (EDGES[e] ?? -20))))
}

export function sorted(
  ix: TypedArray,
  keys: Uint16Array | Uint8Array,
  many: number,
): { ix: TypedArray; keys: Uint16Array | Uint8Array } {
  const n = keys.length,
    at = new Uint32Array(many + 1),
    out = ix.slice(),
    now = keys.slice()
  for (let i = 0; i < n; i++) at[keys[i] + 1]++
  for (let i = 1; i <= many; i++) at[i] += at[i - 1]
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    const j = at[keys[i]]++,
      q = j * 3
    now[j] = keys[i]
    out[q] = ix[o]
    out[q + 1] = ix[o + 1]
    out[q + 2] = ix[o + 2]
  }
  return { ix: out, keys: now }
}

const MAX: Record<string, number> = {
  Int8Array: 127,
  Uint8Array: 255,
  Int16Array: 32767,
  Uint16Array: 65535,
  Int32Array: 2147483647,
  Uint32Array: 4294967295,
}
function row(g: BufferGeometry, m: Matrix4, r: number) {
  const p = g.attributes.position,
    d = p instanceof THREE.InterleavedBufferAttribute ? p.data.array : p.array,
    step = p instanceof THREE.InterleavedBufferAttribute ? p.data.stride : p.itemSize,
    from = p instanceof THREE.InterleavedBufferAttribute ? p.offset : 0,
    k = p.normalized ? 1 / (MAX[d.constructor.name] ?? 1) : 1,
    e = m.elements,
    a = e[r] * k,
    b = e[r + 4] * k,
    c = e[r + 8] * k,
    w = e[r + 12],
    out = new Float32Array(p.count)
  for (let i = 0, o = from; i < out.length; i++, o += step) out[i] = d[o] * a + d[o + 1] * b + d[o + 2] * c + w
  return out
}

export function zones(mesh: Mesh, fine = true): Mesh[] {
  const g = mesh.geometry,
    count = g.attributes.position.count
  if (!g.index)
    g.setIndex(
      new THREE.BufferAttribute(
        Uint32Array.from({ length: count }, (_, i) => i),
        1,
      ),
    )
  if (!g.index || !count) return []
  mesh.updateWorldMatrix(true, false)
  const [x, y, z] = [0, 1, 2].map((r) => row(g, mesh.matrixWorld, r)),
    old = g.index.array,
    n = old.length / 3,
    keys = new Uint16Array(n),
    size = TURN.map(() => 0),
    many = TURN.map(() => 0),
    faces = TURN.map(() => 0),
    deep = TURN.map(() => 0),
    [e0, e1, e2] = EDGES
  let near = -Infinity
  if (fine) for (let i = 0; i < z.length; i++) if (z[i] > near) near = z[i]
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    const u = old[o],
      v = old[o + 1],
      w = old[o + 2],
      far = Math.min(z[u], z[v], z[w]),
      high = Math.max(y[u], y[v], y[w]),
      e =
        far < e2
          ? 3
          : far < e1
            ? 2
            : far < e0 || high < UNDER || (high < 0.001 && Math.min(y[u], y[v], y[w]) < DEEP)
              ? 1
              : 0
    many[e]++
    keys[i] = e * STEPS + (fine ? stepOf(Math.max(z[u], z[v], z[w]), near) : 0)
    if (far < HOME) {
      const a = x[v] - x[u],
        b = y[v] - y[u],
        c = z[v] - z[u],
        d = x[w] - x[u],
        f = y[w] - y[u],
        h = z[w] - z[u],
        way = Math.max(1, HOME - far),
        X = b * h - c * f,
        Y = c * d - a * h,
        Z = a * f - b * d
      size[e] += Math.sqrt(X * X + Y * Y + Z * Z) / 2 / way / way
      const seen = Math.max(0, Y * (EYE - y[u]) + Z * (HOME - z[u]) - X * x[u]) / way / way / way
      faces[e] += seen
      deep[e] += seen * far
    }
  }
  const goes = [0, 1, 2, 3]
  for (let e = 0, has = many.filter(Boolean).length; e < 4 && has > 1; e++)
    if (many[e] && size[e] < LEAST) {
      let to = e + 1
      while (to < 4 && !many[to]) to++
      if (to > 3) {
        to = e - 1
        while (!many[to]) to--
      }
      many[to] += many[e]
      size[to] += size[e]
      faces[to] += faces[e]
      deep[to] += deep[e]
      many[e] = 0
      has--
      for (let k = 0; k < 4; k++) if (goes[k] === e) goes[k] = to
    }
  for (let i = 0; i < n; i++) keys[i] = goes[keys[i] >> 7] * STEPS + (keys[i] & 127)
  const live = [0, 1, 2, 3].filter((e) => many[e]),
    at = (e: number) => turnOf(e, faces[e] ? deep[e] / faces[e] : -20)
  mesh.renderOrder = at(live[0])
  old.set(sorted(old, keys, 4 * STEPS).ix)
  if (live.length < 2) return []
  if (!g.boundingSphere) g.computeBoundingSphere()
  let from = 0
  return live
    .map((e, k) => {
      const one = k ? mesh.clone() : mesh,
        own = new THREE.BufferGeometry()
      for (const name in g.attributes) own.setAttribute(name, g.attributes[name])
      own.setIndex(g.index)
      own.setDrawRange(from * 3, many[e] * 3)
      own.boundingSphere = g.boundingSphere
      from += many[e]
      one.geometry = own
      one.renderOrder = at(e)
      if (k) {
        one.updateMatrix()
        one.matrixAutoUpdate = false
        one.onBeforeRender = mesh.onBeforeRender.bind(one)
        mesh.parent?.add(one)
      }
      return one
    })
    .slice(1)
}

export function turn(mesh: Mesh, z: number): void {
  mesh.renderOrder = turnOf(zoneOf(z), z)
}

const solid = (o: Object3D): o is Mesh =>
  isMesh(o) &&
  !(o instanceof THREE.InstancedMesh) &&
  !Array.isArray(o.material) &&
  !o.material.transparent &&
  !!o.material.depthWrite
interface Arrangement {
  ground: Mesh
  still: (Object3D | undefined)[]
  moving?: (Object3D | undefined)[]
}
export function arrange({ ground, still, moving = [] }: Arrangement): void {
  const parts = still.flatMap((s) => s?.children.filter((o): o is Mesh => solid(o) && o !== ground) ?? []),
    at = new THREE.Vector3()
  ground.renderOrder = FLOOR
  for (const m of moving)
    m?.traverse((o) => {
      if (solid(o) && !parts.includes(o)) turn(o, o.getWorldPosition(at).z)
    })
  for (const o of parts) zones(o)
}

const ROWS = [-6, -9]
export function inRows<T>(all: Iterable<T>, deep: (item: T) => number): { mine: T[]; z: number }[] {
  const out: T[][] = []
  for (const i of [...all].sort((a, b) => deep(b) - deep(a))) {
    const r = ROWS.filter((z) => deep(i) < z).length
    ;(out[r] ||= []).push(i)
  }
  return out.filter(Boolean).map((mine) => ({ mine, z: deep(mine[mine.length - 1]) }))
}

const CACHE = 20,
  SMALL = 24
export function tidy(ix: TypedArray, corners: number): TypedArray {
  const n = ix.length / 3,
    left = new Uint32Array(corners),
    from = new Uint32Array(corners + 1),
    out = ix.slice()
  for (const v of ix) left[v]++
  for (let i = 0; i < corners; i++) from[i + 1] = from[i] + left[i]
  const of = new Uint32Array(ix.length),
    next = from.slice(0, corners),
    used = new Uint32Array(corners),
    done = new Uint8Array(n),
    before: number[] = []
  for (let t = 0; t < ix.length; t++) of[next[ix[t]]++] = (t / 3) | 0
  const open = (list: number[]) => {
    while (list.length) {
      const v = list.pop()
      if (v !== undefined && left[v]) return v
    }
    return -1
  }
  let o = 0,
    time = CACHE + 1,
    rest = 0,
    v = ix.length ? ix[0] : -1
  while (v >= 0) {
    let best = -1,
      most = -1
    const near: number[] = []
    for (let q = from[v]; q < from[v + 1]; q++) {
      const t = of[q]
      if (done[t]) continue
      done[t] = 1
      for (let j = 0; j < 3; j++) {
        const c = ix[t * 3 + j]
        out[o++] = c
        before.push(c)
        near.push(c)
        left[c]--
        if (time - used[c] > CACHE) used[c] = time++
      }
    }
    for (const c of near) {
      if (!left[c]) continue
      const age = time - used[c],
        worth = age + 2 * left[c] <= CACHE ? age : 0
      if (worth > most) {
        most = worth
        best = c
      }
    }
    if (best < 0) best = open(before)
    while (best < 0 && rest < corners) {
      if (left[rest]) best = rest
      rest++
    }
    v = best
  }
  return out
}
function pieces(ix: TypedArray): number[] {
  const held = new Int32Array(CACHE).fill(-1),
    least = Math.min(SMALL * 3, ix.length / 16),
    at = [0]
  let next = 0
  for (let i = 0; i < ix.length; i += 3) {
    let fresh = 0
    for (let j = 0; j < 3; j++)
      if (!held.includes(ix[i + j])) {
        held[next] = ix[i + j]
        next = (next + 1) % CACHE
        fresh++
      }
    if (fresh === 3 && i - at[at.length - 1] > least) at.push(i)
  }
  return [...at, ix.length]
}
export function frontFirst(g: InstancedBufferGeometry | BufferGeometry): void {
  if (!g.index) return
  const p = g.attributes.position.array,
    ix = tidy(g.index.array, g.attributes.position.count),
    at = pieces(ix),
    parts = at.slice(1).map((end, k) => {
      let z = 0
      for (let i = at[k]; i < end; i++) z += p[ix[i] * 3 + 2]
      return { own: ix.subarray(at[k], end), z: z / (end - at[k]) }
    })
  let o = 0
  for (const { own } of parts.sort((a, b) => b.z - a.z)) {
    g.index.array.set(own, o)
    o += own.length
  }
}
