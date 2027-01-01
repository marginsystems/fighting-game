import { isMesh } from '../../geometry.ts'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import type { Human, SolvedPose } from '../../anim/bones.ts'
import type { Quat, Vec3 } from '../../math.ts'
import {
  add,
  sub,
  mad,
  rot,
  dot,
  cross,
  unit,
  len,
  qmul,
  qbasis,
  qbetween,
  clamp,
  smooth,
  lerp,
  Q0,
} from '../../math.ts'
import { breath } from '../actor/steps.ts'
import { BASE } from './kit.ts'
import type { BodyJoint } from './load.ts'
import type { SkinMesh } from './uniforms.ts'

export interface XrayBody {
  who: string
  facing: number
  group: THREE.Group
  skeleton: Pick<Human, 'bones' | 'index'>
  plainBones: THREE.Skeleton
  index: Map<string, number>
  bones: BodyJoint[]
  eyes: { mid: number[] }[]
  meshes: SkinMesh[]
  parts: { geometry: THREE.BufferGeometry; kind: string }[]
  under?: { geometry: THREE.BufferGeometry }
  rig: SolvedPose | null
  pose: Float32Array
  act?: { x: { jaw?: number } }
  solve(rig: SolvedPose, P: Vec3[], D: Quat[]): void
  joints: { solve(P: Vec3[], D: Quat[]): void }
}

export interface Fit {
  p: Float32Array
  n: Float32Array
  own: Uint8Array
  rest: Vec3[]
  jaw: number
  hinge: Vec3
  tall: number
}

type Field = THREE.BufferAttribute | THREE.InterleavedBufferAttribute
interface BoneSurface {
  name: string
  p: Field
  n: Field
  c: Field
  tris: THREE.TypedArray | number[]
  use: Map<number, number>
}
interface BoneRange {
  name: string
  first: number
  count: number
  from: number
  to: number
}

export interface BoneFile {
  p: Float32Array
  n: Float32Array
  tint: THREE.BufferAttribute
  index: THREE.BufferAttribute
  nodes: BoneRange[]
  by: Map<string, number>
}

type Binding = [map: (point: Vec3) => Vec3, weights: (height: number) => [joint: number, other: number, weight: number]]
export type Pause = (() => Promise<void>) | null

export function required<K>(index: Map<K, number>, key: K): number {
  const i = index.get(key)
  if (i === undefined) throw new Error(`x-ray: missing ${String(key)}`)
  return i
}

const HOME = {
    root: [0, 1.03, 0],
    waist: [0.014, 1.13, 0],
    chest: [0.022, 1.275, 0],
    neck: [0.01, 1.62, 0],
    head: [0.05, 1.735, 0],
  },
  LONG: Record<string, number> = { arm: 0.33, fore: 0.29, thigh: 0.47, shin: 0.445 }
const PALM = [
    [0.0348, -0.1366, -0.0137],
    [-0.0495, -0.1151, -0.0137],
  ],
  STEP: Record<string, [number, number]> = {
    thumb: [0.0412, 0.0479],
    index: [0.036, 0.0321],
    middle: [0.0475, 0.0388],
    ring: [0.0412, 0.0348],
    pinky: [0.03, 0.0218],
  }
const THUMB = [-0.8128834, -0.5824266, 0, -0.3918946, 0.546961, 0.7397651, -0.4308588, 0.6013427, -0.6728653],
  HINGE = [0.0286, 0.0168, 0],
  EYE = [0.0858, 0.0353, 0.0297],
  SKULL = { top: 0.1558, chin: -0.063, back: -0.087, front: 0.118, side: 0.077 }
export const FINGER = /^(thumb|index|middle|ring|pinky)([123])([RL])$/,
  LIMB = /^(arm|fore|thigh|shin)([RL])$/,
  NEXT: Record<string, string> = { arm: 'fore', fore: 'hand', thigh: 'shin', shin: 'foot' }

export async function fitBones(
  src: BoneFile,
  body: XrayBody,
  bite: number,
  enough: () => boolean,
  rest: Pause,
): Promise<Fit | undefined> {
  const job = fit(src, body)
  for (;;) {
    const end = performance.now() + bite
    do {
      const r = job.next()
      if (r.done) return r.value
    } while (performance.now() < end)
    await breath()
    await rest?.()
    if (enough()) return
  }
}

let file: Promise<BoneFile> | null = null
export const load = (): Promise<BoneFile> =>
  (file ||= new GLTFLoader()
    .loadAsync(`${BASE}fighters/shared/bones.glb`)
    .then(read)
    .catch((e: unknown) => {
      file = null
      throw e
    }))
function read(gltf: GLTF): BoneFile {
  const pieces: BoneSurface[] = []
  gltf.scene.traverse((o) => {
    if (!isMesh(o)) return
    const g: THREE.BufferGeometry = o.geometry
    if (!g.index || !g.index.count || !g.attributes.position || !g.attributes.normal || !g.attributes.color)
      throw new Error(`x-ray: missing attributes on ${o.name}`)
    const p = g.attributes.position,
      n = g.attributes.normal,
      c = g.attributes.color,
      ix = g.index.array,
      add1 = (name: string, tris: BoneSurface['tris']) => {
        if (tris.length) pieces.push({ name, p, n, c, tris, use: new Map() })
      }
    if (o.name !== 'chest') return add1(o.name, ix)
    const same = new Map<string, number>(),
      up = new Int32Array(p.count),
      top = (i: number) => {
        while (up[i] !== i) i = up[i] = up[up[i]]
        return i
      }
    for (let i = 0; i < p.count; i++) {
      const k = `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`
      const first = same.get(k) ?? i
      if (first === i) same.set(k, i)
      up[i] = first
    }
    for (let i = 0; i < ix.length; i += 3) {
      const a = top(ix[i])
      up[top(ix[i + 1])] = a
      up[top(ix[i + 2])] = top(a)
    }
    const far = new Float32Array(p.count)
    for (let i = 0; i < p.count; i++) {
      const a = top(i),
        z = p.getZ(i)
      if (Math.abs(z) > Math.abs(far[a])) far[a] = z
    }
    const sort: Record<string, number[]> = { chest: [], collarR: [], collarL: [] }
    for (let i = 0; i < ix.length; i += 3) {
      const z = far[top(ix[i])]
      sort[Math.abs(z) > 0.16 ? (z > 0 ? 'collarR' : 'collarL') : 'chest'].push(ix[i], ix[i + 1], ix[i + 2])
    }
    for (const k in sort) add1(k, sort[k])
  })
  let points = 0,
    corners = 0
  for (const s of pieces) {
    for (const i of s.tris) if (!s.use.has(i)) s.use.set(i, points++)
    corners += s.tris.length
  }
  const tint = new Uint8Array(points * 4)
  const out: BoneFile = {
    p: new Float32Array(points * 3),
    n: new Float32Array(points * 3),
    tint: new THREE.BufferAttribute(tint, 4, true),
    index: new THREE.BufferAttribute(new Uint32Array(corners), 1),
    nodes: [],
    by: new Map(),
  }
  let at = 0
  for (const s of pieces) {
    const first = at
    for (const i of s.tris) out.index.array[at++] = required(s.use, i)
    const all = [...s.use]
    for (const [i, k] of all) {
      for (let c = 0; c < 3; c++) {
        out.p[k * 3 + c] = s.p.getComponent(i, c)
        out.n[k * 3 + c] = s.n.getComponent(i, c)
      }
      for (let c = 0; c < 4; c++) tint[k * 4 + c] = Math.round(s.c.getComponent(i, c) * 255)
    }
    out.by.set(s.name, out.nodes.length)
    out.nodes.push({ name: s.name, first, count: at - first, from: all[0][1], to: all[all.length - 1][1] + 1 })
  }
  required(out.by, 'head')
  return out
}

const hides = (body: XrayBody) => (body.under ? [body.under] : body.parts.filter((p) => p.kind === 'skin'))
export function skinRows(rows: Vec3[]): Vec3[] {
  const measured = rows.map((row) => (row[1] > row[0] ? row : null))
  let below = -1,
    above = 0
  return measured.map((row, i): Vec3 => {
    if (row) {
      below = i
      return row
    }
    if (above <= i) {
      above = i + 1
      while (above < measured.length && !measured[above]) above++
    }
    if (below >= 0 && (above === measured.length || i - below <= above - i)) return rows[below]
    return measured[above] ?? [0, 0.1, 0.1]
  })
}

function* fit(src: BoneFile, body: XrayBody): Generator<void, Fit> {
  const S = body.skeleton,
    no = (n: string) => required(S.index, n),
    at = (n: string) => S.bones[no(n)].at,
    rest: Vec3[] = []
  for (const b of S.bones) rest.push(b.up < 0 ? [...b.at] : add(rest[b.up], b.at))
  const R = (n: string) => rest[no(n)],
    jaw = S.bones.length,
    shift = sub(R('root'), body.bones[required(body.index, 'pelvis')].p)
  const room = (names: string[], y0: number, y1: number) => {
    const ids = new Set(names.map((x) => body.index.get(x))),
      n = Math.ceil((y1 - y0) / 0.02) + 1,
      rows = Array.from({ length: n }, (): Vec3 => [9, -9, 0])
    for (const part of hides(body)) {
      const g = part.geometry.attributes,
        p = g.position.array,
        si = g.skinIndex,
        sw = g.skinWeight
      for (let i = 0; i < g.position.count; i++) {
        let w = 0
        for (let k = 0; k < 4; k++) if (ids.has(si.getComponent(i, k))) w += sw.getComponent(i, k)
        if (w < 0.6) continue
        const r = rows[Math.round((p[i * 3 + 1] + shift[1] - y0) / 0.02)]
        if (!r) continue
        const x = p[i * 3] + shift[0]
        r[0] = Math.min(r[0], x)
        r[1] = Math.max(r[1], x)
        r[2] = Math.max(r[2], Math.abs(p[i * 3 + 2]))
      }
    }
    const full = skinRows(rows)
    return (y: number) => {
      const v = [0, 0, 0]
      let s = 0
      for (let k = -2; k <= 2; k++) {
        const r = full[clamp(Math.round((y - y0) / 0.02) + k, 0, n - 1)],
          w = 3 - Math.abs(k)
        if (!r) throw new Error('x-ray: no skin at measured height')
        s += w
        for (let c = 0; c < 3; c++) v[c] += r[c] * w
      }
      return v.map((x) => x / s)
    }
  }
  const hip = add(R('root'), at('thighR')),
    tall = (R('neck')[1] - hip[1]) / (HOME.neck[1] - 1.008),
    rise = (y: number) => hip[1] + (y - 1.008) * tall,
    legs = (-at('foreR')[1] - at('handR')[1] - at('shinR')[1] - at('footR')[1]) / 1.535
  const trunk = room(
      ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'clavicle_l', 'clavicle_r'],
      hip[1] - 0.1,
      R('neck')[1] + 0.1,
    ),
    inset = hip[2] * 0.18,
    wide = clamp((hip[2] - inset) / 0.11, 0.75, 1.1)
  const chest = [
    [1.265, -0.065, 0.098, 0.146, 0.018, 0.02, 0.016],
    [1.375, -0.075, 0.161, 0.152, 0.024, 0.028, 0.024],
    [1.455, -0.077, 0.144, 0.135, 0.034, 0.034, 0.04],
  ].map(([y, b, f, z, mb, mf, ms]) => {
    const [X0, X1, Z] = trunk(rise(y)),
      k = legs * 1.03,
      a = X0 + mb * k,
      e = X1 - mf * k,
      sx = clamp((e - a) / (f - b), 0.66, 1.1),
      sz = clamp((Z - ms * k) / z, 0.66, 1.1)
    return { y, sx, sz, cx: (a + e) / 2 - ((b + f) / 2) * sx }
  })
  const low = trunk(rise(1.12)),
    pz = Math.min(wide, (low[2] - 0.01) / 0.169),
    px = clamp(hip[2] / 0.115, 0.8, 1.06),
    loin = trunk(rise(1.19)),
    sw = (px + chest[0].sx) / 2,
    topX = chest[2].sx
  const knots = [
    { y: 1.0, sx: px, sz: pz, cx: hip[0] + 0.005 * px },
    { y: 1.1, sx: px, sz: pz, cx: hip[0] + 0.005 * px },
    { y: 1.19, sx: sw, sz: (pz + chest[0].sz) / 2, cx: loin[0] + 0.017 + 0.04 * sw },
    ...chest,
    { y: 1.618, sx: topX, sz: chest[2].sz, cx: R('neck')[0] - 0.008 + 0.011 * topX },
  ]
  const knot = (y: number) => {
    let i = 0
    while (i < knots.length - 2 && y > knots[i + 1].y) i++
    const a = knots[i],
      b = knots[i + 1],
      t = clamp((y - a.y) / (b.y - a.y))
    return [lerp(a.sx, b.sx, t), lerp(a.sz, b.sz, t), lerp(a.cx, b.cx, t)]
  }
  const torso = (w: number[]): Vec3 => {
    const k = [0, 0, 0]
    for (let i = -2; i <= 2; i++) {
      const v = knot(w[1] + i * 0.018)
      for (let c = 0; c < 3; c++) k[c] += v[c] / 5
    }
    return [k[2] + w[0] * k[0], rise(w[1]), w[2] * k[1]]
  }
  const H = R('head'),
    eyes = body.eyes[0] ? add(body.eyes[0].mid, shift) : add(H, [0.09, 0.107, 0.037]),
    ey = eyes[1],
    crown = room(['Head'], H[1] - 0.1, H[1] + 0.3)
  let top = -9,
    chin = 9
  for (const part of hides(body)) {
    const g = part.geometry.attributes,
      p = g.position.array,
      h = body.index.get('Head')
    for (let i = 0; i < g.position.count; i++) {
      let w = 0
      for (let k = 0; k < 4; k++) if (g.skinIndex.getComponent(i, k) === h) w += g.skinWeight.getComponent(i, k)
      if (w < 0.6) continue
      const y = p[i * 3 + 1] + shift[1]
      top = Math.max(top, y)
      if (Math.abs(p[i * 3 + 2]) < 0.02 && p[i * 3] + shift[0] > eyes[0] - 0.035) chin = Math.min(chin, y)
    }
  }
  const brow = crown(ey + 0.045),
    hx = (brow[1] - 0.006 - brow[0] - 0.007) / (SKULL.front - SKULL.back),
    hx0 = brow[0] + 0.007 - SKULL.back * hx,
    hz = (crown(ey + 0.055)[2] - 0.005) / SKULL.side,
    over = (top - 0.008 - ey) / (SKULL.top - EYE[1]),
    under = (ey - chin - 0.008) / (EYE[1] - SKULL.chin)
  const skull = (v: number[]): Vec3 => {
    const face = smooth(0.015, 0.085, v[0]) * (1 - smooth(0.05, 0.1, v[1])),
      d = v[1] - EYE[1],
      stretch = lerp(1, under, smooth(-0.01, 0.07, v[0]))
    return [
      hx0 + v[0] * hx,
      ey + (d > 0 ? d * over : d * stretch),
      v[2] * hz * (1 + face * clamp(eyes[2] / (EYE[2] * hz) - 1, 0, 0.16)),
    ]
  }
  const shoulder = add(R('collarR'), at('armR')),
    off = sub(shoulder, torso([-0.008, 1.545, 0.225])),
    chain = ['root', 'waist', 'spine', 'chest', 'neck', 'head'].map(no)
  const column: Binding[1] = (y) => {
    let i = 0
    while (i < chain.length - 2 && y > rest[chain[i + 1]][1]) i++
    const t = clamp((y - rest[chain[i]][1]) / (rest[chain[i + 1]][1] - rest[chain[i]][1]))
    return t < 0.5 && i ? [chain[i], chain[i - 1], 0.5 - t] : [chain[i], chain[i + 1], Math.max(0, t - 0.5)]
  }
  const way = (name: string): Binding => {
    let m: RegExpExecArray | null
    if (name === 'root' || name === 'waist')
      return [(v) => torso(add(v, HOME[name])), name === 'root' ? () => [no('root'), no('root'), 0] : column]
    if (name === 'chest')
      return [
        (v) => torso(add(v, HOME.chest)),
        (y: number) => [no('chest'), no('spine'), 1 - smooth(R('chest')[1] - 0.17, R('chest')[1] - 0.02, y)],
      ]
    if (name.startsWith('collar')) {
      const s = name.endsWith('R') ? 1 : -1
      return [
        (v) => {
          const k = smooth(0.02, 0.17, Math.abs(v[2])),
            p = torso(add(v, HOME.chest))
          return [p[0] + off[0] * k, p[1] + off[1] * k, p[2] + off[2] * k * s]
        },
        () => [no(name), no(name), 0],
      ]
    }
    if (name === 'neck')
      return [
        (v) => {
          const w = add(v, HOME.neck),
            t = smooth(-0.01, 0.105, v[1]),
            a = torso(w),
            b = skull(sub(w, HOME.head))
          return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
        },
        column,
      ]
    if (name === 'head') return [skull, () => [no('head'), no('head'), 0]]
    if (name === 'jaw') return [(v) => skull(add(v, HINGE)), () => [jaw, jaw, 0]]
    if ((m = LIMB.exec(name))) {
      const L0 = LONG[m[1]],
        to = at(NEXT[m[1]] + m[2]),
        L1 = len(to),
        k = legs,
        turn = qbetween([0, -1, 0], unit(to)),
        a = 0.2 * L0,
        b = 0.8 * L0,
        mid = (L1 - 0.4 * L0 * k) / (0.6 * L0),
        o = R(name),
        lean = m[1] === 'thigh' ? (m[2] === 'R' ? -inset : inset) : 0
      return [
        (v) => {
          const y = -v[1],
            s = y < a ? y * k : y > b ? L1 - (L0 - y) * k : a * k + (y - a) * mid
          return add(o, rot(turn, [v[0] * k, -s, v[2] * k + lean * (1 - clamp(y / L0))]))
        },
        () => [no(name), no(name), 0],
      ]
    }
    if ((m = FINGER.exec(name))) {
      const side = m[3],
        f = m[1],
        i = +m[2],
        z = side === 'R' ? 1 : -1,
        step = at(f + Math.min(i + 1, 3) + side),
        k = len(step) / STEP[f][Math.min(i, 2) - 1],
        r =
          f === 'thumb'
            ? turned(
                z > 0
                  ? THUMB
                  : [THUMB[0], THUMB[1], -THUMB[2], THUMB[3], THUMB[4], -THUMB[5], -THUMB[6], -THUMB[7], THUMB[8]],
              )
            : Q0
      const turn = qmul(qbetween(rot(r, [0, -1, 0]), unit(step)), r),
        o = R(name),
        c = Math.min(k, 1.05)
      return [(v) => add(o, rot(turn, [v[0] * c, v[1] * k, v[2] * c])), () => [no(name), no(name), 0]]
    }
    if (name.startsWith('hand')) {
      const s = name.slice(-1),
        z = s === 'R' ? 1 : -1,
        A = PALM.map((v) => [v[0], v[1], v[2] * z]),
        B = [at('index1' + s), at('pinky1' + s)],
        k = len(B[0]) / len(A[0]),
        n0 = unit(cross(A[0], A[1])),
        n1 = unit(cross(B[0], B[1])).map((x) => x * k),
        back = invert(A[0], A[1], n0),
        o = R(name)
      return [
        (v) => {
          const a = dot(back[0], v),
            b = dot(back[1], v),
            c = dot(back[2], v)
          return add(
            o,
            [0, 1, 2].map((i) => B[0][i] * a + B[1][i] * b + n1[i] * c),
          )
        },
        () => [no(name), no(name), 0],
      ]
    }
    if (name.startsWith('foot')) {
      const t = at('toe' + name.slice(-1)),
        kx = t[0] / 0.15,
        ky = t[1] / -0.07,
        o = R(name)
      return [(v) => add(o, [v[0] * kx, v[1] * ky * 0.97, v[2] * Math.min(kx, 1)]), () => [no(name), no(name), 0]]
    }
    if (name.startsWith('toe')) {
      const s = name.slice(-1),
        tip = body.index.get(`ball_leaf_${s.toLowerCase()}`),
        ball = body.index.get(`ball_${s.toLowerCase()}`),
        k =
          tip === undefined || ball === undefined
            ? 1
            : clamp(len(sub(body.bones[tip].p, body.bones[ball].p)) / 0.078, 0.7, 1.2),
        o = R(name)
      return [(v) => add(o, [v[0] * k, v[1] * k, v[2] * Math.min(k, 1)]), () => [no(name), no(name), 0]]
    }
    return [(v) => add(R(name), v), () => [no(name), no(name), 0]]
  }
  const p = new Float32Array(src.p.length),
    n = new Float32Array(src.n.length),
    own = new Uint8Array((src.p.length / 3) * 4),
    e = 1e-3
  for (const [k, s] of src.nodes.entries()) {
    const [go, who] = way(s.name)
    for (let i = s.from; i < s.to; i++) {
      if ((i & 255) === 255) yield
      const v: Vec3 = [src.p[i * 3], src.p[i * 3 + 1], src.p[i * 3 + 2]],
        q = go(v),
        nr = [src.n[i * 3], src.n[i * 3 + 1], src.n[i * 3 + 2]],
        [a, b, w] = who(q[1])
      let u: Vec3 = Math.abs(nr[1]) < 0.8 ? [nr[2], 0, -nr[0]] : [0, -nr[2], nr[1]]
      u = unit(u)
      const t = cross(nr, u),
        du = sub(go(mad(v, u, e)), q),
        dt = sub(go(mad(v, t, e)), q),
        m = unit(cross(du, dt))
      p.set(q, i * 3)
      n.set(dot(m, m) > 0.5 ? m : nr, i * 3)
      own.set([a, b, Math.round(w * 255), k], i * 4)
    }
  }
  yield* tuck(src, p, body, rest, R('neck')[1] / 1.6, skull([0.108, -0.03, 0]))
  return { p, n, own, rest, jaw, hinge: skull(HINGE), tall: R('neck')[1] / 1.6 }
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
      q = required(next, k)
    order[q] = i
    next.set(k, q + 1)
  }
  return { find, order }
}
function* tuck(src: BoneFile, p: Float32Array, body: XrayBody, rest: Vec3[], tall: number, mouth: Vec3) {
  const B = body.bones,
    P = B.map((b): Vec3 => [...b.p]),
    D = B.map(() => Q0)
  body.solve({ p: rest, q: rest.map(() => Q0) }, P, D)
  body.joints.solve(P, D)
  const kin = B.map((b) => {
    const s = /_l(_|$)/.test(b.name) ? 'l' : 'r'
    const f = /^(thumb|index|middle|ring|pinky|hand)_/.exec(b.name)
    return bit(
      f
        ? f[1] + s
        : /thigh|calf|foot|ball/.test(b.name)
          ? 'leg' + s
          : /upperarm|lowerarm/.test(b.name)
            ? 'arm' + s
            : 'trunk',
    )
  })
  const skins = hides(body).map((part) => part.geometry.attributes),
    count = skins.reduce((n, g) => n + g.position.count, 0),
    S = new Float64Array(count * 3),
    N = new Float64Array(count * 3),
    K = new Int32Array(count)
  let to = 0
  const h = P[required(body.index, 'Head')],
    mid = add(h, [0.01, 0.09 * tall, 0])
  for (const g of skins)
    for (let i = 0; i < g.position.count; i++, to++) {
      const v = [g.position.getX(i), g.position.getY(i), g.position.getZ(i)],
        m = [g.normal.getX(i), g.normal.getY(i), g.normal.getZ(i)],
        a = [0, 0, 0],
        b = [0, 0, 0]
      let top = 0,
        k = 1 << 16
      for (let c = 0; c < 4; c++) {
        const w = g.skinWeight.getComponent(i, c)
        if (!w) continue
        const j = g.skinIndex.getComponent(i, c),
          q = add(P[j], rot(D[j], sub(v, B[j].p))),
          r = rot(D[j], m)
        for (let e = 0; e < 3; e++) {
          a[e] += q[e] * w
          b[e] += r[e] * w
        }
        if (w > top) {
          top = w
          k = kin[j]
        }
      }
      const u = unit(b)
      S.set(a, to * 3)
      N.set(u, to * 3)
      K[to] = a[1] > h[1] + 0.01 && dot(u, unit(sub(a, mid))) < 0.1 ? 0 : k
      if ((i & 255) === 255) yield
    }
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
  for (const s of src.nodes) {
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
    for (const s of src.nodes) {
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
const turned = (r: number[]) => qbasis([r[0], r[3], r[6]], [r[1], r[4], r[7]], [r[2], r[5], r[8]])
const invert = (a: number[], b: number[], c: Vec3) => {
  const d = dot(a, cross(b, c)) || 1e-9
  return [cross(b, c), cross(c, a), cross(a, b)].map((v) => v.map((x) => x / d))
}
