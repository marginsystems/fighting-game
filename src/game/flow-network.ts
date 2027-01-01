import type { Floor, FloorView } from './floor.ts'
import type { Roam } from './roam.ts'
import { NAME as name } from '../names.ts'
import type { Connection, Lobby } from '../ui/contracts.ts'
import type { FlowOptions } from './contracts.ts'
import { createFloor } from './floor.ts'
import { present, report, safe, type FlowState } from './flow-state.ts'
import { against } from './ladder.ts'
import { duel, roomCode, type Duel, type DuelCallbacks, type DuelOptions, type Profile } from './online.ts'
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
  connectArcade: (room: string | null) => void
  account: (action: string, fighter?: string) => Promise<void>
  backToResult: (message?: string) => void
  listen: () => void
  stopSearch: () => void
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
  const { quit, arrived, shut, settled, swap, startWorld, tellComing, select, stand, begin } = navigation
  let scout: Duel | null = null,
    profile: Profile | null = null,
    saving = false
  let retry = 0,
    tries = 0,
    off = '',
    said = '',
    saying = 0
  const LOOKING = 'Looking for the others…',
    AGAIN = 'Reconnecting…',
    roam = createRoam()
  const floor = createFloor({
    net: {
      say: (d) => state.session?.say(d),
      ask: (id) => state.session?.ask(id),
      unask: () => state.session?.unask(),
      yes: (id) => state.session?.yes(id),
      no: (id) => state.session?.no(id),
    },
    partner: (kit: string) => against(kit, 0, roster),
    ring(g) {
      events.send('ui', { name: 'start' })
      input.shake?.(0, 0.3, 0.5, 160)
      if (game.paused) present(() => ui.toast?.(`${g.name} wants to fight. Resume to answer`, 4))
    },
  })
  const together = () => state.kind === 'world' && !!host,
    meets = () => together() && state.place === 'fight' && !game.paused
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
    if (state.place === 'result' && state.kind === 'ladder') listen()
    if (together() && !state.session && retry > 0) {
      tries = 0
      join()
    }
  }
  function openWorld() {
    disconnect()
    quit()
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
    if (!meets()) return
    if (!id && !floor.guests.size && !off && (state.searching || saying <= 0)) find()
    else floor.meet(id)
  }
  input.on?.('meet', () => challenge())
  input.on?.('refuse', () => {
    if (meets()) {
      if (state.searching) find()
      else floor.refuse()
    }
  })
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
    if (
      !host?.connect ||
      state.session ||
      scout ||
      state.searching ||
      state.place !== 'result' ||
      state.kind !== 'ladder'
    )
      return
    const own = (scout = duel(
      host,
      { mode: 'watch', fighter: data.who, roster },
      {
        available(waiting) {
          if (scout !== own || state.place !== 'result') return
          if (waiting) visit?.mark('available')
          ui.opponent?.(waiting ? 'ready' : 'idle')
        },
        end() {
          if (scout !== own) return
          scout = null
          ui.opponent?.('idle')
        },
      },
    ))
  }
  function stopSearch() {
    scout?.close()
    scout = null
    if (state.searching) {
      state.searching = false
      state.session?.close()
      state.session = null
      state.quickDuel = false
      visit?.cancel(together() ? 'world' : 'result')
    }
    if (state.kind === 'ladder' && state.place === 'result') ui.opponent?.('idle')
  }
  function find() {
    const hall = meets()
    if (!host?.connect || (!hall && (state.place !== 'result' || state.kind !== 'ladder'))) return
    if (state.searching) {
      stopSearch()
      if (hall) join()
      else listen()
      return
    }
    if (hall) {
      if (!state.session?.roams || floor.guests.size || off) return
      disconnect()
    } else {
      if (state.session) return
      stopSearch()
      ++state.loading
      state.coming = null
      arrived()
      ui.opponent?.('search')
    }
    ++state.turn
    state.searching = true
    visit?.queue()
    open({ mode: 'quick' }, { wait() {} })
  }

  function disconnect() {
    stopSearch()
    state.quickDuel = false
    state.soloPair = null
    state.session?.close()
    state.session = null
    state.leaving = false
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
          lobby({ status: 'Private room', code })
        },
      },
    )
  }
  function open(options: Omit<DuelOptions, 'roster' | 'fighter'>, more: Callbacks) {
    if (!host) return
    const shared = options.mode === 'world',
      quick = options.mode === 'quick'
    state.quickDuel = quick
    let met = false
    const own = (state.session = duel(
      host,
      { fighter: data.who, roster, ...options },
      {
        ...more,
        async load(d) {
          if (state.session !== own) return
          const found = quick && !met
          if (found) {
            state.searching = false
            visit?.paired()
            if (state.run) state.soloPair = state.pair
            state.loading++
            state.coming = null
            arrived()
          }
          met = true
          state.turn++
          state.side = d.side
          state.players = d.players
          const ids = state.players.map((p) => p.fighter)
          game.paused = false
          floor.clear()
          lobby({
            status: shared ? 'Challenge accepted' : 'Opponent found',
            message: shared ? 'You fight ' + state.players[1 - state.side].name : 'Loading fighters…',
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
          if (state.soloPair) {
            state.soloPair = null
            quit()
            state.mode = 'online'
            state.sets = [0, 0]
          }
          begin('online')
        },
        end(message, code?: string) {
          if (state.session !== own) return
          state.session = null
          state.leaving = false
          if (state.soloPair) return backToResult(message)
          if (quick && !met) {
            stopSearch()
            if (together()) join()
            else if (code !== 'busy') listen()
            present(() => ui.toast?.(message))
            return
          }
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
    ))
  }
  function update(real: number) {
    if (retry > 0 && (retry -= real) <= 0) join()
    if (together() && (state.place === 'fight' || state.place === 'pause')) {
      floor.update(real, roam.me)
      if (!game.paused) saying -= real
    }
  }
  function hide() {
    if (together() && state.searching) retry = 0.3
    stopSearch()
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
    connectArcade,
    account,
    backToResult,
    listen,
    stopSearch,
    find,
    disconnect,
    lobby,
    connect,
    look: () => {
      const d = floor.look(saying > 0 ? said : off)
      if (state.searching) d.action = 'search'
      else if (d.what === 'alone' && state.session?.roams && !d.tags.length) d.action = 'find'
      return d
    },
  }
}
