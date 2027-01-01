import type { RecordedSpec, Scene } from './scene.ts'
import type { HorizonState } from '../fx/foresight-horizon.ts'
import { cam, go, ease, out, follow, wide } from './shots.ts'
import { add, clamp, smooth, type Vec3 } from '../math.ts'
import { stage, staging, unstage } from '../view/staging.ts'

export const CROWN = 'g_k_crown'
const OPEN = 22,
  TOP = 84,
  FIST = 100,
  CLOSE = 124,
  SIZE = 0.075

export const crownSize = (t: number): number => {
  if (t < OPEN || t >= FIST) return 0
  const born = clamp((t - OPEN) / 36),
    grow = 1 - (1 - born) ** 3 + Math.sin(born * Math.PI) * 0.15,
    shut = clamp((t - (FIST - 7)) / 7)
  return SIZE * grow * (1 + 0.25 * smooth(OPEN + 30, TOP, t)) * (1 - shut * shut)
}

const fx = (q: Scene) => q.world.fx.foresight?.horizon

export function crown(s: Scene): RecordedSpec {
  const state: HorizonState = {
    x: 0,
    y: 1.5,
    z: 0,
    size: 0,
    glow: 0.9,
    pull: 0,
    spin: 1.4,
    roll: 0.38 * s.face,
    tilt: 0.2,
    hand: [0, 0, 0],
    charge: 0,
    floor: 0,
    dim: 0,
    hush: 0,
    lit: 0,
    body: [0, 1, 0],
  }
  const palm = (q: Scene): Vec3 => q.w(q.p('a', 'handR', [0, -0.08, 0]))
  const fill = (q: Scene, t: number) => {
    const p = palm(q),
      up = 1 - smooth(FIST - 8, FIST, t)
    state.hand = p
    state.x = p[0] + q.face * 0.15 * up
    state.y = p[1] + 0.17 * up
    state.z = p[2] + 0.11 * up
    state.size = crownSize(t)
    state.pull = t < FIST ? 0.25 * smooth(OPEN, OPEN + 20, t) + smooth(TOP, FIST - 4, t) : 0
    state.spin = 1.4 + 2.5 * smooth(TOP, FIST, t)
    state.charge = smooth(4, OPEN, t) * (1 - smooth(FIST, FIST + 20, t))
    fx(q)?.hold?.(state)
  }
  return {
    len: 240,
    stay: true,
    planted: true,
    enter: 0,
    leave: 0,
    a: [
      [
        0,
        {
          take: CROWN,
          keys: [
            [0, 0],
            [OPEN, 13],
            [TOP, 46],
            [FIST - 6, 50],
            [FIST, 54],
            [FIST + 22, 66],
            [CLOSE + 30, 80],
            [CLOSE + 264, 197],
          ],
          at: [0, 0, 35],
          melt: 0,
        },
      ],
    ],
    holds: [[FIST, 0.08]],
    shots: [
      [
        0,
        ({ u, r }) =>
          go(
            cam([0.9, 0.8, 3.4], [0.35, 1.15, 0.15], 40, -3),
            cam([0.7, 1.15, 3.1], [0.4, 1.25, 0.15], 40, 0),
            ease(u) + r * 0.01,
          ),
      ],
      [
        CLOSE,
        (k) => {
          const h = follow(k, 'h', s.p('a', 'head', [0.02, 0.02, 0]), 5),
            d = 0.36 * wide(s) * s.face * 1.2,
            l = 0.27 * (1 - wide(s))
          return go(
            cam(add(h, [0.9 - d * 0.4, -0.2, 1.6]), add(h, [0.05 - d * 0.4, -0.06, 0]), 36, 3),
            cam(add(h, [1.0 - d, -0.14 - l, 1.9 + l]), add(h, [0.05 - d - l * 0.2, -0.1 - l, 0]), 38, 0),
            out(k.u) + k.r * 0.01,
          )
        },
      ],
    ],
    start: (q) => stage(q.side, 'won'),
    each(q, t) {
      if (q.m?.finisher) q.body('b').group.visible = false
      staging.clock = t - (FIST - 30)
      staging.glow = 0.3 + 0.5 * smooth(OPEN, TOP, t)
      if (t < FIST + 24) fill(q, t)
    },
    stop(q) {
      fx(q)?.clear?.()
      q.body('b').group.visible = true
      unstage()
    },
    cues: [
      [2, (q) => q.world.stage.crowd?.('cheer', 1)],
      [
        OPEN,
        (q: Scene) => {
          fill(q, OPEN + 1)
          fx(q)?.appear?.(state.x, state.y, state.z)
          q.cue('swell', 0, { time: 1.2, db: -8 })
          staging.orders.push({ what: 'surge', k: 0.6 })
        },
      ],
      [
        FIST,
        (q: Scene) => {
          const [x, y, z] = palm(q)
          fill(q, FIST)
          fx(q)?.swallow?.()
          fx(q)?.clench?.(x, y, z, q.face)
          fx(q)?.appear?.(x, y, z)
          q.cue('bell')
          q.cue('latch', 0, { db: -2 })
          q.kick(0.5)
          staging.orders.push({ what: 'surge', k: 1 })
        },
      ],
      [150, (q) => q.world.stage.crowd?.('chant', 1)],
    ],
  }
}
