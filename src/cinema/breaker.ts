import { classic } from './scene.ts'
import { X, K, ON, CUT, LET, LAND, BOOT, PLATE, tracks } from './breaker_tracks.ts'
import type { Scene, SceneSpec } from './scene.ts'
import type { Stand } from './machines.ts'
import { cam, go, ease, out, into, wide } from './shots.ts'
import { smooth, add, mix3, clamp } from '../math.ts'
import { Hammer, Pedal, stand, clearing } from './machines.ts'
import { piecesOf } from './pieces.ts'

const UP = 1.66
const COLLAR = [0.045, 0.095, 0],
  THIGH = [0.07, -0.33, 0],
  HALL = { at: [3.15, -0.45, -7.5], drop: 1.55 }

function hammerOf(q: Scene) {
  const real = q.world.stage.props?.hammer
  if (Array.isArray(real?.at))
    return {
      at: real.at,
      lift: () => real.lift(),
      drop: () => real.drop() * 60,
      get height() {
        return real.height
      },
      update() {},
      own: null,
    }
  const h = (q.kit.hammer ||= new Hammer({ anvil: UP, top: HALL.drop })),
    at = [HALL.at[0], UP, HALL.at[2]]
  let wait = -1
  return {
    at,
    own: h,
    lift() {
      h.raise(1)
    },
    drop() {
      wait = 0.28
      return (0.28 + Math.sqrt((2 * h.top) / 26)) * 60
    },
    get height() {
      return h.y / h.top
    },
    update(dt: number, stop = 0) {
      if (wait > 0 && (wait -= dt) <= 0) h.drop()
      h.update(dt, stop)
    },
  }
}

export function breaker(s: Scene): SceneSpec {
  const kit = s.kit,
    pedal = (kit.pedal ||= new Pedal()),
    P = piecesOf(s.B.h),
    gore = s.gore,
    ham = hammerOf(s)
  let room: Stand | null = null,
    blow = 1e9,
    gone = false,
    back = () => {}
  const hot = () => [0, UP + 0.02, ham.at[2]]
  return {
    len: 372,
    stay: true,
    near: X,
    room: [-0.6, 2.0],
    enter: 0.45,
    leave: 0.5,
    melt: 10,
    wide: true,
    moveAt: CUT,
    stand: () => ham.at[0],
    ...tracks(),
    pace: [
      [0, 1],
      [22, 0.9],
      [31, 0.8],
      [42, 0.5],
      [50, 0.3],
      [64, 0.32],
      [76, 0.8],
      [88, 1],
      [92, 0.5],
      [104, 0.9],
      [118, 1],
      [122, 0.5],
      [134, 0.9],
      [146, 1],
      [150, 0.5],
      [160, 1],
      [CUT, 0.95],
      [196, 0.8],
      [LET, 0.8],
      [212, 0.6],
      [226, 0.6],
      [LAND, 0.9],
      [240, 0.7],
      [254, 0.7],
      [262, 0.55],
      [BOOT, 0.6],
      [278, 0.8],
      [290, 0.45],
      [302, 0.4],
      [312, 0.45],
      [326, 0.8],
      [340, 1],
    ],
    holds: [
      [ON[0] + 0.5, 0.52],
      [ON[1] + 0.5, 0.46],
      [ON[2] + 0.5, 0.5],
    ],
    grade: [
      [0, {}],
      [40, { con: 1.08, vig: 0.4 }],
      [86, { con: 1.1, vig: 0.46, sat: 0.92 }],
      [150, { con: 1.1, vig: 0.46, sat: 0.92 }],
      [CUT, { con: 1.08, vig: 0.38 }],
      [440, { con: 1.08, vig: 0.42 }],
    ],
    start: (q) => {
      P.off()
      classic(q.B.h)
        .body.look?.preload?.()
        .catch((e: unknown) => console.warn('Could not fit skeleton', e))
      ham.lift()
      q.feel('a', 'effort', 0.4)
      q.feel('b', 'pain', 0.6)
    },
    stop: (q) => {
      back()
      P.off()
      pedal.group.visible = false
      room?.off()
      room = null
      q.body('b').group.visible = true
      if (ham.own) ham.own.group.visible = false
      q.xray('b', 0)
    },
    cues: [
      [
        22,
        (q: Scene) => {
          q.cue('whip', 0.8)
          q.feel('a', 'effort', 1)
        },
      ],
      [
        30,
        (q: Scene) => {
          q.kick(0.7)
          q.dust([0.4, 0, 0.1], 0.5)
        },
      ],
      [46, (q) => q.cue('silence', 0, { time: 0.7 })],
      [80, (q) => q.cue('whip', 0.6)],
      [ON[0], (q) => bone(q, 0, 'spine', [K, 0.62, 0.05])],
      [ON[1], (q) => bone(q, 1, 'chest', [K + 0.28, 0.72, 0.05])],
      [ON[2], (q) => bone(q, 2, 'foreR', q.p('b', 'foreR', [0, -0.1, 0]))],
      [
        CUT,
        (q: Scene) => {
          back = clearing(q.world, [ham.at[0] - 1.35, ham.at[0] + 1.3], [-7, -5])
          room = stand(q, [pedal, ...(ham.own ? [ham.own] : [])])
          pedal.group.position.set(PLATE[0], 0, PLATE[1])
          pedal.group.rotation.y = Math.PI
          pedal.press(0)
          if (ham.own) ham.own.group.position.set(0, 0, ham.at[2])
          q.feel('a', 'effort', 1)
        },
      ],
      [200, (q) => q.cue('whip', 0)],
      [
        LAND,
        (q: Scene) => {
          const p = hot()
          q.cue('boom', 0)
          q.hit([0, UP + 0.1, p[2] + 0.5], 'solid', 0.8)
          q.sparks(p, [0, 0.8, 1], 1.6, 0.5)
          q.sparks(p, [0.9, 0.5, 0.3], 1, 0.4)
          q.sparks(p, [-0.9, 0.5, 0.3], 1, 0.4)
          q.world.fx.steam?.(q.w(p), [0, 1, 0.2], { amount: 1, seconds: 1.6, size: 1 })
          q.kick(0.9)
          q.feel('b', 'pain', 1)
        },
      ],
      [256, (q) => q.cue('rise', 0)],
      [
        BOOT,
        (q: Scene) => {
          q.cue('latch', PLATE[0])
          q.dust([PLATE[0], 0, PLATE[1]], 0.35)
          q.kick(0.35)
          blow = q.t + ham.drop()
          q.feel('b', 'fear', 1)
        },
      ],
    ],
    each(q, t: number) {
      if (room) room.place()
      if (t > CUT) pedal.press(smooth(BOOT - 1.5, BOOT, t) * (1 - smooth(352, 364, t)))
      ham.update(q.dt)
      for (const [i, b] of ['waist', 'chest', 'foreR'].entries())
        if (t > ON[i] - 5 && t < ON[i] + 14) {
          q.xray('b', smooth(ON[i] - 4, ON[i] - 0.5, t) * smooth(ON[i] + 11, ON[i] + 3, t), b)
        }
      if (t > ON[2] + 14 && t < ON[2] + 17) q.xray('b', 0)
      if (!gone && t >= blow) {
        gone = true
        crushed(q)
      }
      if (gone) P.step(q.dt, { hold: ['hips', 'chestR', 'chestL'], floor: HALL.at[1], gravity: 9.8 })
    },
    fix(q, t: number) {
      const { A, B } = q,
        on = (a: number, b: number, c: number, d: number) => smooth(a, b, t) * (1 - smooth(c, d, t))
      const grab = on(8, 14, 30.5, 34)
      if (grab > 0) {
        if (t > 20) {
          const m = mix3(A.at('handL', [0, -0.09, 0.02]), A.at('handR', [0, -0.09, -0.02]), 0.5)
          B.hang('waist', add(m, [0.02, 0, 0]), [0.02, 0.12, 0], smooth(20, 26, t) * (1 - smooth(30, 34, t)))
        }
        A.hand('L', B.at('waist', [0.03, 0.12, -0.145]), { k: grab })
        A.hand('R', B.at('waist', [0.03, 0.12, 0.145]), { k: grab })
      }
      const knee = add(A.at('shinR', [0, 0, 0]), [0, 0.072, 0.0]),
        hold = on(78, 81, 86, 88),
        lie = on(86, 88, 158, 166)
      if (hold > 0)
        B.span(
          ['chest', COLLAR, A.at('handL', [0, -0.09, 0.03])],
          ['thighR', THIGH, A.at('handR', [0, -0.09, -0.03])],
          hold,
        )
      if (lie > 0) B.hang('waist', knee, [-0.088, 0.03, 0], lie)
      if (t >= CUT) B.swing([0, 1, 0], Math.PI * (1 + 0.5 * smooth(LET - 1, LAND + 1, t)), B.at('waist'))
      const lift = on(158, 170, LET - 0.5, LET + 1.5)
      if (lift > 0)
        B.span(
          ['chest', [-0.09, 0.06, 0], A.at('handL', [0, -0.09, 0.03])],
          ['thighR', [-0.08, -0.22, 0], A.at('handR', [0, -0.09, -0.03])],
          lift,
        )
      A.hand('L', B.at('chest', COLLAR), { k: on(78, 82, 100, 107) + on(116, 118, 128, 133) })
      A.hand('R', B.at('thighR', THIGH), { k: on(78, 82, 89, 94) })
      A.hand('R', B.at('chest', [0.085, -0.05, 0.06]), { k: on(113, 118, 121, 127), off: [0, -0.11, 0] })
      const arm = on(130, 138, 148, 156)
      if (arm > 0) {
        const w = [K + 0.3 - 0.05 * smooth(141, 145, t), 0.97, 0.07]
        B.hand('R', w, { k: arm })
        if (t > 144) B.bend('foreR', [0, 0, 1], -1.15 * smooth(144.4, 146, t) * (1 - smooth(150, 160, t) * 0.5))
        A.hand('R', B.at('handR', [0, -0.03, 0]), { lean: 26, k: on(131, 137, 144.6, 148), off: [0, -0.08, -0.03] })
        A.hand('L', B.at('foreR', [0, 0.02, 0]), { k: on(131, 137, 145, 149), off: [0, -0.08, 0.03] })
      }
      if (lift > 0) {
        A.hand('L', B.at('chest', [-0.09, 0.06, 0]), { k: on(160, 170, LET - 2, LET + 2) })
        A.hand('R', B.at('thighR', [-0.08, -0.22, 0]), { lean: 10, k: on(160, 170, LET - 2, LET + 2) })
      }
      if (gone) P.still()
      else if (t >= LAND - 3)
        B.hang('waist', [0, UP + 0.015, ham.at[2] + 0.06], [-0.09, 0.05, 0], smooth(LAND - 3, LAND, t))
      if (t > 254 && t < 356)
        A.foot('R', [PLATE[0], pedal.leaf.position.y + 0.02, PLATE[1] + 0.1], {
          k: on(264, BOOT, 340, 352),
          off: [0.1, -0.085, 0],
          dir: [0, 0, -1],
        })
      if (t > 34 && t < 80) A.look(B.at('head'), 0.7, 40)
      if (t > CUT && t < 300) A.look(t < LET ? [0, 1.7, -7] : B.at('chest'), 0.6, 40)
    },
    shots: [
      [
        0,
        ({ u, s: q }) =>
          go(
            cam([-0.4, 1.1, 3.0], [0.62 + q.off * 0.5, 1.05, 0], 36, 0),
            cam([-0.3, 0.46, 1.95], [0.66 + q.off * 0.7, 1.1, 0], 48, -5),
            ease(u),
          ),
      ],
      [
        33,
        ({ u, r }) =>
          go(
            cam([1.04, 3.7, 0.92], [0.72, 1.3, -0.12], 46, -10),
            cam([0.4, 3.86, 0.6], [0.62, 1.2, -0.16], 44, 14),
            ease(clamp(u * 0.7 + r * 0.16)),
          ),
      ],
      [
        66,
        ({ u }) =>
          go(cam([1.25, 0.3, 1.85], [K, 1.72, -0.2], 50, 5), cam([1.05, 0.34, 1.75], [K, 0.92, -0.1], 48, -2), into(u)),
      ],
      [
        87,
        ({ r }) =>
          go(
            cam([K + 0.22, 0.7, 2.42], [K + 0.2, 0.86, 0], 38, -4),
            cam([K + 0.62, 0.56, 1.72], [K + 0.26, 0.82, 0], 37, 2),
            out(r / 1.3),
          ),
      ],
      [
        101,
        ({ u, r }) =>
          go(
            cam([K + 1.18, 0.62, 1.1], [K + 0.16, 0.96, -0.12], 46, 6),
            cam([K + 1.02, 0.6, 0.98], [K + 0.22, 0.84, -0.05], 42, 3),
            ease(clamp(u * 0.8 + r * 0.1)),
          ),
      ],
      [
        127,
        ({ r }) =>
          go(
            cam([K + 1.42, 0.84, 1.32], [K + 0.24, 1.0, 0], 43, -5),
            cam([K + 1.36, 0.92, 1.06], [K + 0.28, 1.02, 0], 42, 3),
            out(r / 1.5),
          ),
      ],
      [
        153,
        ({ u }) =>
          go(
            cam([K + 0.9, 0.34, 2.0], [K, 0.92, -0.2], 46, 4),
            cam([K + 0.7, 0.3, 2.1], [K, 1.3, -0.2], 48, 0),
            ease(u),
          ),
      ],
      [
        CUT,
        ({ t }) =>
          go(
            cam([0.95, 0.52, 0.85], [0.12, 1.95, -3.6], 47, -3),
            cam([0.7, 0.6, 0.3], [0.05, 1.75, -4.6], 44, 1),
            smooth(CUT, LAND + 6, t),
          ),
      ],
      [
        LAND + 7,
        ({ r }) =>
          go(
            cam([1.18, 2.06, -5.55], [0.02, 1.82, -7.05], 40, 7),
            cam([0.86, 1.98, -5.62], [0.02, 1.86, -7.0], 38, 2),
            out(r / 1.2),
          ),
      ],
      [
        255,
        ({ u, r }) =>
          go(
            cam([0.04, 0.19, -2.92], [-0.31, 0.46, -5.4], 54, 4, [PLATE[0], 0.15, PLATE[1]]),
            cam([0.0, 0.16, -3.02], [-0.31, 0.42, -5.4], 52, 2, [PLATE[0], 0.15, PLATE[1]]),
            ease(clamp(u * 0.6 + r * 0.25)),
          ),
      ],
      [
        279,
        ({ t }) =>
          go(
            cam([0.34, 1.78, -5.98], [0, 2.52, -7.45], 58, -8),
            cam([0.28, 1.76, -6.08], [0, 2.26, -7.45], 60, 4),
            smooth(279, 305, t),
          ),
      ],
      [
        301,
        ({ r }) =>
          go(
            cam([0.94, 1.24, -2.55], [-0.06, 1.6, -7.5], 33, 3),
            cam([0.86, 1.14, -2.3], [-0.1, 1.54, -7.5], 35, 0),
            out(r / 1.6),
          ),
      ],
      [
        338,
        (k) => {
          const h = (k.mem.h ||= k.s.p('a', 'head', [0, 0, 0])),
            n = wide(k.s)
          return go(
            cam([0.42, 1.3, -1.42 + 0.9 * (1 - n)], add(h, [0.26 * n, -0.1, -0.4]), 40, 0, h),
            cam([0.3, 1.34, -1.62 + 0.9 * (1 - n)], add(h, [0.24 * n, -0.06, -0.4]), 39, -1, h),
            out(k.r / 4),
          )
        },
      ],
    ],
  }
  function bone(q: Scene, i: number, name: string, at: number[]) {
    q.cue('snap', at[0])
    q.body('b').crack?.(name, 1)
    q.hit(at, 'solid', 0.6)
    q.sweat(at, [0.9, 0.5, 0.3], 0.5)
    q.world.stage.crowd?.('gasp', 0.9)
    if (gore && i) q.blood(at, [0.3, 0.7, 0.6], 0.5)
    q.kick(i === 0 ? 1 : 0.7)
    q.feel('b', 'pain', 1)
    if (i === 0) q.dust([K, 0, 0.2], 0.8)
  }
  function crushed(q: Scene) {
    const at = hot(),
      z = ham.at[2]
    q.cue('press', 0)
    const velocities: Record<string, number[]> = {
      head: [0.25, 1.6, 3.4],
      armR: [1.9, 2.0, 1.2],
      foreR: [2.4, 2.8, 1.6],
      armL: [-1.9, 1.8, 1.0],
      handL: [-2.8, 2.9, 1.4],
      legR: [0.7, 1.4, -2.0],
      legL: [-0.7, 1.2, -2.0],
      shinR: [0.9, 1.0, -2.2],
      shinL: [-1, 1, -2.2],
    }
    P.split((n: string) => q.way(velocities[n] || [0, 0, 0]), 9)
    P.look({ meat: gore ? 1 : 0 })
    P.hide(['hips', 'chestR', 'chestL'])
    for (const d of [
      [0, 0.5, 1],
      [0.9, 0.45, 0.5],
      [-0.9, 0.45, 0.5],
      [0.5, 1, 0.4],
      [-0.5, 1, 0.4],
    ]) {
      q.sparks([d[0] * 0.4, UP + 0.04, z + 0.4], d, 2.4, 0.7)
      if (gore) q.blood([d[0] * 0.4, UP + 0.05, z + 0.45], d, 1.4)
    }
    q.hit([0, UP + 0.1, z + 0.55], 'crush', 1.2)
    q.slam([0, 0, z], 1.4)
    q.dust([-0.8, 0, z + 2.4], 1)
    q.dust([0.8, 0, z + 2.4], 1)
    q.world.fx.steam?.(q.w(at), [0, 0.6, 1], { amount: 1.2, seconds: 2.4, size: 1.4 })
    q.kick(1.6)
  }
}
