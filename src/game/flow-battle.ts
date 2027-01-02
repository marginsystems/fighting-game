import type { Hints } from './hints.ts'
import type { Drill } from './drills.ts'
import type { GameEvent } from '../events.ts'
import type { Fighter } from '../sim/fighter.ts'
import type { Match } from '../sim/match.ts'
import { NAME as name } from '../names.ts'
import { endFinisher, fallDown, finishersIn, typedKeys } from '../sim/ending.ts'
import { IN, CHOOSE } from '../sim/limits.ts'
import { frameData } from '../sim/frames.ts'
import type { CallData, Result, Training } from '../ui/contracts.ts'
import type { Bout, FlowOptions } from './contracts.ts'
import { createDrill } from './drills.ts'
import type { createNetwork } from './flow-network.ts'
import { PEOPLE, present, report, safe, type FlowState } from './flow-state.ts'
import { createHints, createAdvice, createCorners, type Corners, type HintEvent } from './hints.ts'
import { against, type Rival } from './ladder.ts'
import { createReads, type Reads } from './reads.ts'
import { createTape } from './replay.ts'
import { styleOf } from '../fighter/roster.ts'

export const FINGER = 1 << 20
const BUTTONS = IN.A | IN.B | IN.C | IN.S | IN.T | IN.G | FINGER,
  READY = 72,
  NEXT = 128,
  SHOT = 76,
  END = 100
interface BattleOptions extends Pick<Bout, 'hands' | 'rules' | 'free'> {
  people?: string[]
  intro?: boolean
  foe?: Rival
  tune?: string
}
interface BattleActions {
  title: () => void
  show: () => void
  bring: () => void
  rematch: () => void
}
interface Totals {
  damage: number
  combo: number
  hits: number
  parries: number
}

interface Battle {
  begin: (what: string, options?: BattleOptions) => void
  bars: (on: boolean) => void
  hints: Hints
  drill: Drill
  training: Training
  teaches: () => boolean | 'practice'
  practise: () => void
  shut: () => void
  fresh: () => void
  stranger: (f: Fighter) => boolean
  step: (m: Match, a: number, b: number) => void
  after: (m: Match) => void
  update: (real: number) => void
  hurry: (keys: number, real: number) => void
  leave: () => void
  hop: () => void
  offer: (m: Match, restore?: boolean) => void
  clock: (real: number) => void
  playing: () => boolean
  human: (i: number) => boolean
  cancel(): void
}
export function createBattle(
  { game, ui, audio, input, memory, events, boxes, shots, cinema, face }: FlowOptions,
  state: FlowState,
  network: ReturnType<typeof createNetwork>,
  { title, show, bring, rematch }: BattleActions,
): Battle {
  const { host, roster, visit } = game
  const { settings, data } = memory
  const { together, listen } = network
  let reads: Reads | null = null,
    scene: typeof cinema | null = null,
    first = true,
    sums: Totals[] = [],
    seen = -1,
    lit = '',
    held = 0
  const training: Training = { drill: 'all', dummy: 'stand', refill: true, meter: true, boxes: false, numbers: true }
  const human = (i: number) => (state.kind === 'online' ? i === state.side : !!state.kind && !!PEOPLE[state.kind]?.[i]),
    playing = () => state.place === 'fight' && !state.over && (human(0) || state.kind === 'online')
  const say = (what: string, d?: CallData) => {
      if (state.kind !== 'demo') present(() => ui.call?.(what, d))
    },
    song = (what: string) => safe(() => audio.music?.(what)),
    shut = () => {
      if (ui.open) present(() => ui.close?.())
    }
  const drill = createDrill(events, (progress) => safe(() => ui.drill?.(progress)))
  let corners: Corners | null = null
  const hints = createHints({
      say: (text) => present(() => ui.prompt?.(text)),
      label: (a) => input.label(0, a),
      memory,
    }),
    advice = createAdvice({ label: (a) => input.label(0, a) }),
    learn = (...event: HintEvent) => {
      hints.hear(...event)
      advice.hear(...event)
      corners?.hear(...event)
    }
  let wide = false
  const bars = (on: boolean) => {
    if (on !== wide) {
      wide = on
      present(() => ui.letterbox?.(on))
    }
  }

  const pose = (what: string, f: Fighter, blend = 0) => {
    const mine = `${what}_${f.kit}`,
      id = f.kit === 'grok' && cinema.has?.(mine) ? mine : `${what}_${f.d?.presentation ?? f.who}`,
      own = !(what === 'enter' && f.kit === 'grok' && id !== mine) && !!cinema.has?.(id)
    fresh()
    if (own) Promise.resolve(cinema.play(id, f.side, game.match)).catch(report)
    else {
      shots.play(what === 'win' ? 'win' : (f.d?.presentation ?? f.who), f, blend)
      if (what === 'enter') events.send('entrance', { side: f.side })
    }
    return own
  }
  let acts: Fighter[] = [],
    wait = 0
  const met = new Set<string>(),
    stranger = (f: Fighter) => !met.has(f.kit),
    enter = (m: Match) => {
      wait = m.p + (pose('enter', acts.shift()!) ? 0 : SHOT)
    }
  const teaches = (): boolean | 'practice' => (state.kind === 'training' ? 'practice' : state.kind === 'ladder')
  let basics = false
  const practise = () => {
    const f = game.match.f[0]
    basics = hints.basics(f)
    drill.start(f, state.kind === 'training' && !basics ? training.drill : 'off', input.deviceFor?.(0))
  }
  function recognise(id: string) {
    if (!data.skills?.includes(id) || data.applied?.includes(id)) return
    data.applied ||= []
    data.applied.push(id)
    memory.save()
  }
  function begin(
    what: string,
    {
      people = state.pair,
      hands = [null, null],
      rules = {},
      intro = false,
      foe,
      free = game.free,
      tune = what === 'demo' || what === 'world' ? 'menu' : 'fight',
    }: BattleOptions = {},
  ) {
    if (state.lesson) {
      state.lesson = null
      ui.coach?.(null)
    }
    reads = null
    state.kind = what
    state.place = 'fight'
    state.over = false
    first = true
    scene = state.player = null
    seen = -1
    lit = ''
    held = 0
    sums = [0, 1].map(() => ({ damage: 0, combo: 0, hits: 0, parries: 0 }))
    if (what === 'versus' || what === 'online' || what === 'ladder') rules = { ...rules, guidedFinish: true }
    cinema.stop(0)
    shots.stop(0)
    bars(false)
    game.begin({ who: people, hands, rules, free, floor: together() })
    game.match.online = what === 'online'
    state.tape =
      what === 'world' || what === 'school'
        ? null
        : createTape({ who: people.map(styleOf), pair: people, rules, name: foe, free })
    game.paused = false
    if (what === 'ladder' || what === 'online')
      reads = createReads(game.match, what === 'online' ? state.side : 0, visit, recognise)
    visit?.begin(what, {
      quick: what === 'online' && state.quickDuel,
      mine: game.match.f.filter((f) => human(f.side)).map((f) => f.kit),
      foe: game.match.f.find((f) => !human(f.side))?.kit,
      arena: game.arenas?.here,
    })
    const on = human(0) || what === 'online'
    if (on) shut()
    hints.on = teaches()
    advice.start(what === 'ladder' && human(0) ? game.match : null)
    input.together = what !== 'versus'
    input.active = on
    boxes.on = what === 'training' && training.boxes
    corners?.update(false)
    corners =
      what === 'versus' && intro && !state.sets[0] && !state.sets[1]
        ? createCorners(game.match, input, (i, rows) => safe(() => ui.corners?.(i, rows)))
        : null
    safe(() => {
      ui.hud?.show?.(what !== 'demo' && what !== 'world' && what !== 'school')
      ui.touch?.show?.(on)
      ui.training?.(what === 'training')
    })
    song(tune)
    practise()
    acts = intro ? game.match.f.filter(stranger) : []
    wait = 0
    goes = null
    game.intro = !!acts.length
    if (acts.length) {
      for (const f of acts) met.add(f.kit)
      bars(true)
      enter(game.match)
    }
  }
  function change(what: string) {
    const m = game.match
    state.tape?.mark(what)
    if (what === 'start') {
      m.start(1)
      if (game.intro) {
        cinema.stop(0.7)
        shots.stop(0.7)
      }
      bars(false)
    } else if (what === 'fight') m.fight()
    else if (what === 'again') m.again()
    else if (what === 'finished') endFinisher(m)
    else if (what === 'fall') {
      const w = m.f[m.winner],
        o = m.f[1 - m.winner]
      fallDown(m, o, w.face, 2.4)
    }
  }
  function step(m: Match, a: number, b: number) {
    if (state.player) {
      for (const what of state.player.marks()) change(what)
      return
    }
    if (m.phase === 'fight' && playing()) {
      const local = (state.kind === 'online' && state.side === 1 ? b : a) & ~FINGER
      if (local && state.kind && state.kind !== 'world') visit?.input(state.kind)
      reads?.input(local)
    }
    if (state.kind === 'school') return
    const p = m.p
    if (!(m.online && cinema.own) && state.place !== 'names') hurry((human(0) ? a : 0) | (human(1) ? b : 0), 1 / 60)
    if (m.phase === 'off') {
      if (state.place === 'lobby' || state.place === 'select' || state.place === 'names' || cinema.own || p < wait)
        return
      if (acts.length) enter(m)
      else change('start')
    } else if (m.phase === 'ready' && p > (state.kind === 'training' || state.kind === 'world' ? 10 : READY))
      change('fight')
    else if (m.phase === 'finisher') {
      if (m.online) change('finished')
      else if (scene ? !scene.active : p > 24) {
        change(scene ? 'finished' : 'fall')
        scene = null
      }
    } else if (m.phase === 'ending' && !m.match && p > NEXT) change('again')
  }
  function after(m: Match) {
    if (state.lesson) return state.lesson.after()
    corners?.step()
    const p = m.f[0]
    if (state.kind === 'training' && !basics && p.def && p.id && p.count !== seen) {
      const id = p.id
      seen = p.count
      safe(() => ui.training?.({ who: p.kit, ...frameData(p.kit, id, m) }))
    }
    if (m.phase === 'daze' && human(m.winner)) choice(m)
    else if (lit && m.phase === 'ending') {
      lit = ''
      offer(m)
    }
  }
  function update(real: number) {
    corners?.update(
      state.kind === 'versus' &&
        state.place === 'fight' &&
        !game.paused &&
        !wide &&
        !cinema.own &&
        settings.hints &&
        !ui.touch?.on &&
        input.device !== 'touch',
    )
    if (!game.paused) shots.update(real)
    const m = game.match
    network.update(real)
    hints.update(real, m, state.place !== 'fight' || game.paused)
    offerSkip()
    if (state.place !== 'fight' || state.over || game.paused) return
    advice.update(real)
    if (state.kind === 'training') {
      if (basics && !hints.basics(m.f[0])) practise()
      drill.update(real, m.f[0], input.deviceFor?.(0))
    }
    if (state.player?.over && !m.done) {
      if ((held += real) > 1.5) {
        state.place = 'off'
        title()
      }
      return
    }
    const down = m.winner >= 0 ? m.f[1 - m.winner] : null,
      lying = !down || !down.dead || (down.state === 'down' && down.f > 20)
    if (m.online && scene) {
      if (scene.active) return
      scene = null
    }
    if (m.phase === 'ending' && m.match && m.done && lying && m.p > (m.late ? 60 : END)) finish(m)
  }
  let since = 0,
    asks = 0,
    before = -1,
    goes: (() => void) | null = null,
    still = 0,
    rerun = false
  const fresh = () => {
    since = asks = 0
    before = -1
  }
  function hurry(keys: number, real: number) {
    if (state.place === 'names') {
      const press = keys & ~before & BUTTONS
      before = keys
      since += real
      if (press) hop()
      return
    }
    const more = !scene && !goes && cinema.own && game.match.phase === 'ending'
    if (more && !rerun) {
      fresh()
      still = 0
    }
    rerun = more
    const press = keys & ~before & BUTTONS,
      calm = still > 0.5
    before = keys
    since += real
    asks -= real
    still = press ? 0 : still + real
    if (!press || (!human(0) && state.kind !== 'online') || state.place !== 'fight') return
    if (game.match.phase === 'off') {
      if (since > 0.2) leave()
    } else if (goes) {
      if (since > 0.8) leave()
    } else if (scene && cinema.own && since > 0.8) {
      if (asks > 0) leave()
      else {
        asks = 2.5
        present(() => ui.toast?.('Once more to skip', asks))
      }
    } else if (rerun && calm) cinema.skip()
  }
  function hop() {
    if (state.place === 'names') {
      if (since > 0.3) safe(() => ui.versus.skip?.())
    } else if (skips()) leave()
  }
  const skips = () =>
    state.place === 'fight' &&
    !game.paused &&
    (human(0) || state.kind === 'online') &&
    (game.match.phase === 'off' ? game.intro && since > 0.2 : !!goes && since > 0.8)
  let shown = false
  const offerSkip = () => {
    const on = skips()
    if (on !== shown) {
      shown = on
      safe(() => ui.skip?.(on, input.deviceFor?.(0)))
    }
  }
  function leave() {
    if (goes) return goes()
    acts.length = wait = 0
    if (asks > 0) {
      asks = 0
      present(() => ui.toast?.('', 0))
    }
    if (cinema.own) cinema.skip()
  }
  const then = (seconds: number, side: number) => {
    const go = (goes = () => {
      if (goes === go) {
        goes = null
        result(side)
      }
    })
    later(seconds, go)
  }
  const offered = (m: Match, side = m.winner) => finishersIn(m, (id) => !!cinema.has?.(id), side)
  function choice(m: Match) {
    safe(() => ui.finishers?.remaining?.((CHOOSE - m.p) / CHOOSE))
    const n = typedKeys(m),
      cards = offered(m),
      best = cards.length > 1 && n[1] > n[0] ? 1 : 0,
      now = best + ' ' + n[best]
    if (now !== lit) {
      lit = now
      safe(() => ui.finishers?.step?.(cards[best].id, n[best]))
    }
  }
  const offer = (m: Match, restore = false) => {
    const w = m.f[m.winner],
      time = m.phase === 'daze' ? (CHOOSE - m.p) / 60 : 0
    if (!human(w.side)) return
    present(() =>
      ui.finishers?.(time > 0 ? offered(m) : [], {
        time,
        face: w.face,
        player: state.kind === 'online' ? 0 : w.side,
        device: input.deviceFor?.(state.kind === 'online' ? 0 : w.side),
        restore,
        teach: hints.wants('rites'),
      }),
    )
    if (restore && time > 0) {
      lit = ''
      choice(m)
    }
  }

  function finish(m: Match) {
    if (state.kind === 'online') {
      state.session?.result()
      state.leaving = false
      if (ui.open) shut()
    }
    state.over = true
    const side = m.winner,
      w = m.f[side],
      perfect = w.hp >= w.max
    visit?.finish(side === (state.kind === 'online' ? state.side : 0))
    events.send('win', { side, perfect, ...(w.d?.presentation && { presentation: w.d.presentation }) })
    if (perfect) say('untouched')
    state.last = state.tape?.data || state.last
    hints.on = false
    if (state.kind === 'show') {
      pose('win', w, 1.1)
      return later(
        3.2,
        state.player
          ? () => {
              state.place = 'off'
              title()
            }
          : show,
      )
    }
    song('victory')
    if (cinema.now() && !(m.finisher === 'horizon' && cinema.has('win_grok'))) return then(0.9, side)
    then(pose('win', w, 1.1) ? 3.4 : 1.5, side)
  }
  function result(side: number) {
    const m = game.match,
      won = side === 0,
      [a, b] = sums,
      d: Result = {
        who: state.pair[side],
        winnerSide: side,
        names: state.pair.map(name),
        rounds: m.f.map((f) => f.wins),
        rows: [
          ['Damage', a.damage, b.damage],
          ['Best combo', a.combo, b.combo],
          ['Hits landed', a.hits, b.hits],
          ['Parries', a.parries, b.parries],
        ],
      }
    state.place = 'result'
    input.active = false
    bars(false)
    const at = safe(() => face?.(side))
    if (at != null) d.at = at
    if (state.kind === 'online') {
      state.sets[side]++
      d.line = state.players[side].name + ' · ' + d.rounds.join(' to ')
      d.online = true
      if (state.kept) d.ladder = `Fight ${state.kept.rung + 1}`
      d.alone = !state.session
    } else if (state.kind === 'versus') {
      state.sets[side]++
      d.next = 'Rematch'
      if (state.sets[0] + state.sets[1] > 1) d.line = `Matches ${state.sets.join(' to ')}`
    } else if (won && state.run) {
      const top = state.run.foe.last
      state.run.won()
      Object.assign(d, {
        next: 'Next fight',
        note: name(against(state.pair[0], state.run.rung, roster)),
        streak: state.run.streak,
        best: data.best,
      })
      if (top) d.line = 'The whole ladder. From here it never ends'
      else if (state.run.news && state.run.streak > 1) d.line = `${state.run.streak} in a row, your best run`
    } else if (state.run) {
      const w = m.f[side],
        left = w.hp / w.max,
        before = state.run.foe.hp
      d.next = 'Try again'
      d.tip = advice.tell(name(w.kit))
      if (d.tip) d.rows.pop()
      state.run.lost()
      d.line =
        state.run.streak > 1
          ? `The run ends at ${state.run.streak}, best ${data.best}`
          : left <= 0.3
            ? `${name(w.kit)} had ${Math.max(1, Math.round(left * 100))}% health left`
            : d.rounds[0]
              ? `You took a round from ${name(w.kit)}`
              : state.run.foe.hp < before
                ? `${name(w.kit)} starts weaker next time`
                : ''
    }
    if (state.kind === 'ladder') {
      d.public = !!host
      d.lesson = visit?.guide === false ? '' : reads?.suggest(data.skills || []) || 'punish'
      visit?.result(d.public)
    }
    if (won && state.kind === 'ladder') later(0.9, bring)
    state.ending = d
    safe(() => ui.result?.(d))
    if (d.public && ui.open) listen()
    if (!ui.open) later(2.5, rematch)
  }
  const timers: { t: number; fn: () => void }[] = []
  const later = (seconds: number, fn: () => void) => {
    const m = game.match
    timers.push({
      t: seconds,
      fn: () => {
        if (game.match === m) fn()
      },
    })
  }
  function clock(real: number) {
    if (game.paused) return
    for (const t of [...timers])
      if ((t.t -= real) <= 0) {
        timers.splice(timers.indexOf(t), 1)
        t.fn()
      }
  }
  const observe = (...event: GameEvent) => {
    state.lesson?.hear(...event)
    reads?.hear(...event)
  }
  events.on('*', (e, type) => {
    if (!state.lesson && !reads) return
    switch (type) {
      case 'jump':
        return observe(type, e)
      case 'land':
        return observe(type, e)
      case 'round':
        return observe(type, e)
      case 'swing':
        return observe(type, e)
      case 'block':
        return observe(type, e)
      case 'parry':
        return observe(type, e)
      case 'hit':
        return observe(type, e)
    }
  })
  const calm = () => state.kind === 'school' || state.kind === 'training' || state.kind === 'world'
  events.on('round', ({ n, final }) => {
    first = true
    if (!calm()) say(final ? 'final' : 'round', { n })
  })
  events.on('fight', () => {
    if (!calm()) say('fight')
  })
  const explain = (text: string) => {
      if (state.kind !== 'demo') present(() => ui.toast?.(text, 2.6))
    },
    gets = (by: number, over = false, why = '') => {
      if (by < 0) return 'Both get the round'
      const me = state.kind === 'online' ? by === state.side : by === 0 && human(0) && !human(1),
        what = over ? 'fight' : 'round'
      return `${me ? 'You' : name(game.match.f[by].kit)} ${why && `${me ? 'have' : 'has'} ${why} and `}${me ? 'win' : 'wins'} the ${what}`
    }
  events.on('timeup', (e) => {
    const hit = game.match.sudden && e.by >= 0
    say(hit ? 'firsthit' : 'time')
    explain(gets(e.by, e.match, hit ? '' : 'more health left'))
  })
  events.on('extra', () => {
    say('extra')
    explain('Same health left. The first hit wins')
  })
  events.on('ko', (e) => {
    if (e.double) {
      say('double')
      const m = game.match
      later(0.9, () => {
        if (game.match === m && state.place === 'fight') explain(gets(-1))
      })
    } else if (!e.match || !game.match.finishers) say('ko')
  })
  events.on('hit', (e) => {
    if (game.match.phase === 'daze') return
    if (e.armor) return say('armour', { side: e.side })
    const s = sums[e.by]
    if (s) {
      s.hits++
      s.damage += e.dmg
      s.combo = Math.max(s.combo, e.combo || 1)
    }
    if (e.counter) {
      if (!game.match.f[e.by]?.def?.answers) say('counter', { side: e.by })
    } else if (e.punish) say('punish', { side: e.by })
    else if (first && e.dmg && !e.last && state.kind !== 'training') say('first', { side: e.by })
    if (e.dmg) first = false
    learn('hit', e)
  })
  events.on('parry', (e) => {
    if (!e.tech && sums[e.side]) sums[e.side].parries++
    say(e.read === 'known' ? 'known' : e.read ? 'read' : e.tech ? 'tech' : 'parry', { side: e.side })
  })
  events.on('wall', (e) => say('wall', { side: 1 - e.side }))
  events.on('swing', (e) => learn('swing', e))
  events.on('block', (e) => learn('block', e))
  events.on('parry', (e) => learn('parry', e))
  events.on('throw', (e) => learn('throw', e))
  events.on('super', (e) => {
    if (playing() && human(e.side)) visit?.count('supers')
    learn('super', e)
  })
  events.on('finish', () => {
    say('finish')
    offer(game.match)
  })
  events.on('replay', ({ on }) => {
    if (on) safe(() => ui.hush?.())
    bars(on)
  })
  events.on('finisher', ({ id: chosen, side }) => {
    const slot = finishersIn(game.match, undefined, side).findIndex((f) => f.id === chosen),
      id = offered(game.match, side)[slot]?.id ?? chosen
    if (human(side)) {
      if (playing()) visit?.count('finishers')
      hints.done('rites')
      safe(() => ui.finishers?.step?.(id, 9, true))
      later(0.5, () => present(() => ui.finishers?.([])))
    }
    if (cinema.has(id)) {
      fresh()
      Promise.resolve(cinema.play(id, side, game.match)).catch(report)
      scene = cinema
      bars(true)
    }
  })

  return {
    begin,
    bars,
    hints,
    drill,
    training,
    teaches,
    practise,
    shut,
    fresh,
    stranger,
    step,
    after,
    update,
    hurry,
    leave,
    hop,
    offer,
    clock,
    playing,
    human,
    cancel() {
      goes = null
    },
  }
}
