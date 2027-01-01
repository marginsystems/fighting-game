import type { Effects } from './context.ts'
import type { Hit } from './blows.ts'
import type { EventMap } from '../events.ts'
import type { LightOptions } from './uniforms.ts'
import type { Watcher } from './foresight-follow.ts'
import { BLOW } from './blows.ts'
import { clamp, lerp, smooth } from '../math.ts'
import { createKit, PLATINUM, GOLD } from './foresight-kit.ts'
import { createBlows } from './foresight-blows.ts'
import { createLessons } from './foresight-super.ts'
import { createSweeps } from './foresight-swing.ts'
import { createAirs } from './foresight-air.ts'
import { createMoves, watcher } from './foresight-follow.ts'
import { createHorizon, type Horizon } from './foresight-horizon.ts'
import { CATCH, LESSON, STANCE, GATHER, FREE } from './foresight-bits.ts'
import { MOTE, DROP } from './foresight-motes.ts'
import { SHOCK, BREATH } from './warp.ts'
import { WISP } from './smoke.ts'
import { PALE } from './material.ts'

export type Locate = (bone: string) => number[] | undefined

export interface Seer {
  side: number
  where: Locate
  foe: Locate
  x: number
  y: number
  dir: number
  state: string
  move: string | null
  id: string
  t: number
  hit: number
  total: number
  count: number
  reads: number
  learned: number
  meter: number
  special: boolean
  super: boolean
  hot: boolean
  limb: string
  flash: boolean
  clip: string
  clock: number
}

export type Caught = EventMap['parry'] & { z?: number }

export interface Foresight {
  horizon?: Horizon
  follow(s: Seer, dt: number, real: number): void
  caught(e: Caught, how: string): void
  strike(e: Hit): boolean
  release(side: number): void
  update(dt: number, real: number): void
  warm(): void
  clear(): void
  dispose(): void
}

const XRAY = new Set(['T3', 'T5', 'T6'])
const FUSE_TIME = 0.35,
  EDGE = 5.1
const bare = (id: string) => id.replace(/[!+]+$/, '')
const KEYS: LightOptions[] = [4100, 4101, 4110, 4111].map((key) => ({ key }))

const copy = (to: number[], from: number[] | undefined, x: number, y: number, z: number) => {
  to[0] = from ? from[0] : x
  to[1] = from ? from[1] : y
  to[2] = from ? from[2] : z
  return to
}

export function createForesight(ctx: Effects, plain: (e: Hit) => void): Foresight {
  const K = createKit(ctx),
    B = createBlows(K),
    L = createLessons(K, B),
    V = createSweeps(K, B),
    A = createAirs(K, B, V),
    F = createMoves(K, A),
    { r, bell, many, mood, S, M } = K,
    { light, warp, out } = ctx,
    W = [watcher(0), watcher(1)],
    guard = { who: 0, t: 0, long: 0, k: 0 }
  let stopped = 0,
    live = false
  const wake = (on: boolean) => {
    live = true
    mood.edge = on ? EDGE : 0
    S.walled = M.walled = on
  }
  const H = createHorizon(K, B, () => wake(false))
  const stir = (w: Watcher, long = 1.2) => {
    w.awake = Math.max(w.awake, long)
  }

  function eye(w: Watcher, k = 1) {
    const [x, y, z] = w.head
    K.glint(x + w.dir * 0.09, y + 0.06, z + 0.12, 0.6 * k, 0.4, 1.2 + 0.25 * k, w.dir > 0 ? 0.1 : Math.PI - 0.1)
    light(x + w.dir * 0.2, y + 0.1, z + 0.6, PLATINUM, 1.2 * k, 2.5, 9)
  }

  function gather(w: Watcher, n: number, far: number, tag: number, hold: number, glass: number, k = 1, soft = 0) {
    const [cx, cy, cz] = w.chest,
      count = many(n),
      per = Math.max(1, Math.round(count / 6))
    let base = r() * 6.283,
      reach = 1
    for (let i = 0; i < count; i++) {
      if (i % per === 0) {
        base = r() * 6.283
        reach = 0.75 + r() * 0.5
      }
      const a = r() < 0.25 || count < 12 ? r() * 6.283 : base + bell() * 0.35,
        d = far * reach * (0.65 + r() * 0.55),
        px = cx + Math.cos(a) * d + w.dir * 0.1,
        py = Math.max(0.05, cy - 0.25 + Math.sin(a) * d * 1.05),
        pz = cz + (soft || r() < 0.5 ? -0.3 - r() * 0.8 : K.behind(0.9)),
        tx = cx + w.dir * 0.1 - px,
        ty = cy - 0.2 - py,
        tz = (cz - (soft ? 0.5 : 0.2) - pz) * 0.6,
        l = Math.hypot(tx, ty, tz) || 1,
        swirl = 0.4 * w.dir,
        shard = r() < glass * 0.6,
        bits = shard ? S : M
      const b = bits.add(
        px,
        py,
        pz,
        tx / l - (ty / l) * swirl,
        ty / l + (tx / l) * swirl,
        tz / l,
        (shard ? 0.05 + r() ** 2 * 0.07 : 0.007 + r() ** 3 * 0.011) * k,
        0.4,
      )
      bits.hang(b, l * (soft ? 0.2 + r() * 0.3 : 0.35 + r() * 0.3), hold, tag, (soft ? 3 : 6) + r() * 4)
      b.wait = r() * (soft ? 0.3 : 0.1)
      b.grow = soft ? 0.2 : 0.06
      b.heat = 0.85 + r() * 0.3
      b.keep = 0.6 + r() * 0.3
      b.ox = cx
      b.oy = cy
      b.oz = cz
      b.drop = 1.5
      if (shard) {
        K.shape(b)
        b.spin *= 0.5
      } else {
        b.kind = MOTE
        b.tail = soft ? 0.03 : 0.05
        b.power = (soft ? 0.85 : 0.9) + r() * 0.7
        b.thick = 1
      }
    }
  }

  function muster(w: Watcher, n: number) {
    const [cx, cy, cz] = w.chest
    for (let i = many(n); i > 0; i--) {
      const a = r() * 6.283,
        d = 0.7 + r() * 0.6,
        ux = -w.dir * 0.7,
        uz = -0.7,
        sx = 0.7,
        sz = -w.dir * 0.7,
        side = Math.cos(a) * d,
        up = Math.sin(a) * d * 0.8 + 0.15,
        deep = 0.3 + r() * 0.7,
        px = cx + ux * deep + sx * side,
        py = cy + up,
        pz = cz + uz * deep + sz * side,
        tx = cx - px,
        ty = cy + 0.1 - py,
        tz = cz - pz,
        l = Math.hypot(tx, ty, tz) || 1,
        shard = r() < 0.12,
        bits = shard ? S : M,
        b = bits.add(
          px,
          py,
          pz,
          tx / l,
          ty / l + 0.2,
          tz / l,
          shard ? 0.025 + r() ** 2 * 0.04 : 0.004 + r() ** 3 * 0.006,
          0.4,
        )
      bits.hang(b, l * (0.2 + r() * 0.25), 3, GATHER + w.side, 4 + r() * 3)
      b.wait = r() * 0.2
      b.grow = 0.12
      b.heat = 1 + r() * 0.3
      b.keep = 0.8 + r() * 0.3
      b.ox = cx
      b.oy = cy
      b.oz = cz
      if (shard) {
        K.shape(b)
        b.spin *= 0.5
      } else {
        b.tail = 0.04
        b.power = 0.9 + r() * 0.8
        b.thick = 1
      }
    }
  }

  function stance(w: Watcher, s: Seer) {
    const [cx, cy, cz] = w.chest
    if (s.state === 'cinema') {
      gather(w, 80, 1.3, STANCE + w.side, 3, 0.1, 0.85, 1)
      return
    }
    const k = s.hot ? 1.25 : 1
    eye(w, k)
    gather(w, 75 * k, 1.25, STANCE + w.side, 1.2, 0.1, k)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + r() * 0.8,
        d = 0.9 + r() * 0.3
      ctx.smoke.add(
        WISP,
        cx + Math.cos(a) * d,
        Math.max(0.2, cy + Math.sin(a) * d * 0.8),
        cz - 0.4,
        -Math.cos(a) * 2.4,
        -Math.sin(a) * 1.6,
        0,
        0.7,
        0.25,
        0.45,
        r() * 6,
        bell(),
        0.45,
        ...PALE,
        0,
        { drag: 5, flip: r() < 0.5, from: (r() * 4) | 0 },
      )
    }
    warp.add(SHOCK, cx, cy, cz, w.dir, 0, 0, 0.3, 1.5, 0.7, 0.6)
    warp.add(BREATH, cx, cy, cz - 0.5, 0, 1, 0, 0.6, 1.0, 1.2, 1.0)
  }

  function flourish(w: Watcher, won: boolean, staged: boolean) {
    const [cx, cy, cz] = w.chest
    if (staged) {
      eye(w, 0.6)
      if (won) {
        gather(w, 70, 1.4, FREE, 1.4, 0.12, 0.85, 1)
        K.dust(
          cx,
          0.1,
          cz - 0.5,
          {
            n: 90,
            a: Math.PI / 2,
            spread: 0.4,
            reach: 1.6,
            size: 0.006,
            hold: 0,
            life: 1.8,
            drag: 3,
            drop: -0.5,
            from: 0.8,
            wait: 0.8,
          },
          MOTE,
          0.03,
          1,
        )
      }
      return
    }
    eye(w, 0.9)
    gather(w, won ? 80 : 60, 1.5, FREE, 0.9, 0.14, 0.9, 1)
    K.dust(
      cx,
      0.1,
      cz,
      {
        n: 90,
        a: Math.PI / 2,
        spread: 0.5,
        reach: 1.6,
        size: 0.007,
        hold: 0,
        life: 1.4,
        drag: 4,
        drop: -0.6,
        from: 0.6,
        wait: 0.6,
      },
      MOTE,
      0.04,
      0.8,
    )
    if (won)
      K.shards(cx, cy, cz, {
        n: 16,
        a: Math.PI / 2,
        spread: 1.6,
        reach: 1.1,
        size: 0.08,
        hold: 1.0,
        kick: 1,
        life: 0.8,
        drop: 2,
        from: 0.4,
        wait: 0.3,
        drag: 6,
        even: 0.5,
      })
    out.floor(cx, cz, 0, 4, 0.35, 1.8, 0.4, PALE)
  }

  function follow(s: Seer, dt: number, real: number) {
    const w = W[s.side]
    if (!w) return
    const move = s.move ?? '',
      staged = s.state === 'cinema',
      was = Math.min(w.hip[1], w.foe[1])
    wake(!staged)
    w.x = s.x
    w.y = s.y
    w.dir = Math.sign(s.dir) || 1
    w.awake -= real
    w.look -= real
    const busy =
      !w.seen ||
      w.awake > 0 ||
      move !== '' ||
      staged ||
      s.flash ||
      s.reads > 0 ||
      w.reads > 0 ||
      w.held > 0 ||
      w.lesson > 0 ||
      w.fuse >= 0 ||
      w.drop > 0 ||
      w.grip > 0 ||
      guard.long > 0 ||
      s.clip === 'enter' ||
      s.clip === 'won'
    if (busy || w.look <= 0) {
      w.look = 0.1
      copy(w.chest, s.where('chest'), s.x, s.y + 1.3, 0)
      copy(w.foe, s.foe('chest'), s.x + w.dir, 1.2, 0)
      if (busy) {
        copy(w.head, s.where('head'), s.x, s.y + 1.6, 0)
        copy(w.root, s.where('root'), s.x, s.y + 0.9, 0)
        copy(w.crown, s.foe('head'), w.foe[0], w.foe[1] + 0.35, w.foe[2])
        copy(w.hip, s.foe('root'), w.foe[0], w.foe[1] - 0.35, w.foe[2])
      } else {
        copy(w.head, undefined, w.chest[0], w.chest[1] + 0.3, w.chest[2])
        copy(w.root, undefined, w.chest[0], w.chest[1] - 0.4, w.chest[2])
        copy(w.crown, undefined, w.foe[0], w.foe[1] + 0.35, w.foe[2])
        copy(w.hip, undefined, w.foe[0], w.foe[1] - 0.35, w.foe[2])
      }
    }
    w.seen = true
    if (s.count !== w.count) {
      w.count = s.count
      w.trail = false
      w.path.clear()
    }
    F.grab(w, s, dt, was)
    F.dive(w, s, dt)
    F.falling(w, dt, was)
    if (s.reads > 0 && w.reads <= 0) stance(w, s)
    if (s.reads > 0) {
      const [cx, cy, cz] = w.chest
      light(cx + w.dir * 0.3, cy + 0.2, cz + 0.7, GOLD, (staged ? 0.5 : 0.9) + s.reads * 0.5, 3.5, 10, KEYS[w.side])
      w.owed += real * (staged ? 16 : 30)
      if (w.owed >= 1) {
        gather(
          w,
          Math.floor(w.owed) / K.few,
          1.25,
          STANCE + w.side,
          staged ? 3 : 1.0,
          0.05,
          staged ? 0.85 : 1,
          staged ? 1 : 0,
        )
        w.owed %= 1
      }
    } else if (w.reads > 0) K.settle(STANCE + w.side, staged ? 0.6 : 0.4, staged ? 0.5 : 1.5)
    w.reads = s.reads

    if (w.held > 0) {
      w.held -= real
      if (w.held <= 0 || (!move.startsWith('r') && w.held < 1.4)) {
        w.held = 0
        w.known = false
        B.loose(w.side, w.foe[0] - w.dir * 0.3, w.dir, 0.1, 3)
      }
    }

    if (s.flash && !w.flash) {
      eye(w, 0.5)
      muster(w, 45)
    }
    if (s.flash) {
      w.owed += real * 40
      if (w.owed >= 1) {
        muster(w, Math.floor(w.owed) / K.few)
        w.owed %= 1
      }
      light(w.chest[0] + w.dir * 0.4, w.chest[1], w.chest[2] + 0.8, GOLD, 1.4, 4, 10, KEYS[w.side])
    } else if (w.flash || (move === 'T' && s.t > 2)) K.fling(GATHER + w.side, w.dir, 0.1, 4, 2, 0.1, 0.35)

    w.flash = s.flash

    if (w.lesson > 0) {
      const tag = LESSON + w.side
      if (s.super) {
        w.idle = 0
        const draw = move === 'T6' ? clamp(s.t / Math.max(s.hit, 1)) : 0
        for (let j = 0; j < 2; j++) {
          const bits = j ? M : S
          for (let i = 0; i < bits.n; i++) {
            const b = bits.list[i]
            if (b.tag !== tag) continue
            b.ox = w.foe[0]
            b.oy = w.foe[1]
            b.oz = b.z
            b.pull = draw * 0.4
            b.shake = draw * 0.008
            if (draw) b.heat = Math.max(b.heat, 0.7 + draw * 0.2)
          }
        }
        light(w.foe[0], w.foe[1] + 0.3, 0.9, GOLD, 0.5 + w.lesson * 0.2 + draw * 0.8, 4, 10, KEYS[2 + w.side])
      } else if ((w.idle += real) > 0.3) {
        w.lesson = 0
        K.settle(tag, 0.6, 6)
      }
    }

    if (s.state !== w.state && (s.state === 'dash' || s.state === 'backdash')) {
      const back = s.state === 'dash' ? -w.dir : w.dir
      out.floor(s.x, 0, back, 4, 0.3, 2.2, 0.4, PALE)
      K.dust(
        s.x,
        0.9,
        0,
        {
          n: 30,
          a: B.way(back, 0.1),
          spread: 0.5,
          reach: 0.7,
          size: 0.006,
          hold: 0,
          life: 0.4,
          drag: 8,
          drop: 0.5,
          from: 0.6,
        },
        MOTE,
        0.06,
        0.7,
      )
    }
    const show = s.clip === 'enter' || s.clip === 'won'
    if (show && (s.clip !== w.clip || s.clock < w.clock - 1)) w.shown = false
    if (show && !w.shown && s.clock > (s.clip === 'won' ? 30 : 20) && s.clock < 900) {
      w.shown = true
      flourish(w, s.clip === 'won', staged)
    }
    if (s.meter >= 3 && !s.super && !staged && dt > 0) {
      w.calm += dt * 7 * K.few
      while (w.calm >= 1) {
        w.calm--
        const m = M.add(
          w.chest[0] + bell() * 0.5,
          w.chest[1] - 0.9 + r() * 1.3,
          w.chest[2] + bell() * 0.4,
          bell() * 0.1,
          0.2 + r() * 0.3,
          0,
          0.005 + r() * 0.005,
          0.8 + r() * 0.8,
        )
        m.slip = 0.5
        m.drop = -0.1
        m.heat = 0.9
        m.keep = 0.7
        m.power = 0.6
        m.grow = 0.3
        m.fade = 0.6
        m.thick = 1
      }
    }
    F.trail(w, s, dt)
    w.state = s.state
    w.move = move
    w.id = s.id
    w.hot = s.hot
    w.clip = s.clip
    w.clock = s.clock
  }

  function caught(e: Caught, how: string) {
    const w = W[e.side] ?? W[0],
      dir = w.seen ? w.dir : e.side ? -1 : 1,
      kind = bare(how) || (e.move === 'shot' ? 'rBack' : 'rSlip')
    wake(true)
    stir(w, 2)
    K.settle(STANCE + w.side, 0.25, 1)
    w.reads = 0
    const y = Math.max(e.y, 0.25),
      own = w.seen ? w.chest[0] : e.x - dir * 0.5,
      foe = w.seen && (w.foe[0] - own) * dir > 0 ? w.foe[0] : e.x + dir * 0.5,
      crown = w.seen ? clamp(Math.max(w.head[1], w.crown[1]), 1.3, 2.2) : 1.7
    B.caught(e.x, y, e.z ?? 0.1, dir, kind, e.read === 'known', w.side, own, foe, crown)
    w.held = kind === 'rBack' ? 0 : 1.6
    w.known = kind !== 'rBack' && e.read === 'known'
  }

  function shield(w: Watcher, long: number, x: number, y: number, dir: number) {
    guard.who = w.side
    guard.t = 0
    guard.long = long
    if (!w.seen) {
      copy(w.foe, undefined, x + dir * 0.25, y, 0)
      copy(w.crown, undefined, x + dir * 0.25, y + 0.4, 0)
      copy(w.hip, undefined, x + dir * 0.25, y - 0.35, 0)
    }
  }

  function strike(e: Hit): boolean {
    if (e.armor) return false
    const side = e.by ?? (e.side === undefined ? 0 : 1 - e.side),
      w = W[side] ?? W[0],
      dir = Math.sign(e.dir || w.dir) || 1,
      move = bare(e.move ?? w.move),
      x = e.x,
      y = Math.max(e.y, 0.15),
      z = e.z ?? 0.1
    if (e.side === undefined || w.state === 'cinema') {
      wake(false)
      mood.free = 0.6
      V.arc(x, y, z, dir, 1, w.seen ? w.chest[0] : x - dir * 0.7)
      L.flourish(x, y, z, dir)
      return true
    }
    wake(true)
    stir(w)
    const base = BLOW[e.kind]?.power ?? 0.6,
      answer = move === 'rHigh' || move === 'rMid' || move === 'rLow',
      known = answer && (w.known || w.id.includes('!') || !!e.move?.includes('!')),
      p = base * (e.hot || w.hot ? 1.2 : 1),
      big = Math.min(Math.max(p, 1), 1.25),
      gap = known ? 0.35 : 0,
      lesson = /^T[2-5]?$/.test(move)
    let ux = dir,
      uy = e.launch ? 1.4 : e.slam ? -1 : 0.15
    if (known || XRAY.has(move)) {
      shield(w, move === 'T6' ? 1.1 : known ? 0.8 : 0.5, x, y, dir)
      mood.free = 0.4
      mood.back = 0.2
    } else if (answer || lesson) {
      mood.free = 0.3
      mood.back = 0.15
    }
    if (w.held > 0 || S.count(CATCH + w.side) || M.count(CATCH + w.side)) {
      w.held = 0
      w.known = false
      B.loose(w.side, x, dir, e.launch ? 1 : e.slam ? -0.7 : 0.15, known ? 8 : 7)
    }
    const path = w.seen && w.move === move ? w.path : null
    if (move === 'T6') {
      L.fuse(x, y, z, dir, w.side)
      w.fuse = 0
      w.dir = dir
      w.lesson = 0
    } else if (lesson) {
      L.lesson(x, y, z, dir, move === 'T' ? 0 : +move[1] - 1, w.side, w.foe[0], w.foe[1], XRAY.has(move))
      w.lesson++
      w.idle = 0
    } else if (move === 'rHigh' || move === 'dC') {
      B.column(x, y, z, dir, move === 'dC' ? big * 0.95 : big, gap)
      ux = dir * 0.4
      uy = 1
    } else if (move === 'rMid') B.cone(x, y, z, dir, big, gap)
    else if (move === 'S') B.blast(x, y, z, dir, big)
    else if (move === 'fS') V.arc(x, y, z, dir, big, w.seen ? w.x : x - dir * 0.7, path)
    else if (move === 'C') V.arc(x, y, z, dir, 0.8, w.seen ? w.x : x - dir * 0.7, path)
    else if (move === 'jA') A.knee(x, y, z, dir, p)
    else if (move === 'jB') A.kick(x, y, z, dir, big, path)
    else if (move === 'jC' || move === 'jS') {
      if (move === 'jS') A.verdict(x, y, z, dir, big)
      else A.hammer(x, y, z, dir, big, path)
      const heft = move === 'jS' ? big * 0.85 : big * 0.6
      if (w.seen) F.expect(w, heft)
      else B.quake(x + dir * 0.3, 0, dir, heft, 0.15)
      ux = dir * 0.3
      uy = -1
    } else if (move === 'G') {
      A.toss(x, y, z, dir, big)
      uy = 0.8
    } else if (move === 'dS' || move === 'rLow') {
      B.axe(x, y, z, dir, big, gap)
      ux = dir * 0.4
      uy = -1
    } else if (e.launch) B.column(x, y, z, dir, big * 0.8)
    else if (e.slam) B.axe(x, y, z, dir, big * 0.8)
    else B.normal(x, y, z, dir, e.level === 'low' ? 0.3 : 0.15, e.counter ? p * 1.2 : p)
    mood.free = mood.back = 0

    const l = Math.hypot(ux, uy)
    ux /= l
    uy /= l
    const final = !!e.dead || (!!e.last && e.kind === 'crush'),
      quiet = lesson || known || move === 'T6',
      dry = e.what === 'hull'
    plain({ ...e, kind: 'light', counter: false, dead: false, last: false })
    if (base > 0.5 && !quiet && !dry) out.sweat(x + ux * 0.06, y, z, ux, uy + 0.1, Math.round(60 * p), 6 + p * 6)
    const blood = dry || (quiet && !final) ? 0 : final ? 14 : Math.round((BLOW[e.kind]?.blood ?? 4) * 0.7)
    if (blood >= 1 && (out.gore !== 'off' || base > 0.9))
      out.blood(x + ux * 0.05, y, z + 0.06, ux, uy + 0.12, blood, 4 + p * 8, final ? 1.8 : 1 + Math.min(p, 1.2) * 0.6)
    if (final && move !== 'T6') {
      K.shards(x, y, z, {
        n: 36,
        from: 0.25,
        a: Math.atan2(uy, ux),
        spread: 1.3,
        reach: 1.5,
        size: 0.13,
        hold: 0.3,
        kick: 6,
        life: 0.8,
        even: 0.3,
      })
      warp.add(SHOCK, x, y, z, ux, uy, 0, 0.3, 0.4, 2.6, 1.2)
    }
    return true
  }

  function release(side: number) {
    const w = W[side] ?? W[0]
    wake(true)
    stir(w)
    w.lesson = 0
    K.settle(LESSON + w.side)
    if (!w.seen) return
    const [cx, cy, cz] = w.chest
    muster(w, 15)
    out.floor(cx, 0, 0, 5, 0.4, 3, 0.45, PALE)
    light(cx, cy, cz + 1, GOLD, 2.4, 6, 5)
  }

  function update(dt: number, real: number) {
    if (!live) return
    const stop = real > 0 && dt < real * 0.03
    stopped = stop ? stopped + real : 0
    const step = stop ? real * lerp(1, 0.3, smooth(0.04, 0.12, stopped)) : dt
    for (let i = 0; i < 2; i++) {
      const w = W[i]
      if (w.fuse >= 0) {
        w.fuse += real
        if (w.fuse < FUSE_TIME) L.tremble(w.side, w.fuse / FUSE_TIME)
        else {
          w.fuse = -1
          stir(w)
          L.finale(w.foe[0], Math.max(w.foe[1], 0.6), 0.1, w.dir, w.side)
        }
      }
    }
    const body = K.spare.uBody.value,
      seer = W[0].seen && W[0].awake > 0 ? W[0] : W[1]
    if (seer.seen && seer.awake > 0 && seer.state !== 'cinema') {
      const k = Math.min(1, seer.awake * 3) * 0.65
      body[0].set(seer.root[0], seer.root[1] - 0.45, seer.root[2], k)
      body[1].set(seer.head[0], seer.head[1] + 0.05, seer.head[2], 0.3)
      body[2].set(seer.hip[0], seer.hip[1] - 0.3, seer.hip[2], k * 0.6)
      body[3].set(seer.crown[0], seer.crown[1] + 0.05, seer.crown[2], 0.3)
    } else body[0].w = body[2].w = 0
    if (guard.long > 0) {
      guard.t += real
      guard.k = smooth(0.05, 0.12, guard.t) * (1 - smooth(guard.long, guard.long + 0.2, guard.t))
      if (guard.t > guard.long + 0.2) guard.long = guard.k = 0
      const w = W[guard.who]
      K.spare.uSpareA.value.set(w.hip[0], w.hip[1], w.hip[2], guard.k)
      K.spare.uSpareB.value.set(w.crown[0], w.crown[1] + 0.1, w.crown[2], 0.42)
    }
    H.update(step, real)
    K.glass.update(step, real)
    K.motes.update(step, real)
    if (!S.n && !H.live() && !M.n && guard.long <= 0 && W[0].fuse < 0 && W[1].fuse < 0) {
      live = false
      stopped = 0
    }
  }

  function clear() {
    H.clear()
    K.glass.clear()
    K.motes.clear()
    for (let i = 0; i < 2; i++) W[i] = watcher(i)
    stopped = 0
    live = false
    guard.who = guard.t = guard.long = guard.k = 0
    K.spare.uSpareA.value.set(0, 0, 0, 0)
    for (const b of K.spare.uBody.value) b.set(0, 0, 0, 0)
    mood.thin = 1
    mood.free = mood.back = mood.edge = 0
  }

  return {
    horizon: H,
    follow,
    caught,
    strike,
    release,
    update,
    warm() {
      const x = 1000
      wake(false)
      H.warm()
      K.shards(x, 1, 0, { n: 4, hold: 0.5 })
      K.dust(x, 1, 0, { n: 4, hold: 0.5 })
      K.dust(x, 1, 0, { n: 2, hold: 0.5 }, DROP)
      K.glint(x, 1, 0, 0.3, 0.5)
      K.haze(x, 1, 0, 0.3, 0.5, 0.5)
      K.crack(x, 1, 0, 0.3, 0.2, 0, 0.01, 0.5)
      K.spike(x, 1, 0, 0.3, 0, 0, 0.01, 0.5)
      update(1 / 60, 1 / 60)
    },
    clear,
    dispose() {
      clear()
      H.dispose()
      K.glass.dispose()
      K.motes.dispose()
    },
  }
}
