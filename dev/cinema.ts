import { createEvents } from '../src/events.ts'
import { createWorld } from '../src/view/world.ts'
import { createUI } from '../src/ui/index.ts'
import { createGame } from '../src/game/game.ts'
import { FIGHTERS } from '../src/sim/moves.ts'
import { fallDown } from '../src/sim/ending.ts'
import { IN } from '../src/sim/limits.ts'
import { clay } from './clay.ts'
import { frameSeconds, canvasOf, element, controls, silent, report } from './page.ts'

interface Start {
  x?: number
  gap?: number
  show?: boolean
}

const ask = new URLSearchParams(location.search),
  events = createEvents(),
  RULES: Partial<Record<string, 'T' | 'G'>> = { lastlight: 'T', steelmill: 'T', throwSable: 'G', throwMako: 'G' },
  WHO: Record<string, string> = {
    cuts: 'sable',
    gears: 'sable',
    breaker: 'mako',
    furnace: 'mako',
    enter_sable: 'sable',
    enter_mako: 'mako',
    win_sable: 'sable',
    win_mako: 'mako',
  }
window.ready = (async () => {
  const world = await createWorld({ canvas: canvasOf(), quality: ask.get('quality') || 'high' }),
    draw = world.render.bind(world),
    keys = [0, 0]
  if (ask.has('clay')) clay(world)
  if (!world.scene.environment) {
    const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js'),
      THREE = await import('three'),
      pm = new THREE.PMREMGenerator(world.gl)
    const room = new RoomEnvironment()
    try {
      world.scene.environment = pm.fromScene(room, 0.04).texture
    } finally {
      room.dispose()
      pm.dispose()
    }
    world.scene.environmentIntensity = 0.55
  }
  const game = createGame({
      world,
      ui: createUI(element('ui')),
      audio: silent,
      events,
      input: controls(keys),
    }),
    say = element('say')
  const fit = () => world.size(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5))
  fit()
  addEventListener('resize', fit)
  let on = !ask.has('still'),
    now: [string, number] = [ask.get('scene') || 'lastlight', +(ask.get('side') || 0)]
  let seen = false
  const tick = (show: boolean, real = 1 / 60) => {
    world.render = show ? draw : () => {}
    if (show && !seen) world.post?.motion?.cut?.()
    seen = show
    game.tick(real)
    const s = game.cinema.now()
    say.textContent = s
      ? `${s.id} ${s.t.toFixed(1)} / ${s.len}   shot ${s.shot + 1}   ${s.real.toFixed(2)} s`
      : game.match?.phase
  }
  function start(
    id: string,
    side = 0,
    { x = +(ask.get('x') ?? -0.6), gap = +(ask.get('gap') ?? 1.2), show = false }: Start = {},
  ) {
    now = [id, side]
    const who =
        WHO[id] ||
        Object.keys(FIGHTERS).find((w) =>
          Object.values(FIGHTERS[w].moves).some((v) => v.cinema === id || v.hits.some((h) => h.cinema === id)),
        ) ||
        'sable',
      foe = who === 'sable' ? 'mako' : 'sable',
      key = RULES[id]
    keys[0] = keys[1] = 0
    game.cinema.stop(0)
    game.begin({ who: side ? [foe, who] : [who, foe], rules: { rounds: 1e9 } })
    const m = game.match
    m.start(1)
    m.fight()
    const face = side ? -1 : 1,
      by = side,
      f = m.f[by],
      o = m.f[1 - by]
    f.x = f.prevX = x * face
    o.x = o.prevX = (x + gap) * face
    f.face = face
    o.face = -face
    world.reset(m)
    for (let k = 0; k < 20; k++) tick(false)
    if (key) {
      f.meter = 3
      keys[by] = IN[key]
      tick(show)
      keys[by] = 0
      if (!show) for (let k = 0; k < 200 && !game.cinema.active; k++) tick(false)
    } else {
      if (id.startsWith('win_')) {
        m.winner = by
        fallDown(m, o, face, 1.6)
        for (let k = 0; k < 110; k++) tick(false)
      }
      game.cinema.play(id, by, m).catch(report)
    }
    return game.cinema.active
  }
  const blur = +(ask.get('blur') || 1)
  const film = (n = 1) => {
    for (let k = 0; k < n; k++) tick(k > n - 1 - blur)
    return where()
  }
  const step = (sec: number) => film(Math.max(1, Math.round(sec * 60)))
  const where = () => {
    const s = game.cinema.now()
    return s
      ? [s.id, +s.t.toFixed(1), 'shot', s.shot + 1, +s.real.toFixed(2)]
      : [game.match?.phase, game.match?.f.map((f) => f.state)]
  }
  const at = (id: string, frame = 0, side = now[1], o?: Start) => {
    const s = game.cinema.now()
    if (!s || s.id !== id || s.t > frame || o || now[1] !== side) start(id, side, o)
    for (let k = 0; k < 3000 && (game.cinema.now()?.t ?? Infinity) < frame; k++) tick(false)
    return film(1)
  }
  Object.assign(window, { world, game, events, start, film, step, at })
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') on = !on
    if (e.code === 'ArrowRight') film(1)
    if (e.code === 'KeyR') start(...now, { show: true })
    if (e.code === 'KeyS') start(now[0], 1 - now[1], { show: true })
  })
  start(...now)
  film(1)
  if (ask.has('still')) return true
  let last = performance.now()
  const loop = (t: number) => {
    if (on) tick(true, frameSeconds(t, last))
    last = t
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  return true
})()
