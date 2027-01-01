// @ts-nocheck
import { breath } from '../actor/steps.ts'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MOVE, NOISE } from './glsl.ts'
import { BASE } from './kit.ts'
import { jointName } from '../pack.ts'
import { quiet } from './quiet.ts'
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
  qinv,
  qaxis,
  qz,
  qbasis,
  qbetween,
  clamp,
  smooth,
  lerp,
  chance,
  Q0,
} from '../../math.ts'

const HOME = {
    root: [0, 1.03, 0],
    waist: [0.014, 1.13, 0],
    chest: [0.022, 1.275, 0],
    neck: [0.01, 1.62, 0],
    head: [0.05, 1.735, 0],
  },
  LONG = { arm: 0.33, fore: 0.29, thigh: 0.47, shin: 0.445 }
const PALM = [
    [0.0348, -0.1366, -0.0137],
    [-0.0495, -0.1151, -0.0137],
  ],
  STEP = {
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
const FINGER = /^(thumb|index|middle|ring|pinky)([123])([RL])$/,
  LIMB = /^(arm|fore|thigh|shin)([RL])$/,
  NEXT = { arm: 'fore', fore: 'hand', thigh: 'shin', shin: 'foot' }

async function inBites(job, bite, enough, rest = null) {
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

let file = null
export const load = () =>
  (file ||= new GLTFLoader()
    .loadAsync(`${BASE}fighters/shared/bones.glb`)
    .then(read)
    .catch((e) => {
      file = null
      throw e
    }))
function read(gltf) {
  const pieces = []
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry,
      p = g.attributes.position,
      n = g.attributes.normal,
      c = g.attributes.color,
      ix = g.index.array,
      add1 = (name, tris) => pieces.push({ name, p, n, c, tris })
    if (o.name !== 'chest') return add1(o.name, ix)
    const same = new Map(),
      up = new Int32Array(p.count),
      top = (i) => {
        while (up[i] !== i) i = up[i] = up[up[i]]
        return i
      }
    for (let i = 0; i < p.count; i++) {
      const k = `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`
      if (!same.has(k)) same.set(k, i)
      up[i] = same.get(k)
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
    const sort = { chest: [], collarR: [], collarL: [] }
    for (let i = 0; i < ix.length; i += 3) {
      const z = far[top(ix[i])]
      sort[Math.abs(z) > 0.16 ? (z > 0 ? 'collarR' : 'collarL') : 'chest'].push(ix[i], ix[i + 1], ix[i + 2])
    }
    for (const k in sort) add1(k, sort[k])
  })
  let points = 0,
    corners = 0
  for (const s of pieces) {
    s.use = new Map()
    for (const i of s.tris) if (!s.use.has(i)) s.use.set(i, points++)
    corners += s.tris.length
  }
  const out = {
    p: new Float32Array(points * 3),
    n: new Float32Array(points * 3),
    c: new Uint8Array(points * 4),
    index: new THREE.BufferAttribute(new Uint32Array(corners), 1),
    nodes: [],
    by: new Map(),
  }
  let at = 0
  for (const s of pieces) {
    const first = at
    for (const i of s.tris) out.index.array[at++] = s.use.get(i)
    const all = [...s.use]
    for (const [i, k] of all) {
      for (let c = 0; c < 3; c++) {
        out.p[k * 3 + c] = s.p.getComponent(i, c)
        out.n[k * 3 + c] = s.n.getComponent(i, c)
      }
      for (let c = 0; c < 4; c++) out.c[k * 4 + c] = Math.round(s.c.getComponent(i, c) * 255)
    }
    out.by.set(s.name, out.nodes.length)
    out.nodes.push({ name: s.name, first, count: at - first, from: all[0][1], to: all[all.length - 1][1] + 1 })
  }
  out.tint = new THREE.BufferAttribute(out.c, 4, true)
  return out
}

const hides = (body) => (body.under ? [body.under] : body.parts.filter((p) => p.kind === 'skin'))
function* fit(src, body) {
  const S = body.skeleton,
    at = (n) => S.bones[S.index.get(n)].at,
    no = (n) => S.index.get(n),
    rest = []
  for (const b of S.bones) rest.push(b.up < 0 ? b.at.slice() : add(rest[b.up], b.at))
  const R = (n) => rest[no(n)],
    jaw = S.bones.length,
    shift = sub(R('root'), body.bones[body.index.get('pelvis')].p)
  const room = (names, y0, y1) => {
    const ids = new Set(names.map((x) => body.index.get(x))),
      n = Math.ceil((y1 - y0) / 0.02) + 1,
      rows = Array.from({ length: n }, () => [9, -9, 0])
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
    const full = rows.map((r, i) => (r[1] > r[0] ? r : null))
    for (let i = 0; i < n; i++)
      if (!full[i]) {
        let k = 1
        while (k < n && !full[i - k] && !full[i + k]) k++
        full[i] = rows[i - k]?.[1] > -9 ? rows[i - k] : rows[i + k] || [0, 0.1, 0.1]
      }
    return (y) => {
      const v = [0, 0, 0]
      let s = 0
      for (let k = -2; k <= 2; k++) {
        const r = full[clamp(Math.round((y - y0) / 0.02) + k, 0, n - 1)],
          w = 3 - Math.abs(k)
        s += w
        for (let c = 0; c < 3; c++) v[c] += r[c] * w
      }
      return v.map((x) => x / s)
    }
  }
  const hip = add(R('root'), at('thighR')),
    tall = (R('neck')[1] - hip[1]) / (HOME.neck[1] - 1.008),
    rise = (y) => hip[1] + (y - 1.008) * tall,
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
  const knot = (y) => {
    let i = 0
    while (i < knots.length - 2 && y > knots[i + 1].y) i++
    const a = knots[i],
      b = knots[i + 1],
      t = clamp((y - a.y) / (b.y - a.y))
    return [lerp(a.sx, b.sx, t), lerp(a.sz, b.sz, t), lerp(a.cx, b.cx, t)]
  }
  const torso = (w) => {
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
  const skull = (v) => {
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
  const column = (y) => {
    let i = 0
    while (i < chain.length - 2 && y > rest[chain[i + 1]][1]) i++
    const t = clamp((y - rest[chain[i]][1]) / (rest[chain[i + 1]][1] - rest[chain[i]][1]))
    return t < 0.5 && i ? [chain[i], chain[i - 1], 0.5 - t] : [chain[i], chain[i + 1], Math.max(0, t - 0.5)]
  }
  const way = (name) => {
    let m
    if (name === 'root' || name === 'waist')
      return [(v) => torso(add(v, HOME[name])), name === 'root' ? () => [no('root'), no('root'), 0] : column]
    if (name === 'chest')
      return [
        (v) => torso(add(v, HOME.chest)),
        (y) => [no('chest'), no('spine'), 1 - smooth(R('chest')[1] - 0.17, R('chest')[1] - 0.02, y)],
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
        k = tip === undefined ? 1 : clamp(len(sub(body.bones[tip].p, body.bones[ball].p)) / 0.078, 0.7, 1.2),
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
      const v = [src.p[i * 3], src.p[i * 3 + 1], src.p[i * 3 + 2]],
        q = go(v),
        nr = [src.n[i * 3], src.n[i * 3 + 1], src.n[i * 3 + 2]],
        [a, b, w] = who(q[1])
      let u = Math.abs(nr[1]) < 0.8 ? [nr[2], 0, -nr[0]] : [0, -nr[2], nr[1]]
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
  bit = (k) => (k === 'trunk' ? 1 << 16 : 1 << (SIDES.indexOf(k.slice(0, -1)) * 2 + (k.endsWith('l') ? 1 : 0))),
  place = (x, y, z) =>
    ((Math.floor(x / CELL) + 512) << 20) | ((Math.floor(y / CELL) + 128) << 10) | (Math.floor(z / CELL) + 512)
function cells(at, use) {
  const n = at.length / 3,
    keys = new Int32Array(n),
    many = new Map()
  let all = 0
  for (let i = 0; i < n; i++) {
    if (use && !use[i]) continue
    const k = (keys[i] = place(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]))
    many.set(k, (many.get(k) || 0) + 1)
    all++
  }
  const find = new Map(),
    next = new Map(),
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
      q = next.get(k)
    order[q] = i
    next.set(k, q + 1)
  }
  return { find, order }
}
function* tuck(src, p, body, rest, tall, mouth) {
  const B = body.bones,
    P = B.map((b) => b.p.slice()),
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
  const h = P[body.index.get('Head')],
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
  const group = (name) => /^(thumb|index|middle|ring|pinky|hand)|^(arm|fore)/.exec(name),
    limb = new Uint8Array(p.length / 3),
    kinds = new Map()
  for (const s of src.nodes) {
    const g = group(s.name)
    if (!g) continue
    const k = (g[1] || 'arm') + s.name.slice(-1)
    if (!kinds.has(k)) kinds.set(k, kinds.size + 1)
    limb.fill(kinds.get(k), s.from, s.to)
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
        const mine = skin.find.get(place(x, y, z))
        if (mine)
          for (let q = mine[0]; q < mine[1]; q++) {
            if (!(sk[q] & own)) continue
            const d = (sx[q] - x) ** 2 + (sy[q] - y) ** 2 + (sz[q] - z) ** 2
            if (d < far) {
              far = d
              b = q
            }
          }
        for (let e = 0; e < 27; e++) {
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
          const r = skin.find.get(place(u, v, w))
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
const turned = (r) => qbasis([r[0], r[3], r[6]], [r[1], r[4], r[7]], [r[2], r[5], r[8]])
const invert = (a, b, c) => {
  const d = dot(a, cross(b, c)) || 1e-9
  return [cross(b, c), cross(c, a), cross(a, b)].map((v) => v.map((x) => x / d))
}

const REGION = `
uniform vec4 uXa, uXb, uXk, uXl; uniform float uXpass;
float xrayAt(vec3 w, vec3 r) {
  float n = noise3(r * 15.) * .62 + noise3(r * 43. + 3.1) * .28 + noise3(r * 120. + 7.7) * .10 - .5;
  if (uXb.w > .5) return (uXk.y * 1.9 - .95 - n * 1.6) * 3.;
  vec3 ab = uXb.xyz - uXa.xyz, v = w - uXa.xyz; float d = length(v - ab * clamp(dot(v, ab) / max(dot(ab, ab), 1e-6), 0., 1.));
  return (uXa.w - d) / .05 + n * 1.7;
}`
const INSIDE = `
vec3 inside(vec3 N, vec3 V, vec3 P, float ao, float wrap, out float gloss) {
  vec3 a = normalize(vec3(-.55, .70, .46)), b = normalize(vec3(.80, -.10, .50)), c = normalize(vec3(.45, .45, -.77)), l = (viewMatrix * vec4(uXl.xyz, 1.)).xyz - P; float far = length(l); l /= max(far, 1e-3);
  float da = clamp((dot(N, a) + wrap) / (1. + wrap), 0., 1.), db = clamp((dot(N, b) + .3) / 1.3, 0., 1.), dc = clamp((dot(N, c) + .1) / 1.1, 0., 1.), dl = clamp((dot(N, l) + .4) / 1.4, 0., 1.), near = uXl.w / (1. + far * far * 60.);
  gloss = pow(clamp(dot(N, normalize(a + V)), 0., 1.) + 1e-4, 52.) + pow(clamp(dot(N, normalize(c + V + 1e-4)), 0., 1.) + 1e-4, 22.) * .55;
  return vec3(1.10, 1.03, .94) * da * da * 1.22 + vec3(.74, .76, .78) * db * .13 + vec3(1.05, .60, .32) * dc * .60 + vec3(1.25, .58, .26) * dl * near * (.35 + .65 * ao) + vec3(.115, .085, .070) * ao;
}
vec3 bump(vec3 N, vec3 P, float h, float k) {
  vec3 dx = dFdx(P), dy = dFdy(P), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); vec3 b = abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return dot(b, b) > 1e-24 ? normalize(mix(N, normalize(b), k)) : N;
}`

const BONE = {
  vertex: `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tBones, tCrack; uniform float uPieces; attribute vec4 own, tint;
#ifdef SPLINTER
attribute vec4 aAt, aGo, aSpin, aSize; uniform float uClock;
#endif
varying vec3 vAt, vN, vP, vW; varying vec4 vTint; flat varying int vNode, vPiece;
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = position, n = normal; vPiece = 0; vNode = 0; vTint = vec4(1., .2, 0., 1.); bool gone = false; vec4 carry = vec4(0.);
  #ifdef SPLINTER
  float t = max(0., uClock - aSize.w), run = (1. - exp(-t * 5.)) / 5.; vec4 q = vec4(normalize(aSpin.xyz + 1e-4) * sin(aSpin.w * run * 2.5 + aSpin.x * 3.), cos(aSpin.w * run * 2.5 + aSpin.x * 3.)); gone = aSize.x < 1e-5 || uClock < aSize.w;
  p = turn(q, position * vec3(aSize.y, aSize.x, aSize.z)); n = normalize(turn(q, normal / vec3(aSize.y, aSize.x, aSize.z))); vAt = position * .02 + aAt.xyz; p += aAt.xyz + aGo.xyz * run + vec3(0., -.03 * t * t / (1. + t * 2.), 0.); carry = vec4(aAt.w, aAt.w, 0., 0.);
  #else
  carry = own; carry.z /= 255.; vNode = int(own.w + .5); vAt = p; vTint = tint; int many = int(texelFetch(tCrack, ivec2(0, vNode), 0).x + .5);
  if (uPieces < .5) gone = many > 0;
  else {
    vPiece = gl_InstanceID; gone = vPiece >= many;
    vec3 hold = texelFetch(tCrack, ivec2(7 + vPiece, vNode), 0).xyz, go = texelFetch(tCrack, ivec2(13 + vPiece, vNode), 0).xyz; vec4 q = texelFetch(tCrack, ivec2(19 + vPiece, vNode), 0); p = turn(q, p - hold) + hold + go; n = turn(q, n);
  }
  #endif
  ivec2 b = ivec2(carry.xy + .5); vec4 q0 = texelFetch(tBones, ivec2(b.x, 0), 0), q1 = texelFetch(tBones, ivec2(b.y, 0), 0), t0 = texelFetch(tBones, ivec2(b.x, 1), 0), t1 = texelFetch(tBones, ivec2(b.y, 1), 0); gone = gone || t0.w > .5;
  p = mix(turn(q0, p) + t0.xyz, turn(q1, p) + t1.xyz, carry.z); n = mix(turn(q0, n), turn(q1, n), carry.z);
  vec4 w = modelMatrix * vec4(p, 1.), v = viewMatrix * w; vW = w.xyz; vP = v.xyz; vN = normalMatrix * n; gl_Position = gone ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
}`,
  fragment: `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tCrack; uniform float uPieces; uniform int uSkull; varying vec3 vAt, vN, vP, vW; varying vec4 vTint; flat varying int vNode, vPiece;
${NOISE}${REGION}${INSIDE}
void main() {
  float px = length(fwidth(vAt)), e = 1., heat = 0., open = 1.; vec3 V = normalize(-vP), N = normalize(vN + 1e-5); bool inner = false;
  #ifdef SPLINTER
  heat = uXk.z;
  #else
  if (xrayAt(vW, vAt) < -.6) discard;
  if (uPieces > .5) {
    vec4 k = texelFetch(tCrack, ivec2(0, vNode), 0); int many = int(k.x + .5), mine = -1; float first = 9., second = 9.; heat = k.y; open = k.z;
    vec3 q = vAt + (vec3(noise3(vAt * 95.), noise3(vAt * 95. + 5.3), noise3(vAt * 95. + 9.7)) - .5) * k.w + (vec3(noise3(vAt * 310.), noise3(vAt * 310. + 5.3), noise3(vAt * 310. + 9.7)) - .5) * k.w * .42;
    for (int i = 0; i < 6; i++) { if (i >= many) break; vec4 s = texelFetch(tCrack, ivec2(1 + i, vNode), 0); float d = s.w > 0. ? s.w : distance(q, s.xyz); if (d < first) { second = first; first = d; mine = i; } else second = min(second, d); }
    e = (second - first) * .5; if (mine != vPiece || e < .0005 * open) discard;
  }
  inner = !gl_FrontFacing; if (inner) N = -N;
  #endif
  float nv = clamp(dot(N, V), 0., 1.), ao = pow(clamp(vTint.r, 0., 1.) + 1e-4, 1.35), holes = vTint.g, tooth = smoothstep(.4, .8, vTint.b), soft = (1. - smoothstep(.6, .9, vTint.a)) * (1. - tooth);
  float fine = 1. - smoothstep(.0007, .0022, px), pore = noise3(vAt * 520.) * .55 + noise3(vAt * 1150.) * .45, pit = smoothstep(.50, .30, pore) * holes * fine * (1. - tooth), grain = noise3(vAt * (vNode == uSkull ? vec3(260.) : vec3(700., 60., 700.))) - .5;
  N = bump(N, vP, (pore * holes * .0009 + grain * .00022) * fine * (1. - tooth) * (1. - soft), .85);
  float old = noise3(vAt * 21.) * .6 + noise3(vAt * 63.) * .4, wet = noise3(vAt * 30. + 11.) * .55 + noise3(vAt * 88. + 4.) * .30 + noise3(vAt * 240.) * .15; vec3 col = mix(vec3(.72, .605, .455), vec3(.50, .350, .205), smoothstep(.40, .78, old) * .7 + holes * .20); col *= 1. + grain * .20 * fine;
  float blood = clamp((1. - ao) * .95 + pit * .55 + smoothstep(.54 - holes * .10, .80, wet) * (.62 - .34 * ao), 0., .94) * (1. - tooth * .8); col = mix(col, vec3(.70, .64, .54), soft * .65); col = mix(col, vec3(.235, .034, .018), blood * mix(1., .55, soft)); col = mix(col, vec3(.80, .75, .64), tooth);
  if (inner) { col = mix(vec3(.20, .030, .016), vec3(.40, .13, .07), pore); ao = .45; }
  float wall = 1. - smoothstep(.0012, .0042, e); if (uPieces > .5) col = mix(col, inner ? vec3(.74, .58, .40) : vec3(.80, .66, .48), wall * .85);
  float shine, deep = clamp((-vP.z + (viewMatrix * vec4(uXl.xyz, 1.)).z) / .15 * .5 * (uXb.w > .5 ? .45 : 1.) + .30, 0., 1.); vec3 light = inside(N, V, vP, ao, .22, shine), c = col * light * mix(.30, 1., ao) + vec3(1., .92, .80) * shine * (mix(.09, .30, max(tooth, soft)) + blood * .16) * ao;
  float rim = pow(1. - nv + 1e-4, 2.6), near = uXl.w * exp(-distance(vW, uXl.xyz) * 5.); c = mix(c, col * vec3(1.25, .62, .30) * (.45 + .9 * near), rim * .55 * (1. - wall)); c *= mix(vec3(1.), vec3(.27, .085, .050), smoothstep(.12, .85, deep) * .94);
  float some = smoothstep(.42, .72, noise3(vAt * 120. + 2.) * .65 + noise3(vAt * 420.) * .35), ember = (exp(-e * e / 3.2e-6) * .85 + .15 * exp(-e / .004)) * (.04 + 1.05 * some * some); if (uPieces > .5) { c *= mix(vec3(1.), vec3(.50, .16, .10), (1. - smoothstep(.0004, .0026, e)) * (1. - some * .6) * .85); c += vec3(1.75, .52, .11) * ember * heat; }
  #ifdef SPLINTER
  c = c * 1.05 + vec3(1.1, .34, .08) * heat * smoothstep(.55, .85, noise3(vAt * 900.)) * .7;
  #endif
  gl_FragColor = vec4(max(c, 0.), 1.);
}`,
}

const FLESH = {
  vertex: `
#include <common>
#include <morphtarget_pars_vertex>
varying vec3 vRest, vN, vP, vW; varying vec4 vFibre; varying float vBag; attribute vec4 fibre; uniform float uDeep; uniform vec3 uSkullAt;
${MOVE}
void main() { vec3 objectNormal = normal, transformed = position;
#include <morphtarget_vertex>
  transformed -= normal * fibre.w * uDeep; move(transformed, objectNormal); vRest = position; vFibre = fibre; vBag = dot(normal, normalize(position - uSkullAt + 1e-5)); vec4 w = modelMatrix * vec4(transformed, 1.), v = viewMatrix * w; vW = w.xyz; vP = v.xyz; vN = normalMatrix * objectNormal; gl_Position = projectionMatrix * v; }`,
  fragment: `
varying vec3 vRest, vN, vP, vW; varying vec4 vFibre, vFlesh; varying float vBag; uniform float uWall; uniform vec3 uHeadAt;
${NOISE}${REGION}${INSIDE}
void main() {
  float head = smoothstep(.4, .8, vFlesh.z); if (vFlesh.w > .5 || (head > .5 && (vBag < .3 || (uWall > .5 && vP.z > (viewMatrix * vec4(uHeadAt, 1.)).z)))) discard;
  float at = uWall > .5 ? 1. : xrayAt(vW, vRest); if (at <= 0.) discard;
  vec3 V = normalize(-vP), N = normalize(vN + 1e-5); if (uWall > .5) N = -N;
  vec3 q = vFibre.xyz; float px = length(fwidth(vRest)), fine = 1. - smoothstep(.0005, .0022, px), bundle = noise3(q * 58. + noise3(vRest * 6.) * .45), broad = 1. - smoothstep(.0016, .0050, px), strand = mix(.5, noise3(q * 150. + 3.), broad), thread = mix(.5, noise3(q * 620. + 8.), fine), line = 1. - smoothstep(.0, .10, abs(bundle - .5)), sinew = smoothstep(.60, .84, noise3(q * 24. + 7.) * .7 + noise3(vRest * 11.) * .3);
  N = bump(N, vP, (abs(bundle - .5) * .026 + strand * .0024 + thread * .00045) * (uWall > .5 ? .5 : 1.) * broad, .8); float nv = clamp(dot(N, V), 0., 1.), side = 1. - clamp(abs(dot(normalize(vN + 1e-5), V)), 0., 1.), shine;
  float wide = noise3(vRest * 17. + 2.) * .6 + noise3(vRest * 51.) * .4; vec3 col = mix(vec3(.105, .012, .010), vec3(.365, .062, .040), clamp(strand * .55 + thread * .45 + (wide - .5) * .7, 0., 1.)); col = mix(col, vec3(.47, .265, .190), clamp(sinew * .55 * (.45 + thread * .8) + smoothstep(.55, .80, wide) * .16, 0., 1.)); col *= mix(1., .24, line);
  vec3 c = col * inside(N, V, vP, .7, .20, shine) + vec3(1., .82, .70) * shine * (.07 + .34 * thread);
  if (uWall > .5) { gl_FragColor = vec4(max(c * vec3(.46, .34, .32), 0.), 1.); return; }
  float a = mix(.13, .90, pow(side + 1e-4, 1.15)) * mix(.45, 1.35, strand) * mix(.75, 1.25, thread) * mix(1., .55, line) + sinew * .12 + shine * .10; a = clamp(a, 0., .94) * smoothstep(0., .7, at) * uXk.w * mix(1., .42, head); gl_FragColor = vec4(max(c, 0.) * a, a);
}`,
}

const FILM = {
  skin: [0.045, 0.4],
  cloth: [0.03, 0.26],
  leather: [0.04, 0.3],
  metal: [0.1, 0.46],
  eyes: [0.42, 0.62],
  teeth: [0.3, 0.5],
}
const LAYERS = [0, 0.1, 0.45, 0],
  SHELL = [0.34, 0.7, 0.08, 0.96]
const CHAPTERS = {
  top: (kind) =>
    `#ifndef CASTER\n${REGION}${kind === 'hair' ? '\nuniform float uXhair; uniform vec4 uXglass, uXhead;' : ''}\n#endif`,
  cut: (kind) => `
  #ifndef CASTER
  float xv = -1.; if (uXk.x > .5) { xv = xrayAt(${kind === 'hair' ? 'uXa.xyz + (vWorldAt - uXa.xyz) * uXhair' : 'vWorldAt'}, vRest); if (uXpass < .5 ? xv > .02 : xv <= 0.) discard; if (uXpass > 1.5) { gl_FragColor = vec4(0.); return; } }
  #endif`,
  end: (kind) => `
  #ifndef CASTER
  if (uXk.x > .5) {
    vec3 n = normalize(vNormal + 1e-5), v = normalize(vViewPosition); float side = 1. - clamp(abs(dot(n, v)), 0., 1.), blow = uXl.w * exp(-distance(vWorldAt, uXl.xyz) * 4.2), torn = noise3(vRest * 85.) * .6 + noise3(vRest * 230.) * .4;
    vec3 leak = vec3(.95, .27, .07) * blow * exp(min(xv, 0.) * 1.3);
    if (uXpass > .5) {
      float open = smoothstep(0., .95, xv + (torn - .5) * .30 * smoothstep(0., .25, xv)) * uXk.w, thin = ${kind === 'hair' ? 'max(mix(uXglass.x, uXglass.y, side * side), uXglass.w * smoothstep(.085, .115, length(cross(-vViewPosition - (viewMatrix * vec4(uXhead.xyz, 1.)).xyz, v)) / uXhead.w))' : `mix(${FILM[kind].map((x) => x.toFixed(3)).join(', ')}, side * side)`}, a = mix(1., thin, open)${kind === 'hair' ? ' * a' : ''}, ash = open * (1. - open) * 4.;
      vec3 dry = max(c - lightS, 0.) * (1. + leak * (1. - open)) * mix(1., .60, ash * torn), wet = lightS * mix(1. + leak * (1. - open), vec3(.40), open), warm = vec3(1.0, .40, .13) * (pow(side + 1e-4, 3.) * (.10 + .52 * blow) * open + ash * (.03 + .16 * blow) * torn)${kind === 'skin' ? '' : kind === 'hair' ? ' * uXglass.z' : ' * .45'};
      gl_FragColor = vec4(dry * a + wet * max(a, .55 * open)${kind === 'hair' ? ' * a' : ''} + warm, a); return;
    }
    c += c * leak;
  }
  #endif`,
}

const AROUND = {
  head: ['head', [0.02, 0.075, 0], 'head', [0.035, 0.115, 0], 0.185],
  neck: ['neck', [0, -0.03, 0], 'head', [0, 0.04, 0], 0.15],
  chest: ['spine', [0.01, 0.04, 0], 'chest', [0, 0.075, 0], 0.24],
  spine: ['waist', [0, 0.05, 0], 'spine', [0, 0.08, 0], 0.22],
  waist: ['root', [0, 0.1, 0], 'spine', [0, 0.02, 0], 0.22],
  root: ['root', [0, -0.02, 0], 'root', [0, 0.08, 0], 0.23],
  collar: ['collar', [0, 0, 0], 'arm', [0, 0, 0], 0.15],
  arm: ['arm', [0, 0.02, 0], 'fore', [0, -0.02, 0], 0.15],
  fore: ['fore', [0, 0.03, 0], 'hand', [0, -0.02, 0], 0.135],
  hand: ['hand', [0, 0, 0], 'middle2', [0, 0, 0], 0.12],
  thigh: ['thigh', [0, 0, 0], 'shin', [0, -0.04, 0], 0.2],
  shin: ['shin', [0, 0.04, 0], 'foot', [0, 0, 0], 0.155],
  foot: ['foot', [-0.02, -0.01, 0], 'toe', [0.02, 0.01, 0], 0.15],
  toe: ['foot', [0.05, -0.02, 0], 'toe', [0.04, 0, 0], 0.13],
}
const HITS = {
  head: [[0.105, 0.085, 0.038], 0.024, 0.021],
  jaw: [[0.055, -0.055, 0.042], 0.016, 0.014],
  chest: [[0.085, 0.105, 0.115], 0.03, 0.034],
  root: [[0.045, 0.085, 0.125], 0.03, 0.028],
  hand: [[0, -0.08, 0], 0.013, 0.016],
  foot: [[0.06, -0.02, 0], 0.016, 0.016],
  toe: [[0.02, 0, 0], 0.01, 0.012],
}

export class Xray {
  declare gone: boolean
  declare building?: boolean
  constructor(body, kit, renderer, quality) {
    Object.assign(this, { body, low: quality === 'low' })
    this.amount = 0
    this.target = null
    this.pulse = 0
    this.clock = 0
    this.cracks = new Map()
    this.pool = new Map()
    this.waiting = []
    this.u = {
      uXa: { value: new THREE.Vector4(0, 0, 0, 0) },
      uXb: { value: new THREE.Vector4(0, 0, 0, 0) },
      uXk: { value: new THREE.Vector4(0, 0, 0, 0) },
      uXl: { value: new THREE.Vector4(0, 0, 0, 0) },
      uXpass: { value: 0 },
      uXhair: { value: 1 },
      uXglass: { value: new THREE.Vector4(...(body.under ? SHELL : LAYERS)) },
      uXhead: { value: new THREE.Vector4(0, 0, 0, 1) },
    }
    this.glsl = CHAPTERS
  }
  preload(bite = 5, rest: (() => Promise<void>) | null = null) {
    if (this.again > performance.now()) return Promise.resolve(this)
    return (this.ready ||= load().then(
      async (src) => {
        if (!this.gone) await this.build(src, bite, rest)
        return this
      },
      (e) => {
        this.ready = null
        this.again = performance.now() + 8000
        console.warn('x-ray without a skeleton:', e.message)
        return this
      },
    ))
  }

  async build(src, bite, rest = null) {
    const f = await inBites(fit(src, this.body), bite, () => this.gone, rest)
    if (this.gone) return
    const { body } = this,
      g = (this.geometry = new THREE.BufferGeometry()),
      n = body.skeleton.bones.length + 1
    this.fitted = f
    this.src = src
    this.joint = body.skeleton.bones.map((b) => body.index.get(jointName(b.name)))
    g.setIndex(src.index)
    g.setAttribute('position', new THREE.BufferAttribute(f.p, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(f.n, 3))
    g.setAttribute('own', new THREE.BufferAttribute(f.own, 4))
    g.setAttribute('tint', src.tint)
    const table = (w, h) => {
      const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType)
      t.needsUpdate = true
      return t
    }
    this.tBones = table(n, 2)
    this.tCrack = table(25, src.nodes.length)
    this.uClock = { value: 0 }
    const u = {
        ...this.u,
        tBones: { value: this.tBones },
        tCrack: { value: this.tCrack },
        uSkull: { value: src.by.get('head') },
        uClock: this.uClock,
      },
      make = (more, o) =>
        new THREE.ShaderMaterial({
          uniforms: { ...u, ...more },
          vertexShader: BONE.vertex,
          fragmentShader: BONE.fragment,
          ...o,
        })
    this.whole = make({ uPieces: { value: 0 } }, {})
    this.broken = make({ uPieces: { value: 1 } }, { side: THREE.DoubleSide })
    this.chips = make({ uPieces: { value: 0 } }, { defines: { SPLINTER: '' } })
    const put = (m, order = 0) => {
      if (!m.isSkinnedMesh && !m.userData.quiet) {
        m.userData.quiet = true
        quiet(m)
      }
      m.frustumCulled = false
      m.castShadow = m.receiveShadow = false
      m.renderOrder = order
      m.visible = false
      m.userData.piece = true
      body.group.add(m)
      return m
    }
    this.headAt = { value: new THREE.Vector3() }
    const middle = new THREE.Vector3(...add(body.bones[body.index.get('Head')].p, [0.01, 0.09, 0]))
    this.parts = []
    this.skeleton = put(new THREE.Mesh(g, this.whole))
    this.parts.push(this.skeleton)
    this.splinters(put)
    const of = (m) => body.parts.find((p) => p.geometry === m.geometry),
      owner = body.meshes.find((m) => of(m).kind === 'skin') || body.meshes[0]
    for (const m of body.meshes) {
      const part = of(m),
        base = m.material,
        like = (o) => {
          o.morphTargetInfluences = m.morphTargetInfluences
          o.morphTargetDictionary = m.morphTargetDictionary
          return o
        }
      const inner = body.under
        ? m === owner
          ? body.under
          : null
        : part.kind !== 'hair' && part.kind !== 'eyes' && part.kind !== 'teeth'
          ? part
          : null
      if (inner) {
        fibres(inner, body)
        const flesh = (uDeep, uWall, o) =>
          new THREE.ShaderMaterial({
            uniforms: {
              ...base.userData.u,
              uDeep: { value: uDeep },
              uWall: { value: uWall },
              uSkullAt: { value: middle },
              uHeadAt: this.headAt,
            },
            vertexShader: FLESH.vertex,
            fragmentShader: FLESH.fragment,
            ...o,
          })
        this.parts.push(put(like(new THREE.Mesh(inner.geometry, flesh(0.25, 1, { side: THREE.BackSide })))))
        if (body.under || part.kind === 'skin')
          this.parts.push(
            put(
              like(
                new THREE.Mesh(
                  inner.geometry,
                  flesh(1, 0, { transparent: true, premultipliedAlpha: true, depthWrite: false }),
                ),
              ),
              -4,
            ),
          )
      }
      for (const pass of [2, 1]) {
        const c = new THREE.MeshPhysicalMaterial({
          side: base.side,
          transparent: true,
          premultipliedAlpha: true,
          depthWrite: pass === 2,
        })
        c.name = base.name + (pass === 2 ? ' lid' : ' film')
        c.defines = { ...base.defines }
        c.forceSinglePass = true
        c.onBeforeCompile = (s, r) => {
          base.onBeforeCompile(s, r)
          s.uniforms.uXpass = { value: pass }
        }
        c.customProgramCacheKey = () => base.customProgramCacheKey.call(c)
        if (part.kind === 'hair' && pass === 2 && !body.under) continue
        const o = like(new THREE.SkinnedMesh(m.geometry, c))
        o.bindMode = 'detached'
        o.bind(body.plainBones, new THREE.Matrix4())
        put(o, pass === 2 ? -3 : part.kind === 'hair' ? -1 : -2)
        o.receiveShadow = true
        this.parts.push(o)
        o.onBeforeRender = (...x) => {
          if (x[4] !== c) return m.onBeforeRender(...x)
          if (c.envMap !== base.envMap) {
            c.envMap = base.envMap
            c.envMapIntensity = base.envMapIntensity
            c.needsUpdate = true
          }
        }
      }
    }
    this.put = put
    for (const w of this.waiting.splice(0)) this.crack(...w)
    this.set(this.amount, this.late || this.target)
    this.follow()
  }

  set(amount = 0, bone = null) {
    this.amount = clamp(+amount || 0)
    const point = Array.isArray(bone) || bone?.isVector3 ? (bone.isVector3 ? bone.toArray() : bone) : null
    if (this.amount > 0) {
      this.late = null
      this.target = point ? this.tie(point) : bone ? this.around(bone) : null
      if (point && !this.target) this.late = point
      if (!this.geometry) this.preload()
    }
    const on = this.amount > 0 && !!this.geometry && !this.building
    this.u.uXk.value.set(on ? 1 : 0, this.amount, this.u.uXk.value.z, smooth(0, 0.22, this.amount))
    if (this.geometry) {
      for (const m of this.parts) m.visible = on
      for (const c of this.cracks.values()) c.mesh.visible = on
      if (on) this.follow()
    }
  }
  around(name) {
    if (typeof name === 'object') return name
    const side = /[RL]$/.test(name) && !AROUND[name] ? name.slice(-1) : '',
      stem = side ? name.slice(0, -1) : name,
      f = /^(thumb|index|middle|ring|pinky)/.exec(stem),
      a = f ? ['hand', [0, -0.05, 0], `${f[1]}3`, [0, 0, 0], 0.085] : AROUND[stem === 'jaw' ? 'head' : stem],
      has = this.body.skeleton.index
    if (!a) {
      if (has.has(name)) return { a: has.get(name), oa: [0, 0, 0], b: has.get(name), ob: [0, 0, 0], r: 0.15 }
      throw new Error(`x-ray: no bone ${name}`)
    }
    const full = (x) => has.get(has.has(x) ? x : x + side)
    return { a: full(a[0]), oa: a[1], b: full(a[2]), ob: a[3], r: a[4] }
  }
  tie(at) {
    const { body } = this,
      g = body.group.position,
      p = [(at[0] - g.x) * body.facing, at[1] - g.y, at[2] - g.z],
      rig = body.rig
    if (!rig) return null
    let best = 0,
      far = 99
    body.skeleton.bones.forEach((b, i) => {
      const d = len(sub(rig.p[i], p))
      if (d < far) {
        far = d
        best = i
      }
    })
    const o = rot(qinv(rig.q[best]), sub(p, rig.p[best]))
    return { a: best, oa: o, b: best, ob: o, r: 0.17 }
  }

  follow() {
    const { body, fitted: f, u } = this,
      rig = body.rig
    if (!f || !rig) return
    if (this.late) {
      this.target = this.tie(this.late)
      this.late = null
    }
    const T = this.tBones.image.data,
      n = f.rest.length,
      many = body.bones.length,
      write = (i, q, t, off = 0) => {
        T.set(q, i * 4)
        T.set(t, (n + 1 + i) * 4)
        T[(n + 1 + i) * 4 + 3] = off
      },
      head = body.skeleton.index.get('head')
    for (let i = 0; i < n; i++)
      write(i, rig.q[i], sub(rig.p[i], rot(rig.q[i], f.rest[i])), body.pose[(many + this.joint[i]) * 4 + 3])
    const q = qmul(rig.q[head], qz(-0.33 * clamp(body.act?.x.jaw || 0))),
      hinge = add(rig.p[head], rot(rig.q[head], sub(f.hinge, f.rest[head])))
    write(f.jaw, q, sub(hinge, rot(q, f.hinge)), body.pose[(many + this.joint[head]) * 4 + 3])
    this.tBones.needsUpdate = true
    const g = body.group.position,
      world = (p) => [p[0] * body.facing + g.x, p[1] + g.y, p[2] + g.z],
      t = this.target,
      size = f.tall,
      on = (i, o) => world(add(rig.p[i], rot(rig.q[i], o)))
    this.headAt.value.set(...on(head, [0.03, 0.1, 0]))
    u.uXhead.value.set(...on(head, [0.012, 0.098, 0]), size)
    const a = t ? on(t.a, t.oa) : world(rig.p[body.skeleton.index.get('chest')]),
      b = t ? on(t.b, t.ob) : a
    u.uXa.value.set(...a, t ? t.r * size * (0.45 + 0.55 * this.amount) : 9)
    u.uXb.value.set(...b, t ? 0 : 1)
    u.uXhair.value = t && t.a === head && t.b === head ? 1 / (0.1 + 1.9 * smooth(0.3, 0.7, this.amount)) : 1
    const last = this.last?.mesh.visible ? this.last : null,
      c = last ? this.placeOf(last) : [0, 1, 2].map((i) => (a[i] + b[i]) / 2)
    u.uXl.value.set(...c, smooth(0, 0.3, this.amount) * (0.56 + 0.42 * this.pulse))
  }
  joinOf(carrier) {
    return carrier === this.fitted.jaw ? this.body.skeleton.index.get('head') : carrier
  }
  placeOf(c) {
    const { body, fitted: f } = this,
      rig = body.rig,
      g = body.group.position,
      d = this.joinOf(c.carrier),
      p = add(rig.p[d], rot(rig.q[d], sub(c.at, f.rest[d])))
    return [p[0] * body.facing + g.x, p[1] + g.y, p[2] + g.z]
  }

  crack(name, amount = 1, at = null) {
    if (at?.isVector3) at = at.toArray()
    if (!this.geometry) {
      this.waiting.push([name, amount, at])
      this.preload()
      return
    }
    const { src, body, fitted: f } = this
    let k = src.by.get(name) ?? src.by.get({ spine: 'waist' }[name])
    if (k === undefined) throw new Error(`x-ray: no bone ${name}`)
    const old = this.cracks.get(k)
    if (old) {
      old.to = clamp(amount)
      if (amount > old.x + 0.2) this.pulse = Math.max(this.pulse, 0.5)
      return
    }
    const s = src.nodes[k],
      own = f.own,
      P = f.p,
      N = f.n,
      luck = chance(k * 131 + body.who.charCodeAt(0) * 7 + 17),
      pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
      carrier = own[s.from * 4],
      pieces = [],
      rest = f.rest,
      size = f.tall
    const hit =
      at && body.rig
        ? (() => {
            const g = body.group.position,
              d = this.joinOf(carrier),
              p = [(at[0] - g.x) * body.facing, at[1] - g.y, at[2] - g.z]
            return add(rest[d], rot(qinv(body.rig.q[d]), sub(p, body.rig.p[d])))
          })()
        : null
    const lo = [9, 9, 9],
      hi = [-9, -9, -9]
    for (let i = s.from; i < s.to; i++)
      for (let c = 0; c < 3; c++) {
        const x = P[i * 3 + c]
        lo[c] = Math.min(lo[c], x)
        hi[c] = Math.max(hi[c], x)
      }
    const side = name.endsWith('L') ? -1 : 1,
      plate = HITS[name] || HITS[name.replace(/[RL]$/, '')]
    let centre, rough
    if (!plate) {
      const collar = name.startsWith('collar'),
        top = collar
          ? [hi[0], hi[1] - 0.012, 0.02 * side]
          : LIMB.test(name) || FINGER.test(name)
            ? rest[body.skeleton.index.get(name)]
            : [(lo[0] + hi[0]) / 2, hi[1], 0],
        m = LIMB.exec(name),
        end = collar
          ? add(
              rest[body.skeleton.index.get(name)],
              body.skeleton.bones[body.skeleton.index.get('arm' + name.slice(-1))].at,
            )
          : m
            ? rest[body.skeleton.index.get(NEXT[m[1]] + m[2])]
            : [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
      const ax = unit(sub(end, top)),
        L = len(sub(end, top))
      let t = luck.range(0.42, 0.56)
      if (hit) t = clamp(dot(sub(hit, top), ax) / L, 0.22, 0.78)
      const near = mad(top, ax, L * t)
      const along = (i, o) => (P[i * 3] - o[0]) * ax[0] + (P[i * 3 + 1] - o[1]) * ax[1] + (P[i * 3 + 2] - o[2]) * ax[2]
      let mid = [0, 0, 0],
        c = 0,
        r = 0
      for (let i = s.from; i < s.to; i++)
        if (Math.abs(along(i, near)) < L * 0.09) {
          mid[0] += P[i * 3]
          mid[1] += P[i * 3 + 1]
          mid[2] += P[i * 3 + 2]
          c++
        }
      mid = c ? mid.map((x) => x / c) : near
      mid = mad(mid, ax, -dot(sub(mid, near), ax))
      let m2 = 0
      for (let i = s.from; i < s.to; i++) {
        const d = along(i, mid)
        if (Math.abs(d) < L * 0.09) {
          r += Math.hypot(
            P[i * 3] - mid[0] - ax[0] * d,
            P[i * 3 + 1] - mid[1] - ax[1] * d,
            P[i * 3 + 2] - mid[2] - ax[2] * d,
          )
          m2++
        }
      }
      r = clamp(m2 ? r / m2 : 0.01, 0.003, 0.03)
      if (name.startsWith('fore') || name.startsWith('shin')) r = Math.min(r, 0.013)
      let w = unit(cross(ax, [0, 0, 1]))
      if (dot(w, [1, 0, 0]) < 0) w = w.map((x) => -x)
      w = unit(add(w, [0, 0, luck.range(0.35, 0.9)]))
      const swing = unit(cross(ax, w)),
        a = luck.range(0.1, 0.13) * Math.min(1, 0.2 / L + 0.45),
        gap = r * 1.7
      centre = mid
      rough = Math.min(0.016, r * 1.15)
      pieces.push(
        { seed: mad(mad(mid, ax, -gap), w, -r * 0.5), hold: top, turn: [swing, a * 0.4], go: [0, 0, 0] },
        { seed: mad(mad(mid, ax, gap), w, r * 0.35), hold: end, turn: [swing, a], go: mad([0, 0, 0], ax, -r * 0.25) },
        {
          seed: mad(mid, w, r * 1.25),
          hold: mad(mid, w, r),
          turn: [unit([luck() - 0.5, luck() - 0.5, luck() - 0.5]), luck.range(0.35, 0.7)],
          go: mad(mad([0, 0, 0], w, r * luck.range(0.9, 1.5)), ax, r * luck.range(-0.6, 0.6)),
        },
      )
    } else {
      const [[x, y, z], big, apart] = plate,
        goal =
          hit ||
          (() => {
            let best = s.from,
              far = 99
            for (let i = s.from; i < s.to; i++) {
              const d = away(src.p, i, x, y, z * side)
              if (d < far) {
                far = d
                best = i
              }
            }
            return pt(best)
          })()
      const reach = [],
        k2 = size * (name.startsWith('hand') ? 0.95 : 1)
      for (let i = s.from; i < s.to; i++) {
        const d = away(P, i, ...goal)
        if (d < apart * 2.3 * k2) reach.push([d, i])
      }
      reach.sort((a, b) => a[0] - b[0])
      const take = []
      for (let g = 0; g < 400 && take.length < 5 && reach.length; g++) {
        const i = reach[take.length ? Math.floor(luck() * reach.length) : 0][1],
          p = pt(i)
        if (take.every((q) => len(sub(q.p, p)) > apart * k2 * (g < 250 ? 1 : 0.6)))
          take.push({ p, n: unit([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]) })
      }
      centre = goal
      rough = big * 0.55
      pieces.push({ seed: [0, 0, 0], bulk: big * k2, hold: goal, turn: [[0, 1, 0], 0], go: [0, 0, 0] })
      for (const q of take) {
        const deep = big * luck.range(0.14, 0.42) * (luck() < 0.22 ? -1.1 : 1)
        pieces.push({
          seed: q.p,
          hold: q.p,
          turn: [unit([luck() - 0.5, luck() - 0.5, luck() - 0.5]), luck.range(0.12, 0.42) * (luck() < 0.5 ? -1 : 1)],
          go: add(
            q.n.map((x) => -x * deep),
            [luck.range(-0.1, 0.1) * big, luck.range(-0.22, 0.06) * big, luck.range(-0.1, 0.1) * big],
          ),
        })
      }
    }
    let mesh = this.pool.get(k)
    if (!mesh) {
      const g = new THREE.InstancedBufferGeometry()
      g.setIndex(src.index)
      for (const a in this.geometry.attributes) g.setAttribute(a, this.geometry.attributes[a])
      g.setDrawRange(s.first, s.count)
      this.pool.set(k, (mesh = new THREE.Mesh(g, this.broken)))
    }
    mesh.geometry.instanceCount = pieces.length
    this.put(mesh)
    mesh.visible = this.amount > 0
    const c = {
      k,
      name,
      pieces,
      rough,
      at: centre,
      carrier: own[s.from * 4],
      mesh,
      x: 0,
      v: 0,
      to: clamp(amount),
      age: 0,
    }
    this.cracks.set(k, c)
    this.last = c
    this.pulse = 1
    this.chip(c, luck, plate ? 14 : 24)
    this.write(c)
  }
  write(c) {
    const T = this.tCrack.image.data,
      row = c.k * 25,
      put = (i, a, b, d, e) => {
        const o = (row + i) * 4
        T[o] = a
        T[o + 1] = b
        T[o + 2] = d
        T[o + 3] = e
      }
    put(0, c.pieces.length, 0.07 + 0.93 * Math.exp(-c.age * 1.7), clamp(c.x), c.rough)
    c.pieces.forEach((p, i) => {
      const q = qaxis(...p.turn[0], p.turn[1] * c.x)
      put(1 + i, ...p.seed, p.bulk || 0)
      put(7 + i, ...p.hold, 0)
      put(13 + i, ...p.go.map((x) => x * c.x), 0)
      put(19 + i, ...q)
    })
    this.tCrack.needsUpdate = true
  }

  splinters(put) {
    const n = (this.max = 160),
      s = [
        [0, 1, 0],
        [0.5, 0.15, 0.1],
        [-0.12, 0.3, 0.5],
        [-0.45, -0.05, -0.25],
        [0.2, -0.35, -0.4],
        [0.1, -1, 0.05],
      ],
      tri = [
        [0, 2, 1],
        [0, 3, 2],
        [0, 4, 3],
        [0, 1, 4],
        [5, 1, 2],
        [5, 2, 3],
        [5, 3, 4],
        [5, 4, 1],
      ],
      p = [],
      nr = []
    for (const t of tri) {
      const [a, b, c] = t.map((i) => s[i])
      let m = unit(cross(sub(b, a), sub(c, a)))
      const mid = add(add(a, b), c)
      const turnIt = dot(m, mid) < 0
      if (turnIt) m = m.map((x) => -x)
      for (const v of turnIt ? [a, c, b] : [a, b, c]) {
        p.push(...v)
        nr.push(...m)
      }
    }
    const g = (this.shards = new THREE.InstancedBufferGeometry())
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3))
    for (const a of ['aAt', 'aGo', 'aSpin', 'aSize'])
      g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4))
    g.instanceCount = 0
    this.used = 0
    this.parts.push(put(new THREE.Mesh(g, this.chips)))
  }
  chip(c, luck, n) {
    const A = this.shards.attributes,
      scale = clamp(c.rough / 0.014, 0.35, 1.1)
    for (let i = 0; i < n; i++) {
      const k = this.used++ % this.max,
        way = unit([luck() - 0.4, luck() - 0.5, luck() - 0.35]),
        p = mad(c.at, way, c.rough * luck.range(0.2, 1.1)),
        fast = luck.range(0.06, 0.42) * scale,
        long = (luck() < 0.2 ? luck.range(0.007, 0.014) : luck.range(0.002, 0.007)) * scale
      A.aAt.array.set([...p, c.carrier], k * 4)
      A.aGo.array.set([...way.map((x) => x * fast), 0], k * 4)
      A.aSpin.array.set([luck() - 0.5, luck() - 0.5, luck() - 0.5, luck.range(-14, 14)], k * 4)
      A.aSize.array.set([long, long * luck.range(0.18, 0.44), long * luck.range(0.12, 0.3), this.clock], k * 4)
    }
    for (const a in A) if (A[a].isInstancedBufferAttribute) A[a].needsUpdate = true
    this.shards.instanceCount = Math.min(this.used, this.max)
  }

  update(dt) {
    if (!this.geometry) return
    if (this.cracks.size) {
      this.clock += dt
      this.uClock.value = this.clock
      this.pulse *= Math.exp(-dt * 3.2)
      let hot = 0
      for (const c of this.cracks.values()) {
        const was = c.x,
          step = Math.min(dt, 0.1),
          n = Math.ceil(step / 0.004) || 0
        for (let i = 0; i < n; i++) {
          c.v += (((c.to - c.x) * 1500 - c.v * 48) * step) / n
          c.x += (c.v * step) / n
        }
        c.age += dt
        hot = Math.max(hot, Math.exp(-c.age * 1.5))
        if (c.age < 4 || Math.abs(was - c.x) > 1e-5) this.write(c)
      }
      this.u.uXk.value.z = hot
    }
    if (this.amount > 0) this.follow()
  }
  warm(on) {
    if (!this.geometry) return
    if (on) {
      this.before = [this.amount, this.late || this.target]
      this.set(0.6)
      if (!this.cracks.size) {
        this.trial = true
        this.crack('armR', 0.3)
      }
    } else {
      if (this.trial) {
        this.heal()
        this.trial = false
      }
      if (this.before) this.set(...this.before)
      this.before = null
    }
  }
  heal() {
    for (const c of this.cracks.values()) c.mesh.removeFromParent()
    this.cracks.clear()
    this.last = null
    this.pulse = 0
    this.clock = 0
    this.used = 0
    this.u.uXk.value.z = 0
    if (this.shards) {
      this.shards.instanceCount = 0
      this.tCrack.image.data.fill(0)
      this.tCrack.needsUpdate = true
    }
  }
  reset(keep = false) {
    if (!keep) {
      this.waiting.length = 0
      this.heal()
    }
    this.set(0)
  }
  dispose() {
    this.gone = true
    if (!this.geometry) return
    this.heal()
    for (const m of this.pool.values()) m.geometry.dispose()
    this.pool.clear()
    for (const m of this.parts) {
      m.removeFromParent()
      m.material.dispose()
    }
    this.broken.dispose()
    this.geometry.dispose()
    this.shards.dispose()
    this.tBones.dispose()
    this.tCrack.dispose()
    this.geometry = null
  }
}

function away(P, i, x, y, z) {
  return Math.hypot(P[i * 3] - x, P[i * 3 + 1] - y, P[i * 3 + 2] - z)
}

function fibres(part, body) {
  const g = part.geometry
  if (g.attributes.fibre) return
  const B = body.bones,
    P = g.attributes.position,
    si = g.attributes.skinIndex,
    sw = g.attributes.skinWeight,
    out = new Float32Array(P.count * 4),
    kid = B.map((b, i) => {
      const at = b.helper ? b.up : i
      return B.findIndex(
        (c, k) => c.up === at && !c.eye && !c.sim && !c.helper && !/clavicle|thigh|leaf/.test(c.name) && k !== at,
      )
    })
  const axis = B.map((b, i) => {
      const k = kid[i]
      if (/foot|ball/.test(b.name)) return [0, 1, 0]
      const v = k < 0 ? (b.up >= 0 ? unit(sub(b.p, B[b.up].p)) : [0, 1, 0]) : unit(sub(B[k].p, b.p))
      return v[1] < -0.5 ? v.map((x) => -x) : v
    }),
    long = B.map((b, i) => (kid[i] < 0 ? 0.1 : len(sub(B[kid[i]].p, b.p))))
  const wide = B.map((b) =>
      /thigh|calf|foot|ball/.test(b.name)
        ? 0.065
        : /upperarm|lowerarm|hand/.test(b.name)
          ? 0.05
          : /_0\d/.test(b.name) && !/spine|neck/.test(b.name)
            ? 0.025
            : 0.105,
    ),
    seat = B.map((b, i) => mad(b.p, axis[i], -dot(b.p, axis[i])).map((x) => x * 0.5))
  for (let i = 0; i < P.count; i++) {
    const a = [0, 0, 0],
      p = [P.getX(i), P.getY(i), P.getZ(i)]
    let deep = 0
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k)
      if (!w) continue
      const j = si.getComponent(i, k),
        u = axis[j],
        v = sub(p, B[j].p),
        t = dot(v, u),
        across = mad(v, u, -t),
        l = Math.max(len(across), 1e-4),
        along = dot(p, u) * 0.035,
        end = kid[j] < 0 ? 1 : Math.sign(dot(sub(B[kid[j]].p, B[j].p), u)) || 1
      for (let c = 0; c < 3; c++) a[c] += (seat[j][c] + (across[c] / l) * wide[j] + u[c] * along) * w
      deep += w * len(mad(v, u, -clamp(t * end, 0, long[j]) * end))
    }
    out.set(a, i * 4)
    out[i * 4 + 3] = clamp(deep * 0.16, 0.0012, 0.012)
  }
  g.setAttribute('fibre', new THREE.BufferAttribute(out, 4))
}
