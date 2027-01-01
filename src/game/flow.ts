// @ts-nocheck
import { styleOf } from '../fighter/roster.ts'
import { duel, roomCode } from './online.ts'
import { createFloor } from './floor.ts'
import { createRoam, spot } from './roam.ts'
import { FINISHERS } from '../sim/moves.ts'
import { endFinisher, fallDown, typedKeys } from '../sim/ending.ts'
import { IN, CHOOSE } from '../sim/limits.ts'
import { frameData } from '../sim/frames.ts'
import { NAME as name } from '../ui/facts.ts'
import { createAI } from './ai.ts'
import { createRun, against, arcade, RUNGS } from './ladder.ts'
import { createLesson, LESSONS } from './lessons.ts'
import { createReads } from './reads.ts'
import { createDrill } from './drills.ts'
import { createPartner } from './training.ts'
import { createHints, createAdvice, createCorners } from './hints.ts'
import { createTape, readTape } from './replay.ts'

export const FINGER = 1 << 20
const BUTTONS = IN.A | IN.B | IN.C | IN.S | IN.T | IN.G | FINGER,
  READY = 72,
  NEXT = 128,
  SHOT = 76,
  END = 100
const PEOPLE = {
  school: [true, false],
  online: [true, true],
  world: [true, false],
  ladder: [true, false],
  training: [true, false],
  versus: [true, true],
}
const safe = (fn) => {
  try {
    return fn()
  } catch (e) {
    console.warn('flow', e)
  }
}

export function createFlow({ game, ui, audio, events, input, memory, shots, boxes, cinema, face, score = arcade }) {
  const { host, roster, visit } = game
  let lesson = null,
    reads = null,
    scout = null,
    searching = false
  let session = null,
    side = 0,
    players = [],
    invite = '',
    profile = null,
    loading = 0,
    leaving = false,
    saving = false,
    changed = false
  const { settings, data } = memory,
    partner = createPartner(),
    training = { drill: 'all', dummy: 'stand', refill: true, meter: true, boxes: false, numbers: true }
  if (!roster.includes(data.who)) data.who = roster[0]
  let place = 'off',
    kind = null,
    mode = 'ladder',
    run = null,
    ending = null,
    pair = [data.who, against(data.who, 0, roster)],
    sets = [0, 0],
    tape = null,
    last = null,
    player = null,
    scene = null,
    first = true,
    sums = [],
    over = false,
    seed = 11,
    turn = 0,
    seen = -1,
    lit = '',
    held = 0
  const human = (i) => (kind === 'online' ? i === side : !!PEOPLE[kind]?.[i]),
    playing = () => place === 'fight' && !over && (human(0) || kind === 'online')
  const say = (what, d) => {
      if (kind !== 'demo') safe(() => ui.call?.(what, d))
    },
    song = (what) => safe(() => audio.music?.(what)),
    shut = () => {
      if (ui.open) safe(() => ui.close?.())
    }
  const drill = createDrill(events, (progress) => safe(() => ui.drill?.(progress)))
  let corners = null
  const hints = createHints({ say: (text) => safe(() => ui.prompt?.(text)), label: (a) => input.label(0, a), memory }),
    advice = createAdvice({ label: (a) => input.label(0, a) }),
    learn = (name, e) => {
      hints.hear(name, e)
      advice.hear(name, e)
      corners?.hear(name, e)
    }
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
      say: (d) => session?.say(d),
      ask: (id) => session?.ask(id),
      unask: () => session?.unask(),
      yes: (id) => session?.yes(id),
      no: (id) => session?.no(id),
    },
    partner: (kit) => against(kit, 0, roster),
    ring(g) {
      events.send('ui', { name: 'start' })
      input.shake?.(0, 0.3, 0.5, 160)
      if (game.paused) safe(() => ui.toast?.(`${g.name} wants to fight. Resume to answer`, 4))
    },
  })
  const together = () => kind === 'world' && !!host,
    meets = () => together() && place === 'fight' && !game.paused
  function join() {
    retry = 0
    if (session || !together()) return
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
        lost(message, code) {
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
    if (place === 'result' && kind === 'ladder') listen()
    if (together() && !session && retry > 0) {
      tries = 0
      join()
    }
  }
  function openWorld() {
    disconnect()
    quit()
    coming = null
    mode = 'online'
    sets = [0, 0]
    const request = ++loading,
      mine = ++turn,
      who = data.who,
      other = game.pair.find((id) => id !== who) || against(who, 0, roster),
      ids = [who, other]
    const start = (apply) => {
      if (request !== loading || mine !== turn) return
      arrived()
      shut()
      if (place === 'title' || place === 'off') place = 'names'
      settled(
        () =>
          mine === turn &&
          swap(() => {
            if (mine !== turn) return
            if (apply) apply()
            pair = game.pair.includes(who) ? ids : [...game.pair]
            FIGHT.world()
          }),
      )
    }
    if (!game.preparePair || game.pair.includes(who)) return start()
    tellComing(ids)
    game.preparePair(ids).then(start, () => start())
  }
  function challenge(id) {
    if (!meets()) return
    if (!id && !floor.guests.size && !off && (searching || saying <= 0)) find()
    else floor.meet(id)
  }
  input.on?.('meet', () => challenge())
  input.on?.('refuse', () => {
    if (meets()) {
      if (searching) find()
      else floor.refuse()
    }
  })
  let wide = false
  const bars = (on) => {
    if (on !== wide) {
      wide = on
      safe(() => ui.letterbox?.(on))
    }
  }

  const pose = (what, f, blend = 0) => {
    const id = `${what}_${f.d?.presentation ?? f.who}`,
      own = !!cinema.has?.(id)
    fresh()
    if (own) cinema.play(id, f.side, game.match)
    else {
      shots.play(what === 'win' ? 'win' : (f.d?.presentation ?? f.who), f, blend)
      if (what === 'enter') events.send('entrance', { side: f.side })
    }
    return own
  }
  let acts = [],
    wait = 0
  const met = new Set(),
    stranger = (f) => !met.has(f.kit),
    enter = (m) => {
      wait = m.p + (pose('enter', acts.shift()) ? 0 : SHOT)
    }
  const teaches = () => (kind === 'training' ? 'practice' : kind === 'ladder')
  let basics = false
  const practise = () => {
    const f = game.match.f[0]
    basics = hints.basics(f)
    drill.start(f, kind === 'training' && !basics ? training.drill : 'off', input.deviceFor?.(0))
  }
  function recognise(id) {
    if (!data.skills?.includes(id) || data.applied?.includes(id)) return
    data.applied ||= []
    data.applied.push(id)
    memory.save()
  }
  function begin(
    what,
    {
      people = pair,
      hands = [null, null],
      rules = {},
      intro = false,
      foe,
      free = game.free,
      tune = what === 'demo' || what === 'world' ? 'menu' : 'fight',
    } = {},
  ) {
    if (lesson) {
      lesson = null
      ui.coach?.(null)
    }
    reads = null
    kind = what
    place = 'fight'
    over = false
    first = true
    scene = player = null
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
    tape =
      what === 'world' || what === 'school'
        ? null
        : createTape({ who: people.map(styleOf), pair: people, rules, name: foe, free })
    game.paused = false
    if (what === 'ladder' || what === 'online')
      reads = createReads(game.match, what === 'online' ? side : 0, visit, recognise)
    visit?.begin(what, what === 'online' && quickDuel)
    const on = human(0) || what === 'online'
    if (on) shut()
    hints.on = teaches()
    advice.start(what === 'ladder' && human(0) ? game.match : null)
    input.together = what !== 'versus'
    input.active = on
    boxes.on = what === 'training' && training.boxes
    corners?.update(false)
    corners =
      what === 'versus' && intro && !sets[0] && !sets[1]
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
  function swap(change) {
    kind = 'demo'
    game.paused = false
    input.active = false
    hints.on = false
    bars(false)
    shots.whip(change, () => game.match.f)
  }
  const mind = (level, style, n = 0) => createAI({ seed: (seed = (seed * 31 + 7 + n) % 9973), level, style })
  function rival(foe) {
    const ai = mind(foe.level, foe.style, data.fights)
    if (foe.n !== 0 || data.rung > 0 || data.best > 0) return ai
    let arrived = false
    return {
      read(me, player, m) {
        if (m.phase !== 'fight' || m.round !== 1 || me.hp < me.max || m.p >= 210) return ai.read(me, player, m)
        arrived ||= Math.abs(me.x - player.x) <= 1.15
        return arrived ? 0 : player.x < me.x ? IN.L : IN.R
      },
    }
  }
  const FIGHT = {
    ladder(intro) {
      const foe = run.foe
      data.fights++
      memory.save()
      begin('ladder', { hands: [null, rival(foe)], rules: { hp: [1, foe.hp] }, intro, foe })
    },
    versus(intro) {
      begin('versus', { intro })
    },
    training() {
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
    place = 'title'
  }
  const show = () =>
    begin('show', { people: ['sable', 'mako'], hands: [createAI({ seed: 11 }), createAI({ seed: 5 })] })
  function watch(what = last) {
    if (!what || session) return false
    const t = readTape(what)
    if (t.old) console.warn('this tape was made with other rules, the fight may differ')
    const people = t.data.pair || t.data.who
    if (game.preparePair && !people.every((id, i) => id === game.pair[i])) return false
    stopSearch()
    loading++
    shut()
    begin('show', { people, rules: t.data.match, free: t.data.free === true })
    player = t
    tape = null
    return true
  }
  async function loadReplay(what = last) {
    if (!what || session) return false
    const { data } = readTape(what),
      people = data.pair || data.who
    if (!game.preparePair || people.every((id, i) => id === game.pair[i])) return watch(what)
    const request = ++loading
    try {
      const apply = await game.preparePair(people)
      return request === loading && !session && !!apply() && watch(data)
    } catch {
      return false
    }
  }

  let coming = null
  function bring() {
    if (coming || place !== 'result' || !game.preparePair) return
    const ids = [pair[0], against(pair[0], run.rung, roster)]
    if (ids.every((id, i) => id === game.pair[i])) return
    const request = ++loading,
      load = (coming = { ids, there: false, go: null })
    load.go = game
      .preparePair(ids)
      .catch(() => null)
      .then((apply) => {
        load.there = true
        return apply && request === loading ? apply : null
      })
  }
  function onward() {
    stopSearch()
    const load = (bring(), coming),
      start = (change) => {
        coming = null
        swap(() => {
          if (change && !change()) pair = game.pair
          stand('fight')
        })
        names()
      }
    if (!load) return start()
    const mine = ++turn
    if (!load.there) safe(() => ui.resultLine?.(`${name(load.ids[1])} is on the way`))
    load.go.then((apply) => {
      if (mine !== turn || place !== 'result') return
      if (apply) pair = load.ids
      start(apply)
    })
  }

  const settled = (go) => {
    const late = game.arenas?.settled()
    if (late) late.then(go)
    else go()
  }
  const quit = () => {
    if (run) {
      run.end()
      run = null
    }
  }
  function title() {
    forgetLesson()
    disconnect()
    goes = null
    loading++
    turn++
    quit()
    coming = null
    game.cancelPair?.()
    arrived()
    sets = [0, 0]
    if (place === 'off') demo()
    else swap(demo)
    place = 'title'
    safe(() => ui.title?.({ best: data.best }))
    if (!ui.open) go('ladder')
    else game.idle?.(next)
  }
  const stand = (tune, came = []) => {
    const now = place,
      at = shots.name === 'select' ? shots.at : 0
    begin('demo', { tune })
    place = now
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
  const dashes = ({ d }) => {
    let x = 0
    for (let i = 0; i < d.dashF; i++) {
      const t = i / d.dashF
      x += (d.dash / 60) * (t < 0.15 ? 0.5 + t * 3.33 : t < 0.6 ? 1 : 1 - 0.88 * ((t - 0.6) / 0.4) ** 1.15)
    }
    return Math.min(1.1, x || 0)
  }
  const next = () => {
    const n = roster.length,
      k = roster.indexOf(pair[0]),
      others = [1, -1, 2, -2, 3, -3].map((i) => roster[(((k + i) % n) + n) % n])
    return [...others.flatMap((id) => (mode === 'versus' ? [id] : [id, against(id, 0, roster)])), ...roster]
  }
  const showSelection = () =>
    ui.select?.({ mode, p1: pair[0], p2: pair[1], mirror: mode === 'versus' && roster.length > 2 })
  function select(what) {
    forgetLesson()
    disconnect()
    quit()
    coming = null
    mode = PEOPLE[what] ? what : 'ladder'
    if (mode !== 'online') invite = ''
    if (mode !== 'versus' || pair[0] === pair[1]) pair = [data.who, against(data.who, 0, roster)]
    place = 'select'
    input.active = false
    game.paused = false
    safe(showSelection)
    prepare(pair, (switched, came) => (switched ? stand(undefined, came) : swap(() => stand())))
  }
  let told = false
  const tellComing = (ids) => {
    const away = ids.filter((id, i) => !game.pair.includes(id) && ids.indexOf(id) === i)
    if (away.length && game.preparePair) {
      told = true
      safe(() => ui.toast?.(`${away.map(name).join(' and ')} ${away.length > 1 ? 'are' : 'is'} on the way`, 60))
    }
  }
  const arrived = () => {
    if (told) {
      told = false
      safe(() => ui.toast?.('', 0))
    }
  }
  function prepare(ids, done, from = 'select') {
    const request = ++loading
    arrived()
    if (!game.preparePair) return done(false)
    const switched = ids.some((id, i) => id !== game.pair[i])
    game
      .preparePair(ids)
      .then((apply) => {
        if (request !== loading) return
        arrived()
        if (place !== from) return
        const before = game.pair
        if (switched) safe(() => game.melt?.())
        if (!apply()) return
        done(
          switched,
          [0, 1].filter((i) => ids[i] !== before[i]),
        )
        if (place === 'select') game.soon?.(next())
        else game.settled?.()
      })
      .catch(() => {
        if (request !== loading) return
        arrived()
        if (place !== from) return
        if (from === 'result') listen()
        if (from === 'school' || from === 'result') return ui.toast?.('Fighter could not load. Try again.')
        pair = game.pair
        showSelection()
        ui.toast?.('Fighter could not load. Choose again.')
      })
  }
  function connectArcade(room) {
    if (!host) return
    invite = roomCode(room)
    if (invite && place === 'title') select('online')
    if (!host.profile) return
    host
      .profile('status')
      .then((p) => {
        if (saving || profile) return
        profile = p
        ui.profile?.(p)
        if (!changed && ['title', 'select'].includes(place) && roster.includes(p?.fighter)) {
          pair = [p.fighter, against(p.fighter, 0, roster)]
          data.who = p.fighter
          memory.save()
          if (place === 'select') select(mode)
        }
      })
      .catch(() => {})
  }
  async function account(action, fighter) {
    if (!host?.profile || saving || place !== 'select') return
    if (action === 'save' && !roster.includes(fighter)) return
    changed = saving = true
    try {
      if (fighter) {
        data.who = fighter
        memory.save()
      }
      profile = await host.profile(action, fighter)
      ui.profile?.(profile)
      if (fighter && profile?.fighter === fighter) ui.toast?.(name(fighter) + ' saved')
    } catch {
      ui.toast?.('Could not reach your account. Try again.')
    } finally {
      saving = false
    }
  }
  function forgetLesson() {
    lesson = null
    ui.coach?.(null)
  }
  function schoolMenu(passed = null) {
    stopSearch()
    ++turn
    ++loading
    coming = null
    arrived()
    place = 'school'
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
      resume: !!lesson,
      ladder: !!run,
      who: data.who,
    })
  }
  function startLesson(id) {
    if (place !== 'school' || !Object.hasOwn(LESSONS, id)) return
    const ids = [data.who, against(data.who, 0, roster)]
    tellComing(ids)
    prepare(
      ids,
      () => {
        pair = ids
        mode = 'school'
        begin('school', { rules: { training: true, rounds: 1e9, finishers: false } })
        lesson = createLesson(id, game.match, {
          label: (a) => input.label(0, a, input.deviceFor?.(0)),
          show: (d) => ui.coach?.(d),
          visit,
          done(passed) {
            data.skills ||= []
            if (!data.skills.includes(id)) {
              data.skills.push(id)
              memory.save()
            }
            lesson = null
            schoolMenu(passed)
          },
        })
      },
      'school',
    )
  }
  function resumeDrill() {
    if (!lesson || place !== 'school') return
    ++loading
    arrived()
    shut()
    place = 'fight'
    game.paused = false
    input.active = true
    ui.touch?.show?.(true)
    lesson.refresh()
  }
  function prepareFight(fight = false, from = 'school') {
    if (place !== from) return
    const ids = [data.who, against(data.who, run?.rung ?? 0, roster)]
    tellComing(ids)
    prepare(
      ids,
      () => {
        forgetLesson()
        pair = ids
        if (!run && !fight) return go('training')
        if (!run) {
          game.paused = false
          shut()
          stand('fight')
          return go('ladder')
        }
        mode = 'ladder'
        if (run.over) run.again()
        game.paused = false
        shut()
        stand('fight')
        names()
      },
      from,
    )
  }

  let quickDuel = false,
    soloPair = null
  function backToResult(message) {
    pair = soloPair
    disconnect()
    ++turn
    ++loading
    coming = null
    game.cancelPair?.()
    arrived()
    place = 'result'
    kind = mode = 'ladder'
    over = true
    input.active = false
    visit?.cancel()
    ui.result(ending)
    ui.opponent?.('idle')
    listen()
    if (message) ui.toast?.(message)
  }
  function listen() {
    if (!host?.connect || session || scout || searching || place !== 'result' || kind !== 'ladder') return
    const own = (scout = duel(
      host,
      { mode: 'watch', fighter: data.who, roster },
      {
        available(waiting) {
          if (scout !== own || place !== 'result') return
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
    if (searching) {
      searching = false
      session?.close()
      session = null
      quickDuel = false
      visit?.cancel(together() ? 'world' : 'result')
    }
    if (kind === 'ladder' && place === 'result') ui.opponent?.('idle')
  }
  function find() {
    const hall = meets()
    if (!host?.connect || (!hall && (place !== 'result' || kind !== 'ladder'))) return
    if (searching) {
      stopSearch()
      if (hall) join()
      else listen()
      return
    }
    if (hall) {
      if (!session?.roams || floor.guests.size || off) return
      disconnect()
    } else {
      if (session) return
      stopSearch()
      ++loading
      coming = null
      arrived()
      ui.opponent?.('search')
    }
    ++turn
    searching = true
    visit?.queue()
    open({ mode: 'quick' }, { wait() {} })
  }

  function disconnect() {
    stopSearch()
    quickDuel = false
    soloPair = null
    session?.close()
    session = null
    leaving = false
    retry = tries = saying = 0
    floor.clear()
  }
  function lobby(options = {}) {
    place = 'lobby'
    input.active = false
    ui.lobby({ ...options, fighter: data.who, invite, profile })
  }
  function connect({ mode: route, code }) {
    if (!host || session || place !== 'lobby' || !['create', 'join'].includes(route)) return
    if (route === 'join' && !roomCode(code)) return
    invite = ''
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
  function open(options, more) {
    const shared = options.mode === 'world',
      quick = options.mode === 'quick'
    quickDuel = quick
    let met = false
    const own = (session = duel(
      host,
      { fighter: data.who, roster, ...options },
      {
        ...more,
        async load(d) {
          if (session !== own) return
          const found = quick && !met
          if (found) {
            searching = false
            visit?.paired()
            if (run) soloPair = pair
            loading++
            coming = null
            arrived()
          }
          met = true
          turn++
          side = d.side
          players = d.players
          const ids = players.map((p) => p.fighter)
          game.paused = false
          floor.clear()
          lobby({
            status: shared ? 'Challenge accepted' : 'Opponent found',
            message: shared ? 'You fight ' + players[1 - side].name : 'Loading fighters…',
          })
          await game.alone?.()
          if (session !== own) return
          await game.arenas?.settled(5)
          if (session !== own) return
          const apply = await game.preparePair(ids)
          if (session !== own) return
          if (!apply()) throw new Error('Pair changed during loading')
          pair = ids
          stand()
          const labels = players.map((p, i) => ({
            who: p.fighter,
            line: (i === side ? 'You · ' : '') + p.name + (p.x ? '  /  X @' + p.x : ''),
          }))
          await ui.versus(...labels)
        },
        start() {
          if (session !== own) return
          if (soloPair) {
            soloPair = null
            quit()
            mode = 'online'
            sets = [0, 0]
          }
          begin('online')
        },
        end(message, code) {
          if (session !== own) return
          session = null
          leaving = false
          if (soloPair) return backToResult(message)
          if (quick && !met) {
            stopSearch()
            if (together()) join()
            else if (code !== 'busy') listen()
            ui.toast?.(message)
            return
          }
          if (shared && !met) return more.lost(message, code)
          if (place === 'result') safe(() => ui.result?.((ending = { ...ending, alone: true })))
          if (place === 'result' || (place === 'fight' && kind === 'online' && game.match?.done))
            return ui.toast?.(message)
          if (shared || (kind === 'online' && place === 'fight')) {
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
  function names() {
    const mine = ++turn,
      stage = mode === 'ladder' ? run.foe : null
    const foe = stage ? { who: pair[1], line: stage.name } : pair[1]
    const ladder = stage && { fight: stage.n + 1, total: RUNGS.length }
    place = 'names'
    hints.on = false
    input.active = true
    fresh()
    Promise.resolve(safe(() => ui.versus?.(pair[0], foe, { ladder }))).then(() => {
      if (mine === turn)
        settled(() => {
          if (mine !== turn || place !== 'names') return
          if (!game.match.f.some(stranger)) safe(() => game.melt?.())
          FIGHT[mode](true)
        })
    })
  }
  function go(what) {
    if (what === 'online') {
      if (!host) return title()
      if (place === 'off') demo()
      return openWorld()
    }
    if (what === 'fight') what = 'ladder'
    if (!PEOPLE[what]) return what === 'show' ? show() : title()
    quit()
    mode = what
    sets = [0, 0]
    if (what === 'ladder') run = createRun({ memory, score })
    if (what === 'school') return schoolMenu()
    if (what === 'training') return again()
    if (place === 'off') stand()
    names()
  }
  let gone = false
  function renew() {
    if (gone || !['title', 'pause', 'result'].includes(place)) return
    gone = true
    if (place === 'pause' || place === 'result') {
      const on = kind === 'ladder'
      game.bookmark.keep({
        mode,
        pair: on ? [pair[0], against(pair[0], run.rung, roster)] : pair,
        sets,
        run: on ? { rung: run.rung, streak: run.over ? 0 : run.streak, falls: run.falls } : null,
      })
    }
    Promise.resolve(safe(() => ui.cover?.())).then(() => game.reload())
  }
  function comeBack(was) {
    if (!was || place !== 'off') return false
    if (was.mode === 'online') {
      if (!host) return false
      go('online')
      return true
    }
    if (!was.pair.every((id, i) => id === game.pair[i])) return false
    mode = was.mode
    sets = [...was.sets]
    pair = [...was.pair]
    if (mode === 'ladder')
      run = createRun({ memory, score, from: was.run.rung, streak: was.run.streak, falls: was.run.falls })
    if (mode === 'training') again()
    else {
      stand()
      names()
    }
    return true
  }
  const again = () => {
    const now = place === 'off',
      mine = ++turn,
      start = () => {
        if (mine === turn) FIGHT[mode](false)
      }
    shut()
    place = 'names'
    if (now) start()
    else settled(() => mine === turn && swap(start))
  }

  function change(what) {
    const m = game.match
    tape?.mark(what)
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
  function step(m, a, b) {
    if (player) {
      for (const what of player.marks()) change(what)
      return
    }
    if (m.phase === 'fight' && playing()) {
      const local = (kind === 'online' && side === 1 ? b : a) & ~FINGER
      if (local && kind !== 'world') visit?.input(kind)
      reads?.input(local)
    }
    if (kind === 'school') return
    const p = m.p
    if (!(m.online && cinema.own) && place !== 'names') hurry((human(0) ? a : 0) | (human(1) ? b : 0), 1 / 60)
    if (m.phase === 'off') {
      if (place === 'lobby' || place === 'select' || place === 'names' || cinema.own || p < wait) return
      if (acts.length) enter(m)
      else change('start')
    } else if (m.phase === 'ready' && p > (kind === 'training' || kind === 'world' ? 10 : READY)) change('fight')
    else if (m.phase === 'finisher') {
      if (m.online) change('finished')
      else if (scene ? !scene.active : p > 24) {
        change(scene ? 'finished' : 'fall')
        scene = null
      }
    } else if (m.phase === 'ending' && !m.match && p > NEXT) change('again')
  }
  function after(m) {
    if (lesson) return lesson.after()
    corners?.step()
    const p = m.f[0]
    if (kind === 'training' && !basics && p.def && p.count !== seen) {
      seen = p.count
      safe(() => ui.training?.({ who: p.kit, ...frameData(p.kit, p.id, m) }))
    }
    if (m.phase === 'daze' && human(m.winner)) choice(m)
    else if (lit && m.phase === 'ending') {
      lit = ''
      offer(m)
    }
  }
  function update(real) {
    corners?.update(
      kind === 'versus' &&
        place === 'fight' &&
        !game.paused &&
        !wide &&
        !cinema.own &&
        settings.hints &&
        !ui.touch?.on &&
        input.device !== 'touch',
    )
    if (!game.paused) shots.update(real)
    const m = game.match
    if (retry > 0 && (retry -= real) <= 0) join()
    if (together() && (place === 'fight' || place === 'pause')) {
      floor.update(real, roam.me)
      if (!game.paused) saying -= real
    }
    hints.update(real, m, place !== 'fight' || game.paused)
    offerSkip()
    if (place !== 'fight' || over || game.paused) return
    advice.update(real)
    if (kind === 'training') {
      if (basics && !hints.basics(m.f[0])) practise()
      drill.update(real, m.f[0], input.deviceFor?.(0))
    }
    if (player?.over && !m.done) {
      if ((held += real) > 1.5) {
        place = 'off'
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
    goes = null,
    still = 0,
    rerun = false
  const fresh = () => {
    since = asks = 0
    before = -1
  }
  function hurry(keys, real) {
    if (place === 'names') {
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
    if (!press || (!human(0) && kind !== 'online') || place !== 'fight') return
    if (game.match.phase === 'off') {
      if (since > 0.2) leave()
    } else if (goes) {
      if (since > 0.8) leave()
    } else if (scene && cinema.own && since > 0.8) {
      if (asks > 0) leave()
      else {
        asks = 2.5
        safe(() => ui.toast?.('Once more to skip', asks))
      }
    } else if (rerun && calm) cinema.skip()
  }
  function hop() {
    if (place === 'names') {
      if (since > 0.3) safe(() => ui.versus.skip?.())
    } else if (skips()) leave()
  }
  const skips = () =>
    place === 'fight' &&
    !game.paused &&
    (human(0) || kind === 'online') &&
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
      safe(() => ui.toast?.('', 0))
    }
    if (cinema.own) cinema.skip()
  }
  const then = (seconds, side) => {
    const go = (goes = () => {
      if (goes === go) {
        goes = null
        result(side)
      }
    })
    later(seconds, go)
  }
  function choice(m) {
    safe(() => ui.finishers?.remaining?.((CHOOSE - m.p) / CHOOSE))
    const n = typedKeys(m),
      best = n[1] > n[0] ? 1 : 0,
      now = best + ' ' + n[best]
    if (now !== lit) {
      lit = now
      safe(() => ui.finishers?.step?.(FINISHERS[m.f[m.winner].who][best].id, n[best]))
    }
  }
  const offer = (m, restore = false) => {
    const w = m.f[m.winner],
      time = m.phase === 'daze' ? (CHOOSE - m.p) / 60 : 0
    if (!human(w.side)) return
    safe(() =>
      ui.finishers?.(time > 0 ? FINISHERS[w.who] : [], {
        time,
        face: w.face,
        player: kind === 'online' ? 0 : w.side,
        device: input.deviceFor?.(kind === 'online' ? 0 : w.side),
        restore,
        teach: hints.wants('rites'),
      }),
    )
    if (restore && time > 0) {
      lit = ''
      choice(m)
    }
  }

  function finish(m) {
    if (kind === 'online') {
      session?.result()
      leaving = false
      if (ui.open) shut()
    }
    over = true
    const side = m.winner,
      w = m.f[side],
      perfect = w.hp >= w.max
    events.send('win', { side, perfect, ...(w.d?.presentation && { presentation: w.d.presentation }) })
    if (perfect) say('untouched')
    last = tape?.data || last
    hints.on = false
    if (kind === 'show') {
      pose('win', w, 1.1)
      return later(
        3.2,
        player
          ? () => {
              place = 'off'
              title()
            }
          : show,
      )
    }
    song('victory')
    if (cinema.now()) return then(0.9, side)
    then(pose('win', w, 1.1) ? 3.4 : 1.5, side)
  }
  function result(side) {
    const m = game.match,
      won = side === 0,
      [a, b] = sums,
      d = {
        who: pair[side],
        winnerSide: side,
        names: pair.map(name),
        rounds: m.f.map((f) => f.wins),
        rows: [
          ['Damage', a.damage, b.damage],
          ['Best combo', a.combo, b.combo],
          ['Hits landed', a.hits, b.hits],
          ['Parries', a.parries, b.parries],
        ],
      }
    place = 'result'
    input.active = false
    bars(false)
    const at = safe(() => face?.(side))
    if (at != null) d.at = at
    if (kind === 'online') {
      sets[side]++
      d.line = players[side].name + ' · ' + d.rounds.join(' to ')
      d.online = true
      d.alone = !session
    } else if (kind === 'versus') {
      sets[side]++
      d.next = 'Rematch'
      if (sets[0] + sets[1] > 1) d.line = `Matches ${sets.join(' to ')}`
    } else if (won) {
      const top = run.foe.last
      run.won()
      Object.assign(d, {
        next: 'Next fight',
        note: name(against(pair[0], run.rung, roster)),
        streak: run.streak,
        best: data.best,
      })
      if (top) d.line = 'The whole ladder. From here it never ends'
      else if (run.news && run.streak > 1) d.line = `${run.streak} in a row, your best run`
    } else {
      const w = m.f[side],
        left = w.hp / w.max,
        before = run.foe.hp
      d.next = 'Try again'
      d.tip = advice.tell(name(w.kit))
      if (d.tip) d.rows.pop()
      run.lost()
      d.line =
        run.streak > 1
          ? `The run ends at ${run.streak}, best ${data.best}`
          : left <= 0.3
            ? `${name(w.kit)} had ${Math.max(1, Math.round(left * 100))}% health left`
            : d.rounds[0]
              ? `You took a round from ${name(w.kit)}`
              : run.foe.hp < before
                ? `${name(w.kit)} starts weaker next time`
                : ''
    }
    if (kind === 'ladder') {
      d.public = !!host
      d.lesson = visit?.guide === false ? '' : reads?.suggest(data.skills || []) || 'punish'
      visit?.result(d.public)
    }
    if (won && kind === 'ladder') later(0.9, bring)
    ending = d
    safe(() => ui.result?.(d))
    if (d.public && ui.open) listen()
    if (!ui.open) later(2.5, () => act('rematch'))
  }
  const timers = []
  const later = (seconds, fn) => {
    const m = game.match
    timers.push({
      t: seconds,
      fn: () => {
        if (game.match === m) fn()
      },
    })
  }
  function clock(real) {
    if (game.paused) return
    for (const t of [...timers])
      if ((t.t -= real) <= 0) {
        timers.splice(timers.indexOf(t), 1)
        t.fn()
      }
  }

  function pause() {
    if (!playing() || game.paused) return false
    if (lesson) {
      schoolMenu()
      return true
    }
    if (together() && searching) {
      stopSearch()
      join()
    }
    if (kind === 'online') {
      leaving = true
      input.active = false
      session?.input(0)
      ui.lobby({ leaving: true })
      return true
    }
    const m = game.match
    game.paused = true
    place = 'pause'
    if (m.phase === 'daze') safe(() => ui.finishers?.([]))
    safe(() =>
      ui.pause?.({ who: m.f[0].kit, training: kind === 'training', online: together(), device: input.deviceFor?.(0) }),
    )
    input.active = !ui.open
    return true
  }
  function resume() {
    if (place === 'school' && lesson) return resumeDrill()
    if (place !== 'pause') return
    shut()
    place = 'fight'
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
    boxes.on = kind === 'training' && training.boxes
    const m = game.match
    if (kind === 'training') {
      m.heals = training.refill
      m.full = training.meter
    }
  }
  function act(what, d) {
    d ||= {}
    const m = game.match
    switch (what) {
      case 'find':
        find()
        break
      case 'changeStudent':
        if (place === 'school' && !run) select('school')
        break
      case 'school':
        if (place === 'title') {
          const mine = ++turn
          settled(() => {
            if (mine === turn && place === 'title' && ui.open === 'title') go('school')
          })
        } else if (place === 'result' && kind === 'ladder') {
          visit?.mark('invited')
          schoolMenu()
          if (ending?.lesson) startLesson(ending.lesson)
        } else if (place === 'pause' && kind === 'training') schoolMenu()
        break
      case 'lesson':
        startLesson(d.id)
        break
      case 'resumeDrill':
        resumeDrill()
        break
      case 'continueFight':
        if (run) prepareFight()
        break
      case 'freePractice':
        if (!run) prepareFight()
        break
      case 'applyLesson':
        if (!run) prepareFight(true)
        break
      case 'arena':
        if (place === 'title') game.arenas?.pick(d.id)
        break
      case 'play':
        if (place === 'title') {
          if (d.mode === 'online' && host && !invite) openWorld()
          else select(d.mode)
        }
        break
      case 'hover':
      case 'pick': {
        if (place !== 'select' || !roster.includes(d.p1)) break
        changed = true
        const ids = [d.p1, roster.includes(d.p2) ? d.p2 : against(d.p1, 0, roster)]
        prepare(ids, (switched, came) => {
          pair = ids
          if (switched) stand(undefined, came)
          if (what === 'hover') {
            if (!switched && !game.match.f.every((f, i) => f.who === styleOf(ids[i]))) swap(() => stand())
            return
          }
          data.who = pair[0]
          memory.save()
          if (mode === 'online' && invite) {
            sets = [0, 0]
            if (!switched) stand()
            lobby()
          } else if (mode === 'online') openWorld()
          else go(mode)
        })
        if (what === 'pick') tellComing(ids)
        break
      }
      case 'saveFighter':
        account('save', d.fighter)
        break
      case 'editProfile':
        account('edit')
        break
      case 'connect':
        connect(d)
        break
      case 'cancelOnline':
        if (place === 'lobby') {
          if (soloPair) backToResult()
          else {
            disconnect()
            lobby()
          }
        }
        break
      case 'continueOnline':
        if (leaving && kind === 'online') {
          leaving = false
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
        if (place === 'pause') {
          if (kind === 'ladder') {
            if (run.streak) safe(() => ui.toast?.(`Run over: ${run.streak} ${run.streak === 1 ? 'win' : 'wins'}`))
            run.end()
            run.again()
          }
          again()
        }
        break
      case 'rematch':
        if (place === 'result') {
          stopSearch()
          if (kind === 'online') {
            if (!session) openWorld()
            else {
              lobby({ status: 'Rematch?', message: 'Waiting for your opponent…' })
              session.rematch()
            }
          } else if (kind !== 'ladder') again()
          else if (pair.some((id, i) => id !== game.pair[i])) prepareFight(true, 'result')
          else if (run.over) {
            run.again()
            again()
          } else onward()
        }
        break
      case 'world':
        if (host && (place === 'result' || place === 'lobby' || leaving)) openWorld()
        break
      case 'friend':
        if (place === 'pause' && together()) {
          disconnect()
          const mine = ++turn
          lobby({ friend: true })
          swap(() => {
            if (mine === turn) stand()
          })
        }
        break
      case 'meet':
        challenge(d.id)
        break
      case 'refuse':
        if (meets()) floor.refuse()
        break
      case 'select':
        if (place === 'pause' || place === 'result' || place === 'lobby') select(mode)
        break
      case 'title':
        if (place !== 'title') title()
        break
      case 'back':
        if (d.from === 'select' && place === 'select') title()
        break
      case 'finisher':
        if (m.phase === 'daze' && human(m.winner))
          game.tap(m.winner, FINISHERS[m.f[m.winner].who].findIndex((f) => f.id === d.id) === 1 ? IN.Y : IN.X)
        break
      case 'touch':
        input.touch(d.held)
        break
      case 'set':
        if (d.name === 'hints' && d.value && !settings.hints) hints.again()
        memory.set(d.name, d.value)
        if (d.name === 'hints' && kind === 'training') practise()
        if (d.name === 'sound') safe(() => audio.setMuted?.(!d.value))
        break
      case 'train':
        if (d.name in training) {
          training[d.name] = d.value
          help()
          if (d.name === 'drill' && kind === 'training') {
            hints.on = false
            practise()
          }
        }
        break
      case 'skip':
        hop()
        break
      case 'light':
        if (place === 'pause' || place === 'result') {
          memory.set('quality', 'light')
          renew()
        }
        break
      case 'renew':
        if (place === 'pause' && kind === 'ladder') run.end()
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

  events.on('*', (e, type) => {
    lesson?.hear(type, e)
    reads?.hear(type, e)
  })
  const calm = () => kind === 'school' || kind === 'training' || kind === 'world'
  events.on('round', ({ n, final }) => {
    first = true
    if (!calm()) say(final ? 'final' : 'round', { n })
  })
  events.on('fight', () => {
    if (!calm()) say('fight')
  })
  const explain = (text) => {
      if (kind !== 'demo') safe(() => ui.toast?.(text, 2.6))
    },
    gets = (by, over, why = '') => {
      if (by < 0) return 'Both get the round'
      const me = kind === 'online' ? by === side : by === 0 && human(0) && !human(1),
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
        if (game.match === m && place === 'fight') explain(gets(-1))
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
    if (e.counter) say('counter', { side: e.by })
    else if (e.punish) say('punish', { side: e.by })
    else if (first && e.dmg && !e.last && kind !== 'training') say('first', { side: e.by })
    if (e.dmg) first = false
    learn('hit', e)
  })
  events.on('parry', (e) => {
    if (!e.tech && sums[e.side]) sums[e.side].parries++
    say(e.tech ? 'tech' : 'parry', { side: e.side })
  })
  events.on('wall', (e) => say('wall', { side: 1 - e.side }))
  for (const name of ['swing', 'block', 'parry', 'throw', 'super']) events.on(name, (e) => learn(name, e))
  events.on('finish', () => {
    say('finish')
    offer(game.match)
  })
  events.on('replay', ({ on }) => {
    if (on) safe(() => ui.hush?.())
    bars(on)
  })
  events.on('finisher', ({ id, side }) => {
    if (human(side)) {
      hints.done('rites')
      safe(() => ui.finishers?.step?.(id, 9, true))
      later(0.5, () => safe(() => ui.finishers?.([])))
    }
    if (cinema.has(id)) {
      fresh()
      cinema.play(id, side, game.match)
      scene = cinema
      bars(true)
    }
  })

  return {
    connectArcade,
    get side() {
      return side
    },
    get connected() {
      return !!session
    },
    get net() {
      return kind === 'online' && place === 'fight' && !over ? session : null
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
    record: (a, b) => {
      tape?.step(a, b)
      if (session?.roams && together()) floor.step(a, game.match)
    },
    get atTitle() {
      return place === 'title' && kind === 'demo' && !told && !gone && !session
    },
    wake,
    hide() {
      if (together() && searching) retry = 0.3
      stopSearch()
    },
    get lesson() {
      return lesson
    },
    get strolls() {
      return kind === 'world' && (place === 'fight' || place === 'pause')
    },
    me: roam.me,
    stroll(keys) {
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
    look: () => {
      const d = floor.look(saying > 0 ? said : off)
      if (searching) d.action = 'search'
      else if (d.what === 'alone' && session?.roams && !d.tags.length) d.action = 'find'
      return d
    },
    get tape() {
      return tape?.data || last
    },
    get player() {
      return player
    },
    get place() {
      return place
    },
    get kind() {
      return kind
    },
    get run() {
      return run
    },
    get playing() {
      return playing()
    },
  }
}
