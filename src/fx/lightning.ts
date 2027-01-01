import type { FxLight, Locate } from './uniforms.ts'
import type { LiveShot } from '../sim/types.ts'
import type { Group } from 'three'
import type { Flash } from './flash.ts'
import * as THREE from 'three'
import { CORE, FAN } from './flash.ts'
import { lerp } from '../math.ts'

const profile = [
  [-1, 0, 0, 0],
  [-0.42, 0.01, 0.065, 0.28],
  [-0.17, 0.055, 0.35, 1.55],
  [0, 2.7, 5.6, 9],
  [0.17, 0.055, 0.35, 1.55],
  [0.42, 0.01, 0.065, 0.28],
  [1, 0, 0, 0],
]
const blue = [0.135, 0.5, 1],
  bounce = [0.17, 0.36, 0.61]
const width = profile.length,
  capacity = 768
const sun = [
  [0, 8.2, 7.6, 6.4],
  [0.26, 5.6, 4.6, 3.2],
  [0.46, 1.9, 1.15, 0.5],
  [0.72, 0.8, 0.36, 0.1],
  [0.96, 0.46, 0.19, 0.05],
  [1.12, 0.07, 0.05, 0.045],
  [2.2, 0, 0, 0],
]
const dawn = [1, 0.7, 0.36],
  RISE = 15,
  BORN = 1.25
interface Strike {
  x: number
  y: number
  z: number
  d: number
  force: number
  t: number
  life: number
  seed: number
  back?: boolean
}
type Bolt = Pick<LiveShot, 'id' | 'side' | 'x' | 'y' | 'dir' | 'look' | 't' | 'r' | 'v' | 'life'> &
  Partial<Pick<LiveShot, 'prevX' | 'signature' | 'ball' | 'sent'>>
export interface Lightning {
  charge: (
    side: number,
    l: number[],
    r: number[],
    k: number,
    dir: number,
    signature: boolean,
    round?: number,
    from?: number,
  ) => void
  draw: (shots: readonly Bolt[], alpha?: number) => void
  discharge: (e: { x: number; y: number; dir?: number }, force?: number) => void
  ready: (x: number, y: number, dir: number) => void
  strike: (x: number, y: number, z: number, dir: number, force: number) => void
  pass: (seconds: number) => void
  shock: (side: number, seconds: number) => void
  follow: (side: number, where: Locate) => void
  pop: (x: number, y: number, radius: number, force: number) => void
  leave: (x: number, dir: number, radius: number) => void
  near: (x: number, y: number) => LastBolt | undefined
  clear(): void
  dispose(): void
}
interface LastBolt {
  x: number
  y: number
  r: number
  left: number
}
interface Burst {
  x: number
  y: number
  radius: number
  force: number
  t: number
  life: number
  seed: number
}
interface Arc {
  t: number
  life: number
  seed: number
  at: number[][]
}
export function createLightning(group: Group, light: FxLight, flash: Pick<Flash, 'add'>): Lightning {
  const geom = new THREE.BufferGeometry()
  const attr = (name: string) => {
    const b = new THREE.BufferAttribute(new Float32Array(capacity * width * 3), 3)
    geom.setAttribute(name, b.setUsage(THREE.DynamicDrawUsage))
    return b
  }
  const p = attr('position'),
    c = attr('color'),
    indices: number[] = []
  for (let i = 1; i < capacity; ++i)
    for (let j = 1; j < width; ++j) {
      const k = i * width + j
      indices.push(k - width - 1, k - width, k, k, k - 1, k - width - 1)
    }
  geom.setIndex(indices)
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  })
  mat.forceSinglePass = true
  const mesh = new THREE.Mesh(geom, mat)
  mesh.name = 'Ranger • fork lightning'
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.renderOrder = 54
  group.add(mesh)

  let used = 0
  function arc(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    steps: number,
    thick: number,
    wobble: number,
    seed: number,
    power: number,
  ) {
    if (used + (steps + 1) * width > p.count) return
    const length = Math.hypot(dx, dy) || 1,
      nx = -dy / length,
      ny = dx / length
    for (let i = 0; i <= steps; ++i) {
      const t = i / steps,
        u = 1 - t,
        edge = i === 0 || i === steps
      const n = Math.sin(i * 2.73 + seed * 0.77) * Math.sin(i * 9.17 + seed * 7.13)
      const j = edge ? 0 : wobble * (0.76 * n + 0.24 * Math.sin(t * 11 + seed))
      const centreX = x + dx * t + nx * j,
        centreY = y + dy * t + ny * j
      const centreZ = z + dz * t + j * 0.32
      const w = thick * (0.49 + 0.51 * u)
      const gain = edge ? 0 : power * (0.34 + 0.66 * u)
      for (const [offset, r, g, b] of profile) {
        p.setXYZ(used, centreX + offset * w * nx, centreY + offset * w * ny, centreZ)
        c.setXYZ(used++, r * gain, g * gain, b * gain)
      }
    }
  }
  function cast(x: number, y: number, z: number, side: number, power: number) {
    light(x, y, z + 0.16, blue, power, 3.2, 32, { key: 1410 + side })
    light(x, 0.13, z + 0.08, bounce, 0.18 * power, 1.85, 32, { key: 1420 + side })
  }

  function seal(x: number, y: number, z: number, dir: number, radius: number, phase: number, gain: number) {
    for (let layer = 0; layer < 2; layer++)
      for (let n = 0; n < 4; n++) {
        const steps = 12
        if (used + (steps + 1) * width > p.count) return
        const start = (n * Math.PI) / 2 + (layer ? -phase : phase)
        for (let i = 0; i <= steps; i++) {
          const a = start + (i * 1.38) / steps,
            s = Math.sin(a),
            u = Math.cos(a)
          const k = i === 0 || i === steps ? 0 : gain
          for (const [offset, r, g, b] of profile) {
            const d = radius * (layer ? 0.76 : 1) + offset * 0.025
            p.setXYZ(used, x - dir * 0.36 * u * d, y + s * d, z + 0.93 * u * d)
            if (layer) c.setXYZ(used++, r * k * 0.32, g * k * 0.35, b * k * 0.45)
            else c.setXYZ(used++, b * k * 0.68, g * k * 0.42, r * k * 0.16)
          }
        }
      }
  }

  function globe(x: number, y: number, z: number, radius: number, seed: number, power: number) {
    const steps = 26
    if (used + (steps + 3) * width > p.count) return
    for (let i = -1; i <= steps + 1; ++i) {
      const a = (Math.max(0, Math.min(steps, i)) / steps) * Math.PI * 2,
        s = Math.sin(a),
        u = Math.cos(a)
      const k = i < 0 || i > steps ? 0 : power,
        n = 1 + 0.07 * Math.sin(a * 3 + seed * 1.9) + 0.05 * Math.sin(a * 7 - seed * 3.1)
      for (const [share, r, g, b] of sun) {
        const d = radius * share * (share > 0.4 && share < 1.2 ? n : 1)
        p.setXYZ(used, x + u * d, y + s * d, z)
        c.setXYZ(used++, r * k, g * k, b * k)
      }
    }
  }
  const crawl = (
    x: number,
    y: number,
    z: number,
    radius: number,
    seed: number,
    from: number,
    long: number,
    thick: number,
    power: number,
  ) =>
    hoop(
      x,
      y,
      z,
      radius,
      seed * 2.399,
      Math.sin(seed * 5.7) * 1.2,
      from,
      long,
      thick,
      power,
      0.1 * Math.sin(seed * 3.7 + 2),
      false,
    )
  function hoop(
    x: number,
    y: number,
    z: number,
    radius: number,
    tip: number,
    lean: number,
    from: number,
    long: number,
    thick: number,
    power: number,
    rough: number,
    gold: boolean,
  ) {
    const steps = 12
    if (used + (steps + 1) * width > p.count) return
    const ct = Math.cos(tip),
      st = Math.sin(tip),
      cl = Math.cos(lean),
      sl = Math.sin(lean)
    let bx = 0,
      by = 0
    for (let i = 0; i <= steps; ++i) {
      const a = from + (long * i) / steps,
        edge = i === 0 || i === steps,
        w = radius * (1 + rough * Math.sin(i * 2.73 + tip) * Math.sin(i * 9.17 + tip * 3))
      const u = Math.cos(a) * w,
        v = Math.sin(a) * w * sl,
        deep = Math.sin(a) * w * cl
      const px = u * ct - v * st,
        py = u * st + v * ct
      const dx = i ? px - bx : -st,
        dy = i ? py - by : ct,
        l = Math.hypot(dx, dy) || 1,
        gain = edge ? 0 : power * (deep > 0 ? 1 : 0.28)
      bx = px
      by = py
      for (const [offset, r, g, b] of profile) {
        p.setXYZ(used, x - (dy / l) * offset * thick + px, y + (dx / l) * offset * thick + py, z + deep)
        if (gold) c.setXYZ(used++, b * 0.7 * gain, g * 0.62 * gain, r * 0.55 * gain)
        else c.setXYZ(used++, r * 0.55 * gain, g * 1.05 * gain, b * 0.62 * gain)
      }
    }
  }
  function ball(
    x: number,
    y: number,
    z: number,
    radius: number,
    dir: number,
    now: number,
    power: number,
    ring: boolean,
  ) {
    const seed = Math.floor(now / 3),
      slow = Math.floor(now / 7)
    globe(x, y, z, radius, seed, power)
    for (let i = 0; i < 6; i++)
      crawl(
        x,
        y,
        z + 0.02,
        radius * (0.92 + 0.05 * (i % 3)),
        (i % 2 ? seed : slow) * 1.31 + i * 4.1,
        now * (0.045 + 0.012 * i) + i * 1.7,
        1.5 + 0.5 * (i % 3),
        radius * 0.105,
        power * (i % 2 ? 0.95 : 0.7),
      )
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.95 + Math.sin(seed * 3.3 + i * 8.1) * 0.42,
        s = Math.cos(a),
        u = Math.sin(a),
        far = radius * (0.55 + 0.75 * Math.abs(Math.sin(seed * 1.7 + i * 2.9)))
      arc(
        x + u * radius * 0.88,
        y + s * radius * 0.88,
        z,
        u * far,
        s * far * 0.8,
        0.03,
        7,
        radius * 0.1,
        radius * 0.22,
        seed + i * 3,
        0.62 * power,
      )
    }
    if (ring)
      for (let n = 0; n < 6; n++)
        hoop(
          x,
          y,
          z,
          radius * (n < 3 ? 1.38 : 1.26),
          n < 3 ? 0.35 : -0.55,
          n < 3 ? 0.62 : -0.8,
          (n < 3 ? now : -now) * 0.05 * dir + n * 2.094,
          1.45,
          radius * 0.15,
          power * 0.95,
          0.015,
          true,
        )
  }
  function shine(x: number, y: number, side: number, power: number) {
    light(x, y + 0.12, 1.05, dawn, power * 5.6, 5.5, 32, { key: 1430 + side })
    light(x, 0.42, 0.5, dawn, 1.5 * power, 2.6, 32, { key: 1440 + side })
  }

  const burst: Burst[] = []
  function pop(x: number, y: number, radius: number, force: number) {
    if (burst.length > 3) burst.shift()
    burst.push({ x, y, radius, force, t: 0, life: 0.13 + 0.09 * force, seed: burst.length * 5 + Math.round(x * 40) })
    flash.add(CORE, x, y, 0.2, 0, 1, 0, 0.09, radius * 0.9, radius * 2.5 * force, 1.5 * force, 1, 0.8, 0.46)
    light(x, y, 0.5, dawn, 4.6 * force, 5, 13)
    light(x, 0.16, 0.1, dawn, 0.9 * force, 3, 13)
  }
  const last = [0, 1].map(() => ({ x: 99, y: 0, r: 0, left: 0 }))
  const near = (x: number, y: number) => last.find((q) => Math.abs(q.x - x) < 0.4 && Math.abs(q.y - y) < 0.4)
  function leave(x: number, dir: number, radius: number) {
    flash.add(CORE, x, BORN, 0.2, dir, 0.3, 0, 0.08, radius * 0.8, radius * 1.7, 0.8, 1, 0.8, 0.46)
    light(x, BORN, 0.5, dawn, 2.4, 4, 12)
  }
  function scatter({ x, y, radius, force, t, life, seed }: Burst) {
    const k = 1 - t / life,
      far = radius * (1.1 + 1.4 * (1 - k * k)) * force,
      now = seed + Math.floor(t * 30) * 3,
      white = 1 - t / 0.1
    if (white > 0)
      globe(
        x,
        y,
        0.16,
        radius * (1.25 - 0.35 * white) * (0.6 + 0.4 * force),
        now,
        white * 1.15 * Math.min(1, force + 0.2),
      )
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698 + seed + 0.5 * Math.sin(seed * 3 + i * 5.1),
        long = far * (0.38 + 0.62 * Math.abs(Math.sin(seed + i * 2.3))),
        u = Math.cos(a),
        s = Math.sin(a),
        at = radius * (0.04 + 0.18 * (1 - k))
      arc(
        x + u * at,
        y + s * at,
        0.14,
        u * long,
        s * long,
        0.06 * Math.sin(i * 3),
        9,
        (0.034 + 0.026 * force) * (0.35 + 0.65 * k),
        0.1 * force,
        now + i * 4,
        (0.5 + 0.8 * force) * k,
      )
    }
  }

  function charge(
    side: number,
    l: number[],
    r: number[],
    k: number,
    dir: number,
    signature: boolean,
    round = 0,
    from = 0,
  ) {
    if (k < 0.12) return
    if (round) {
      const x = (l[0] + r[0]) / 2 + dir * 0.05,
        y = (l[1] + r[1]) / 2 + 0.02,
        z = (l[2] + r[2]) / 2,
        g = Math.max(0, (k - from) / (1 - from)),
        size = round * (0.1 + 0.72 * (from ? g : k * k))
      shine(x, y, side, 2.4 * k * k)
      seal(x + dir * 0.06, y, z, dir, round * (1.5 - 0.45 * k), k * 2.4, 0.35 + 0.75 * k)
      globe(x, y, z, size, Math.floor(k * 14), 0.35 + 0.65 * k)
      for (let i = 0; i < 4; i++)
        crawl(x, y, z, size * 1.02, Math.floor(k * 12) * 1.3 + i * 4.1, k * 3 + i * 1.7, 1.7, size * 0.12, k)
      for (const hand of [l, r])
        for (const sign of [-1, 1])
          arc(
            hand[0],
            hand[1],
            hand[2],
            x - hand[0],
            y - hand[1] + sign * size * 0.6,
            z - hand[2],
            8,
            0.026,
            0.05 * k,
            Math.floor(k * 11) + sign + hand[2],
            0.8 * k,
          )
      return
    }
    const seed = Math.floor(k * 10) + side * 7
    const x = (l[0] + r[0]) / 2 + dir * 0.035,
      y = (l[1] + r[1]) / 2,
      z = (l[2] + r[2]) / 2
    cast(x, y, z, side, (signature ? 1.65 : 0.94) * k * k)
    seal(x + dir * 0.085, y, z, dir, (signature ? 0.305 : 0.202) * (0.32 + 0.68 * k), k * 1.78, k)
    for (const hand of [l, r])
      for (const sign of [-1, 1]) {
        arc(
          hand[0],
          hand[1],
          hand[2],
          x - hand[0] + dir * 0.06,
          y - hand[1] + sign * 0.052 * k,
          z - hand[2],
          8,
          0.031,
          0.044 * k,
          seed + sign + hand[2],
          0.75 * k,
        )
      }
    arc(x, y - 0.11 * k, z, dir * 0.064, 0.22 * k, 0.03, 8, 0.048, 0.055 * k, seed, k)
  }

  const met: Strike[] = []
  function strike(x: number, y: number, z: number, dir: number, force: number) {
    const d = Math.sign(dir) || 1
    if (met.length > 3) met.shift()
    met.push({ x, y, z: z + 0.08, d, force, t: 0, life: 0.1 + 0.15 * force, seed: met.length * 3 + Math.round(x * 50) })
    flash.add(
      FAN,
      x - d * 0.03,
      y,
      z + 0.12,
      -d * 0.8,
      0.25,
      0,
      0.05 + 0.03 * force,
      0.1 + 0.1 * force,
      0.55 * force,
      0.7,
      0.16,
      0.59,
      1,
      0.5,
    )
    light(x - d * 0.12, y, z + 0.4, blue, 1.1 + 1.5 * force, 2.6, 16)
  }
  function crackle({ x, y, z, d, force, t, life, seed, back }: Strike) {
    const k = 1 - t / life,
      now = seed + Math.floor(t * 30) * 5,
      far = (0.13 + 0.17 * force) * (0.7 + (0.6 * t) / life)
    if (back) {
      const sx = -d * 0.52,
        sy = Math.max(-0.55, Math.min(0.55, 1.34 - y)),
        u = Math.min((t / life) * 1.5, 0.72)
      for (const sign of [-1, 1]) {
        const a = sign * 0.045 + 0.03 * Math.sin(now * 1.3 + sign),
          p = Math.max(u - (sign > 0 ? 0.18 : 0), 0)
        arc(
          x + sx * p,
          y + sy * p + a,
          z,
          sx * 0.42,
          sy * 0.42 - a * 1.6,
          0.03,
          10,
          0.036,
          0.055,
          now + sign * 3,
          1.2 * Math.sqrt(k),
        )
      }
      return
    }
    for (const [ax, ay] of [
      [0.55, 0.84],
      [0.93, 0.24],
      [0.62, -0.78],
    ]) {
      const turn = 0.35 * Math.sin(now * 1.7 + ay * 9),
        c = Math.cos(turn),
        n = Math.sin(turn)
      arc(
        x,
        y,
        z,
        d * far * (ax * c - ay * n),
        far * (ax * n + ay * c),
        0.05,
        8,
        0.026 + 0.012 * force,
        0.05 + 0.03 * force,
        now + ay * 4,
        (0.55 + 0.5 * force) * k,
      )
    }
    arc(x - d * 0.03, y, z, -d * far * 0.9, 0.03 * Math.sin(now), 0.02, 7, 0.02, 0.05, now + 2, 0.6 * k)
  }

  const parts = [
    'head',
    'neck',
    'chest',
    'root',
    'armR',
    'foreR',
    'handR',
    'armL',
    'foreL',
    'handL',
    'thighR',
    'shinR',
    'footR',
    'thighL',
    'shinL',
    'footL',
  ]
  const ways = [
    [0, 2],
    [2, 3],
    [4, 5],
    [5, 6],
    [7, 8],
    [8, 9],
    [10, 11],
    [11, 12],
    [13, 14],
    [14, 15],
    [6, 0],
    [9, 2],
    [5, 10],
    [8, 13],
    [2, 11],
    [3, 14],
  ]
  const held = [0, 1].map(() => ({ t: 9, life: 1, seed: 0, at: parts.map(() => [0, -9, 0]) }))
  function shock(side: number, seconds: number) {
    const h = held[side]
    if (h) {
      h.t = 0
      h.life = seconds
      h.seed += 7
      for (const p of h.at) p[1] = -9
    }
  }
  function follow(side: number, where: Locate) {
    const h = held[side]
    if (h.t < h.life)
      parts.forEach((n, i) => {
        const p = where(n)
        if (p) for (let k = 0; k < 3; k++) h.at[i][k] = p[k]
      })
  }
  function current(h: Arc, side: number) {
    const k = 1 - (h.t / h.life) ** 2,
      now = h.seed + Math.floor(h.t * 30),
      n = Math.round(2 + 5 * k)
    for (let i = 0; i < n; i++) {
      const [a, b] = ways[(now * 5 + i * 7) % ways.length].map((j) => h.at[j])
      if (a[1] < -1 || b[1] < -1) continue
      const u = 0.09 * Math.sin(now * 2.3 + i * 4),
        v = 0.09 * Math.sin(now * 1.7 + i * 6)
      arc(
        a[0] + u,
        a[1] + v,
        a[2] + 0.13,
        b[0] - a[0] - v,
        b[1] - a[1] + u,
        b[2] - a[2],
        12,
        0.03,
        0.075,
        now * 3 + i * 5,
        (0.55 + 0.55 * k) * (i % 3 ? 1 : 1.3),
      )
    }
    const c = h.at[2]
    if (c[1] > -1) {
      light(c[0], c[1], c[2] + 0.5, blue, (1.4 + 0.9 * Math.sin(now * 2.1)) * k, 2.6, 32, { key: 1440 + side })
      light(c[0], 0.13, c[2] + 0.1, bounce, 0.4 * k, 1.8, 32, { key: 1450 + side })
    }
  }

  function draw(shots: readonly Bolt[], alpha = 1) {
    for (const m of met) crackle(m)
    for (const q of last) q.x = 99
    held.forEach((h, side) => {
      if (h.t < h.life) current(h, side)
    })
    for (const b of burst) scatter(b)
    for (const s of shots) {
      if (s.look !== 'lightning') continue
      const x = lerp(s.prevX ?? s.x, s.x, alpha),
        y = s.y,
        d = s.dir
      if (s.ball) {
        const t = s.t - 1 + alpha,
          born = Math.min(1, 0.62 + (t / RISE) * 0.38),
          left = s.life - t / 60,
          k = Math.min(1, left * 2.5),
          at = y + 0.012 * Math.sin(t * 0.11),
          q = last[s.side]
        q.x = x
        q.y = y
        q.r = s.r
        q.left = left
        shine(x, at, s.side, 3.1 * k)
        ball(x, at, 0.1, s.r * 1.1 * born * (0.6 + 0.4 * k), d, t + s.id * 11, k, !!s.sent)
        continue
      }
      const span = Math.min(1.38, 0.18 + (s.v * Math.max(0, s.t - 1 + alpha)) / 60)
      const seed = Math.floor((s.t + alpha) / 2) + s.id * 5
      cast(x, y, 0.12, s.side, s.signature ? 3.3 : 2.4)
      if (s.signature) seal(x - d * 0.035, y, 0.09, d, s.r, (s.t + alpha) * 0.16, 0.92)
      arc(x + d * 0.12, y, 0.11, -d * span, 0, -0.06, 18, 0.095, 0.098, seed, 1.2)
      for (const sign of [-1, 1]) {
        arc(x + d * 0.09, y, 0.11, -d * span * 0.79, sign * 0.14, 0.032, 13, 0.048, 0.13, seed + sign, 0.84)
        arc(x, y, 0.1, -d * span * 0.49, sign * 0.26, 0.051, 9, 0.031, 0.109, seed + sign * 3, 0.7)
      }
      arc(x, y - 0.095, 0.12, -d * 0.04, 0.19, 0, 7, 0.085, 0.043, seed + 2, 1.36)
    }
    mesh.visible = !!used
    if (used) {
      p.needsUpdate = c.needsUpdate = true
      geom.setDrawRange(0, (used / width - 1) * (width - 1) * 6)
    }
    used = 0
  }

  function ready(x: number, y: number, dir: number) {
    const d = Math.sign(dir) || 1
    if (met.length > 3) met.shift()
    met.push({ x, y, z: 0.24, d, force: 1, t: 0, life: 0.3, seed: met.length * 3 + Math.round(x * 50), back: true })
    light(x - d * 0.24, y, 0.38, blue, 2.8, 3.1, 12)
    light(x - d * 0.24, 0.14, 0.06, bounce, 0.5, 2.1, 12)
  }

  function discharge({ x, y, dir = 1 }: { x: number; y: number; dir?: number }, force = 1) {
    const d = Math.sign(dir) || 1
    flash.add(CORE, x, y, 0.23, d, 0, 0, 0.075, 0.2, 0.34, 1.35 * force, 0.45, 0.8, 1)
    flash.add(FAN, x, y, 0.17, -d * 0.95, 0.3, 0, 0.09, 0.36, 0.72, force, 0.16, 0.59, 1)
    light(x - d * 0.15, y, 0.44, blue, 3.8 * force, 4.5, 14)
    light(x, 0.16, 0.06, bounce, 0.7 * force, 2.8, 14)
  }

  function pass(seconds: number) {
    for (const h of held) h.t += seconds
    for (let i = burst.length - 1; i >= 0; i--) if ((burst[i].t += seconds) >= burst[i].life) burst.splice(i, 1)
    for (let i = met.length - 1; i >= 0; i--) if ((met[i].t += seconds) >= met[i].life) met.splice(i, 1)
  }

  return {
    charge,
    draw,
    discharge,
    ready,
    strike,
    pass,
    shock,
    follow,
    pop,
    leave,
    near,
    clear() {
      mesh.visible = false
      used = 0
      met.length = burst.length = 0
      for (const h of held) h.t = 9
    },
    dispose() {
      mesh.removeFromParent()
      geom.dispose()
      mat.dispose()
    },
  }
}
