import type { Floor, FloorView, Guest } from './floor.ts'
import type { Roam } from './roam.ts'
import { NAME as name } from '../names.ts'
import type { Connection, Lobby } from '../ui/contracts.ts'
import type { FlowOptions } from './contracts.ts'
import { createFloor } from './floor.ts'
import { createScout } from './flow-scout.ts'
import { createSearch } from './flow-search.ts'
import { createRival, RIVAL } from './hall-rival.ts'
import { present, report, safe, type FlowState } from './flow-state.ts'
import { against, rung, RUNGS } from './ladder.ts'
import { duel, roomCode, type DuelCallbacks, type DuelOptions, type Profile } from './online.ts'
import { createRoam, spot } from './roam.ts'

interface Navigation {
  quit: () => void
  arrived: () => void
  shut: () => void
  settled: (ready: () => void) => void
  swap: (change: () => void) => void
  startWorld: () => void
  tellComing: (ids: string[]) => void
  select: (mode: string) => void
  stand: () => void
  begin: (mode: string) => void
  halt: () => void
  climb: (from: string) => void
}

type Callbacks = Omit<DuelCallbacks, 'end'> & { lost?: DuelCallbacks['end'] }

interface Network {
  update: (real: number) => void
  hide: () => void
  floor: Floor
  roam: Roam
  together: () => boolean
  meets: () => boolean
  join: () => void
  wake: () => void
  openWorld: () => void
  challenge: (id?: string) => void
  spar: () => void
  readonly others: Guest[]
  refuse: () => void
  stepOut: () => void
  giveUp: () => void
  connectArcade: (room: string | null) => void
  account: (action: string, fighter?: string) => Promise<void>
  backToResult: (message?: string) => void
  listen: () => void
  stopSearch: () => void
  hush: () => void
  find: () => void
  disconnect: () => void
  lobby: (options?: Lobby) => void
  connect: (connection: Connection) => void
  look: () => FloorView
}
export function createNetwork(
  { game, ui, input, events, memory }: FlowOptions,
  state: FlowState,
  navigation: Navigation,
): Network {
  const { host, roster, visit } = game
  const { data } = memory
  const { quit, arrived, shut, settled, swap, startWorld, tellComing, select, stand, begin, halt, climb } = navigation
  let profile: Profile | null = null,
    saving = false
  let retry = 0,
    tries = 0,
    off = '',
    said = '',
    saying = 0,
    sparring = false
  const PATIENCE = 30,
    LOOKING = 'Looking for the others…',
    AGAIN = 'Reconnecting…',
    roam = createRoam(),
    opponent = (kit: string) => against(kit, 0, roster),
    rival = createRival(opponent)
  const floor = createFloor({
    net: {
      say: (d) => state.session?.say(d),
      ask: (id) => state.session?.ask(id),
      unask: () => state.session?.unask(),
      yes: (id) => state.session?.yes(id),
      no: (id) => state.session?.no(id),
    },
    partner: opponent,
    ring(g) {
      events.send('ui', { name: 'start' })
      input.shake?.(0, 0.3, 0.5, 160)
      if (game.paused) present(() => ui.toast?.(`${g.name} wants to fight. Resume to answer`, 4))
    },
  })
  const search = createSearch({ state, dial: () => open({ mode: 'quick' }, { wait: () => search.waiting() }) })
  const together = () => state.kind === 'world' && !!host,
    meets = () => together() && state.place === 'fight' && !game.paused,
    awake = () => [...floor.guests.values()].some((g) => !g.away),
    next = () => state.kept?.rung ?? 0
  const solo = () => state.place === 'result' && state.kind === 'ladder'
  const scout = createScout({
    dial: (callbacks) => duel(host!, { mode: 'watch', fighter: data.who, roster }, callbacks),
    wanted: () =>
      !!host?.connect &&
      !state.searching &&
      (solo() ? !state.session : together() && !!state.session?.roams && ['fight', 'pause'].includes(state.place)),
    tell(waiting) {
      if (waiting) visit?.mark('available')
      if (!together()) return ui.opponent?.(waiting ? 'ready' : 'idle')
      if (!waiting) return
      events.send('ui', { name: 'start' })
      if (game.paused) present(() => ui.toast?.('Somebody is looking for a fight', 4))
    },
  })
  function keep() {
    const { run } = state
    return run ? { rung: run.rung, streak: run.over ? 0 : run.streak, falls: run.falls } : state.kept
  }
  function wait(real: number) {
    if (awake() || search.sign()?.what === 'found') rival.leave()
    else if (state.session?.roams || (off && off !== LOOKING && off !== AGAIN))
      rival.come(against(data.who, next(), roster), roam.me)
    rival.update(real, roam.me)
  }
  const empty = () => {
    hush()
    floor.clear()
    rival.leave()
  }
  async function spar() {
    const mine = state.turn
    rival.leave()
    sparring = true
    try {
      await game.alone?.()
    } finally {
      sparring = false
    }
    if (mine !== state.turn || !meets()) return
    state.hall = true
    state.kept ??= { rung: 0, streak: 0, falls: 0 }
    climb('fight')
  }
  function join() {
    retry = 0
    if (state.session || !together()) return
    if (!tries && !off) off = LOOKING
    open(
      { mode: 'world', at: () => spot(roam.me) },
      {
        floor(d) {
          tries = 0
          off = ''
          floor.enter(d)
          listen()
        },
        at: floor.at,
        came: floor.came,
        gone: floor.gone,
        did: floor.did,
        asked: floor.askedBy,
        unasked: floor.unasked,
        refused: floor.refused,
        lost(message, code?: string) {
          floor.clear()
          if (code === 'version' || code === 'busy') off = message
          else {
            off = AGAIN
            retry = Math.min(3, 0.35 * 1.7 ** tries++) * (0.8 + Math.random() * 0.4)
          }
        },
      },
    )
  }
  function wake() {
    if (search.wake()) visit?.queue()
    listen()
    if (together() && !state.session && retry > 0) {
      tries = 0
      join()
    }
  }
  function openWorld() {
    const kept = keep()
    hush()
    rival.leave()
    part()
    quit()
    state.kept = kept
    state.coming = null
    state.mode = 'online'
    state.sets = [0, 0]
    const request = ++state.loading,
      mine = ++state.turn,
      who = data.who,
      other = game.pair.find((id) => id !== who) || against(who, 0, roster),
      ids = [who, other]
    const start = (apply?: () => void) => {
      if (request !== state.loading || mine !== state.turn) return
      arrived()
      shut()
      if (state.place === 'title' || state.place === 'off') state.place = 'names'
      settled(
        () =>
          mine === state.turn &&
          swap(() => {
            if (mine !== state.turn) return
            if (apply) apply()
            state.pair = game.pair.includes(who) ? ids : [...game.pair]
            startWorld()
          }),
      )
    }
    if (!game.preparePair || game.pair.includes(who)) return start()
    tellComing(ids)
    game
      .preparePair(ids)
      .then(start, () => start())
      .catch(report)
  }
  function challenge(id?: string) {
    if (!meets() || sparring) return
    if (id === RIVAL || (!id && !awake() && rival.close && !scout.ready)) void spar().catch(report)
    else if (id || floor.guests.size) floor.meet(id)
    else if (!state.searching) {
      if (!off && saying <= 0) find()
    } else if (!search.fresh) void spar().catch(report)
  }
  function refuse() {
    if (meets() && !floor.refuse() && state.searching) find()
  }
  input.on?.('meet', () => challenge())
  input.on?.('refuse', refuse)
  function connectArcade(room: string | null) {
    if (!host) return
    state.invite = roomCode(room)
    if (state.invite && state.place === 'title') select('online')
    if (!host.profile) return
    host
      .profile('status')
      .then((p) => {
        if (saving || profile) return
        profile = p
        ui.profile?.(p)
        if (!state.changed && ['title', 'select'].includes(state.place) && p?.fighter && roster.includes(p.fighter)) {
          state.pair = [p.fighter, against(p.fighter, 0, roster)]
          data.who = p.fighter
          memory.save()
          if (state.place === 'select') select(state.mode)
        }
      })
      .catch(() => {})
  }
  async function account(action: string, fighter?: string) {
    if (!host?.profile || saving || state.place !== 'select') return
    if (action === 'save' && (!fighter || !roster.includes(fighter))) return
    state.changed = saving = true
    try {
      if (fighter) {
        data.who = fighter
        memory.save()
      }
      profile = await host.profile(action, fighter)
      ui.profile?.(profile)
      if (fighter && profile?.fighter === fighter) present(() => ui.toast?.(name(fighter) + ' saved'))
    } catch {
      present(() => ui.toast?.('Could not reach your account. Try again.'))
    } finally {
      saving = false
    }
  }
  function backToResult(message?: string) {
    if (!state.soloPair || !state.ending) return
    state.pair = state.soloPair
    disconnect()
    ++state.turn
    ++state.loading
    state.coming = null
    game.cancelPair?.()
    arrived()
    state.place = 'result'
    state.kind = state.mode = 'ladder'
    state.over = true
    input.active = false
    visit?.cancel()
    ui.result(state.ending)
    ui.opponent?.('idle')
    listen()
    if (message) present(() => ui.toast?.(message))
  }
  function listen() {
    if (state.searching && solo()) ui.opponent?.(state.room ? 'room' : 'search')
    else scout.listen()
  }
  const { hush } = scout
  const screen = () => {
    if (together()) return 'world'
    if (state.place === 'result') return 'result'
    return state.kind === 'ladder' ? 'solo' : state.kind === 'school' || state.kind === 'training' ? 'practice' : 'menu'
  }
  function stopSearch() {
    hush()
    if (state.searching) {
      const { room } = state
      search.stop()
      if (!room) visit?.cancel(screen())
    }
    if (state.kind === 'ladder' && state.place === 'result') ui.opponent?.('idle')
  }
  function find() {
    if (!host?.connect) return
    if (state.searching) {
      stopSearch()
      listen()
      return
    }
    if (state.seek || (meets() ? !state.session?.roams : state.session)) return
    if (!meets() && (state.place !== 'result' || state.kind !== 'ladder')) return
    hush()
    visit?.queue()
    search.start()
    listen()
  }
  function stepOut() {
    hush()
    if (state.session?.roams || together()) {
      state.session?.close()
      state.session = null
    }
    retry = tries = saying = 0
    off = ''
    empty()
  }

  function disconnect() {
    stopSearch()
    part()
  }
  function part() {
    search.settled()
    state.quickDuel = false
    state.soloPair = null
    state.session?.close()
    state.session = null
    state.leaving = false
    if (!state.searching) state.room = ''
    retry = tries = saying = 0
    floor.clear()
  }
  function lobby(options: Lobby = {}) {
    state.place = 'lobby'
    input.active = false
    ui.lobby({ ...options, fighter: data.who, invite: state.invite, profile })
  }
  function connect({ mode: route, code }: Connection) {
    if (!host || state.session || state.place !== 'lobby' || !['create', 'join'].includes(route)) return
    if (route === 'join' && !roomCode(code)) return
    state.invite = ''
    lobby({ status: 'Connecting…' })
    open(
      { mode: route, code },
      {
        wait(code) {
          state.room = code
          lobby({ status: 'Private room', code })
        },
      },
    )
  }
  function setAside() {
    if (state.place !== 'lobby' || !state.room || !state.session) return
    state.seek = state.session
    state.session = null
    search.host()
    lobby({ status: 'The room stays open', message: 'Loading the fight…' })
    state.hall = true
    state.kept = keep() ?? { rung: 0, streak: 0, falls: 0 }
    climb('lobby')
  }
  function open(options: Omit<DuelOptions, 'roster' | 'fighter'>, more: Callbacks) {
    if (!host) return
    const shared = options.mode === 'world',
      quick = options.mode === 'quick'
    let met = false,
      found = false,
      started = false
    const current = () => state.seek === own || state.session === own
    const own = duel(
      host,
      { fighter: data.who, roster, ...options },
      {
        ...more,
        async load(d) {
          if (!current()) return
          const { room } = state
          found ||= state.seek === own
          if ((found || shared) && !met) state.quickDuel = quick || (state.searching && !room)
          if (found) await meet(d.players[1 - d.side].name)
          else if (state.searching) {
            search.stop()
            if (!room) visit?.paired()
          }
          state.room = ''
          if (state.session !== own) return
          met = true
          state.turn++
          state.side = d.side
          state.players = d.players
          const ids = state.players.map((p) => p.fighter)
          game.paused = false
          empty()
          lobby({
            status: shared ? 'Challenge accepted' : 'Opponent found',
            message: 'You fight ' + state.players[1 - state.side].name + '. Loading fighters…',
          })
          if (found && !state.soloPair && state.kind !== 'world')
            swap(() => {
              if (state.session === own && state.place === 'lobby') stand()
            })
          await game.alone?.()
          if (state.session !== own) return
          await game.arenas?.settled(5)
          if (state.session !== own) return
          if (!game.preparePair) throw new Error('Fighter loading unavailable')
          const apply = await game.preparePair(ids)
          if (state.session !== own) return
          if (!apply()) throw new Error('Pair changed during loading')
          state.pair = ids
          stand()
          const labels = state.players.map((p, i: number) => ({
            who: p.fighter,
            line: (i === state.side ? 'You · ' : '') + p.name + (p.x ? '  /  X @' + p.x : ''),
          }))
          await ui.versus(labels[0], labels[1])
        },
        start() {
          if (state.session !== own) return
          started = true
          if (state.mode !== 'online' || state.run) {
            const kept = keep()
            state.soloPair = null
            quit()
            state.kept = kept
            state.mode = 'online'
            state.sets = [0, 0]
          }
          begin('online')
        },
        end(message, code?: string) {
          if (!current()) return
          if (state.seek === own) {
            if (search.ended(code)) return
            stopSearch()
            if (quick) visit?.cancel(screen())
            if (code !== 'busy') listen()
            present(() => ui.toast?.(message))
            return
          }
          state.session = null
          state.leaving = false
          search.settled()
          if (found && !started) return fellThrough(message, quick && code === 'left')
          if (shared && !met) return more.lost?.(message, code)
          if (state.place === 'result' && state.ending) {
            const latest = (state.ending = { ...state.ending, alone: true })
            safe(() => ui.result?.(latest))
          }
          if (state.place === 'result' || (state.place === 'fight' && state.kind === 'online' && game.match?.done))
            return present(() => ui.toast?.(message))
          if (shared || (state.kind === 'online' && state.place === 'fight')) {
            openWorld()
            said = message
            saying = 3
            return
          }
          lobby({ message })
        },
      },
    )
    if (quick) state.seek = own
    else state.session = own

    async function meet(name: string) {
      met = true
      const hall = state.session
      state.session = own
      state.seek = null
      hall?.close()
      empty()
      retry = 0
      if (quick) visit?.paired()
      const calm = state.place === 'result' && state.kind === 'ladder'
      ui.opponent?.('idle')
      const notice = search.found(name)
      if (!calm) await notice
      if (state.session !== own) return
      search.settled()
      if (calm && state.run) state.soloPair = state.pair
      state.loading++
      state.coming = null
      arrived()
      halt()
    }
  }
  function fellThrough(message: string, again: boolean) {
    const said_ = again ? 'Your opponent left. Still searching' : message
    if (state.soloPair) backToResult(said_)
    else if (state.place === 'lobby') {
      if (state.run) {
        lobby({ status: 'Back to the ladder', message: said_ + (again ? '…' : '') })
        climb('lobby')
      } else {
        openWorld()
        said = said_
        saying = 3
      }
    } else {
      if (together()) join()
      present(() => ui.toast?.(said_))
    }
    if (!again) return
    hush()
    visit?.queue()
    search.start()
    listen()
  }
  function giveUp() {
    if (state.soloPair) return backToResult()
    const quick = state.quickDuel
    disconnect()
    if (state.run) climb('lobby')
    else if (quick) openWorld()
    else lobby()
  }
  function update(real: number) {
    search.update(real)
    scout.update(real)
    ui.search?.(['title', 'select', 'lobby', 'off'].includes(state.place) ? null : search.sign())
    if (retry > 0 && (retry -= real) <= 0) join()
    if (together() && (state.place === 'fight' || state.place === 'pause')) {
      floor.update(real, roam.me)
      if (!sparring) wait(real)
      if (!game.paused) saying -= real
    }
  }
  function hide() {
    hush()
    if (!state.searching || state.room) return
    search.hide()
    visit?.cancel(screen())
  }

  return {
    update,
    hide,
    floor,
    roam,
    together,
    meets,
    join,
    wake,
    openWorld,
    challenge,
    spar: () => (state.place === 'lobby' ? setAside() : challenge(RIVAL)),
    get others() {
      return [...floor.guests.values(), ...(rival.guest && together() ? [rival.guest] : [])]
    },
    refuse,
    stepOut,
    giveUp,
    connectArcade,
    account,
    backToResult,
    listen,
    stopSearch,
    hush,
    find,
    disconnect,
    lobby,
    connect,
    look: () => {
      const sign = search.sign(),
        found = sign?.what === 'found',
        news = found || sparring ? 'Get ready' : saying > 0 ? said : '',
        d = floor.look(news || off),
        g = rival.guest,
        free = d.what === 'alone' || (d.what === 'near' && !awake()) || (d.what === 'off' && !news)
      d.room = !!state.room
      d.long = sign?.what === 'search' && sign.seconds >= PATIENCE
      if (g) {
        d.tags.push({ id: g.id, name: g.name, cpu: true, near: free && rival.close, away: false, hot: false, g })
        if (free) {
          const n = next()
          d.goal = `${n < RUNGS.length ? `Fight ${n + 1} of ${RUNGS.length}` : rung(n).name}: ${g.name} waits`
          if (scout.ready && !state.searching && state.session?.roams) return Object.assign(d, { action: 'join' })
          if (rival.close) Object.assign(d, { what: 'near', id: g.id, name: g.name })
          else if (d.what !== 'alone') return d
          if (state.searching) d.action = 'search'
          else if (!rival.close && state.session?.roams) d.action = 'find'
        }
      } else if (d.what === 'alone') {
        if (state.searching) d.action = 'search'
        else if (state.session?.roams) d.action = scout.ready ? 'join' : 'find'
      }
      return d
    },
  }
}
