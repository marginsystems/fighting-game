import type { Span } from '../sim/types.ts'
import type { Scene, RecordedSpec, Cue, Shot } from './scene.ts'
import type { TakeKey } from './takes.ts'
import type { CameraShot } from './shots.ts'
import type { HorizonState } from '../fx/foresight-horizon.ts'
import type { Rite } from '../view/horizon-doubles.ts'
import { recorded } from './scene.ts'
import { cam, go, ease, out, orbit, flow, wide } from './shots.ts'
import { high } from './finish_helpers.ts'
import { add, clamp, lerp, mix3, smooth, type Vec3 } from '../math.ts'
import { stage, staging, unstage } from '../view/staging.ts'
import {
  STOP,
  OPEN,
  LIFT,
  HANG,
  COMBO,
  WIND,
  FIST,
  BREAK,
  SHUT,
  BOOM,
  AWAY,
  END,
  X,
  BEATS,
  heading,
  facing,
  turned,
  wellAt,
  wellSize,
  hangAt,
  sway,
  struggle,
  dangle,
  spread,
  reel,
} from './horizon_beats.ts'
import { mageTrack, mageTurn } from './horizon_mage.ts'

const BODY = 'chest head root spine neck armL armR foreL foreR handL handR thighL thighR shinL shinR footL footR'.split(
  ' ',
)

const CUT = FIST + 10,
  fx = (q: Scene) => q.world.fx.foresight?.horizon

const tall = (q: Scene, c: CameraShot, more: number, to?: Vec3): CameraShot => {
  const n = 1 - wide(q)
  return n > 0 ? { ...c, at: to ? mix3(c.at, to, n) : c.at, fov: c.fov * lerp(1, more, n) } : c
}

export function horizon(s: Scene): RecordedSpec {
  const mid = clamp(s.x + s.face * 1.4, -1.2, 1.2)
  s.x = mid - s.face * 1.4
  const me = recorded(s.A.h),
    mage = s.B.h.tape !== undefined,
    own = (name: string, other: string) => (me.anim.takes[name] ? name : other),
    stand = mage ? s.B.rig.stand : recorded(s.B.h).anim.tall * 0.985,
    rite: Rite = {
      t: 0,
      shell: 0,
      broken: false,
      well: [0, 0, 0],
      blows: BEATS.map((b) => {
        const [dx, dz] = heading(b.from)
        return { ...b, turn: Math.atan2(-dz, dx * s.face) }
      }),
    },
    state: HorizonState = {
      x: 0,
      y: 0,
      z: 0,
      size: 0,
      glow: 1,
      pull: 0,
      spin: 1,
      roll: 0.38 * s.face,
      tilt: 0.16,
      hand: [0, 0, 0],
      charge: 0,
      floor: 0,
      dim: 0,
      hush: 0,
      lit: 0,
      body: [0, 0, 0],
    }
  let split = 0,
    splitAt = [X, 1.5, 0],
    seed = 3,
    rays = 0

  const shot =
    (a: CameraShot, b: CameraShot, lamp = 1.0, how = ease, to?: Vec3): Shot[1] =>
    ({ u, r }) => ({ ...tall(s, go(a, b, how(u) + r * 0.01), 1.7, to), lamp, open: 1.2 })
  const crack = (at: number[], k: number) => {
    split = k
    splitAt = at
    seed = (seed * 7.13 + 3.7) % 50
  }
  const air = (t0: number, take: string, keys: Span[], melt: number): TakeKey => [
    t0,
    {
      take,
      keys,
      melt,
      how: 'air',
      at: [X, 0, 180],
      way: (t) => [0, 0, take === 'v_strangle' ? facing(t) : turned(t)],
    },
  ]
  const hurt = BEATS.map((b, i): TakeKey => {
    const next = BEATS[i + 1]?.at,
      [a, p, e] = b.keys
    return air(
      b.at,
      b.take,
      next === undefined
        ? [
            [b.at, a],
            [b.at + 9, p],
            [FIST, e],
            [BREAK + 10, e + 2],
          ]
        : [
            [b.at, a],
            [b.at + 7, p],
            [next - 1, e],
          ],
      5,
    )
  })
  const fill = (q: Scene, t: number) => {
    const [x, y, z] = q.w(wellAt(t))
    Object.assign(state, { x, y, z })
    state.size = t < OPEN || t >= SHUT ? 0 : wellSize(t)
    state.glow = 1.15 + 0.25 * smooth(FIST, SHUT, t)
    state.pull =
      t < OPEN
        ? 0
        : t < COMBO
          ? 0.8 * smooth(OPEN, LIFT + 10, t)
          : t < FIST
            ? 0.9
            : 0.6 + 2.6 * smooth(FIST, SHUT - 10, t)
    state.spin = 1 + 0.6 * smooth(COMBO, WIND, t) + 2.5 * smooth(FIST, SHUT, t)
    state.floor = smooth(LIFT - 10, LIFT + 20, t) * (1 - smooth(COMBO, COMBO + 30, t))
    state.charge = smooth(10, STOP, t) * (1 - smooth(OPEN + 10, LIFT, t)) + smooth(WIND, FIST, t) * (t < FIST ? 1 : 0)
    state.dim =
      0.65 * smooth(STOP - 6, OPEN + 10, t) * (1 - smooth(BOOM, AWAY, t)) +
      0.2 * smooth(SHUT - 8, SHUT, t) * (t < BOOM ? 1 : 0)
    state.hand = q.w(q.p('a', 'handR', [0, -0.08, 0]))
    state.body = q.w(q.p('a', 'chest'))
    state.hush = t >= WIND && t < CUT ? 1 : 0
    state.lit = t < OPEN - 4 ? 0.3 : t < COMBO ? 1 : t < WIND ? 0.3 : t < CUT ? 0 : t < BOOM ? 0 : t < AWAY ? 1 : 0.4
    fx(q)?.hold?.(state)
  }
  const palm = (q: Scene) => q.w(q.p('a', 'handR', [0, -0.08, 0]))

  const cues: Cue[] = [
    [
      2,
      (q) => {
        q.world.fx.rain?.(0, { amount: 0.6 })
        q.cue('swell', 0)
        q.feel('a', 'focus')
      },
    ],
    [
      STOP,
      (q) => {
        q.world.fx.rain?.(1, { amount: 0.6 })
        q.cue('freeze', 0)
        q.mood('super', 1)
        staging.orders.push({ what: 'surge', k: 1 })
        crack(q.p('a', 'handR'), 0.4)
      },
    ],
    [
      OPEN,
      (q) => {
        fill(q, OPEN)
        fx(q)?.open?.()
        q.cue('open', X)
        q.kick(0.5)
        q.feel('b', 'fear')
        rays = 0.5
      },
    ],
    [
      LIFT,
      (q) => {
        q.cue('crane', X)
        q.dust([X, 0, 0], 0.7)
      },
    ],
    ...BEATS.flatMap((b, i): Cue[] => [
      [b.at - (i === BEATS.length - 1 ? 12 : 10), (q) => q.cue('whip', X)],
      [
        b.at,
        (q) => {
          const [dx] = heading(b.from),
            at = hangAt(b.at, stand)
          q.cue('boom', X)
          q.kick(0.5 + b.power * 0.5, Math.sign(dx) || 1)
          q.feel('b', 'pain')
          crack([at[0], at[1] + 0.4, at[2]], i === BEATS.length - 1 ? 0.5 : 0.25)
          staging.orders.push({ what: 'surge', k: 0.6 })
          if (i === BEATS.length - 1) rays = 0.6
        },
      ],
    ]),
    [
      WIND,
      (q) => {
        q.cue('charge', 0)
        split = rays = 0
      },
    ],
    [CUT, () => crack(hangAt(CUT, stand), 0.6)],
    [
      FIST + 4,
      (q) => {
        const [x, y, z] = palm(q)
        fx(q)?.clench?.(x, y, z, q.face)
        q.cue('grab', 0)
        q.kick(0.8)
        q.feel('b', 'ko')
        staging.orders.push({ what: 'surge', k: 1 })
        split = 0
        rays = 0
      },
    ],
    [
      BREAK,
      (q) => {
        fx(q)?.shatter?.(BODY.map((n) => q.w(q.p('b', n))))
        q.body('b').group.visible = false
        q.cue('snap', X)
        q.world.stage.crowd?.('gasp', 1)
        q.kick(1)
      },
    ],
    [
      SHUT,
      (q) => {
        fx(q)?.swallow?.()
        q.cue('silence', X)
      },
    ],
    [
      BOOM,
      (q) => {
        fill(q, BOOM)
        fx(q)?.burst?.()
        q.world.fx.rain?.(0, { amount: 0.3 })
        q.cue('burst', X)
        q.world.director.quake(1.2)
        q.kick(1.4, -1)
        q.mood('fight', 1)
        crack(wellAt(BOOM), 0.55)
        rays = 0.3
        staging.orders.push({ what: 'surge', k: 1 })
      },
    ],
    [
      AWAY,
      (q) => {
        q.cue('stomp', 0)
        q.world.stage.crowd?.('cheer', 1)
        q.feel('a', 'neutral')
      },
    ],
  ]
  cues.sort((a, b) => a[0] - b[0])

  const C: Vec3 = [X + 0.3, 1.4, 0],
    W: Vec3 = [X + 0.5, 1.85, -0.6],
    cast = own('g_rite_cast', 'g_ready'),
    leave = own('g_rite_leave', 'g_idle'),
    made = cast === 'g_rite_cast'

  return {
    len: END,
    stay: true,
    planted: true,
    enter: 0,
    melt: 0,
    mood: 'super',
    deep: 0.5,
    a: [
      [
        0,
        {
          take: cast,
          keys: made
            ? [
                [0, 0],
                [STOP, 15],
                [FIST, 135],
                [AWAY, 186],
              ]
            : [
                [0, 2],
                [STOP, 11],
                [AWAY, 27],
              ],
          at: [0, 0, 0],
          melt: 0,
        },
      ],
      [
        AWAY,
        {
          take: leave,
          keys: [
            [AWAY, 24],
            [END, 48],
            [END + 104, 100],
          ],
          at: [0, 0, 40],
          melt: 0,
        },
      ],
    ],
    b: mage
      ? mageTrack()
      : [
          [
            0,
            {
              take: 'stunned',
              keys: [
                [0, 18],
                [STOP, 30],
                [LIFT, 31],
              ],
              at: [X, 0, 180],
              melt: 0,
            },
          ],
          air(
            LIFT,
            'v_strangle',
            [
              [LIFT, 222],
              [HANG, 262],
              [COMBO, 276],
            ],
            16,
          ),
          air(
            COMBO,
            BEATS[0].take,
            [
              [COMBO, 0],
              [BEATS[0].at, BEATS[0].keys[0]],
            ],
            10,
          ),
          ...hurt,
        ],
    pace: [
      [0, 0.8],
      [STOP - 4, 0.85],
      [STOP + 2, 0.8],
      [OPEN + 16, 1.15],
      [COMBO, 1.15],
      [COMBO + 94, 1.1],
      [COMBO + 101, 0.65],
      [COMBO + 110, 0.65],
      [WIND, 1.1],
      [FIST - 6, 0.9],
      [FIST, 1],
      [CUT, 1.2],
      [BREAK, 0.7],
      [BREAK + 18, 1.1],
      [SHUT, 1],
      [BOOM, 1],
      [BOOM + 3, 0.55],
      [BOOM + 14, 1],
    ],
    holds: [...BEATS.map((b): Span => [b.at, b.hold]), [FIST + 4, 0.08]],
    start(q) {
      stage(q.side, 'rite')
      if (mage) q.B.h.anim.cut()
      staging.rite = rite
      q.body('b').group.visible = true
    },
    stop(q) {
      fx(q)?.clear?.()
      unstage()
      q.body('b').group.visible = true
      q.world.fx.rain?.(false)
      const u = q.world.post?.u
      u?.uStill?.value.set(0, 0, 0, 0)
      u?.uSplit?.value.set(0, 0, 0, 0)
    },
    fix(q, t) {
      if (t < AWAY)
        q.A.look(
          t < LIFT ? [X, 1.6, 0] : add(hangAt(Math.min(t, FIST), stand), [0, 0.4, 0]),
          0.4 * smooth(4, STOP, t) * (1 - smooth(SHUT, BOOM, t)),
          35,
        )
      if (t < LIFT || t > BREAK + 12) return
      const at = hangAt(t, stand),
        k = smooth(LIFT, LIFT + 18, t),
        [lean, side] = sway(t)
      q.B.hang('root', at, [0, 0, 0], k)
      if (mage) mageTurn(q.B, t, k)
      const pivot = q.B.at('root')
      if (lean) q.B.swing([0, 0, 1], -lean * k, pivot)
      if (side) q.B.swing([1, 0, 0], side * k, pivot)
      const first = BEATS[0].at
      struggle(q.B, t, smooth(LIFT + 4, LIFT + 30, t) * (1 - smooth(first - 8, first, t)))
      reel(q.B, t)
      dangle(q.B, t, 0.85 * smooth(first - 8, first, t))
      spread(q.B, t, 0.8 * smooth(first - 12, first - 2, t) * (1 - 0.6 * smooth(BEATS[5].at, BEATS[5].at + 8, t)))
    },
    each(q, t, real) {
      rite.t = t
      rite.shell = smooth(FIST - 2, BREAK - 4, t)
      rite.broken = t >= BREAK
      rite.well = q.w(wellAt(t))
      staging.clock = t
      staging.glow = t < BOOM ? smooth(4, STOP, t) : 1 - 0.6 * smooth(BOOM, END, t)
      q.body('b').group.visible = t < BREAK
      fill(q, t)
      const u = q.world.post?.u
      if (!u?.uStill) return
      const still = smooth(STOP - 4, STOP + 10, t) * (1 - smooth(BOOM + 4, AWAY + 10, t))
      split *= Math.exp(-real * 4)
      rays *= Math.exp(-real * 5)
      u.uStill.value.set(0, 0, rays < 0.01 ? 0 : rays * still, q.real * 3)
      u.uSplit.value.set(split < 0.01 ? 0 : split, 0.3 + split * 1.0, 0.2 + split * 0.6, seed)
      u.uSplitAt.value.set(...q.world.director.toScreen(...q.w(splitAt)))
    },
    shots: [
      [
        0,
        ({ u, r }) => {
          const h: Vec3 = [0.08, 1.6, 0.05]
          return {
            ...tall(
              s,
              go(
                cam(add(h, [0.9, -0.6, 2.9]), add(h, [0.3, -0.45, 0]), 38, -4, h),
                cam(add(h, [0.75, -0.5, 2.5]), add(h, [0.35, -0.38, 0]), 36, -2, h),
                ease(u) + r * 0.01,
              ),
              1.5,
              add(h, [0.25, -0.4, 0]),
            ),
            lamp: 0.9,
          }
        },
      ],
      [
        OPEN - 4,
        ({ t }) => ({
          ...flow(
            [
              [OPEN - 4, cam([0.9, 1.0, 4.7], [1.5, 1.4, -0.3], 40, -2)],
              [HANG, cam([1.15, 0.9, 4.8], [1.65, 1.55, -0.3], 40, 1)],
              [COMBO, cam([1.3, 0.95, 4.7], [1.7, 1.5, -0.3], 40, 1.5)],
            ],
            t,
          ),
          focus: [X * 0.6, 1.5, -0.2],
          lamp: 1.1,
          open: 1.2,
        }),
        'both',
      ],
      [COMBO, shot(orbit(C, -6, -6, 3.7, 40, -4), orbit(C, 2, -4, 3.5, 40, -2), 1, ease, [X - 0.3, 1.5, 0])],
      [
        BEATS[3].at - 11,
        shot(orbit([X + 0.75, 1.6, 0], 6, 2, 4.0, 40, 4), orbit([X + 0.75, 1.6, 0], 0, 3, 3.9, 40, 2), 1, ease, [
          X + 0.6,
          1.5,
          0,
        ]),
      ],
      [
        BEATS[5].at - 13,
        shot(orbit([X + 0.75, 1.55, 0], -2, -10, 3.9, 42, 5), orbit([X + 0.75, 1.6, 0], -6, -8, 3.7, 42, 3), 1, ease, [
          X + 0.6,
          1.5,
          0,
        ]),
      ],
      [
        WIND,
        ({ u, r, mem }) => {
          const h = (mem.h ||= s.p('a', 'head', [0.04, 0.05, 0])),
            at = add(h, [0.3, -0.12, 0.1])
          return {
            ...tall(
              s,
              go(
                cam(add(at, [0.3, -0.35, 2.0]), at, 31, 3, add(h, [0.5, -0.05, 0.15])),
                cam(add(at, [0.25, -0.3, 1.8]), at, 30, 1.5, add(h, [0.5, -0.05, 0.15])),
                out(u) + r * 0.01,
              ),
              1.6,
              at,
            ),
            lamp: 0.35,
          }
        },
      ],
      [CUT, shot(orbit(W, -4, -4, 4.5, 40, 2), orbit(W, 2, -2, 4.2, 40, 0), 0.8)],
      [
        BOOM,
        shot(
          cam([0.9, 1.05, 4.8], [1.3, 1.4, -0.3], 40, -3),
          cam([0.85, 1.1, 5.2], [1.25, 1.35, -0.3], 40, 0),
          1.0,
          out,
          [1.5, 1.5, -0.3],
        ),
      ],
      [
        AWAY,
        ({ u, r }) => {
          const h = s.p('a', 'root')
          const at: Vec3 = [h[0] * 0.8, 1.1, h[2] * 0.8]
          return {
            ...high(
              s,
              go(
                cam(add(at, [-1.7, -0.3, 4.0]), at, 38, 0),
                cam(add(at, [-1.5, -0.2, 3.7]), at, 38, 0),
                ease(u) + r * 0.01,
              ),
              cam(add(at, [-1.8, -0.2, 4.6]), add(at, [0, -0.5, 0]), 44),
            ),
            lamp: 0.9,
          }
        },
      ],
    ],
    grade: [
      [0, { sat: 0.95, con: 1.06, vig: 0.42 }],
      [STOP, { sat: 0.9, con: 1.08, vig: 0.46 }],
      [OPEN, { exp: 1, sat: 0.95, con: 1.1, vig: 0.55 }],
      [COMBO, { exp: 1, sat: 1, con: 1.1, vig: 0.52 }],
      [FIST, { exp: 1, sat: 1, con: 1.12, vig: 0.56 }],
      [SHUT, { exp: 0.9, sat: 0.85, con: 1.12, vig: 0.65 }],
      [BOOM - 1, { exp: 0.9, sat: 0.85, con: 1.12, vig: 0.65 }],
      [BOOM, { exp: 1, sat: 1.05, con: 1.1, vig: 0.5, flash: 0, zoom: 0.08 }, 'cut'],
      [BOOM + 12, { exp: 1.02, sat: 1.05, con: 1.08, vig: 0.42, flash: 0, zoom: 0 }],
      [END, { sat: 1.05, con: 1.06, vig: 0.4 }],
    ],
    cues,
  }
}
