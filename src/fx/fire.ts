import type { Flame } from './emission.ts'
import { clamp, lerp, smooth } from '../math.ts'
import { BURST, WISP } from './smoke.ts'
import { PUNCH, BREATH } from './warp.ts'
import { BURN } from './marks.ts'
import { CORE, KEPT } from './flash.ts'
import { SOOT, ASH } from './matter.ts'

export const SIZE = 0.26
const GLOW = [1, 0.5, 0.17],
  EDGE = 4.9
const DEPTH = 0.1

export interface FireState {
  fires: Ball[]
  charge(side: number, a: number[], b: number[], k: number, radius?: number, hot?: boolean, dir?: number): void
  born(id: number, side: number, x: number, y: number, dir: number, radius: number, hot: boolean, v: number): void
  fly(id: number, x: number, y: number, moved: number, v: number): void
  gone(id: number, went: number, v: number): void
  splash(x: number, y: number, z: number, dir: number, R: number, hot: boolean): void
  split(x: number, y: number, z: number, dir: number, R: number, hot: boolean): void
  meet(x: number, y: number, z: number, R: number, hot: boolean): void
  fade(x: number, y: number, z: number, dir: number, R: number): void
  update(clock: number, t: number): void
  clear(): void
}
interface Ball {
  state: number
  i: number
  id: number
  side: number
  at: number[]
  off: number[]
  v: number[]
  way: number[]
  r: number
  hot: boolean
  size: number
  tear: number
  run: number
  heat: number
  seed: number
  lit: number
  near: number
  come: number
  dirt: number
  idle: number
  left: number
  long: number
  rest: number
  grow: number
  shines: boolean
  dir: number
  step: number
  owed: number
  soot: number
  lamp: { key: number; flick: number }
  back: { key: number; flick: number }
}
export function createFire({ flash, smoke, sparks, warp, marks, out, light, r, few, low }: Flame): FireState {
  const bell = out.bell,
    round = () => r() * 6.283,
    facing = (dx: number, dy: number) => {
      const f = dx < 0 ? -1 : 1
      return Math.atan2(dy * f, dx * f)
    }
  const fires = Array.from({ length: KEPT }, (_, i) => ({
    state: 0,
    i,
    id: 0,
    side: -1,
    at: [0, 0, 0],
    off: [0, 0, 0],
    v: [0, 0, 0],
    way: [1, 0, 0],
    r: SIZE,
    hot: false,
    size: 0,
    tear: 0,
    run: 0,
    heat: 0,
    seed: 0,
    lit: 0,
    near: 0.1,
    come: 0,
    dirt: 1,
    idle: 0,
    left: 0,
    long: 1,
    rest: 0,
    grow: 0,
    shines: true,
    dir: 1,
    step: 0,
    owed: 0,
    soot: 0,
    lamp: { key: 4000 + i, flick: 0.1 },
    back: { key: 4100 + i, flick: 0.14 },
  }))
  type Fire = (typeof fires)[number]
  const tongue = { drag: 3.2, lift: 0.5, grow: 7, from: 0, long: 1.3, near: 0, flip: false, wait: 0 },
    rag = { drag: 2.6, lift: 0.7, grow: 3, from: 2, near: 0, flip: false }
  let now = 0
  const free = () => {
    let best = fires[0]
    for (const f of fires) {
      if (!f.state) return f
      if (f.state === 3 && (best.state !== 3 || f.left < best.left)) best = f
    }
    return best
  }
  const held = (side: number) => {
    for (const f of fires) if (f.state === 1 && f.side === side) return f
    return null
  }
  const flying = (id: number) => {
    for (const f of fires) if (f.state === 2 && f.id === id) return f
    return null
  }
  function start(f: Fire, state: number, side: number, dir: number, radius: number, hot: boolean) {
    f.state = state
    f.side = side
    f.dir = dir
    f.r = radius
    f.hot = hot
    f.size = f.tear = f.run = f.heat = f.idle = f.step = f.owed = f.soot = 0
    f.off.fill(0)
    f.v.fill(0)
    f.seed = r()
    f.lit = now
    f.near = 0.1
    f.dirt = 1
    f.shines = true
    return f
  }
  function die(f: Fire, secs: number, vx: number, vy: number) {
    f.state = 3
    f.left = f.long = secs
    f.rest = 0.15
    f.grow = 1.1
    f.v[0] = vx
    f.v[1] = vy
    f.v[2] = 0
  }
  function stream(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    v: number,
    R: number,
    size: number,
    pull: number,
    secs: number,
    near: number,
  ) {
    const f = start(free(), 3, -1, dx < 0 ? -1 : 1, R, false),
      l = Math.hypot(dx, dy, dz) || 1
    f.at[0] = x
    f.at[1] = y
    f.at[2] = z
    f.way[0] = -dx / l
    f.way[1] = -dy / l
    f.way[2] = -dz / l
    f.left = f.long = secs
    f.v[0] = (dx / l) * v
    f.v[1] = (dy / l) * v + 0.3
    f.v[2] = (dz / l) * v
    f.size = size * 0.75
    f.grow = size * 1.3
    f.run = pull * 0.35
    f.rest = pull
    f.heat = 1
    f.near = near
    f.dirt = 0.22
    f.shines = false
  }
  function flame(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    s0: number,
    s1: number,
    solid: number,
    heat: number,
    lean = 0,
    wait = 0,
    from = 0,
    near = 0,
    drag = 3.2,
  ) {
    tongue.flip = vx < 0
    tongue.wait = wait
    tongue.from = from
    tongue.near = near
    tongue.drag = drag
    smoke.add(
      BURST,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      life,
      s0,
      s1,
      facing(vx, vy) + lean,
      0,
      solid,
      ASH[0],
      ASH[1],
      ASH[2],
      heat,
      tongue,
    )
  }
  function dark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    life: number,
    s0: number,
    s1: number,
    solid: number,
  ) {
    rag.flip = r() < 0.5
    rag.from = (r() * 4) | 0
    smoke.add(
      WISP,
      x,
      y,
      z,
      vx,
      vy,
      bell() * 0.2,
      life,
      s0,
      s1,
      round(),
      bell() * 1.6,
      solid,
      SOOT[0],
      SOOT[1],
      SOOT[2],
      0,
      rag,
    )
  }
  function ember(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, fat = 1) {
    sparks.add(x, y, z, vx, vy, vz, life, (0.0015 + r() ** 3 * 0.0042) * fat, 2.4, 0.028, 0.78 + r() * 0.3, 0, 0, 2.4)
  }
  const shine = (
    x: number,
    y: number,
    z: number,
    power: number,
    radius: number,
    fade: number,
    more: { key: number; flick: number } | undefined,
  ) => light(x, Math.max(y, 0.55), z, GLOW, power, radius, fade, more)

  function shed(f: Fire, x: number, y: number, v: number) {
    const R = f.r,
      d = f.dir
    f.soot++
    if (!low) {
      if (f.soot % 2 === 0)
        dark(
          x - d * R * (1.5 + r()),
          y + bell() * R * 0.4 + R * 0.2,
          DEPTH - R * 0.6,
          d * v * 0.1,
          0.15 + r() * 0.3,
          0.7 + r() * 0.5,
          R * 0.8,
          R * (2.0 + r() * 1.3),
          0.42,
        )
      for (let i = 0; i < 4; i++)
        ember(
          x - d * R * r() * 1.4,
          y + bell() * R * 0.9,
          DEPTH + bell() * R * 0.7,
          d * v * (0.05 + r() * 0.55),
          0.25 + bell() * 1.0,
          bell() * 0.6,
          0.22 + r() * r() * 0.75,
        )
    }
    if (y - R * 1.05 < 0.06 && f.soot % 2)
      marks.add(BURN, x + bell() * R * 0.3, DEPTH + bell() * 0.05, bell() * 0.35, R * (0.62 + r() * 0.45), 1.7, 20, 1)
  }

  return {
    fires,
    charge(
      side: number,
      a: number[],
      b: number[],
      k: number,
      radius: number | undefined = SIZE,
      hot: boolean | undefined = false,
      dir: number | undefined = 1,
    ) {
      let f = held(side)
      if (!f) {
        if (!(k < 1)) return
        f = start(free(), 1, side, dir, radius, hot)
      }
      f.idle = 0
      f.r = radius
      f.hot = hot
      f.dir = dir
      k = clamp(k)
      const gap = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
        apart = smooth(0.45, 0.85, gap),
        lead = (a[0] - b[0]) * dir > 0 ? a : b
      for (let i = 0; i < 3; i++) f.at[i] = lerp((a[i] + b[i]) / 2, lead[i], apart)
      f.come = k
      f.size = 0.16 + 0.5 * smooth(0, 1, k) + 0.06 * k
      f.heat = 0.52 + 0.44 * smooth(0, 0.8, k)
      f.run = 0.1 + 0.16 * k
      f.way[0] = dir * (0.25 + 0.5 * k * k)
      f.way[1] = 1 - 0.45 * k * k
      f.way[2] = 0
      f.near = 0.06
    },
    born(id: number, side: number, x: number, y: number, dir: number, radius: number, hot: boolean, v: number) {
      const R = radius,
        had = held(side),
        f = had || start(free(), 2, side, dir, R, hot)
      f.state = 2
      f.id = id
      f.r = R
      f.hot = hot
      f.dir = dir
      f.idle = 0
      f.step = 0
      f.near = R * 0.8
      if (had) {
        f.off[0] = f.at[0] - x
        f.off[1] = f.at[1] - y
        f.off[2] = f.at[2] - DEPTH
      } else {
        f.size = 0.15
        f.heat = 0.6
        f.way[0] = dir
        f.way[1] = f.way[2] = 0
        f.at[0] = x
        f.at[1] = y
        f.at[2] = DEPTH
      }
      const hx = f.at[0],
        hy = f.at[1]
      warp.add(PUNCH, x, y, 0.1, dir, 0, 0, 0.15, R * 0.9, R * 2.2, 1, 1)
      if (!low)
        for (let i = 0; i < 3; i++) {
          const a = bell() * 0.55
          flame(
            hx + dir * R * 0.2,
            hy + bell() * R * 0.4,
            DEPTH + (i ? -R * 0.7 : R * 0.6),
            dir * v * (0.35 + r() * 0.25),
            Math.sin(a) * 2,
            bell() * 0.4,
            0.34 + r() * 0.16,
            R * 0.7,
            R * (2.0 + r() * 0.8),
            0.3,
            3.3,
            a * 0.4,
          )
        }
      if (!low) dark(hx - dir * R * 0.4, hy + R * 0.3, DEPTH - R, dir * 0.7, 0.5, 0.8, R * 0.7, R * 2.4, 0.4)
      for (let i = 0; i < 34 * few; i++) {
        const a = bell() * 0.75,
          s = v * (0.35 + r() ** 1.5 * 1.5)
        ember(
          hx,
          hy + bell() * R * 0.7,
          DEPTH + bell() * R * 0.6,
          dir * Math.cos(a) * s,
          Math.sin(a) * s * 0.8 + 0.3,
          bell() * 1.6,
          (0.14 + r() * r() * 0.6) * (low ? 0.5 : 1),
        )
      }
    },
    fly(id: number, x: number, y: number, moved: number, v: number) {
      const f = flying(id)
      if (!f) return
      f.idle = 0
      f.at[0] = x + f.off[0]
      f.at[1] = y + f.off[1]
      f.at[2] = DEPTH + f.off[2]
      f.step += moved
      const each = f.r * (low ? 1.1 : 0.62)
      for (let n = 0; f.step > each && n < 6; n++) {
        f.step -= each
        shed(f, f.at[0] - f.dir * f.step, f.at[1], v)
      }
      if (f.step > each) f.step = 0
    },
    gone(id: number, went: number, v: number) {
      const f = flying(id)
      if (!f) return
      if (went > 0) die(f, 0.17, f.dir * v * 0.55, 0.2)
      else if (went < 0) die(f, 0.17, f.dir * v * 0.1, 1.4)
      else die(f, 0.42, f.dir * v * 0.4, 0.5)
    },

    splash(x: number, y: number, z: number, dir: number, R: number, hot: boolean) {
      const n = low ? 1 : 2,
        p = hot ? 1.2 : 1
      for (let i = 0; i < 4; i++) {
        if (low && i === 3) break
        const a = [0.62, -0.55, 0.15, 1.15][i] + bell() * 0.22,
          front = i === 2
        stream(
          x - dir * R * 0.1,
          y + Math.sin(a) * R * 0.35,
          z + (front ? R * 0.6 : -R * (0.7 + i * 0.15)),
          dir * Math.cos(a),
          Math.sin(a),
          front ? 0.5 : -0.35,
          1.5 + r(),
          R,
          (front ? 0.62 : 0.95 + r() * 0.25) * p,
          0.55 + r() * 0.35,
          0.34 + r() * 0.14,
          front ? 0.34 : 0.02,
        )
      }
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1,
          front = i % 3 === 1,
          a = s * (0.1 + r() * 0.75) + 0.12,
          v = (3.4 + r() * 3.4) * p * (1 - Math.abs(a) * 0.28)
        flame(
          x + dir * R * (front ? -0.2 : 0.1),
          y + Math.sin(a) * R * 0.9,
          z + (front ? R * 1.1 : -R * (1.1 + r() * 0.6)),
          dir * Math.cos(a) * v,
          Math.sin(a) * v + 0.3,
          (front ? 0.5 : -0.5) * r(),
          0.52 + r() * 0.3,
          R * (front ? 0.8 : 1.3),
          R * (front ? 2.4 + r() : 3.2 + r() * 1.9),
          front ? 0.22 : 0.32,
          3.8,
          bell() * 0.22,
          i * 0.006,
          (r() * 2) | 0,
          front ? 0.25 : 0,
          4.2,
        )
      }
      for (let i = 0; i < 3; i++)
        dark(
          x + dir * R * (1 + r() * 2),
          y + R * (0.4 + bell()),
          z - R,
          dir * (1 + r() * 2),
          0.7 + r() * 0.5,
          0.9 + r() * 0.4,
          R,
          R * (3 + r() * 1.4),
          0.3,
        )
      for (let i = 0; i < 90 * p * few; i++) {
        const a = bell() * 1.15,
          q = bell(),
          s = 1.4 + r() ** 1.6 * 11
        ember(
          x,
          y + bell() * R * 0.7,
          z + q * R,
          dir * Math.cos(a) * s,
          Math.sin(a) * s * 0.8 + 0.6,
          q * s * 0.4,
          0.18 + r() * r() * 0.8,
          1.2,
        )
      }
      const b = (R / SIZE) * p
      shine(x + dir * 0.1, y + 0.15, z + 0.55, 2.4 * b, 5, 6, undefined)
      if (!low) shine(x + dir * R * 2.5, y + 0.4, z - 0.8, 13 * b, 8, 4.5, undefined)
      warp.add(BREATH, x + dir * R * 1.5, y + R * 1.5, z - 0.5, 0, 1, 0, 0.8, R * 1.8, R * 3.4, 0.8, 1)
    },
    split(x: number, y: number, z: number, dir: number, R: number, hot: boolean) {
      const p = hot ? 1.2 : 1
      for (let i = 0; i < (low ? 3 : 5); i++) {
        const a = [1.4, 0.62, -0.7, 2.05, 1.05][i] + bell() * 0.16,
          front = i === 4
        stream(
          x - dir * R * 0.15 + dir * Math.cos(a) * R * 0.2,
          y + Math.sin(a) * R * 0.2,
          z + (front ? R * 0.6 : -R * (0.4 + i * 0.1)),
          dir * Math.cos(a),
          Math.sin(a),
          front ? 0.5 : -0.4,
          0.5 + r() * 0.5,
          R,
          [1.3, 1.1, 0.8, 0.85, 0.62][i] * p,
          [0.8, 0.65, 0.45, 0.45, 0.45][i] + bell() * 0.1,
          0.34 + r() * 0.14,
          front ? 0.3 : 0.04,
        )
      }
      for (let i = 0; i < 2; i++)
        dark(
          x - dir * R * 0.5,
          y + R * (0.9 + i * 0.6),
          z - R * 0.6,
          -dir * 0.3,
          1.0 + r() * 0.5,
          0.8 + r() * 0.3,
          R * 0.8,
          R * 2.8,
          0.28,
        )
      for (let i = 0; i < 64 * p * few; i++) {
        const up = r() < 0.72,
          a = up ? 1.45 + bell() * 0.9 : -0.6 + bell() * 0.5,
          s = 1.4 + r() ** 1.5 * 8
        ember(
          x,
          y + bell() * R * 0.4,
          z + bell() * R,
          dir * Math.cos(a) * s,
          Math.sin(a) * s,
          bell() * s * 0.45,
          0.16 + r() * r() * 0.7,
        )
      }
      flash.add(
        CORE,
        x - dir * R * 0.2,
        y,
        z + 0.05,
        -dir * 0.3,
        0.95,
        0,
        0.07,
        R * 0.8,
        R * 1.3,
        0.8,
        1,
        0.82,
        0.52,
        0.4,
        bell() * 0.4,
      )
      const b = (R / SIZE) * p
      shine(x - dir * 0.25, y + 0.2, z + 0.5, 1.9 * b, 4.5, 7, undefined)
      if (!low) shine(x - dir * 0.2, y + 0.8, z - 0.7, 8 * b, 7, 5, undefined)
      warp.add(PUNCH, x, y + R, z, 0, 1, 0, 0.14, R, R * 2, 0.8, 1)
    },
    meet(x: number, y: number, z: number, R: number, hot: boolean) {
      const p = hot ? 1.2 : 1,
        s = r() < 0.5 ? -1 : 1
      for (let i = 0; i < (low ? 3 : 5); i++) {
        const a = [1.55, 1.12, 2.15, 0.12, 3.45][i] + bell() * 0.16
        stream(
          x + s * [0, 0.35, -0.45, 0.5, -0.5][i] * R,
          y + [-0.1, 0.1, 0.15, -0.1, -0.25][i] * R,
          z + [0.4, -0.5, -0.3, -0.7, -0.6][i] * R,
          s * Math.cos(a),
          Math.sin(a),
          bell() * 0.4,
          0.4 + r() * 0.5,
          R,
          [1.75, 1.45, 1.25, 1.05, 0.85][i] * p,
          [0.55, 0.85, 0.65, 0.5, 0.4][i] + bell() * 0.1,
          0.38 + r() * 0.18,
          i ? 0.05 : 0.25,
        )
      }
      for (let i = 0; i < 4; i++)
        dark(
          x + bell() * R * 1.6,
          y + R * (0.3 + r()),
          z - R * 0.9,
          bell() * 0.8,
          0.9 + r() * 0.6,
          0.9 + r() * 0.5,
          R,
          R * (3 + r()),
          0.3,
        )
      for (let i = 0; i < 130 * p * few; i++) {
        const a = round(),
          s = 1 + r() ** 1.5 * 10
        ember(x, y, z, Math.cos(a) * s, Math.sin(a) * s * 0.9 + 1, bell() * s * 0.5, 0.18 + r() * r() * 0.9, 1.1)
      }
      flash.add(CORE, x, y, z + 0.05, bell(), 1, 0, 0.1, R * 1.3, R * 2.2, 1, 1, 0.86, 0.58, 0.4, bell())
      const b = (R / SIZE) * p
      shine(x, y + 0.2, z + 0.6, 3.2 * b, 6, 6, undefined)
      if (!low) shine(x, y + 0.5, z - 0.8, 14 * b, 9, 4.5, undefined)
      warp.add(PUNCH, x, y, z, 0, 1, 0, 0.16, R * 1.4, R * 3, 0.9, 1)
      warp.add(BREATH, x, y + R * 2, z - 0.4, 0, 1, 0, 0.9, R * 2, R * 4, 0.8, 1)
    },
    fade(x: number, y: number, z: number, dir: number, R: number) {
      const wall = Math.abs(x) > EDGE
      if (wall)
        for (let i = 0; i < 3; i++) {
          const a = [1.35, 1.95, -0.7][i] + bell() * 0.2
          stream(
            x,
            y,
            z,
            dir * Math.cos(a),
            Math.sin(a),
            bell() * 0.6,
            1 + r(),
            R,
            [1, 0.85, 0.6][i],
            0.45 + r() * 0.3,
            0.34 + r() * 0.12,
            0.1,
          )
        }
      for (let i = 0; i < (low ? 1 : 3); i++) {
        const a = wall ? 1.45 + bell() * 0.7 : 0.25 + bell() * 0.9,
          v = (wall ? 2.8 : 2.0) + r() * 1.4,
          d = wall && i % 2 ? -dir : dir
        flame(
          x - dir * R * r() * 0.8,
          y + bell() * R * 0.7,
          z + (i % 2 ? -R * 0.7 : R * 0.4),
          d * Math.cos(a) * v,
          Math.sin(a) * v + 0.5,
          bell() * 0.4,
          0.5 + r() * 0.34,
          R * 0.8,
          R * (1.9 + r() * 1.2),
          0.28,
          3.1,
          bell() * 0.3,
          i * 0.03,
          (1 + r() * 2) | 0,
        )
      }
      for (let i = 0; i < 3; i++)
        dark(x + dir * R * r(), y + R * r(), z - R * 0.4, dir * 0.6, 0.7 + r() * 0.4, 1 + r() * 0.4, R, R * 3, 0.3)
      for (let i = 0; i < (wall ? 60 : 28) * few; i++) {
        const a = wall ? 1.4 + bell() * 1.3 : bell() * 1.2 + 0.3,
          s = 1 + r() ** 1.5 * (wall ? 6 : 4)
        ember(
          x,
          y + bell() * R * 0.7,
          z + bell() * R,
          (wall && r() < 0.6 ? -dir : dir) * Math.abs(Math.cos(a)) * s,
          Math.sin(a) * s,
          bell() * s * 0.4,
          0.2 + r() * r() * 0.8,
        )
      }
      shine(x, y + 0.2, z + 0.5, ((wall ? 1.8 : 1.1) * R) / SIZE, 4.5, 5, undefined)
    },

    update(clock: number, t: number) {
      now = clock
      let air = 0
      for (const f of fires) {
        if (!f.state) continue
        if (t > 0) f.idle++
        const R = f.r,
          big = (R / SIZE) * (f.hot ? 1.15 : 1)
        if (f.state !== 3 && f.idle > 3) die(f, f.state === 1 ? 0.26 : 0.3, 0, 0.6)
        if (f.state === 3) {
          f.left -= t
          if (f.left <= 0) {
            f.state = 0
            flash.cool(f.i)
            continue
          }
          f.tear = (1 - f.left / f.long) ** 1.25
          f.run = lerp(f.run, f.rest, 1 - Math.exp(-t * 13))
          const e = Math.exp(-4 * t)
          for (let i = 0; i < 3; i++) {
            f.at[i] += f.v[i] * t
            f.v[i] *= e
          }
          f.size += t * f.grow
        } else if (f.state === 2) {
          const e = Math.exp(-t * 16)
          f.tear *= e
          f.size = 1 - (1 - f.size) * e
          f.heat = 1 - (1 - f.heat) * e
          f.run = 1 - (1 - f.run) * Math.exp(-t * 8)
          for (let i = 0; i < 3; i++) f.off[i] *= e
          f.way[0] = lerp(f.dir, f.way[0], e)
          f.way[1] *= e
        } else {
          f.owed += t * (30 + 70 * f.size) * few
          while (f.owed > 1) {
            f.owed--
            const a = round(),
              b = bell() * 0.9,
              c = Math.cos(b),
              x = Math.cos(a) * c,
              y = Math.sin(a) * c,
              z = Math.sin(b),
              R0 = R * (1.6 + r() * 2.2),
              life = 0.2 + r() * 0.22,
              q = -7,
              v = (R0 * q) / (1 - Math.exp(-q * life))
            sparks.add(
              f.at[0] + x * R0,
              Math.max(f.at[1] + y * R0, 0.03),
              f.at[2] + z * R0,
              -x * v,
              -y * v,
              -z * v,
              life,
              0.0012 + r() ** 3 * 0.0032,
              q,
              0.03,
              0.74 + r() * 0.3,
              0,
              0,
              0,
            )
            if (f.come < 0.62 && r() < 0.22) {
              const l = 0.22 + r() * 0.1,
                w = R0 * 0.55
              flame(
                f.at[0] + x * w,
                f.at[1] + y * w,
                f.at[2] + z * w * 0.5 - R * 0.3,
                -x * w * 3.0,
                -y * w * 3.0 + 0.2,
                0,
                l,
                R * 0.35,
                R * (0.8 + r() * 0.7),
                0.22,
                2.4 + f.size,
                bell() * 0.5,
                0,
                1,
                0,
                1.5,
              )
            }
          }
        }
        const alive = f.size * (1 - f.tear * f.tear),
          wide = R * f.size
        flash.burn(
          f.i,
          f.at,
          f.way,
          wide,
          f.tear,
          f.run,
          f.heat * (f.hot ? 1 : 0.95),
          f.hot ? 1 : 0.92,
          f.seed,
          f.near,
          f.lit,
          f.dirt,
        )
        if (!f.shines) continue
        shine(f.at[0] - f.dir * R * 0.2, f.at[1] - 0.05, f.at[2] + 0.42, 3.0 * big * alive * f.heat, 4.6, 12, f.lamp)
        if (!low && f.state === 2) shine(f.at[0] - f.dir * R, f.at[1] + 0.1, -0.95, 9 * big * alive, 7, 12, f.back)
        if (!low && air < 2)
          warp.hold(
            air++,
            f.at[0] - f.dir * R * 1.3 * f.run,
            f.at[1] + R * 0.5,
            f.at[2] - R,
            R * (1.5 + 1.6 * f.run) * Math.max(f.size, 0.3),
            1.1 * alive,
          )
      }
      while (air < 2) warp.hold(air++, 0, 0, 0, 0, 0)
    },
    clear() {
      for (const f of fires) f.state = 0
    },
  }
}
