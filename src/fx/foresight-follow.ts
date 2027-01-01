import type { Kit } from './foresight-kit.ts'
import type { Airs } from './foresight-air.ts'
import type { Seer } from './foresight.ts'
import { smooth } from '../math.ts'
import { FREE, HOLD } from './foresight-bits.ts'
import { Swing } from './foresight-swing.ts'
import { PUNCH } from './warp.ts'

const JOINT: Record<string, string> = {
  handL: 'foreL',
  handR: 'foreR',
  footL: 'shinL',
  footR: 'shinR',
  shinL: 'thighL',
  shinR: 'thighR',
}
const TIP: Record<string, string> = { footL: 'toeL', footR: 'toeR' }
const PIVOT: Record<string, string> = {
  handL: 'chest',
  handR: 'chest',
  footL: 'root',
  footR: 'root',
  shinL: 'root',
  shinR: 'root',
}
const GUESS: Record<string, string> = {
  C: 'footR',
  dB: 'footR',
  dC: 'handR',
  S: 'footL',
  fS: 'footR',
  dS: 'footL',
  rHigh: 'handR',
  rMid: 'shinR',
  rLow: 'footL',
  jB: 'footL',
  jC: 'handL',
  jS: 'handL',
}
const HEAVY = new Set(['B', 'C', 'dB', 'dC', 'jB', 'jC'])

const watch = (side: number) => ({
  side,
  seen: false,
  x: side ? 1 : -1,
  y: 0,
  dir: side ? -1 : 1,
  state: '',
  move: '',
  id: '',
  clip: '',
  count: -1,
  reads: 0,
  flash: false,
  hot: false,
  known: false,
  held: 0,
  lesson: 0,
  idle: 0,
  owed: 0,
  trail: false,
  tip: [0, 0, 0],
  chest: [0, 1.3, 0],
  head: [0, 1.6, 0],
  foe: [0, 1.2, 0],
  crown: [0, 1.6, 0],
  hip: [0, 0.9, 0],
  root: [0, 0.9, 0],
  clock: 0,
  shown: false,
  calm: 0,
  fuse: -1,
  path: new Swing(),
  phase: 0,
  drop: 0,
  fall: 0,
  grip: 0,
  awake: 0,
  look: 0,
})
export type Watcher = ReturnType<typeof watch>
export const watcher = (side: number): Watcher => watch(side)

type Moves = ReturnType<typeof moves>
export const createMoves = (K: Kit, A: Airs): Moves => moves(K, A)

function moves(K: Kit, A: Airs) {
  const { ctx, r, bell, S, M } = K,
    { warp, trails } = ctx

  function trail(w: Watcher, s: Seer, dt: number) {
    const move = s.move ?? '',
      limb = s.limb || GUESS[move] || (s.super ? 'handR' : ''),
      diving = move === 'jS',
      on =
        !!limb &&
        !!JOINT[limb] &&
        (s.special || s.super || HEAVY.has(move)) &&
        s.hit > 0 &&
        s.t > s.hit - 12 &&
        s.t < s.hit + (diving ? 60 : 8)
    if (!on) {
      w.trail = false
      return
    }
    const end = s.where(TIP[limb] ?? limb) ?? s.where(limb),
      joint = s.where(JOINT[limb])
    if (!end || !joint) return
    if (s.t <= s.hit + 3) {
      const pivot = s.where(PIVOT[limb]) ?? w.chest
      w.path.add(end[0], end[1], end[2], pivot[0], pivot[1], pivot[2])
    }
    const dx = end[0] - w.tip[0],
      dy = end[1] - w.tip[1],
      dz = end[2] - w.tip[2],
      d = Math.hypot(dx, dy, dz)
    if (w.trail && dt > 1e-5 && d > 0.01 && d < 1.5) {
      const v = d / dt,
        k = smooth(2.5, 11, v) * (s.special || s.super ? 1 : 0.75) * (s.hot ? 1.15 : 1)
      if (k > 0.05) {
        const key = 4100 + w.side * 10,
          sweep = move === 'fS' || move === 'C'
        trails.add(key, end[0], end[1], end[2], 1.5 * k, 0.05, sweep ? 0.26 : 0.2, 0.5, 2.1, 1.45, 0.78)
        trails.add(
          key + 1,
          end[0] + (joint[0] - end[0]) * 0.3,
          end[1] + (joint[1] - end[1]) * 0.3,
          end[2] + (joint[2] - end[2]) * 0.3,
          1.1 * k,
          0.04,
          0.16,
          0.4,
          2.0,
          1.1,
          0.4,
        )
        trails.add(key + 2, end[0], end[1], end[2], k, 0.12, sweep ? 0.24 : 0.18, 0, 0.9, 0.85, 0.78, joint, 0.5, 0.5)
        const n = Math.min(3, Math.ceil(d * 12 * k * K.few))
        for (let i = 0; i < n; i++) {
          const u = r(),
            q = r() ** 2 * 0.6,
            px = w.tip[0] + dx * u + (joint[0] - end[0]) * q,
            py = w.tip[1] + dy * u + (joint[1] - end[1]) * q,
            pz = w.tip[2] + dz * u + (joint[2] - end[2]) * q
          const m = M.add(
            px,
            py,
            pz,
            (dx / dt) * 0.1 + bell() * 0.4,
            (dy / dt) * 0.1 + bell() * 0.4,
            (dz / dt) * 0.1,
            0.005 + r() ** 2 * 0.008,
            0.15 + r() * 0.25,
          )
          m.slip = 6
          m.drop = 0.8
          m.tail = 0.035
          m.heat = 1.0
          m.keep = 0.6
          m.power = 1.1 * k
          m.thick = 1
          m.fade = 0.7
          if ((s.special || s.super) && !sweep && r() < 0.08 * k) {
            const b = S.add(px, py, Math.min(pz, 0) - 0.25, dx / d, dy / d, dz / d, 0.04 + r() * 0.04, 0.3)
            S.hang(b, 0.1 + r() * 0.15, 0.1 + r() * 0.1, FREE, 14)
            b.kx = (dx / d) * 2
            b.ky = (dy / d) * 2
            K.shape(b, 1.3)
            b.heat = 1.05
          }
        }
        if (r() < 0.3) warp.add(PUNCH, end[0], end[1], end[2], dx / d, dy / d, 0, 0.12, 0.2, 0.35, 0.45 * k)
      }
    }
    w.tip[0] = end[0]
    w.tip[1] = end[1]
    w.tip[2] = end[2]
    w.trail = true
  }

  function dive(w: Watcher, s: Seer, dt: number) {
    const c = w.chest
    if (s.move === 'jS') {
      if (w.phase === 0 && s.t > 1) {
        w.phase = 1
        A.charge(c[0], c[1], c[2], w.dir, w.side)
      } else if (w.phase === 1 && s.t >= s.hit - 1) {
        w.phase = 2
        A.dive(c[0], c[1], c[2], w.dir, w.side)
      } else if (w.phase === 2 && dt > 0 && s.y > 0.1) A.trailDown(c[0], c[1] + 0.2, c[2], w.dir * 1.5, -8)
    } else if (w.phase > 0) {
      if (w.move === 'jS' && s.state === 'land' && w.drop <= 0) A.land(s.x + w.dir * 0.3, w.dir, 0.55)
      K.settle(HOLD + w.side, 0.25, 8)
      w.phase = 0
    }
  }

  function expect(w: Watcher, p: number) {
    w.drop = p
    w.fall = 0
  }

  function falling(w: Watcher, dt: number, was: number) {
    if (w.drop <= 0) return
    w.fall += dt
    const h = Math.min(w.hip[1], w.foe[1]),
      stopped = w.fall > 0.06 && h < 0.9 && h >= was - 0.001 && dt > 0
    if (h < 0.6 || stopped || w.fall > 0.4) {
      A.land((w.hip[0] + w.foe[0]) / 2, w.dir, w.drop)
      w.drop = 0
    }
  }

  function grab(w: Watcher, s: Seer, dt: number, was: number) {
    const f = w.foe
    if (w.grip === 0) {
      if (w.move === 'G' && s.state === 'cinema' && s.clip === 'scene') {
        w.grip = 1
        A.grip(f[0] - w.dir * 0.15, f[1], f[2], w.dir, w.side, 4)
      }
      return
    }
    if (s.state !== 'cinema') {
      if (w.grip === 1) K.settle(HOLD + w.side, 0.3, 6)
      w.grip = 0
      return
    }
    if (w.grip !== 1) return
    A.carry(f[0], f[1], f[2], w.side, dt)
    const h = Math.min(w.hip[1], f[1])
    if (dt > 0 && was - h > dt * 1.0)
      for (let i = r(); i < 180 * dt * K.few; i++) A.trailDown(f[0], f[1], f[2] + 0.3, 0, (h - was) / dt)
    if ((w.hip[1] < 0.3 && f[1] < 0.4) || s.clock > 82) {
      w.grip = 2
      A.slam((w.hip[0] + f[0]) / 2, f[2], Math.sign(f[0] - w.chest[0]) || w.dir, w.side)
    }
  }

  return { trail, dive, expect, falling, grab }
}
