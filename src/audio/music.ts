import type { Match } from '../sim/match.ts'
import type { SoundEvent } from './contracts.ts'
import type { Desk, Handle } from './mixer.ts'
const BAR = 80000 / 48000,
  LAYERS = 5
const RISE = 1.6

export interface Music {
  first: number
  ask(name: string | null, t: number): void
  idle(m: Match | null, t: number): void
  readonly song: string | null
  bar: number
  nextBar: (t: number, bars?: number) => number
  readonly began: number
  hear(...[name, e, t]: SoundEvent): void
  update(m: Match | null, t: number): void
}

export function createMusic(M: Desk): Music {
  let song: string | null = null,
    asked = false,
    began = 0,
    layers: (Handle | null)[] = [],
    solo: (Handle | null)[] = [],
    heat = -1,
    health = 1,
    round = 1,
    final = false,
    busy = 0,
    over = false,
    extra = false,
    alone = 0
  let driveUntil = 0,
    rushUntil = 0,
    closing = false,
    pulse: Handle | null = null
  const nextBar = (t: number, bars = 1) => began + Math.ceil((t - began) / (BAR * bars) - 1e-6) * BAR * bars
  const drop = (list: (Handle | null)[], t: number, fall: number) => {
    for (const h of list) M.stop(h, t, fall)
  }
  function hush(t: number) {
    if (pulse) M.stop(pulse, t, 0.06)
    pulse = null
    closing = false
  }
  function begin(name: string | null, t: number) {
    if (name === song) return
    hush(t)
    drop(layers, t, song === 'fight' ? 0.8 : 1.2)
    drop(solo, t, 0.8)
    layers = []
    solo = []
    song = name
    heat = -1
    over = false
    if (!name) return
    began = t + 0.02
    if (name === 'fight') {
      const from = (final ? 24 : round > 1 ? 8 : 0) * BAR
      busy = t
      driveUntil = rushUntil = t
      layers = Array.from({ length: LAYERS }, (_, i) =>
        M.play(`fight_${i + 1}`, { at: began, from, group: 'music', loop: true, db: -80 }),
      )
      settle(t)
    } else if (name === 'victory') layers = [M.play('victory', { at: began + 0.38, group: 'music' })]
    else layers = [M.play(name === 'tension' ? name : 'menu', { at: began, group: 'music', loop: true, rise: 1.2 })]
  }
  function wanted(t: number) {
    if (extra || closing || health < 0.2) return 4
    const floor = final ? 3 : round > 1 || health < 0.65 || t - busy > 12 ? 2 : 1
    if (t < rushUntil || health < 0.38 || t - busy > 45) return 3
    return Math.min(3, floor + (t < driveUntil ? 1 : 0))
  }
  function settle(t: number) {
    if (song !== 'fight' || over) return
    const k = wanted(t)
    if (k === heat) return
    const at = heat < 0 ? began : nextBar(t, k > heat ? 0.25 : 2)
    heat = k
    layers.forEach((h, i) => M.level(h, i <= k ? 1 : 0, at, i <= k ? (i ? 0.12 : 0.02) : 0.8))
  }
  function countdown(m: Match | null, t: number) {
    if (m?.phase !== 'fight' || m.training || !(m.time > 0 && m.time <= 600)) {
      hush(t)
      return
    }
    closing = true
    const fast = m.time <= 240 || extra,
      at = nextBar(t, fast ? 0.25 : 0.5)
    if (at > t + 0.12 || (pulse && at <= pulse.at + 0.01)) return
    const down = Math.round(((at - began) * 4) / BAR) % 4 === 0
    pulse = M.play('latch', {
      at,
      group: 'music',
      db: down ? -4 : -7,
      rate: down ? 0.84 : 1.26,
      last: 0.24,
      fall: 0.07,
      high: 145,
    })
  }
  const sting = (name: string, t: number, db = 0, from = 0) => M.play(name, { at: t, group: 'cue', db, from })
  return {
    first: RISE,
    ask(name: string | null, t: number) {
      asked = true
      if (name === 'fight') {
        if (song !== 'fight' || over) begin('tension', t)
      } else begin(name, t)
    },
    idle(m: Match | null, t: number) {
      if (asked) return
      const on = m && m.phase !== 'off'
      if (on) alone = t
      if (!song) begin(on ? (m.phase === 'fight' ? 'fight' : 'tension') : 'menu', t)
      else if (!on && song !== 'menu' && t - alone > 1.5) begin('menu', t)
    },
    get song() {
      return song
    },
    bar: BAR,
    nextBar,
    get began() {
      return began
    },
    hear(...[name, e, t]: SoundEvent) {
      if (asked && song === 'menu') return
      if (name === 'round') {
        extra = false
        round = e.n
        final = !!e.final
        health = 1
        begin('tension', t)
        sting('hit_round', t, -3)
      } else if (name === 'fight') {
        begin('fight', t)
        sting('hit_fight', began, -4)
      } else if (name === 'hit' && !e.armor && !e.opener && !e.scene && !e.dead) {
        if (e.combo >= 3) rushUntil = t + 2 * BAR
        else if (e.counter || e.punish || e.kind === 'heavy' || e.kind === 'crush') driveUntil = t + 2 * BAR
      } else if (name === 'parry' && !e.tech) driveUntil = t + 2 * BAR
      else if (name === 'super') {
        rushUntil = t + 4 * BAR
        sting('hit_super', t)
      } else if (name === 'ko' || name === 'timeup') {
        if (song !== 'fight') return
        over = true
        hush(t)
        layers.forEach((h) => M.level(h, 0, t + 0.1, name === 'ko' ? 1.6 : 2.4))
        if (name === 'ko') sting('hit_ko', t)
      } else if (name === 'extra') {
        extra = true
        sting('hit_round', t, -3)
      } else if (name === 'finish') {
        drop(solo, t, 0.3)
        solo = [M.play('tension', { at: t + 0.3, group: 'music', loop: true, rise: 0.6 })]
      } else if (name === 'finisher') {
        sting('hit_finisher', t, 0, Math.max(0, RISE - this.first))
        for (const h of solo) M.level(h, 0.4, t, 1)
      } else if (name === 'win') begin('victory', t)
    },
    update(m: Match | null, t: number) {
      if (song === 'victory' && t > began + M.length('victory') + 0.8) begin('menu', t)
      if (song === 'tension' && m?.phase === 'fight') {
        round = m.round || round
        if (m.need) final = m.need > 1 && m.f.every((f) => f.wins === m.need - 1)
        extra = !!m.sudden
        begin('fight', t)
      }
      if (song !== 'fight' || over) return
      if (m) health = Math.min(...m.f.map((f) => f.hp / (f.max || 1)))
      countdown(m, t)
      settle(t)
    },
  }
}
