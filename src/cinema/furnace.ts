import type { Vec3 } from '../math.ts'
import { classic } from './scene.ts'
interface Grasp {
  e: number
  old: Vec3
  at: Vec3
  told: boolean
}
import { X, DRAG, FIRE, LETGO, OUT, BOOT, GLASS, CAST, COLD, RING, RING2, FLICK, tracks } from './furnace_tracks.ts'
import type { Scene, SceneSpec } from './scene.ts'
import type { Stand } from './machines.ts'
import { cam, go, ease, out, follow, wide } from './shots.ts'
import { lerp, smooth, add, sub, mix3, len, clamp, RAD } from '../math.ts'
import { Chain, swingChain, wrappedChain } from './props.ts'
import { Porthole, Crane, stand, clearing } from './machines.ts'
import { piecesOf } from './pieces.ts'

const AT = [5.5, 1.75, -9.6],
  TURN = -24,
  LOW = -0.45,
  DECK = 0.35,
  PIN = 'shinR'
const BEATS = [
  [256, -0.12, 0.06, 0.22, 0],
  [262, 0.12, 0.09, -0.18, 1],
  [270, -0.07, 0.13, 0.05, 0],
  [275, 0.14, -0.01, -0.3, 1],
  [285, -0.13, -0.02, 0.28, 0],
  [299, 0.05, 0.05, -0.08, 1],
]

export function furnace(s: Scene): SceneSpec {
  const kit = s.kit,
    chain = (kit.chain ||= new Chain(s.world.scene, { links: 88, size: 0.062, wire: 0.0092 })),
    port = (kit.port ||= new Porthole(0.3)),
    flask = (kit.flask ||= new Crane()),
    P = piecesOf(s.B.h),
    gore = s.gore,
    big = s.foe === 'mako' ? 1.12 : 1,
    props = s.world.stage.props || {},
    oven = Number.isFinite(props.furnace?.at?.x) ? props.furnace : null,
    crane = Number.isFinite(props.crane?.hook?.x) ? props.crane : null
  chain.hide()
  chain.mesh.material.color.set(0x9a968e)
  let room: Stand | null = null,
    back = () => {},
    shut = false,
    burst = false,
    beat = 0,
    leaf = null
  const claw: Partial<Record<string, Grasp>> = {}
  const Y = TURN * s.face,
    c = Math.cos(Y * RAD),
    n = Math.sin(Y * RAD),
    at = (u: number, y: number, v: number): Vec3 => [u * c + v * n, y, AT[2] - u * n + v * c],
    ga = (u: number, v: number, h: number) => {
      const p = at(u, 0, v)
      return [p[0], p[2], h - Y]
    },
    gb = (u: number, v: number, h: number) => {
      const p = at(u, 0, v)
      return [p[0], p[2], h + Y]
    },
    right = [c, 0, -n],
    free = (u: number, y: number, v: number) => at(u * s.face, y, v)
  const track = (k: number) => [-0.2 + 0.1 * Math.sin(k * 3), -0.95 - 2.55 * k],
    pull = (t: number) => clamp((t - DRAG) / 88),
    HOOK = [1.0, 0, -0.6],
    OUTSIDE = [0.26, 0, 0.26],
    UP = 2.33 * big,
    DOWN = 0.27,
    rise = (t: number) => lerp(0.53, UP, ease((t - CAST) / 62)) - DOWN * ease((t - 440) / 26)
  const hook = (q: Scene) => {
    if (crane) return [(crane.hook.x - q.x) * q.face, crane.hook.y - 0.13, crane.hook.z]
    const k = ease((q.t - 392) / 56)
    return [lerp(HOOK[0], OUTSIDE[0], k), rise(q.t) - 0.13, lerp(HOOK[2], OUTSIDE[2], k)]
  }
  const RX = 0.066,
    RZ = 0.066,
    TURNS = 2.4,
    ROUND = Math.PI * 2 * RX,
    wrap = (q: Scene, u: number) => {
      const a = (60 + 360 * u) * RAD
      return q.B.at(PIN, [Math.cos(a) * RX - 0.004, -0.3 * big - u * 0.02, Math.sin(a) * RZ])
    }
  function links(q: Scene, t: number) {
    const hand = q.A.at('handR', [0, -0.09, -0.02])
    let fn, long: number
    if (t >= CAST) {
      const h = hook(q),
        w = mix3(q.B.at('handR', [0, 0.02, 0]), q.B.at('handL', [0, 0.02, 0]), 0.5),
        T = 0.1
      long = T + 1.5
      fn = (x: number) => {
        if (x < T) return mix3(h, add(w, [0, 0.06, 0]), x / T)
        const u = (x - T) / 0.52,
          a = u * Math.PI * 2
        return add(w, [Math.cos(a) * 0.085, 0.05 - u * 0.035, Math.sin(a) * 0.062])
      }
    } else if (t < 9) {
      const a = (-100 - Math.max(0, t) ** 1.4 * 11) * RAD,
        o = smooth(0, 7, t)
      long = 0.15 + 1.1 * o
      fn = swingChain(hand, a, 0.6, o)
    } else {
      const first = wrap(q, 0),
        D = len(sub(first, hand)),
        fly = smooth(9, 16, t),
        round = clamp((t - 15) / 5),
        loose = (1 - smooth(15, 21, t)) * 0.22,
        F = Math.max(D, D + (t > 24 ? 0.1 : 0)),
        sag = t > FIRE ? 0 : 0.3 * Math.sqrt(Math.max(0, F * F - D * D))
      long = F * lerp(0.5, 1, fly) + round * ROUND * TURNS
      fn = wrappedChain(
        hand,
        first,
        F,
        ROUND,
        (u) => wrap(q, u),
        (p, u, e) => {
          return [
            p[0],
            Math.max(
              0.03,
              p[1] + Math.sin(u * 9 - t * 0.9) * loose * e - sag * e + Math.sin(u * 23 + t * 2.3) * 0.012 * e,
            ),
            p[2] + Math.cos(u * 7 - t * 0.7) * loose * 0.6 * e,
          ]
        },
      )
    }
    chain.along((x: number) => q.w(fn(x)), long)
    classic(q.A.h).body.chain?.(false)
  }
  return {
    len: 576,
    stay: true,
    near: X,
    room: [-0.8, 1.9],
    enter: 0.45,
    leave: 0.5,
    melt: 10,
    wide: true,
    moveAt: FIRE,
    stand: () => AT[0],
    ...tracks(ga, gb, big, HOOK, track),
    pace: [
      [0, 1],
      [15, 0.8],
      [24, 0.9],
      [31, 0.6],
      [36, 1],
      [DRAG, 0.95],
      [FIRE - 1, 1],
      [FIRE, 0.7],
      [165, 0.62],
      [180, 1],
      [LETGO, 0.7],
      [OUT - 1, 0.55],
      [OUT, 0.9],
      [BOOT - 2, 1],
      [BOOT + 1, 0.5],
      [228, 1],
      [GLASS, 0.95],
      [CAST - 1, 0.85],
      [CAST, 1],
      [COLD, 1],
      [RING, 0.9],
      [RING2 - 6, 0.9],
      [RING2 + 3, 0.7],
      [516, 0.75],
      [FLICK, 0.8],
      [FLICK + 3, 0.32],
      [550, 0.4],
      [568, 1],
    ],
    holds: [
      [32.4, 0.06],
      [BOOT + 0.4, 0.12],
      [RING + 0.3, 0.05],
      [RING2 + 0.3, 0.08],
    ],
    grade: [
      [0, {}],
      [DRAG, { con: 1.08, vig: 0.42 }],
      [FIRE - 1, { con: 1.08, vig: 0.42 }],
      [FIRE, { exp: 0.64, con: 1.1, vig: 0.36, sat: 1.1 }, 'cut'],
      [228, { exp: 0.88, con: 1.09, vig: 0.4, sat: 1.1 }, 'cut'],
      [GLASS, { con: 1.12, vig: 0.46 }, 'cut'],
      [CAST, { con: 1.06, vig: 0.36 }],
      [600, { con: 1.06, vig: 0.38 }],
    ],
    start: (q) => {
      P.off()
      q.feel('a', 'effort', 0.3)
      q.feel('b', 'pain', 0.6)
      oven?.door(0.8, 2.4)
      oven?.heat(0.8)
    },
    stop: (q) => {
      back()
      P.off()
      chain.hide()
      classic(q.A.h).body.chain?.(true)
      port.group.removeFromParent()
      port.group.visible = false
      q.body('b').group.visible = true
      q.body('b').burn?.(0)
      room?.off()
      room = null
      oven?.door(0.35, 2)
      oven?.heat(0)
      crane?.park?.(3)
    },
    cues: [
      [4, (q) => q.cue('chain', 0)],
      [10, (q) => q.cue('whip', 0)],
      [
        16,
        (q: Scene) => {
          q.cue('hook', X)
          const p = q.p('b', PIN, [0, -0.3, 0])
          q.sparks(p, [-0.4, 0.6, 0.5], 0.8, 0.2)
          q.kick(0.35)
        },
      ],
      [
        24,
        (q: Scene) => {
          q.cue('hook', X)
          q.feel('b', 'fear', 1)
          q.kick(0.4)
        },
      ],
      [
        32,
        (q: Scene) => {
          q.cue('boom', X)
          q.hit(q.p('b', 'chest', [-0.1, 0, 0]), 'solid', 0.8)
          q.slam([X, 0, 0], 0.8)
          q.dust([X + 0.3, 0, 0.1], 0.9)
          q.feel('b', 'pain', 1)
        },
      ],
      [
        DRAG,
        (q: Scene) => {
          q.cue('drag', 0)
          q.feel('b', 'fear', 1)
          q.feel('a', 'neutral', 1)
          back = clearing(q.world, [2.4, 8.9], [-7, -5])
        },
      ],
      [
        FIRE,
        (q: Scene) => {
          chain.hide()
          q.world.fx.fire?.(q.w(at(-0.75, 0.74, -0.75)), { size: 0.8, seconds: 1.6, power: 1.1 })
          q.world.fx.fire?.(q.w(at(0.95, 0.74, -0.9)), { size: 0.9, seconds: 1.6, power: 1.2 })
          q.cue('blaze', 0)
          q.feel('a', 'effort', 0.6)
          crane?.move(HOOK[0] * q.face, 0.53, HOOK[2], 2.4)
        },
      ],
      [
        178,
        (q: Scene) => {
          q.cue('whip', 0)
          q.feel('a', 'effort', 1)
          q.feel('b', 'fear', 1)
        },
      ],
      [
        OUT,
        (q: Scene) => {
          q.cue('blaze', 0)
          q.kick(0.7)
          q.world.fx.fire?.(q.w(at(-0.35, 0.86, 0.02)), { size: 1.3, seconds: 1.3, power: 1.5 })
          q.world.fx.fire?.(q.w(at(0.45, 0.86, -0.1)), { size: 1.2, seconds: 1.2, power: 1.4 })
          q.sparks(at(0, 1.1, 0.3), [n, 0.7, c], 2, 0.5)
          q.body('b').burn?.(0.5, {})
          q.feel('b', 'pain', 1)
        },
      ],
      [
        BOOT,
        (q: Scene) => {
          const p = q.p('b', 'head', [0.05, 0.05, 0])
          q.cue('boom', 0)
          q.hit(p, 'solid', 0.9)
          q.sparks(p, [-0.2, 0.7, -0.4], 1.4, 0.3)
          if (gore) q.blood(p, [0.3, 0.7, 0.5], 0.8)
          q.kick(0.9)
        },
      ],
      [BOOT + 1, () => oven?.door(0, 0.2)],
      [BOOT + 14, (q) => slam(q)],
      [
        GLASS,
        (q: Scene) => {
          q.cue('fists', 0)
          q.body('b').group.visible = false
          leaf = q.world.stage.group?.getObjectByName?.('furnace_door') || null
          if (leaf?.isObject3D) {
            port.group.position.set(0, -0.28, 0.392)
            port.group.rotation.set(0, 0, 0)
            port.group.scale.set(q.face, 1, 1)
            leaf.add(port.group)
          }
          port.group.visible = true
          q.feel('a', 'neutral', 1)
        },
      ],
      [312, (q) => q.cue('silence', 0, { time: 0.8 })],
      [
        CAST,
        (q: Scene) => {
          chain.hide()
          port.group.removeFromParent()
          port.group.visible = false
          q.x = 0
          q.body('b').group.visible = true
          q.body('b').burn?.(0)
          P.show(true, 'steel')
          P.look({ steel: 1, heat: 1 })
          room = stand(q, [flask])
          flask.group.position.set(HOOK[0], 0, HOOK[2])
          flask.hook.visible = !crane
          crane?.move(HOOK[0] * q.face, UP, HOOK[2], 1.15)
          q.cue('crane', HOOK[0])
          q.world.fx.steam?.(q.w([HOOK[0], 0.35, HOOK[2]]), [0, 1, 0.2], { amount: 0.35, seconds: 0.7, size: 0.7 })
        },
      ],
      [350, (q) => q.sparks([HOOK[0], 0.9, HOOK[2] + 0.1], [0, -0.3, 1], 1, 0.8)],
      [
        392,
        (q: Scene) => {
          q.cue('crane', HOOK[0])
          crane?.move(OUTSIDE[0] * q.face, UP, OUTSIDE[2], 0.95)
        },
      ],
      [441, () => crane?.move(OUTSIDE[0] * s.face, UP - DOWN, OUTSIDE[2], 0.42)],
      [RING, (q) => ring(q, 0.8)],
      [RING2, (q) => ring(q, 1.2)],
      [RING2 + 4, (q) => q.cue('grind', HOOK[0])],
      [
        FLICK,
        (q: Scene) => {
          q.cue('bell', HOOK[0])
        },
      ],
      [FLICK + 2, (q) => breaks(q)],
    ],
    each(q, t: number, real) {
      if (room) room.place()
      port.update(real, 0.85 + 0.15 * Math.sin(q.real * 9) * Math.sin(q.real * 23))
      if (t >= GLASS && t < CAST) beats(q, t)
      if (t >= OUT && !shut && oven && oven.open < 0.03) slam(q)
      if (t >= CAST) {
        const hot = 1 - smooth(CAST + 24, COLD + 26, t),
          y = 0.33
        P.look({
          steel: 1,
          heat: burst
            ? 0
            : Math.max(hot * 0.62, 0.24 * smooth(RING2 + 2, RING2 + 14, t) * (1 - smooth(FLICK, FLICK + 30, t))),
        })
        if (!burst) P.edge(t < 402 ? [0, -1, 0] : null, -y)
        if (!crane) {
          const h = hook(q)
          flask.move(h[0] - HOOK[0], h[1] + 0.13, h[2] - HOOK[2])
        }
        if (!burst && t > RING2 + 2) {
          const k = smooth(RING2 + 3, 520, t)
          for (const [i, name] of P.names.entries()) P.cut(name, clamp(k * 1.5 - i * 0.04), 0.05)
        }
        if (burst) P.step(q.dt, { floor: 0, gravity: 9.8 })
      }
    },
    fix(q, t: number) {
      const { A, B } = q
      if (t < DRAG && t > 26)
        B.hang(
          PIN,
          mix3(B.at(PIN, [0, -0.3 * big, 0]), [0.62, 0.16, 0.04], 0.8 * smooth(26, 32, t)),
          [0, -0.3 * big, 0],
          smooth(42, 32, t) * 0.4,
        )
      if (t >= DRAG && t < FIRE) {
        const [x, z] = track(pull(t))
        B.swing([0, 1, 0], Math.PI / 2, B.at('waist'))
        B.shift(sub([x + 0.1 + 0.05 * Math.sin(t * 0.13), 0.1, z + 0.98], B.at(PIN, [0, -0.3 * big, 0])))
        for (const [i, h] of ['R', 'L'].entries()) {
          const T = 21,
            w = (t - DRAG) / T + i * 0.5,
            e = Math.floor(w),
            p = w - e,
            sh = B.at('arm' + h),
            previous = claw[h],
            me = (claw[h] =
              previous && previous.e === e
                ? previous
                : {
                    e,
                    old: previous?.at || add(sh, [i ? -0.05 : 0.05, 0, 0.3]),
                    at: [sh[0] + (i ? -0.1 : 0.1), 0.035, sh[2] + 0.16],
                    told: false,
                  })
          const up = smooth(0, 0.26, p),
            g = mix3(me.old, me.at, up)
          g[1] = 0.035 + Math.sin(Math.PI * clamp(p / 0.26)) * 0.13
          const gx = g[0] - sh[0],
            gz = g[2] - sh[2],
            far = Math.hypot(gx, gz),
            most = 0.4 * big
          if (far > most) {
            g[0] = sh[0] + (gx / far) * most
            g[2] = sh[2] + (gz / far) * most
          }
          B.hand(h, g, { dir: [i ? 0.05 : -0.05, -0.45, 1], palm: [0, -1, 0.1], pole: [i ? -1 : 1, 0.6, 0] })
          if (p > 0.55 && !me.told) {
            me.told = true
            q.sparks(add(me.at, [0, 0, 0.06]), [0, 0.5, 1], 0.35, 0.25)
          }
        }
        B.look(add(B.at('head'), [-0.12, 0.3, 1.2]), 0.9, 50)
        A.hand('R', A.at('chest', [-0.02, 0.16, 0.2]), { k: 0.9 })
        q.sparked = (q.sparked || 0) + q.dt
        if (q.sparked > 0.11) {
          q.sparked = 0
          q.sparks(
            mix3(A.at('handR'), B.at(PIN), 0.82).map((v, i) => (i === 1 ? 0.03 : v)),
            [0, 0.5, 0.8],
            0.3,
            0.1,
          )
        }
      }
      if (t >= FIRE && t < OUT) {
        const hold = A.at('handR', [0, -0.09, -0.02]),
          a =
            22 * Math.sin((t - FIRE) * 0.16) * (1 - smooth(FIRE, 168, t)) * 0.4 -
            38 * smooth(164, 177, t) +
            118 * smooth(177, LETGO, t) +
            30 * smooth(LETGO, OUT, t),
          fly = smooth(LETGO - 1, OUT + 2, t),
          way = add(mix3(hold, at(-0.78, 1.62, -1.9), fly), [0, 0.12 * Math.sin(Math.PI * fly), 0])

        if (t < LETGO) q.last = hold
        const pin = t < LETGO ? hold : mix3(q.last ?? hold, way, clamp((t - LETGO) / 3))
        B.hang('footR', pin, [0, 0.05, 0])
        B.swing(right, a * RAD, pin)
        if (t < 180) A.look(B.at('chest'), 0.5, 30)
      }
      if (t >= OUT && t < CAST) A.shift([0, oven && t < GLASS ? DECK : LOW, 0])
      if (t >= OUT && t < GLASS) {
        const inn = smooth(BOOT, 230, t)
        B.swing([0, 1, 0], Math.PI / 2 + Y * RAD, B.at('waist'))
        B.shift(
          sub(
            add(at(0.02, 0.9, lerp(-0.62, 0.02, smooth(OUT, 211, t)) - 1.4 * inn), [0, 0.16 * inn, 0]),
            B.at('chest', [0.1, 0, 0]),
          ),
        )
        const g = smooth(OUT + 2, 208, t) * (1 - smooth(BOOT, BOOT + 3, t))
        B.hand('R', at(0.26, 0.73, 0.14), { k: g, dir: [n, -0.5, c], palm: [0, -1, 0] })
        B.hand('L', at(-0.24, 0.73, 0.05), { k: g, dir: [n, -0.2, c], palm: [0, -1, 0] })
        if (t < BOOT + 1) q.kicked = B.at('head', [0.1, 0.07, 0])
        A.foot('R', q.kicked ?? B.at('head', [0.1, 0.07, 0]), {
          k: smooth(BOOT - 4, BOOT, t) * (1 - smooth(BOOT + 3, 231, t)),
          off: [0.02, -0.09, 0],
        })
        if (t < BOOT + 6) A.look(B.at('head'), 0.7, 40)
      }
      if (t >= GLASS && t < CAST)
        A.hand('L', at(-0.47, 1.46, 0.44), {
          k: 1 - smooth(303, 314, t),
          dir: [-0.3 * c, 1, 0.3 * n],
          palm: [-n, 0, -c],
        })
      if (t >= CAST) {
        const h = hook(q),
          shiver =
            Math.exp(-Math.max(0, t - RING) / 9) * (t > RING ? 1 : 0) +
            1.4 * Math.exp(-Math.max(0, t - RING2) / 12) * (t > RING2 ? 1 : 0)
        if (burst) P.still()
        else {
          B.hang('handR', h, [0, 0.0, -0.04])
          B.swing([0, 1, 0], 0.1 * Math.sin((t - CAST) * 0.022) + shiver * 0.012 * Math.sin(t * 2.9), h)
          B.swing(
            [0, 0, 1],
            0.035 * Math.sin((t - CAST) * 0.05) * Math.exp(-(t - CAST) / 130) + shiver * 0.008 * Math.sin(t * 3.7),
            h,
          )
        }
        const tap = Math.max(
          smooth(RING - 4, RING, t) * (1 - smooth(RING + 1, RING + 5, t)),
          smooth(RING2 - 4, RING2, t) * (1 - smooth(RING2 + 1, RING2 + 5, t)),
        )
        if (!burst) {
          A.hand('R', knock(q), { k: tap, off: [0, -0.115, 0], lean: 14 })
          A.hand('R', B.at('head', [0.128, 0.062, 0]), {
            lean: 20,
            k: smooth(506, 516, t) * (1 - smooth(FLICK + 1, FLICK + 8, t)),
            off: [0, -0.17, 0],
          })
          A.look(B.at('head'), 0.75 * smooth(COLD, COLD + 20, t), 45)
        }
      }
      if (t < FIRE || (t >= CAST && !burst)) links(q, t)
      else {
        chain.hide()
        classic(q.A.h).body.chain?.(true)
      }
    },
    shots: [
      [
        0,
        ({ u, s: q }) =>
          go(
            cam([-0.55, 0.95, 3.0], [0.62 + q.off * 0.5, 1.0, 0], 37, 0),
            cam([0.05, 0.34, 2.15], [0.66 + q.off * 0.8, 0.62, 0], 46, -4),
            ease(u),
          ),
      ],
      [
        24,
        ({ u, r }) =>
          go(
            cam([1.95, 0.26, 1.55], [0.62, 0.52, 0], 46, 5),
            cam([2.05, 0.2, 1.35], [0.58, 0.4, 0], 47, 1),
            out(r / 0.9 + u * 0.1),
          ),
      ],
      [
        DRAG,
        (k) => {
          const h = follow(k, 'h', k.s.p('b', 'head', [0, 0.08, 0]), 9)
          return go(
            cam(add(h, [0.34, 0.06, 1.02]), add(h, [-0.1, 0.26, -0.6]), 52, 4, h),
            cam(add(h, [-0.16, 0.12, 1.22]), add(h, [-0.04, 0.36, -0.8]), 50, -2, h),
            ease(k.u),
          )
        },
      ],
      [
        FIRE,
        ({ u, t }) => {
          const d = smooth(176, LETGO, t)
          return go(
            cam(at(0.42, 1.42 - 0.16 * d, -1.7), at(0.02, 1.72 - 0.08 * d, 0.8), 60, 4),
            cam(at(0.16 + 0.1 * d, 1.36 - 0.16 * d, -1.42 - 0.25 * d), at(0.08, 1.7 - 0.08 * d, 0.8), 57, -2),
            ease(u),
          )
        },
      ],
      [
        OUT,
        ({ u, r }) =>
          go(
            cam(at(-1.3, 1.1, 1.44), at(0.34, 1.3, 0.22), 58, -5),
            cam(at(-1.12, 1.02, 1.3), at(0.32, 1.26, 0.2), 57, -2),
            ease(u * 0.8 + r * 0.1),
          ),
      ],
      [
        228,
        ({ r }) =>
          go(
            cam(free(0.74, 0.52, 3.05), at(0.26, 1.4, 0.2), 50, 3),
            cam(free(0.66, 0.46, 2.85), at(0.22, 1.44, 0.2), 49, 0),
            out(r / 0.8),
          ),
      ],
      [
        GLASS,
        ({ u }) =>
          go(
            cam(at(0.42, 1.5, 1.95), at(-0.16, 1.45, 0.35), 33, 1),
            cam(at(0.24, 1.48, 1.4), at(-0.1, 1.46, 0.35), 32, -1),
            ease(u),
          ),
      ],
      [
        CAST,
        (k) => {
          const h = follow(k, 'h', k.s.p('b', 'head', [0.05, 0.05, 0]), 14)
          return go(
            cam([0.02, 0.62, 0.62], [HOOK[0], Math.max(0.62, h[1]), HOOK[2]], 44, 4, h),
            cam([0.24, Math.max(0.6, h[1] - 0.02), 0.5], [HOOK[0], Math.max(0.62, h[1] + 0.135), HOOK[2]], 36, -2, h),
            ease(k.u * 1.5),
          )
        },
      ],
      [
        COLD,
        ({ u }) =>
          go(
            cam([1.55, 0.42, 2.95], [0.24, 1.26, -0.15], 44, -3),
            cam([1.0, 0.6, 3.1], [-0.1, 1.24, 0.2], 40, 0),
            ease(u),
          ),
      ],
      [
        460,
        (k) => {
          const m = mix3(
            follow(k, 'h', k.s.p('b', 'head', [0.05, 0.02, 0]), 9),
            follow(k, 'a', k.s.p('a', 'head', [0.05, 0.05, 0]), 5),
            0.45,
          )
          return go(
            cam(add(m, [-0.12, 0.06, 1.5]), add(m, [0, 0.06, 0]), 36, 0, m),
            cam(add(m, [0.04, 0.12, 1.16]), add(m, [0.02, 0.07, 0]), 35, -2, m),
            ease(k.u),
          )
        },
      ],
      [
        506,
        (k) => {
          const m = mix3(
            follow(k, 'h', k.s.p('b', 'head', [0.06, 0.04, 0]), 9),
            follow(k, 'a', k.s.p('a', 'head', [0.05, 0.05, 0]), 5),
            0.52,
          )
          return go(
            cam(add(m, [0.34, 0.16, 0.84]), add(m, [0, 0.01, 0]), 34, 2, m),
            cam(add(m, [0.26, 0.12, 0.7]), add(m, [0.01, 0.01, 0]), 31, 0, m),
            ease(k.u),
          )
        },
      ],
      [
        FLICK + 4,
        ({ r }) =>
          go(
            cam([-1.15, 0.7, 3.1], [0.02, 1.14, 0.25], 44, -4),
            cam([-1.0, 0.52, 3.35], [-0.04, 1.0, 0.3], 44, 0),
            out(r / 4),
          ),
      ],
      [
        562,
        (k) => {
          const n = wide(k.s)
          return go(
            cam([0.04, 0.62, 3.2], [-0.02 - 0.54 * n, 1.18, 0.3], 42, 0),
            cam([0.2, 0.98, 2.6], [-0.02 - 0.6 * n, 1.4, 0.3], 40, 1),
            ease(k.r / 3.5),
          )
        },
      ],
    ],
  }
  function slam(q: Scene) {
    if (shut) return
    shut = true
    const p = at(0, 0.72, 0.35)
    q.cue('door', 0)
    q.kick(1.5)
    q.slam([p[0], 0, p[2]], 1)
    for (const u of [-0.9, -0.3, 0.3, 0.9]) {
      q.sparks(at(u, 0.74, 0.36), [n + u * 0.3, 0.4, c], 0.8, 0.25)
      q.world.fx.steam?.(q.w(at(u, 0.75, 0.36)), [n, 0.25, c], { amount: 0.5, seconds: 0.6, size: 0.6 })
    }
  }
  function beats(q: Scene, t: number) {
    const u = port.uniforms
    for (const h of [0, 1]) {
      const b = BEATS.filter((x) => x[0] <= t + 2 && x[4] === h).at(-1),
        v = u.uHand.value[h]
      if (!b) {
        v.w = 0
        continue
      }
      const last = b === BEATS.at(-1),
        d = t - b[0]
      v.set(
        b[1],
        b[2] - (last ? 0.34 * smooth(6, 24, d) : 0.02 * smooth(0, 10, d)),
        b[3],
        last ? smooth(-2, 0, d) * (1 - smooth(14, 26, d)) : d < 0 ? smooth(-2, 0, d) : 1 - 0.62 * smooth(3, 10, d),
      )
    }
    const k = smooth(GLASS, 268, t),
      gone = smooth(296, 316, t)
    u.uHead.value.set(
      0.02 + 0.05 * Math.sin(t * 0.11),
      0.02 + 0.03 * Math.sin(t * 0.17) - 0.26 * gone,
      0,
      (0.3 + 0.45 * k) * (1 - gone),
    )
    u.uSoot.value = 0.5 * gone
    while (beat < BEATS.length && BEATS[beat][0] <= t) {
      beat++
      q.cue('fists', 0)
      q.kick(beat > 4 ? 0.12 : 0.3)
      q.world.fx.dust?.({ x: q.w(at(0, 0, 0.5))[0], z: at(0, 0, 0.5)[2], dir: 0, power: 0.16, kind: 'step' })
    }
  }
  function knock(q: Scene) {
    return add(mix3(q.B.at('armR'), q.B.at('foreR'), 0.42), [-0.058, 0, 0.02])
  }
  function ring(q: Scene, k: number) {
    const p = knock(q)
    q.cue('bell', HOOK[0])
    q.sparks(p, [-0.7, 0.3, 0.5], 0.25 * k, 0.1)
    q.kick(0.35 * k)
    crane?.sway?.(0.16 * k * q.face, 0.02)
    q.dust([OUTSIDE[0], 0, OUTSIDE[2]], 0.3 * k)
    q.world.stage.crowd?.('gasp', 0.4 * k)
  }
  function breaks(q: Scene) {
    if (burst) return
    burst = true
    const p = q.p('b', 'chest')
    q.cue('burst', HOOK[0])
    P.edge(null)
    P.split((name: string) => {
      const h = /head/.test(name)
        ? [0.6, 2.2, 0.6]
        : /R$/.test(name)
          ? [0.7, 1.5, 1.5]
          : /L$/.test(name)
            ? [0.8, 1.3, -1.3]
            : [1.2, 0.6, 0.2]
      return q.way(h)
    }, 7)
    P.look({ steel: 1, heat: 0 })
    chain.hide()
    q.sparks(p, [0.6, 0.4, 0.6], 2, 0.3)
    q.sparks(p, [0.6, 0.5, -0.4], 1.6, 0.3)
    q.dust([OUTSIDE[0], 0, OUTSIDE[2]], 1)
    q.kick(1.1)
    crane?.sway?.(0.5 * q.face, 0.1)
    q.feel('a', 'effort', 0.3)
  }
}
