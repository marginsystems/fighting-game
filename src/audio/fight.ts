import type { Match } from '../sim/match.ts'
import type { Force } from '../sim/types.ts'
import { clamp } from '../math.ts'
import type { AudioEvents, Handlers } from './contracts.ts'
import type { Desk, Handle } from './mixer.ts'
import type { SoundStage } from './place.ts'
import { HARD, DUCK, WEAR, soundOf, water } from './impacts.ts'
import type { Move, Shot } from '../sim/types.ts'
import { FIGHTERS } from '../sim/moves.ts'
import { activeStage, arenaOnly } from '../stage/choice.ts'
import { outdoors } from './place.ts'
import { seerSwing, seerCaught, seerHit } from './seer.ts'
import { isMachine } from './machine.ts'

const F = 1 / 60,
  PEAK = { whoosh_light: 0.092, whoosh_heavy: 0.162, whoosh_huge: 0.295, blade_air: 0.088, chain_air: 0.17 }

export { soundOf, water }

interface Foot {
  x: number | null
  cycle: number
  last: number
  walking: boolean
  state?: string
}
interface Swing extends Pick<AudioEvents['swing'], 'kit' | 'move' | 'id' | 'hot' | 'x'> {
  list: (Handle | null)[]
  passed?: number
}
interface Flying {
  seen: boolean
  x: number
  side: number
  ball: boolean
  fire: boolean
  h: Handle | null
  more?: Handle | null
  due?: number
  left: number
}
type Contact = AudioEvents['hit'] | AudioEvents['block']
type Impact = Contact | AudioEvents['parry']
const stepsOfCombo: Record<number, number> = { 2: 0, 3: 1, 5: 2, 8: 3 }
const menuSounds: Record<string, string> = {
  move: 'ui_move',
  pick: 'ui_ok',
  ok: 'ui_ok',
  yes: 'ui_ok',
  back: 'ui_back',
  no: 'ui_no',
  start: 'ui_start',
}

type FightEvent =
  | 'round'
  | 'swing'
  | 'grow'
  | 'swingPause'
  | 'hit'
  | 'block'
  | 'parry'
  | 'dash'
  | 'jump'
  | 'land'
  | 'slam'
  | 'wall'
  | 'throw'
  | 'charge'
  | 'shot'
  | 'ko'
  | 'burst'
  | 'vanish'
  | 'appear'
  | 'mark'
  | 'drop'
  | 'haul'
  | 'crash'
  | 'statue'
  | 'petrify'
  | 'chip'
  | 'crumble'
  | 'coals'
  | 'scorch'
  | 'quench'
  | 'ui'
export interface Fight {
  on: Required<Pick<Handlers, FightEvent>>
  steps: (m: Match, t: number, stage?: SoundStage) => void
  lay: () => void
  cast: string[]
  kits: string[]
  pan: (x?: number) => number
  health: number[]
  at: (side: number) => number
  readonly centre: number
}

export function createFight(M: Desk): Fight {
  const cast = ['mako', 'sable'],
    kits = ['', ''],
    worn = (i: number) => (isMachine(kits[i]) ? WEAR.grok : WEAR[cast[i]]),
    swings: (Swing | null)[] = [null, null],
    feet: Foot[] = [0, 1].map(() => ({ x: null, cycle: 0, last: 0, walking: false })),
    threw = ['', ''],
    flying = new Map<number, Flying>(),
    burning: (Handle | null)[][] = [[], []]
  let centre = 0
  const health = [1, 1]
  let plate: string
  const lay = () => {
    plate = outdoors(M) || arenaOnly(activeStage() ?? 'foundry') ? 'debris' : 'steel'
  }
  lay()
  const pan = (x = 0) => clamp((x - centre) / 3.1, -1, 1) * 0.55,
    near = (a: number) => 1 + (M.r() - 0.5) * 2 * a
  const back = (kind: Force, t: number, but: string[] = []) => {
    const [db, hold, home] = DUCK[kind]
    for (const g of ['music', 'place', 'crowd', 'body'])
      if (!but.includes(g)) M.duck(g, g === 'music' ? db * 0.55 : db, t, hold, home)
  }

  function accent(e: AudioEvents['hit'], t: number, by: string, p: number) {
    if (e.dead || e.armor || e.scene || e.opener) return
    if (e.punish) {
      M.play('snap', { at: t + 0.018, db: -5, rate: 1.12, high: 180, pan: p, last: 0.32, fall: 0.09 })
      M.play('steel', { at: t + 0.084, db: -5, rate: 0.71, pan: p })
    } else if (e.counter) {
      M.play('tech', { at: t, db: e.kind === 'light' ? -6 : -4, rate: 0.72 * near(0.04), pan: p })
    } else {
      const step = stepsOfCombo[e.combo]
      if (step === undefined || !by || (by === 'sable' && e.move === 'shot') || fiery(e) || electric(e)) return
      if (by === 'ranger') {
        M.play('sparks', {
          at: t + 0.035,
          db: -9 + step,
          rate: 1.12 * 2 ** ([0, 3, 7, 12][step] / 12),
          high: 1250,
          pan: p,
          last: 0.23,
          fall: 0.09,
        })
        return
      }
      const blade = by === 'sable'
      M.play(blade ? 'blade_stop' : 'latch', {
        at: t + 0.035,
        db: (blade ? -4 : -8) + step,
        pan: p,
        rate: (blade ? 0.92 : 0.8) * 2 ** ([0, 3, 7, 12][step] / 12),
        high: 320,
        last: 0.28,
        fall: 0.08,
      })
    }
  }

  const until = (m: Move, frame: number) => {
    let f = 0,
      n = 0
    if (!m.pace) n = frame
    else
      while (f < frame && n < 200) {
        let v = 1
        if (n) for (const [a, b, k] of m.pace) if (f >= a && f <= b) v = k
        f += v
        n++
      }
    return n + (m.super && m.cost ? 33 : 0)
  }
  const known = (s: Swing, who: string) => {
    const { moves } = FIGHTERS[s.kit] || FIGHTERS[who] || {}
    return moves?.[s.id] || moves?.[s.move + (s.hot ? '+' : '')] || moves?.[s.move]
  }
  const burns = (move: Move) => move?.shots?.find((s) => /^(fire|arrow)$/.test(s.look)),
    fiery = (e: Contact) => e.move === 'shot' && /^(fire|arrow)$/.test(e.look ?? threw[e.by])
  const electric = (e: Impact) =>
    e.move === 'shot' && (e.look ?? (e.by !== undefined ? threw[e.by] : undefined)) === 'lightning'
  function crackle(e: Impact, t: number, guarded: boolean) {
    const p = pan(e.x),
      power = e.kind === 'crush' ? 2 : e.kind === 'heavy' ? 1 : 0
    M.play('sparks', {
      at: t,
      db: guarded ? -7 : -4,
      rate: guarded ? 1.9 : 1.48 - power * 0.15,
      pan: p,
      high: 900,
      last: guarded ? 0.18 : 0.36,
      fall: 0.12,
    })
    if (!guarded)
      M.play('boom', {
        at: t + 0.028,
        db: -13 + power * 3,
        rate: 1.18 - power * 0.16,
        low: 1200,
        pan: p,
        last: 0.48 + power * 0.1,
        fall: 0.25,
      })
  }
  function gather(side: number, now: number, s: Swing, move: Move, shot: Shot, begin = 0) {
    const t = now + begin,
      secs = Math.max(0.12, until(move, shot.at) * F - begin),
      p = pan(s.x),
      deep = (s.hot ? 0.64 : 0.78) * near(0.04)
    s.list.push(
      M.play('blaze', {
        at: t,
        from: 0.5,
        db: -9,
        rate: deep,
        pan: p,
        low: 1500,
        rise: secs * 0.9,
        last: (secs + 0.15) * deep,
        fall: 0.12,
      }),
    )
    s.list.push(
      M.play('sparks', {
        at: t + secs * 0.15,
        db: -11,
        rate: 1.25,
        pan: p,
        high: 900,
        rise: secs * 0.5,
        last: (secs + 0.1) * 1.25,
        fall: 0.12,
      }),
    )
  }
  const wide = (x: number) => clamp(pan(x) * 1.5, -0.9, 0.9)
  function fly(m: Match, t: number) {
    for (const q of flying.values()) q.seen = false
    for (const s of m.shots || []) {
      if (s.look === 'lightning') threw[s.side] = s.look
      let q = flying.get(s.id)
      if (!q) {
        q = {
          seen: true,
          left: 0,
          x: s.x,
          side: s.side,
          ball: !!s.ball,
          fire: s.look === 'fire' || s.look === 'arrow',
          h: null,
        }
        flying.set(s.id, q)
        if (s.ball) {
          const p = wide(s.x)
          q.h = M.play('blaze', {
            at: t,
            from: 0.3,
            db: -8,
            rate: 0.56 * near(0.03),
            pan: p,
            to: p,
            low: 1100,
            rise: 0.12,
          })
          q.due = t
        } else if (q.fire) {
          const p = wide(s.x)
          q.h = M.play('blaze', {
            at: t,
            from: 0.22,
            db: s.look === 'arrow' ? -9 : s.hot ? -4 : -7,
            rate: s.look === 'arrow' ? 1.42 * near(0.04) : (s.hot ? 0.92 : 1.08) * near(0.04),
            pan: p,
            to: p,
            high: s.look === 'arrow' ? 300 : 90,
            rise: 0.05,
          })
        }
      }
      q.seen = true
      q.x = s.x
      q.ball = !!s.ball
      q.left = s.life - s.t / 60
      if (q.h) M.move(q.h, wide(s.x), t)
      if (q.due !== undefined && q.due <= t) {
        q.due = t + 1.3
        q.more = M.play('sparks', {
          at: t,
          db: -15,
          rate: 0.74 * near(0.03),
          pan: wide(s.x),
          to: wide(s.x),
          high: 1500,
          rise: 0.2,
        })
      } else if (q.more) M.move(q.more, wide(s.x), t)
    }
    for (const [id, q] of flying)
      if (!q.seen) {
        if (q.h) M.stop(q.h, t, 0.16)
        if (q.more) M.stop(q.more, t, 0.1)
        flying.delete(id)
      }
  }
  const smother = (side: number, t: number, fall = 0.1) => {
    for (const h of burning[side]) if (h) M.stop(h, t, fall)
    burning[side] = []
  }
  const met = (e: AudioEvents['burst']) => {
    let sides = 0
    for (const q of flying.values()) if (Math.abs(q.x - e.x) < 1) sides |= 1 << q.side
    return sides === 3
  }
  function air(side: number, t: number, from = 0) {
    const s = swings[side]
    if (!s) return
    const who = cast[side],
      move = known(s, who)
    if (!move) return
    move.hits.forEach((h, i) => {
      if (i < from) return
      const big = move.super || h.kind === 'crush' || move.dive || move.quake,
        name =
          h.kind === 'lash'
            ? 'chain_air'
            : big
              ? 'whoosh_huge'
              : HARD[h.kind] >= 2 || move.special
                ? 'whoosh_heavy'
                : 'whoosh_light'
      let at = t + (until(move, h.from) - (s.passed || 0)) * F - PEAK[name] - 0.012,
        skip = 0
      if (at < t) {
        skip = Math.min(PEAK[name] * 0.8, t - at)
        at = t
      }
      s.list.push(
        M.play(name, {
          at,
          from: skip,
          db: (i ? -3 : 0) + (move.special ? 1 : 0),
          rate: WEAR[who].deep * near(0.05),
          pan: pan(s.x),
          group: 'hits',
          rise: skip ? 0.012 : 0,
        }),
      )
      if (who === 'sable' && (move.special || move.super))
        s.list.push(M.play('blade_air', { at: at + 0.02, db: -3, rate: near(0.06), pan: pan(s.x) }))
      if (who === 'mako' && move.hits.length > 3) {
        const pin = M.play('steel', {
          at: Math.max(t, t + (until(move, h.from) - (s.passed || 0)) * F - 0.006),
          db: -8 + i * 0.7,
          rate: (1.1 + i * 0.05) * near(0.03),
          pan: pan(s.x),
        })
        if (pin) pin.own = true
        s.list.push(pin)
      } else if (who === 'mako' && h.kind !== 'lash' && (big || move.special))
        s.list.push(M.play('chain_air', { at, db: -9, rate: near(0.06) * 0.92, pan: pan(s.x) }))
    })
  }
  const quiet = (side: number, t: number) => {
    const s = swings[side]
    if (!s) return
    for (const h of s.list) if (h && h.at > t - 0.5 && !(h.own && h.at <= t)) M.stop(h, t, 0.02)
    s.list = []
  }

  const on = {
    round(_e, t) {
      for (const q of flying.values()) {
        if (q.h) M.stop(q.h, t, 0.1)
        if (q.more) M.stop(q.more, t, 0.1)
      }
      flying.clear()
      smother(0, t)
      smother(1, t)
      threw.fill('')
      feet.forEach((f) => Object.assign(f, { x: null, cycle: 0, last: 0, walking: false }))
      centre = 0
      swings[0] = swings[1] = null
    },
    swing(e, t) {
      cast[e.side] = soundOf(e) || cast[e.side]
      kits[e.side] = e.kit || kits[e.side]
      quiet(e.side, t)
      const current: Swing = { kit: e.kit, move: e.move, id: e.id, hot: e.hot, x: e.x, list: [] }
      swings[e.side] = current
      if (e.kit === 'grok') current.list.push(...seerSwing(M, e, t, pan(e.x)))
      air(e.side, t)
      if (e.hot) M.play('flare', { at: t, rate: worn(e.side).deep * near(0.04), pan: pan(e.x) })
      if ((e.level && HARD[e.level] >= 2) || e.special)
        M.play('move', { at: t, db: -2, rate: worn(e.side).deep * near(0.08), pan: pan(e.x), group: 'body' })
      const m = known(current, cast[e.side]),
        ball = burns(m),
        bolt = m?.shots?.find((s) => s.look === 'lightning')
      if (bolt) {
        const secs = until(m, bolt.at) * F
        current.list.push(
          M.play('sparks', {
            at: t,
            db: m.super ? -7 : -10,
            rate: 1.17,
            pan: pan(e.x),
            high: 980,
            rise: secs * 0.8,
            last: (secs + 0.05) * 1.17,
            fall: 0.07,
          }),
        )
      }
      if (ball)
        m.shots.forEach((s, i) => {
          if (!i || s.look === 'arrow') gather(e.side, t, current, m, s, i ? until(m, m.shots[i - 1].at + 3) * F : 0)
        })
      if (m?.step && t)
        M.play(worn(e.side).foot, {
          at: t + Math.max(0, (m.hits[0]?.from ?? 6) - 4) * F,
          db: -2,
          rate: near(0.05),
          pan: pan(e.x),
          group: 'body',
        })
    },
    grow(e, t) {
      const s = swings[e.side]
      if (!s) return
      s.id = e.id
      s.list.push(
        M.play('blaze', {
          at: t,
          from: 0.3,
          db: -9,
          rate: 0.62 * near(0.03),
          pan: pan(e.x),
          low: 1300,
          rise: 0.14,
          last: 0.4,
          fall: 0.12,
        }),
      )
    },
    swingPause(e, t) {
      const s = swings[e.side],
        move = s && known(s, cast[e.side])
      if (!move) return
      quiet(e.side, t)
      s.passed = until(move, e.frame)
      air(e.side, t + e.wait * F, e.next)
    },
    hit(e, t) {
      const kind = HARD[e.kind] === undefined ? 'solid' : e.kind,
        h = HARD[kind],
        who = cast[e.side],
        by = cast[e.by],
        w = worn(e.side),
        p = pan(e.x),
        extra = e.counter ? 1.5 : 0
      quiet(e.side, t)
      const s = swings[e.by],
        fire = fiery(e),
        bolt = electric(e)
      if (s) for (const a of s.list) if (a && a.at <= t && !a.own) M.stop(a, t + 0.01, 0.05)
      back(e.dead ? 'crush' : kind, t)
      const size = e.dmg ? Math.max(-2.5, Math.min(1.5, (e.dmg - [30, 58, 96, 120][h]) / 40)) : 0
      M.play(`blow_${kind}`, {
        at: t,
        db: [-0.8, 0.6, 0, 0][h] + size + extra - (e.armor ? 3 : 0),
        rate: near(0.045) * (who === 'mako' ? 0.96 : 1.03),
        pan: p,
      })
      M.play(e.level === 'high' ? w.high : e.level === 'low' ? w.low : w.mid, {
        at: t,
        db: [-3, -4, -6, -8][h],
        rate: near(0.07),
        pan: p,
      })
      if (h >= 2 && by && !fire && !bolt)
        M.play(worn(e.by).tool, { at: t + 0.002, db: -10, rate: near(0.08) * 0.9, pan: p })
      if (e.armor) M.play('steel', { at: t, db: -2, rate: 0.8 * near(0.05), pan: p })
      accent(e, t, by, p)
      if (s?.kit === 'grok') seerHit(M, e, s.id, t, p)
      if (e.dead && !e.scene)
        M.play('blow_crush', { at: t, db: h === 3 ? -5 : -1.5, rate: 0.86 * near(0.03), pan: p * 0.5 })
      if (kind === 'lash') M.play('chain', { at: t + 0.03, db: -5, rate: near(0.08), pan: p, group: 'body' })
      if (bolt) crackle(e, t, !!e.armor)
      else if (fire) {
        M.play('flare', { at: t, db: e.hot ? 1 : -1, rate: (e.hot ? 0.74 : 0.86) * near(0.04), pan: p })
        M.play('blaze', { at: t + 0.02, db: e.hot ? -3 : -6, rate: 0.92 * near(0.05), pan: p, last: 0.95, fall: 0.5 })
      } else if (e.move === 'shot' && by === 'sable') M.play('blade_stop', { at: t, db: -4, rate: near(0.05), pan: p })
      if (e.stone) {
        M.play('wall', { at: t, db: -7, rate: 1.3 * near(0.05), pan: p })
        M.play('debris', { at: t + 0.05, db: -2, rate: 1.1 * near(0.08), pan: p, group: 'body' })
      }
      if (e.dead) quiet(e.by, t)
    },
    block(e, t) {
      const h = HARD[e.kind] ?? 1,
        w = worn(e.side),
        p = pan(e.x)
      back(h >= 2 ? 'solid' : 'light', t)
      const s = swings[e.by]
      if (s) for (const a of s.list) if (a && a.at <= t && !a.own) M.stop(a, t + 0.01, 0.04)
      if (electric(e)) crackle(e, t, true)
      if (fiery(e)) {
        M.play('flare', { at: t, db: -4, rate: 1.06 * near(0.05), pan: p })
        M.play('steam', { at: t + 0.02, db: 3, rate: 1.35 * near(0.06), pan: p, last: 0.7, fall: 0.4, high: 500 })
        M.play('leather', { at: t, db: -4, rate: 0.8 * near(0.06), pan: p })
        M.play('scuff', { at: t + 0.03, db: -4, rate: near(0.1) * w.deep, pan: p, group: 'body' })
        return
      }
      M.play(h >= 2 ? 'block_heavy' : 'block_light', {
        at: t,
        db: h === 3 ? 1.5 : 0,
        rate: near(0.05) * (cast[e.side] === 'mako' ? 0.92 : 1.06),
        pan: p,
      })
      M.play(w.guard, { at: t, db: -5, rate: near(0.08), pan: p })
      if (e.kind === 'lash') M.play('chain', { at: t + 0.02, db: -5, rate: near(0.08), pan: p })
      M.play('scuff', { at: t + 0.03, db: h >= 2 ? 0 : -5, rate: near(0.1) * w.deep, pan: p, group: 'body' })
    },
    parry(e, t: number) {
      if (electric(e)) crackle(e, t, true)
      back('heavy', t, ['body'])
      if (e.read) seerCaught(M, e, t, pan(e.x))
      M.play(e.tech ? 'tech' : 'parry', { at: t, db: e.tech ? 1 : 0, rate: near(0.03), pan: pan(e.x) })
      M.play('scuff', { at: t + 0.06, db: -3, rate: near(0.1), pan: pan(e.x), group: 'body' })
    },
    dash(e, t) {
      const w = worn(e.side),
        p = pan(e.x)
      M.play('scuff', { at: t, db: 2, rate: w.deep * near(0.08), pan: p, group: 'body' })
      M.play(w.foot, { at: t + 0.015, db: 1, rate: near(0.05), pan: p, group: 'body' })
      M.play('move', { at: t + 0.02, db: 0, rate: w.deep * near(0.08), pan: p, group: 'body' })
      M.play('whoosh_light', { at: t + 0.02, db: -5, rate: 0.8 * w.deep * near(0.06), pan: p, to: p + e.dir * 0.2 })
      M.play(w.foot, { at: t + 0.23, db: -1, rate: near(0.05), pan: p + e.dir * 0.15, group: 'body' })
    },
    jump(e, t) {
      const w = worn(e.side)
      M.play(w.jump, { at: t, db: -8, rate: near(0.05), pan: pan(e.x), group: 'body' })
      M.play('whoosh_light', { at: t + 0.03, db: -11, rate: 0.74 * w.deep, pan: pan(e.x) })
      if (e.wall) {
        M.play(w.foot, { at: t, db: 5, rate: 1.05, pan: pan(e.x) })
        M.play('steel', { at: t, db: -9, rate: 0.7 * near(0.05), pan: pan(e.x) })
      }
    },
    land(e, t) {
      const w = worn(e.side),
        p = pan(e.x)
      if (e.fall) {
        M.play('fall', {
          at: t,
          db: (cast[e.side] === 'mako' ? -3 : -5) + (health[e.side] <= 0 ? 4 : 0),
          rate: w.deep * near(0.05),
          pan: p,
          group: 'body',
        })
        return
      }
      M.play(e.heavy ? 'land_heavy' : w.land, {
        at: t,
        db: e.heavy ? -2 : w.landDb,
        rate: near(0.05) * (e.heavy ? w.deep : 1),
        pan: p,
        group: 'body',
      })
      if (w.tool === 'steel') M.play('chain', { at: t + 0.03, db: -10, rate: near(0.08), pan: p, group: 'body' })
    },
    slam(e, t: number) {
      const p = pan(e.x) * 0.7,
        db = Math.min(1, (e.power - 1) * 4)
      back('crush', t, ['body'])
      M.play('slam', { at: t, db, rate: near(0.04), pan: p })
      M.play('debris', { at: t + 0.32 + M.r() * 0.2, db: 0, rate: near(0.08), pan: p - 0.2, group: 'body' })
      M.play('debris', { at: t + 0.6 + M.r() * 0.35, db: -6, rate: near(0.08), pan: p + 0.25, group: 'body' })
    },
    wall(e, t: number) {
      const p = pan(e.x) * 0.9
      back('crush', t, ['body'])
      M.play('wall', { at: t, rate: near(0.04), pan: p })
      M.play('blow_solid', { at: t, db: -4, rate: 0.85 * near(0.04), pan: p })
      M.play('debris', { at: t + 0.3 + M.r() * 0.2, db: -3, rate: near(0.08), pan: p, group: 'body' })
    },
    throw(e, t: number) {
      const p = pan(e.x)
      back('solid', t)
      M.play('leather', { at: t, db: 1, rate: 0.8 * near(0.05), pan: p })
      M.play('cloth', { at: t + 0.03, db: 1, rate: 0.8 * near(0.05), pan: p })
      M.play('move', { at: t + 0.05, db: 4, rate: 0.8, pan: p, group: 'body' })
      M.play('scuff', { at: t + 0.12, db: 2, rate: 0.8, pan: p, group: 'body' })
    },
    charge(e, t) {
      const p = pan(e.x),
        n = Math.max(1, Math.round((e.time || 0.4) / 0.17))
      for (let i = 0; i < n; i++)
        M.play('chain_air', { at: t + i * 0.17, db: -8 + i * 1.5, rate: 0.86 + i * 0.05, pan: p })
      M.play('chain', { at: t, db: -2, pan: p, group: 'body' })
    },
    shot(e, t) {
      const p = pan(e.x),
        dir = e.dir ?? (e.x < centre ? 1 : -1)
      threw[e.side] = e.look
      if (e.look === 'lightning') {
        quiet(e.side, t)
        if (e.ball) {
          const k = e.hot ? 0.9 : 1.08
          M.play('flare', {
            at: t,
            db: -2,
            rate: 0.78 * k * near(0.04),
            pan: p,
            to: p + dir * 0.2,
            last: 0.7,
            fall: 0.4,
          })
          M.play('boom', { at: t, db: -8, rate: 1.1 * k * near(0.04), pan: p, low: 900, last: 0.5, fall: 0.3 })
          return
        }
        M.play('sparks', {
          at: t,
          db: -4,
          rate: e.signature ? 1.4 : 1.72,
          high: 1200,
          pan: p,
          to: p + dir * 0.32,
          last: 0.28,
          fall: 0.13,
        })
        M.play('flare', { at: t, db: -5, rate: 1.45, pan: p, to: p + dir * 0.5, last: 0.22, fall: 0.11 })
        M.play('boom', {
          at: t + 0.022,
          db: e.signature ? -8 : -12,
          rate: e.signature ? 0.88 : 1.26,
          pan: p,
          low: 900,
          last: 0.42,
          fall: 0.2,
        })
        return
      }
      if (e.look === 'fire') {
        const k = e.hot ? 0.84 : 1
        for (const h of swings[e.side]?.list || []) M.stop(h, t, 0.15)
        back('solid', t, ['body'])
        M.play('flare', { at: t, db: e.hot ? 3 : 1, rate: 0.92 * k * near(0.04), pan: p, to: p + dir * 0.3 })
        M.play('whoosh_heavy', { at: t, db: -1, rate: 0.8 * k * near(0.05), pan: p, to: p + dir * 0.4 })
        M.play('boom', { at: t, db: e.hot ? -7 : -11, rate: 1.5 * k * near(0.04), pan: p, last: 0.5, fall: 0.3 })
        return
      }
      if (e.look === 'arrow') {
        M.play('snap', { at: t, db: -4, rate: 0.82 * near(0.04), pan: p, last: 0.3, fall: 0.1 })
        M.play('flare', { at: t, db: -2, rate: 1.34 * near(0.04), pan: p, to: p + dir * 0.4 })
        M.play('whoosh_light', { at: t, db: 1, rate: 1.24 * near(0.05), pan: p, to: p + dir * 0.6 })
        return
      }
      if (e.look === 'wave') {
        back('heavy', t, ['body'])
        M.play('quake', { at: t, rate: near(0.04), pan: p, to: p + dir * 0.5 })
      } else {
        M.play('throw_blade', { at: t, db: 2, rate: near(0.05), pan: p, to: p + dir * 0.6 })
      }
    },
    ko(_e, t) {
      for (const [s, db] of [
        [0.42, -2],
        [0.8, -6],
        [1.3, -9],
      ])
        M.play('debris', {
          at: t + s + M.r() * 0.15,
          db,
          rate: 0.9 * near(0.1),
          pan: (M.r() - 0.5) * 1.1,
          group: 'body',
        })
    },
    burst(e, t) {
      if (e.look === 'fire' || e.look === 'arrow') {
        const p = pan(e.x)
        if (met(e)) {
          back('heavy', t, ['body'])
          M.play('boom', { at: t, db: -5, rate: 1.25 * near(0.04), pan: p, last: 0.9, fall: 0.5 })
          M.play('flare', { at: t, db: 1, rate: 0.8 * near(0.04), pan: p })
          M.play('blaze', { at: t + 0.02, db: -3, rate: 1.05 * near(0.05), pan: p, last: 1.2, fall: 0.7 })
        } else M.play('flare', { at: t, db: -8, rate: 0.7 * near(0.05), pan: p, low: 2600 })
        return
      }
      const soft = e.look === 'lightning' && [...flying.values()].find((q) => q.ball && Math.abs(q.x - e.x) < 0.4)
      if (soft && soft.left < 0.1) {
        M.play('flare', { at: t, db: -11, rate: 0.7 * near(0.05), pan: pan(e.x), low: 2200, last: 0.5, fall: 0.4 })
        return
      }
      if (soft || e.ball) {
        const p = pan(e.x)
        M.play('sparks', { at: t, db: -1, rate: 1.12 * near(0.04), pan: p, high: 700, last: 0.4, fall: 0.2 })
        M.play('flare', { at: t, db: -1, rate: 1.28 * near(0.04), pan: p, last: 0.5, fall: 0.3 })
        M.play('boom', { at: t, db: -7, rate: 1.4 * near(0.04), pan: p, last: 0.5, fall: 0.3 })
        return
      }
      if (e.look === 'lightning') {
        M.play('sparks', { at: t, db: -5, rate: 1.4, pan: pan(e.x), last: 0.22, fall: 0.12 })
        return
      }
      M.play(e.look === 'wave' ? 'debris' : 'blade_stop', {
        at: t,
        db: e.small ? 0 : 3,
        rate: near(0.06),
        pan: pan(e.x),
      })
    },
    vanish(e, t: number) {
      quiet(e.side, t)
      const p = pan(e.x)
      M.play('flare', { at: t, db: e.hot ? 2 : 0, rate: (e.hot ? 0.92 : 1.12) * near(0.04), pan: p })
      M.play('whoosh_heavy', { at: t, db: -2, rate: 1.36 * near(0.05), pan: p, to: p + e.dir * 0.4 })
      M.play('blaze', { at: t + 0.02, db: -7, rate: 1.3 * near(0.05), pan: p, last: 0.7, fall: 0.5 })
      M.play('cloth', { at: t, db: 0, rate: 0.9 * near(0.06), pan: p, group: 'body' })
    },
    appear(e, t: number) {
      const p = pan(e.x),
        s = swings[e.side]
      if (s) {
        s.x = e.x
        const m = known(s, cast[e.side])
        if (m?.gone) {
          s.passed = until(m, m.gone[1])
          air(e.side, t)
        }
      }
      M.play('flare', { at: t, db: -3, rate: 1.36 * near(0.04), pan: p, last: 0.5, fall: 0.25 })
      M.play('sparks', { at: t, db: -9, rate: 1.2 * near(0.05), pan: p, high: 900, last: 0.3, fall: 0.15 })
      M.play(worn(e.side).foot, { at: t + 0.01, db: 0, rate: near(0.05), pan: p, group: 'body' })
    },
    mark(e, t) {
      const p = pan(swings[e.side]?.x ?? e.x)
      M.play('chain', { at: t, db: 1, rate: 0.82 * near(0.05), pan: p, group: 'body' })
      M.play('chain_air', { at: t + 0.04, db: -5, rate: 0.78 * near(0.05), pan: p })
      swings[e.side]?.list.push(
        M.play('sparks', {
          at: t + 0.05,
          db: -13,
          rate: 1.05 * near(0.05),
          pan: pan(e.x),
          high: 1100,
          rise: 0.2,
          last: 0.6,
          fall: 0.2,
        }),
      )
    },
    drop(e, t) {
      const p = pan(swings[e.side]?.x ?? e.x),
        q = pan(e.x),
        late = Math.max(0, PEAK.whoosh_huge - e.time)
      M.play('latch', { at: t, db: 2, rate: 0.6 * near(0.04), pan: p })
      M.play('chain', { at: t, db: 0, rate: 1.12 * near(0.05), pan: p, group: 'body' })
      M.play('whoosh_huge', { at: t, from: late, db: 1, rate: 0.92 * near(0.04), pan: q, rise: 0.02 })
      M.play('blaze', {
        at: t,
        from: 0.3,
        db: -7,
        rate: 0.8 * near(0.04),
        pan: q,
        rise: e.time * 0.8,
        last: e.time + 0.15,
        fall: 0.12,
      })
    },
    haul(e, t) {
      const p = pan(e.x + e.face),
        q = pan(e.x + e.face * e.reach),
        k = e.hot ? 0.9 : 1
      M.play('latch', { at: t, db: 3, rate: 0.52 * k * near(0.04), pan: p })
      M.play('wall', { at: t, db: -2, rate: 0.7 * k * near(0.04), pan: p })
      M.play('boom', { at: t, db: -9, rate: 1.05 * k * near(0.04), pan: p, low: 1200, last: 0.6, fall: 0.4 })
      M.play('chain', { at: t + 0.02, db: -1, rate: 0.74 * k * near(0.05), pan: q, to: p, group: 'body' })
      M.play('grind', { at: t, db: -2, rate: 0.8 * k * near(0.05), pan: q, to: p, last: 0.42, fall: 0.22 })
      for (let i = 0; i < 5; i++)
        M.play(plate, {
          at: t + 0.03 + i * i * 0.014 + i * 0.03,
          db: -7 - i,
          rate: (0.62 + i * 0.07) * k * near(0.05),
          pan: q + ((p - q) * i) / 5,
          group: 'body',
        })
      M.play('latch', { at: t + 0.72, db: -5, rate: 0.8 * near(0.05), pan: q, group: 'body' })
      M.play(plate, { at: t + 0.74, db: -10, rate: 0.5 * near(0.05), pan: q, group: 'body' })
    },
    crash(e, t) {
      const p = pan(e.x),
        floor = e.on === 'floor'
      if (!floor) {
        M.play('wall', { at: t, db: -3, rate: 0.84 * near(0.04), pan: p })
        M.play('debris', { at: t + 0.06, db: 0, rate: 0.82 * near(0.06), pan: p, group: 'body' })
      }
      M.play(plate, { at: t, db: -1, rate: 0.42 * near(0.03), pan: p })
      M.play('boom', { at: t, db: -7, rate: 0.9 * near(0.04), pan: p, low: 1400, last: 0.8, fall: 0.5 })
      M.play('steam', { at: t + 0.1, db: 0, rate: 0.9 * near(0.06), pan: p, last: 1.1, fall: 0.7, high: 400 })
      for (let i = 0; i < 3; i++)
        M.play(plate, {
          at: t + 0.28 + i * 0.13 + M.r() * 0.06,
          db: -12 - i * 3,
          rate: 0.9 + M.r() * 0.5,
          pan: p + (M.r() - 0.5) * 0.3,
          group: 'body',
        })
    },
    statue(e, t) {
      const p = pan(e.x)
      M.play('block_heavy', { at: t, db: -3, rate: 0.62 * near(0.04), pan: p })
      M.play('debris', { at: t + 0.02, db: -5, rate: 1.2 * near(0.06), pan: p, last: 0.6, fall: 0.3, group: 'body' })
      M.play('scuff', { at: t, db: 2, rate: 0.66 * near(0.06), pan: p, group: 'body' })
    },
    petrify(e, t: number) {
      quiet(e.side, t)
      const p = pan(e.x)
      back('solid', t, ['body'])
      M.play('block_heavy', { at: t, db: 1, rate: 0.54 * near(0.03), pan: p })
      M.play('latch', { at: t + 0.03, db: -4, rate: 0.56 * near(0.04), pan: p })
      for (let i = 0; i < 3; i++)
        M.play('scuff', {
          at: t + 0.05 + i * 0.085,
          db: -1 - i * 2,
          rate: (0.6 - i * 0.06) * near(0.05),
          pan: p,
          group: 'body',
        })
    },
    chip(e, t) {
      const p = pan(e.x)
      M.play('block_heavy', { at: t, db: 0, rate: 0.82 * near(0.05), pan: p })
      M.play('debris', { at: t + 0.04, db: -6, rate: 1.35 * near(0.08), pan: p, last: 0.7, fall: 0.4, group: 'body' })
    },
    crumble(e, t: number) {
      if (e.why === 'old') return
      const p = pan(e.x),
        struck = e.why !== 'time' && e.why !== 'end'
      if (struck) {
        back('solid', t, ['body'])
        M.play('wall', { at: t, db: -5, rate: 1.22 * near(0.04), pan: p })
      }
      M.play('debris', { at: t + 0.04, db: struck ? 1 : -4, rate: 0.96 * near(0.06), pan: p, group: 'body' })
      M.play('debris', { at: t + 0.26, db: struck ? -4 : -8, rate: 1.16 * near(0.08), pan: p + 0.1, group: 'body' })
    },
    coals(e, t) {
      const p = pan(e.face > 0 ? e.x0 : e.x1),
        q = pan((e.x0 + e.x1) / 2),
        k = e.hot ? 0.88 : 1
      smother(e.side, t)
      M.play('sparks', { at: t, db: -2, rate: 0.92 * k * near(0.05), pan: p, to: q, last: 0.4, fall: 0.2 })
      M.play('scuff', { at: t, db: 4, rate: 0.78 * near(0.05), pan: p, group: 'body' })
      M.play('flare', { at: t + e.lit * 0.4, db: e.hot ? 0 : -3, rate: 1.06 * k * near(0.04), pan: q })
      for (let i = 0; i < 3; i++)
        M.play('debris', {
          at: t + 0.1 + i * 0.06,
          db: -8 - i * 2,
          rate: (1.35 + i * 0.16) * near(0.06),
          pan: p + (q - p) * (0.6 + i * 0.5),
          last: 0.35,
          fall: 0.2,
          group: 'body',
        })
      for (let at = e.lit * 0.5; at < e.time - 0.4; at += 2.2)
        burning[e.side].push(
          M.play('blaze', {
            at: t + at,
            from: 0.3,
            db: e.hot ? -11 : -13,
            rate: 0.84 * k * near(0.04),
            pan: q,
            rise: 0.3,
          }),
        )
    },
    scorch(e, t) {
      const p = pan(e.x)
      M.play('flare', { at: t, db: e.lies ? -4 : 0, rate: 1.24 * near(0.05), pan: p, last: 0.7, fall: 0.35 })
      M.play('sparks', { at: t, db: -4, rate: 1.14 * near(0.05), pan: p, last: 0.45, fall: 0.2 })
      M.play('steam', { at: t + 0.03, db: -5, rate: 1.36 * near(0.06), pan: p, last: 0.6, fall: 0.4, high: 700 })
    },
    quench(e, t) {
      smother(e.side, t, e.why === 'time' ? 0.5 : 0.14)
      if (e.why === 'end' || e.why === 'old') return
      const p = pan((e.x0 + e.x1) / 2)
      M.play('steam', {
        at: t,
        db: e.why === 'time' ? -12 : -6,
        rate: 1.1 * near(0.06),
        pan: p,
        last: 0.9,
        fall: 0.6,
        high: 500,
      })
      if (e.why === 'used' || e.why === 'body')
        M.play('debris', { at: t, db: -4, rate: 1.4 * near(0.08), pan: p, last: 0.5, fall: 0.3, group: 'body' })
    },
    ui(e, t) {
      const n = menuSounds[e.name] || (M.has('ui_' + e.name) ? 'ui_' + e.name : 'ui_move')
      M.play(n, { at: t, group: 'ui', rate: near(0.03) })
    },
  } satisfies Handlers

  function steps(m: Match, t: number, stage?: SoundStage) {
    centre += ((m.f[0].x + m.f[1].x) / 2 - centre) * 0.2
    fly(m, t)
    m.f.forEach((f, i) => {
      cast[i] = soundOf(f)
      kits[i] = f.kit
      const s = feet[i],
        w = worn(i)
      health[i] = f.hp / (f.max || 1)
      if (f.state === 'walk' && s.x !== null) {
        const fwd = f.walkDir > 0,
          v = (fwd ? f.d.walk : f.d.back) / 60
        s.cycle += Math.abs(f.x - s.x) / v
        const n = Math.floor(s.cycle / (w.step[fwd ? 0 : 1] / 2))
        if (n !== s.last || !s.walking) {
          s.last = n
          const p = pan(f.x),
            wet = water(stage, f.x)
          M.play(w.foot, {
            at: t,
            db: w.stepDb - (fwd ? 0 : 1.5) - (n % 2 ? 0 : 0.8),
            rate: near(0.05),
            pan: p,
            group: 'body',
          })
          if (wet) M.play('splash', { at: t, db: wet * 9 - 9, rate: w.deep * near(0.08), pan: p, group: 'body' })
          if (M.r() < 0.3)
            M.play(f.who === 'mako' ? 'chain' : 'move', {
              at: t + 0.05,
              db: f.who === 'mako' ? -13 : -5,
              rate: near(0.1),
              pan: p,
              group: 'body',
            })
        }
        s.walking = true
      } else {
        if (s.walking) M.play('scuff', { at: t + 0.02, db: -4, rate: w.deep * near(0.1), pan: pan(f.x), group: 'body' })
        s.walking = false
      }
      if (f.state === 'rise' && s.state !== 'rise') {
        const p = pan(f.x)
        M.play('move', { at: t + 0.05, db: 3, rate: w.deep * 0.9, pan: p, group: 'body' })
        M.play('scuff', { at: t + 0.12, db: 0, rate: w.deep, pan: p, group: 'body' })
        M.play(w.foot, { at: t + 0.3, db: 0, pan: p, group: 'body' })
      }
      s.x = f.x
      s.state = f.state
    })
  }
  return {
    on,
    steps,
    lay,
    cast,
    kits,
    pan,
    health,
    at: (side: number) => pan(feet[side].x ?? (side ? 1 : -1)),
    get centre() {
      return centre
    },
  }
}
