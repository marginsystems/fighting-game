import type { Hints } from './hints.ts'
import type { Duel } from './online.ts'
import type { Guest, FloorView } from './floor.ts'
import type { Run } from './ladder.ts'
import type { Tape, TapeData } from './replay.ts'
import type { Lesson } from './lessons.ts'
import type { Roam } from './roam.ts'
import type { KeyMap } from './keys.ts'
import type { Settings } from './settings.ts'
interface FlowValues extends Settings {
  size: number
  keys: KeyMap[]
  drill: string
  dummy: string
  refill: boolean
  meter: boolean
  boxes: boolean
  numbers: boolean
}
import type { Fighter } from '../sim/fighter.ts'
import type { Match } from '../sim/match.ts'
import type { Action, Passed } from '../ui/contracts.ts'
import type { FlowOptions } from './contracts.ts'
import type { ReturnPlace } from './settings.ts'
import { styleOf } from '../fighter/roster.ts'
import { NAME as name } from '../names.ts'
import { finishersIn } from '../sim/ending.ts'
import { IN } from '../sim/limits.ts'
import { createAI } from './ai.ts'
import { createBattle } from './flow-battle.ts'
import { createNetwork } from './flow-network.ts'
import { FlowState, PEOPLE, present, safe, report, type ApplyPair, type Coming } from './flow-state.ts'
import { createRun, against, arcade, RUNGS, type Rival } from './ladder.ts'
import { createLesson, isLesson } from './lessons.ts'
import { createPartner } from './training.ts'
import { readTape } from './replay.ts'

export { FINGER } from './flow-battle.ts'

interface Flow {
  connectArcade: (room: string | null) => void
  readonly side: number
  readonly connected: boolean
  readonly net: Duel | null
  title: () => void
  show: () => void
  watch: (what?: unknown) => boolean
  loadReplay: (what?: unknown) => Promise<boolean>
  go: (what: string) => void
  comeBack: (was: ReturnPlace | null) => boolean
  act: (...[what, d]: Action) => void
  step: (m: Match, a: number, b: number) => void
  after: (m: Match) => void
  update: (real: number) => void
  clock: (real: number) => void
  hurry: (keys: number, real: number) => void
  leave: () => void
  pause: () => boolean
  resume: () => void
  hints: Hints
  teaches: () => boolean | 'practice'
  tell: () => void | undefined
  values: () => FlowValues
  record: (a: number, b: number) => void
  readonly atTitle: boolean
  wake: () => void
  hide: () => void
  readonly lesson: Lesson | null
  readonly strolls: boolean
  me: Roam['me']
  stroll(keys: number): number
  readonly others: Guest[]
  readonly meets: boolean
  look: () => FloorView
  readonly tape: TapeData | null
  readonly player: Tape | null
  readonly place: string
  readonly kind: string | null
  readonly run: Run | null
  readonly playing: boolean
}
export function createFlow(options: FlowOptions): Flow {
  const { game, ui, audio, input, memory, shots, boxes, score = arcade } = options
  const { host, roster, visit } = game
  const { settings, data } = memory,
    partner = createPartner()
  if (!roster.includes(data.who)) data.who = roster[0]
  const state = new FlowState([data.who, against(data.who, 0, roster)])
  let seed = 11
  const network = createNetwork(options, state, {
    quit: () => quit(),
    arrived: () => arrived(),
    shut: () => shut(),
    settled: (ready) => settled(ready),
    swap,
    startWorld: () => FIGHT.world(),
    tellComing: (ids) => tellComing(ids),
    select,
    stand: () => stand(),
    begin: (mode) => begin(mode),
    halt: () => {
      battle.cancel()
      forgetLesson()
    },
    climb: (from) => prepareFight(true, from),
  })
  const {
    floor,
    roam,
    together,
    meets,
    join,
    wake,
    openWorld,
    challenge,
    connectArcade,
    account,
    listen,
    stopSearch,
    hush,
    find,
    disconnect,
    lobby,
    connect,
  } = network
  const battle = createBattle(options, state, network, {
    title,
    show: () => show(),
    bring,
    rematch: () => act('rematch'),
  })
  const {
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
  } = battle

  function swap(change: () => void) {
    state.kind = 'demo'
    game.paused = false
    input.active = false
    hints.on = false
    bars(false)
    shots.whip(change, () => game.match.f)
  }
  const mind = (level: number, style: string, n = 0) =>
    createAI({ seed: (seed = (seed * 31 + 7 + n) % 9973), level, style })
  function rival(foe: Rival) {
    const ai = mind(foe.level, foe.style, data.fights)
    if (foe.n !== 0 || data.rung > 0 || data.best > 0) return ai
    let arrived = false
    return {
      read(me: Fighter, player: Fighter, m: Match) {
        if (m.phase !== 'fight' || m.round !== 1 || me.hp < me.max || m.p >= 210) return ai.read(me, player, m)
        arrived ||= Math.abs(me.x - player.x) <= 1.15
        return arrived ? 0 : player.x < me.x ? IN.L : IN.R
      },
    }
  }
  const FIGHT: Record<string, (intro?: boolean) => void> = {
    ladder(intro) {
      if (!state.run) return
      const foe = state.run.foe
      data.fights++
      memory.save()
      begin('ladder', { hands: [null, rival(foe)], rules: { hp: [1, foe.hp] }, intro, foe })
    },
    versus(intro) {
      begin('versus', { intro })
    },
    training() {
      partner.reset()
      begin('training', { hands: [null, partner], rules: { training: true, rounds: 1e9, finishers: false } })
      help()
    },
    world() {
      begin('world', { rules: { training: true, rounds: 1e9, finishers: false } })
      roam.enter()
      roam.rest()
      floor.again()
      join()
    },
  }
  const demo = () => {
    begin('demo', {
      people: game.pair,
      hands: [createAI({ seed: 11, level: 4 }), createAI({ seed: 5, level: 4 })],
      rules: { rounds: 1e9, finishers: false },
    })
    state.place = 'title'
  }
  const show = () =>
    begin('show', { people: ['sable', 'mako'], hands: [createAI({ seed: 11 }), createAI({ seed: 5 })] })
  function watch(what: unknown = state.last) {
    if (!what || state.session) return false
    const t = readTape(what)
    if (t.old) console.warn('this tape was made with other rules, the fight may differ')
    const people = t.data.pair || t.data.who
    if (game.preparePair && !people.every((id, i) => id === game.pair[i])) return false
    stopSearch()
    state.loading++
    shut()
    begin('show', { people, rules: t.data.match, free: t.data.free === true })
    state.player = t
    state.tape = null
    return true
  }
  async function loadReplay(what: unknown = state.last) {
    if (!what || state.session) return false
    const { data } = readTape(what),
      people = data.pair || data.who
    if (!game.preparePair || people.every((id, i) => id === game.pair[i])) return watch(what)
    const request = ++state.loading
    try {
      const apply = await game.preparePair(people)
      return request === state.loading && !state.session && !!apply() && watch(data)
    } catch {
      return false
    }
  }

  function bring() {
    if (state.coming || !state.run || state.place !== 'result' || !game.preparePair) return
    const ids = [state.pair[0], against(state.pair[0], state.run.rung, roster)]
    if (ids.every((id, i) => id === game.pair[i])) return
    const request = ++state.loading,
      load: Coming = {
        ids,
        there: false,
        go: game
          .preparePair(ids)
          .catch(() => null)
          .then((apply: ApplyPair | null) => {
            load.there = true
            return apply && request === state.loading ? apply : null
          }),
      }
    state.coming = load
  }
  function onward() {
    hush()
    const load = (bring(), state.coming),
      start = (change?: ApplyPair | null) => {
        state.coming = null
        swap(() => {
          if (change && !change()) state.pair = game.pair
          stand('fight')
        })
        names()
      }
    if (!load) return start()
    const mine = ++state.turn
    if (!load.there) safe(() => ui.resultLine?.(`${name(load.ids[1])} is on the way`))
    load.go
      .then((apply: ApplyPair | null) => {
        if (mine !== state.turn || state.place !== 'result') return
        if (apply) state.pair = load.ids
        start(apply)
      })
      .catch(report)
  }

  const settled = (go: () => void) => {
    const late = game.arenas?.settled()
    if (late) late.then(go).catch(report)
    else go()
  }
  const quit = () => {
    if (state.run) {
      state.run.end()
      state.run = null
    }
    state.kept = null
  }
  function title() {
    forgetLesson()
    disconnect()
    battle.cancel()
    state.loading++
    state.turn++
    quit()
    state.coming = null
    game.cancelPair?.()
    arrived()
    state.sets = [0, 0]
    if (state.place === 'off') demo()
    else swap(demo)
    state.place = 'title'
    safe(() => ui.title?.({ best: data.best }))
    if (!ui.open) go('ladder')
    else game.idle?.(next)
  }
  const stand = (tune?: string, came: number[] = []) => {
    const now = state.place,
      at = shots.name === 'select' ? shots.at : 0
    begin('demo', { tune })
    state.place = now
    const m = game.match
    m.f.forEach((f, i) => {
      const side = i ? 1 : -1,
        far = came.includes(i) ? dashes(f) : 0
      f.x = f.prevX = side * (0.95 + far)
      if (far) {
        f.go('dash')
        m.send?.('dash', { side: i, x: f.x, dir: f.face })
      }
    })
    shots.play('select', { x: 0, face: 1 }, 0, at)
  }
  const dashes = ({ d }: Fighter) => {
    let x = 0
    for (let i = 0; i < d.dashF; i++) {
      const t = i / d.dashF
      x += (d.dash / 60) * (t < 0.15 ? 0.5 + t * 3.33 : t < 0.6 ? 1 : 1 - 0.88 * ((t - 0.6) / 0.4) ** 1.15)
    }
    return Math.min(1.1, x || 0)
  }
  const next = () => {
    const n = roster.length,
      k = roster.indexOf(state.pair[0]),
      others = [1, -1, 2, -2, 3, -3].map((i) => roster[(((k + i) % n) + n) % n])
    return [
      ...others.flatMap((id: string) => (state.mode === 'versus' ? [id] : [id, against(id, 0, roster)])),
      ...roster,
    ]
  }
  const showSelection = () =>
    ui.select?.({
      mode: state.mode,
      p1: state.pair[0],
      p2: state.pair[1],
      mirror: state.mode === 'versus' && roster.length > 2,
    })
  function select(what: string) {
    forgetLesson()
    disconnect()
    quit()
    state.coming = null
    state.mode = PEOPLE[what] ? what : 'ladder'
    if (state.mode !== 'online') state.invite = ''
    if (state.mode !== 'versus' || state.pair[0] === state.pair[1])
      state.pair = [data.who, against(data.who, 0, roster)]
    state.offered = state.pair
    state.place = 'select'
    input.active = false
    game.paused = false
    safe(showSelection)
    prepare(state.pair, (switched, came) => (switched ? stand(undefined, came) : swap(() => stand())))
  }
  let told = false
  const tellComing = (ids: string[]) => {
    const away = ids.filter((id, i) => !game.pair.includes(id) && ids.indexOf(id) === i)
    if (away.length && game.preparePair) {
      told = true
      present(() => ui.toast?.(`${away.map(name).join(' and ')} ${away.length > 1 ? 'are' : 'is'} on the way`, 60))
    }
  }
  const arrived = () => {
    if (told) {
      told = false
      present(() => ui.toast?.('', 0))
    }
  }
  function prepare(ids: string[], done: (switched: boolean, came?: number[]) => void, from = 'select') {
    const request = ++state.loading
    arrived()
    if (!game.preparePair) return done(false)
    const switched = ids.some((id, i) => id !== game.pair[i])
    game
      .preparePair(ids)
      .then((apply: ApplyPair) => {
        if (request !== state.loading) return
        arrived()
        if (state.place !== from) return
        const before = game.pair
        if (switched) safe(() => game.melt?.())
        if (!apply()) return
        done(
          switched,
          [0, 1].filter((i) => ids[i] !== before[i]),
        )
        if (state.place === 'select') game.soon?.(next())
        else game.settled?.()
      })
      .catch(() => {
        if (request !== state.loading) return
        arrived()
        if (state.place !== from) return
        if (from === 'result') listen()
        if (from === 'school' || from === 'result' || from === 'fight')
          return present(() => ui.toast?.('Fighter could not load. Try again.'))
        state.pair = game.pair
        showSelection()
        present(() => ui.toast?.('Fighter could not load. Choose again.'))
      })
  }
  function forgetLesson() {
    state.lesson = null
    ui.coach?.(null)
  }
  function schoolMenu(passed: Passed | null = null) {
    hush()
    ++state.turn
    ++state.loading
    state.coming = null
    arrived()
    state.place = 'school'
    input.active = false
    game.paused = true
    hints.on = false
    boxes.on = false
    drill.start(game.match.f[0], 'off')
    ui.touch?.show?.(false)
    ui.training?.(false)
    ui.hud?.show?.(false)
    ui.coach?.(null)
    visit?.mark('school')
    ui.school?.({
      passed,
      cleared: data.skills || [],
      applied: data.applied || [],
      resume: !!state.lesson,
      ladder: !!state.run,
      who: data.who,
    })
  }
  function startLesson(id: string) {
    if (state.place !== 'school' || !isLesson(id)) return
    const ids = [data.who, against(data.who, 0, roster)]
    tellComing(ids)
    prepare(
      ids,
      () => {
        state.pair = ids
        state.mode = 'school'
        begin('school', { rules: { training: true, rounds: 1e9, finishers: false } })
        state.lesson = createLesson(id, game.match, {
          label: (a) => input.label(0, a, input.deviceFor?.(0)),
          show: (d) => ui.coach?.(d),
          visit,
          done(passed) {
            data.skills ||= []
            if (!data.skills.includes(id)) {
              data.skills.push(id)
              memory.save()
            }
            state.lesson = null
            schoolMenu(passed)
          },
        })
      },
      'school',
    )
  }
  function resumeDrill() {
    if (!state.lesson || state.place !== 'school') return
    ++state.loading
    arrived()
    shut()
    state.place = 'fight'
    game.paused = false
    input.active = true
    ui.touch?.show?.(true)
    state.lesson.refresh()
  }
  function prepareFight(fight = false, from = 'school') {
    if (state.place !== from) return
    const ids = [data.who, against(data.who, (state.run ?? state.kept)?.rung ?? 0, roster)]
    tellComing(ids)
    prepare(
      ids,
      () => {
        const { kept } = state
        if (!state.run && kept) {
          state.run = createRun({ memory, score, from: kept.rung, streak: kept.streak, falls: kept.falls })
          state.kept = null
        }
        network.stepOut()
        forgetLesson()
        state.pair = ids
        if (!state.run && !fight) return go('training')
        if (!state.run) {
          game.paused = false
          shut()
          stand('fight')
          return go('ladder')
        }
        state.mode = 'ladder'
        if (state.run.over) state.run.again()
        game.paused = false
        shut()
        stand('fight')
        names()
      },
      from,
    )
  }

  function names() {
    const mine = ++state.turn,
      stage = state.mode === 'ladder' && state.run ? state.run.foe : null
    const foe = stage ? { who: state.pair[1], line: stage.name } : state.pair[1]
    const ladder = stage && { fight: stage.n + 1, total: RUNGS.length }
    state.place = 'names'
    hints.on = false
    input.active = true
    fresh()
    Promise.resolve(safe(() => ui.versus?.(state.pair[0], foe, { ladder })))
      .then(() => {
        if (mine === state.turn)
          settled(() => {
            if (mine !== state.turn || state.place !== 'names') return
            if (!game.match.f.some(stranger)) safe(() => game.melt?.())
            FIGHT[state.mode](true)
          })
      })
      .catch(report)
  }
  function go(what: string) {
    if (what === 'online') {
      if (!host) return title()
      if (state.place === 'off') demo()
      return openWorld()
    }
    if (what === 'fight') what = 'ladder'
    if (!PEOPLE[what]) return what === 'show' ? show() : title()
    quit()
    state.mode = what
    state.sets = [0, 0]
    if (what === 'ladder') state.run = createRun({ memory, score })
    if (what === 'school') return schoolMenu()
    if (what === 'training') return again()
    if (state.place === 'off') stand()
    names()
  }
  let gone = false
  function renew() {
    if (gone || !['title', 'pause', 'result'].includes(state.place)) return
    gone = true
    if (state.place === 'pause' || state.place === 'result') {
      const on = state.kind === 'ladder' ? state.run : null
      game.bookmark.keep({
        mode: state.mode,
        pair: on ? [state.pair[0], against(state.pair[0], on.rung, roster)] : state.pair,
        sets: state.sets,
        run: on ? { rung: on.rung, streak: on.over ? 0 : on.streak, falls: on.falls } : null,
      })
    }
    Promise.resolve(safe(() => ui.cover?.()))
      .then(() => game.reload())
      .catch(report)
  }
  function comeBack(was: ReturnPlace | null) {
    if (!was || state.place !== 'off') return false
    if (was.mode === 'online') {
      if (!host) return false
      go('online')
      return true
    }
    if (!was.pair.every((id, i) => id === game.pair[i])) return false
    state.mode = was.mode
    state.sets = [...was.sets]
    state.pair = [...was.pair]
    if (was.mode === 'ladder')
      state.run = createRun({ memory, score, from: was.run.rung, streak: was.run.streak, falls: was.run.falls })
    if (state.mode === 'training') again()
    else {
      stand()
      names()
    }
    return true
  }
  const again = () => {
    const now = state.place === 'off',
      mine = ++state.turn,
      start = () => {
        if (mine === state.turn) FIGHT[state.mode](false)
      }
    shut()
    state.place = 'names'
    if (now) start()
    else settled(() => mine === state.turn && swap(start))
  }

  function pause() {
    if (!playing() || game.paused) return false
    if (state.lesson) {
      schoolMenu()
      return true
    }
    if (state.kind === 'online') {
      state.leaving = true
      input.active = false
      state.session?.input(0)
      ui.lobby({ leaving: true })
      return true
    }
    const m = game.match
    game.paused = true
    state.place = 'pause'
    if (m.phase === 'daze') present(() => ui.finishers?.([]))
    safe(() =>
      ui.pause?.({
        who: m.f[0].kit,
        training: state.kind === 'training',
        online: together(),
        searching: state.searching,
        device: input.deviceFor?.(0),
      }),
    )
    input.active = !ui.open
    return true
  }
  function resume() {
    if (state.place === 'school' && state.lesson) return resumeDrill()
    if (state.place !== 'pause') return
    shut()
    state.place = 'fight'
    game.paused = false
    input.active = true
    if (game.match.phase === 'daze') offer(game.match, true)
  }

  const values = () => ({
      ...settings,
      ...training,
      sound: !audio.muted,
      size: game.size,
      keys: [input.keys(0), input.keys(1)],
    }),
    tell = () => safe(() => ui.set?.(values()))
  function help() {
    partner.does = training.dummy
    boxes.on = state.kind === 'training' && training.boxes
    const m = game.match
    if (state.kind === 'training') {
      m.heals = training.refill
      m.full = training.meter
    }
  }
  function act(...[what, d]: Action) {
    const m = game.match
    switch (what) {
      case 'find':
        find()
        break
      case 'changeStudent':
        if (state.place === 'school' && !state.run) select('school')
        break
      case 'school':
        if (state.place === 'title') {
          const mine = ++state.turn
          settled(() => {
            if (mine === state.turn && state.place === 'title' && ui.open === 'title') go('school')
          })
        } else if (state.place === 'result' && state.kind === 'ladder') {
          visit?.mark('invited')
          schoolMenu()
          if (state.ending?.lesson) startLesson(state.ending.lesson)
        } else if (state.place === 'pause' && state.kind === 'training') schoolMenu()
        break
      case 'lesson':
        startLesson(d.id)
        break
      case 'resumeDrill':
        resumeDrill()
        break
      case 'continueFight':
        if (state.place === 'result' && state.kept) {
          disconnect()
          prepareFight(true, 'result')
        } else if (state.run) prepareFight()
        break
      case 'spar':
        if (meets()) prepareFight(true, 'fight')
        break
      case 'freePractice':
        if (!state.run) prepareFight()
        break
      case 'applyLesson':
        if (!state.run) prepareFight(true)
        break
      case 'arena':
        if (state.place === 'title') present(() => game.arenas?.pick(d.id))
        break
      case 'play':
        if (state.place === 'title') {
          if (d.mode === 'online' && host && !state.invite) openWorld()
          else select(d.mode)
        }
        break
      case 'hover':
      case 'pick': {
        if (state.place !== 'select' || !roster.includes(d.p1)) break
        state.changed = true
        const ids = [d.p1, d.p2 && roster.includes(d.p2) ? d.p2 : against(d.p1, 0, roster)]
        prepare(ids, (switched, came) => {
          state.pair = ids
          if (switched) stand(undefined, came)
          if (what === 'hover') {
            if (!switched && !game.match.f.every((f, i) => f.who === styleOf(ids[i]))) swap(() => stand())
            return
          }
          visit?.choose(ids.slice(0, state.mode === 'versus' ? 2 : 1).filter((id, i) => id !== state.offered[i]))
          data.who = state.pair[0]
          memory.save()
          if (state.mode === 'online' && state.invite) {
            state.sets = [0, 0]
            if (!switched) stand()
            lobby()
          } else if (state.mode === 'online') openWorld()
          else go(state.mode)
        })
        if (what === 'pick') tellComing(ids)
        break
      }
      case 'saveFighter':
        account('save', d.fighter).catch(report)
        break
      case 'editProfile':
        account('edit').catch(report)
        break
      case 'connect':
        connect(d)
        break
      case 'cancelOnline':
        if (state.place === 'lobby') network.giveUp()
        break
      case 'continueOnline':
        if (state.leaving && state.kind === 'online') {
          state.leaving = false
          shut()
          input.active = true
          ui.hud.show(true)
          ui.touch?.show(true)
          if (m.phase === 'daze') offer(m, true)
        }
        break
      case 'pause':
        pause()
        break
      case 'resume':
        resume()
        break
      case 'restart':
        if (state.place === 'pause') {
          if (state.kind === 'ladder' && state.run) {
            const run = state.run
            if (run.streak) present(() => ui.toast?.(`Run over: ${run.streak} ${run.streak === 1 ? 'win' : 'wins'}`))
            state.run.end()
            state.run.again()
          }
          again()
        }
        break
      case 'rematch':
        if (state.place === 'result') {
          hush()
          if (state.kind === 'online') {
            if (!state.session) openWorld()
            else {
              lobby({ status: 'Rematch?', message: 'Waiting for your opponent…' })
              state.session.rematch()
            }
          } else if (state.kind !== 'ladder') again()
          else if (state.pair.some((id, i) => id !== game.pair[i])) prepareFight(true, 'result')
          else if (state.run?.over) {
            state.run.again()
            again()
          } else onward()
        }
        break
      case 'world':
        if (host && (state.place === 'result' || state.place === 'lobby' || state.leaving)) openWorld()
        break
      case 'friend':
        if (state.place === 'pause' && together()) {
          disconnect()
          const mine = ++state.turn
          lobby({ friend: true })
          swap(() => {
            if (mine === state.turn) stand()
          })
        }
        break
      case 'meet':
        challenge(d.id)
        break
      case 'refuse':
        network.refuse()
        break
      case 'select':
        if (state.place === 'pause' || state.place === 'result' || state.place === 'lobby') select(state.mode)
        break
      case 'title':
        if (state.place !== 'title') title()
        break
      case 'back':
        if (d.from === 'select' && state.place === 'select') title()
        break
      case 'finisher':
        if (m.phase === 'daze' && human(m.winner)) {
          const at = [finishersIn(m), finishersIn(m, () => false)].map((l) => l.findIndex((f) => f.id === d.id))
          game.tap(m.winner, at.find((i) => i >= 0) === 1 ? IN.Y : IN.X)
        }
        break
      case 'touch':
        input.touch(d.held)
        break
      case 'set':
        if (d.name === 'hints' && d.value && !settings.hints) hints.again()
        memory.set(d.name, d.value)
        if (d.name === 'hints' && state.kind === 'training') practise()
        if (d.name === 'sound') safe(() => audio.setMuted?.(!d.value))
        break
      case 'train':
        if (d.name in training) {
          if (d.name === 'drill' || d.name === 'dummy') {
            if (typeof d.value !== 'string') break
            training[d.name] = d.value
          } else {
            if (typeof d.value !== 'boolean') break
            training[d.name] = d.value
          }
          help()
          if (d.name === 'drill' && state.kind === 'training') {
            hints.on = false
            practise()
          }
        }
        break
      case 'skip':
        hop()
        break
      case 'light':
        if (state.place === 'pause' || state.place === 'result') {
          memory.set('quality', 'light')
          renew()
        }
        break
      case 'renew':
        if (state.place === 'pause' && state.kind === 'ladder') state.run?.end()
        renew()
        break
      case 'bind':
        input.change(d.player, d.button, d.code)
        tell()
        break
      case 'hint':
        hints.close()
        break
    }
  }

  return {
    connectArcade,
    get side() {
      return state.side
    },
    get connected() {
      return !!state.session
    },
    get net() {
      return state.kind === 'online' && state.place === 'fight' && !state.over ? state.session : null
    },
    title,
    show,
    watch,
    loadReplay,
    go,
    comeBack,
    act,
    step,
    after,
    update,
    clock,
    hurry,
    leave,
    pause,
    resume,
    hints,
    teaches,
    tell,
    values,
    record: (a: number, b: number) => {
      state.tape?.step(a, b)
      if (state.session?.roams && together()) floor.step(a, game.match)
    },
    get atTitle() {
      return state.place === 'title' && state.kind === 'demo' && !told && !gone && !state.session
    },
    wake,
    hide: network.hide,
    get lesson() {
      return state.lesson
    },
    get strolls() {
      return state.kind === 'world' && (state.place === 'fight' || state.place === 'pause')
    },
    me: roam.me,
    stroll(keys: number) {
      if (keys && meets()) visit?.input('world')
      const [f, foe] = game.match.f
      foe.invincible = 9
      return roam.step(keys, f, floor.people)
    },
    get others() {
      return [...floor.guests.values()]
    },
    get meets() {
      return meets()
    },
    look: network.look,
    get tape() {
      return state.tape?.data || state.last
    },
    get player() {
      return state.player
    },
    get place() {
      return state.place
    },
    get kind() {
      return state.kind
    },
    get run() {
      return state.run
    },
    get playing() {
      return playing()
    },
  }
}
