import type { Match } from '../sim/match.ts'
import type { SoundEvent } from './contracts.ts'
import type { Desk, Handle } from './mixer.ts'
import type { Fight } from './fight.ts'
import { hum, isMachine } from './machine.ts'
import { CINEMA } from '../sim/moves.ts'
interface Line {
  h: Handle
  until: number
}
interface Win {
  side: number
  who: string
  line: string
  t: number
  at: number
  name: Handle | null
}
interface Announce {
  wait?: number
  db?: number
  gap?: number
  room?: [hold: number, release: number]
}
const CALLS: Record<string, string> = {
  round1: 'call_round1',
  round2: 'call_round2',
  final: 'call_round3',
  fight: 'call_fight',
  ko: 'call_ko',
  perfect: 'call_perfect',
  time: 'call_time',
  rites: 'call_rites',
  cuts: 'call_cuts',
  gears: 'call_gears',
  furnace: 'call_furnace',
  breaker: 'call_breaker',
  lastlight: 'call_lastlight',
  steelmill: 'call_steelmill',
  untouched: 'call_untouched',
  double: 'call_double',
  extra: 'call_extra',
}

export interface Voice {
  cry: (side: number, kind: string, t: number, options?: Cry) => Handle | null
  call: (name: string, t: number, options?: Announce) => Handle | null
  mute(on: boolean): void
  names(list: string[], t: number): void
  posed(t: number): void
  hear(...[name, e, t]: SoundEvent): void
  update(m: Match | null, t: number): void
}
interface Cry {
  db?: number
  odds?: number
  rank?: number
  wait?: number
  still?: number
  low?: number
}
export function createVoice(M: Desk, fight: Fight): Voice {
  const now: ((Line & { rank: number }) | null)[] = [null, null],
    rest = [0, 0],
    breath = [0, 0]
  let desk: Line | null = null,
    end: Win | null = null,
    said: Line[] = [],
    done = false,
    mute = false,
    crown = false,
    classic = false
  const spoken = (kit: string, family: string, kind: string) => {
    const names = [kit, family, 'sable'].filter(Boolean).map((who) => `${who}_${kind}`)
    return names.find((name) => M.has(name)) ?? names[0]
  }
  const same = () => (fight.kits[0] || fight.cast[0]) === (fight.kits[1] || fight.cast[1])
  function cry(
    side: number,
    kind: string,
    t: number,
    { db = 0, odds = 1, rank = 1, wait = 0, still = 0.12, low = 0 }: Cry = {},
  ) {
    if (M.r() > odds) return null
    const name = spoken(fight.kits[side], fight.cast[side], kind),
      machine = isMachine(fight.kits[side])
    if (!machine && !M.has(name)) return null
    const old = now[side],
      at = t + wait
    if (old && at < old.until) {
      if (rank <= old.rank) return null
      M.stop(old.h, at, 0.05)
    } else if (at < rest[side]) return null
    if (machine) {
      const said = hum(M, kind, at, db, fight.at(side))
      if (!said) return null
      now[side] = { ...said, rank }
      rest[side] = said.until + still
      breath[side] = said.until + 1.5
      return said.h
    }
    const h = M.play(name, {
      at,
      group: 'voice',
      db,
      low,
      rate: (0.97 + M.r() * 0.06) * (side && same() ? 0.93 : 1),
      pan: fight.at(side),
    })
    if (!h) return null
    now[side] = { h, rank, until: h.end }
    rest[side] = h.end + still
    breath[side] = h.end + 1.5
    return h
  }
  function announce(name: string, t: number, { wait = 0, db = 0, gap = 0.1, room }: Announce = {}) {
    const id = CALLS[name] || (M.has('call_' + name) ? 'call_' + name : name)
    if (!M.has(id)) return null
    const at = Math.max(t + wait, desk ? Math.min(desk.until + gap, t + wait + 1.2) : 0)
    const h = M.play(id, { at, group: 'call', db })
    if (!h) return null
    if (desk && desk.until > at) M.stop(desk.h, at - 0.06, 0.06)
    desk = { h, until: h.word ?? h.end }
    said = [...said.filter((l) => l.until > t), desk]
    for (const [g, d] of [
      ['music', -7],
      ['crowd', -7],
      ['place', -8],
      ['voice', -4],
    ] as const)
      M.duck(g, d, at, room?.[0] ?? Math.max(0.2, (h.word ?? h.end) - at + 0.1), room?.[1] ?? 0.7, true)
    return h
  }
  const hush = (side: number, t: number) => {
    const o = now[side]
    if (o && t < o.until) M.stop(o.h, t, 0.05)
    now[side] = null
    rest[side] = 0
  }
  const drop = (t: number) => {
    hush(0, t)
    hush(1, t)
    for (const l of said) if (t < l.until) M.stop(l.h, t, 0.05)
    if (desk && said.includes(desk)) desk = null
    said = []
    end = null
  }
  return {
    cry,
    call: announce,
    mute(on: boolean) {
      mute = on
    },
    names(list: string[], t: number) {
      drop(t)
      let at = t
      for (const n of list) {
        const id = 'call_' + n,
          h = M.has(id) && M.play(id, { at, group: 'call' })
        if (h) {
          desk = { h, until: h.word ?? h.end }
          at = desk.until + 0.06
        }
      }
      M.duck('music', -6, t, 1.7, 0.8, true)
    },
    posed(t: number) {
      if (!end) return
      const { side, who, line, name, t: began } = end
      let at = end.at
      end = null
      hush(side, t)
      if (who === 'mako' && at && name && name.at > t) {
        M.stop(name, t, 0.02)
        said = said.filter((l) => l.h !== name)
        if (desk?.h === name) desk = null
        at = 3
        announce(line, began, { wait: 0.3 + at })
      }
      cry(side, 'win', began, { wait: Math.max(2.1 + at, who === 'sable' ? 3.2 : who === 'mako' ? 4.1 : 0), rank: 2 })
    },
    hear(...[name, e, t]: SoundEvent) {
      const call = (...a: Parameters<typeof announce>) => (mute ? null : announce(...a))
      switch (name) {
        case 'round':
          done = false
          drop(t)
          call(e.final ? 'final' : e.n > 1 ? 'round2' : 'round1', t, { wait: 0.04 })
          break
        case 'fight':
          call('fight', t, { gap: 0.01, room: [0.28, 0.3] })
          break
        case 'swing':
          if (e.special) cry(e.side, e.move === 'T' ? 'shout' : 'effort_heavy', t, { rank: 2, odds: 0.95, wait: 0.03 })
          else if (e.level === 'heavy' || e.level === 'crush')
            cry(e.side, 'effort_heavy', t, { rank: 2, odds: 0.85, wait: 0.05 })
          else cry(e.side, 'effort_light', t, { odds: e.level === 'light' ? 0.32 : 0.55, db: -2, wait: 0.02 })
          break
        case 'hit': {
          const s = e.side,
            big = e.kind === 'heavy' || e.kind === 'crush'
          if (now[s] && now[s].rank < 3) hush(s, t)
          if (e.dead && !e.scene) cry(s, 'ko', t, { rank: 6, wait: 0.05 })
          else if (e.scene) {
            if (!(e.last && e.scene === 'lastlight'))
              cry(s, e.last ? 'pain_heavy' : 'pain_light', t, {
                rank: e.last ? 4 : 3,
                odds: e.last ? 1 : 0.5,
                wait: 0.04,
              })
          } else
            cry(s, big ? 'pain_heavy' : 'pain_light', t, {
              rank: big ? 4 : 3,
              odds: { light: 0.4, lash: 0.35, solid: 0.62, heavy: 0.92, crush: 1 }[e.kind] ?? 0.6,
              wait: 0.045,
              db: big ? 0 : -2,
            })
          break
        }
        case 'block':
          if (e.kind === 'heavy' || e.kind === 'crush')
            cry(e.side, 'effort_light', t, { odds: 0.45, db: -5, wait: 0.05 })
          break
        case 'jump':
          cry(e.side, 'jump', t, { odds: 0.35, db: -4 })
          break
        case 'land':
          if (e.fall) cry(e.side, 'land_hurt', t, { rank: 3, odds: done ? 0.5 : 0.85, db: -2, wait: 0.04 })
          break
        case 'throw':
          cry(e.side, 'effort_heavy', t, { rank: 3, wait: 0.1 })
          break
        case 'super':
          cry(e.side, 'shout', t, { rank: 5, wait: 0.08 })
          break
        case 'cinemaEnd':
          break
        case 'ko':
          done = true
          for (const s of e.fallen || [e.side])
            if (now[s] !== undefined && (now[s]?.rank ?? 0) < 6) cry(s, 'ko', t, { rank: 6, wait: 0.05 })
          if (e.double) call('double', t, { wait: 0.95 })
          else if (!e.match || !crown) call('ko', t, { wait: 0.95 })
          break
        case 'extra':
          call('extra', t, { wait: 0.1 })
          break
        case 'timeup':
          done = true
          call('time', t, { wait: 0.1 })
          break
        case 'finish':
          call('rites', t, { wait: 0.5 })
          break
        case 'finisher':
          call(e.id === 'horizon' && (e.recorded === undefined ? classic : !e.recorded) ? 'furnace' : e.id, t, {
            wait: 0.2,
          })
          break
        case 'win': {
          const own = fight.kits[e.side],
            who = isMachine(own) ? own : fight.cast[e.side],
            line = `${own || who}wins`,
            at = e.perfect ? 1.5 : 0
          if (e.perfect) call(M.has('call_untouched') ? 'untouched' : 'perfect', t, { wait: 0.2 })
          end = { side: e.side, who, line, t, at, name: call(line, t, { wait: 0.3 + at }) }
          cry(e.side, 'win', t, { wait: 2.1 + at, rank: 2 })
          break
        }
      }
    },
    update(m: Match | null, t: number) {
      if (m) crown = !!m.finishers
      if (m) classic = m.scenes === CINEMA
      if (!m || m.phase !== 'fight') return
      m.f.forEach((f, i: number) => {
        const left = f.hp / (f.max || 1)
        if (left < 0.55 && f.free && t > breath[i]) {
          cry(i, 'breath', t, { rank: 0, db: -9 + (1 - left) * 6 })
          breath[i] = t + 2.6 + M.r() * 2.4 + left * 3
        }
      })
    },
  }
}
