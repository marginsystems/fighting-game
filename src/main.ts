import { FILED, type First } from './ui/first.ts'
import type { Visit } from './game/visits.ts'
import { createEvents } from './events.ts'
import { helping } from './aside/index.ts'
import { createWorld, FIRST } from './view/world.ts'
import { showing } from './fighter/actor/steps.ts'
import { createLine, createRoom } from './view/line.ts'
import { availableFighters, isRecorded } from './fighter/cast.ts'
import { createUI } from './ui/index.ts'
import { createAudio } from './audio/index.ts'
import { arcadeHost } from './game/online.ts'
import { createGame } from './game/game.ts'
import { createMemory, createBookmark } from './game/settings.ts'
import { createInput } from './game/input.ts'
import { opening } from './game/hints.ts'
import { introduced } from './ui/facts.ts'
import { keyed } from './ui/glyphs.ts'
import { el } from './ui/dom.ts'
import { fonts } from './ui/fonts.ts'
import { playLog } from './game/play-log.ts'
import { group } from './game/reward.ts'
import { goldBars } from './ui/reward.ts'

const mark = (name: string) => performance.mark('start: ' + name)

export async function start(first: First | null, visit: Visit | null): Promise<boolean> {
  const ask = new URLSearchParams(location.search),
    canvas = document.getElementById('view'),
    events = createEvents()
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing game canvas')
  first?.count({ files: 100, to: FILED })
  const touch = matchMedia('(pointer: coarse)').matches,
    bookmark = createBookmark(),
    memory = createMemory(),
    input = createInput(),
    making = createWorld({
      canvas,
      pair: bookmark.was?.pair || FIRST,
      quality: ask.get('quality') || (touch || memory.settings.quality === 'light' ? 'low' : 'high'),
    })
  making.catch(() => {})
  if (first)
    Promise.all([availableFighters(), input.ready, fonts()])
      .then(([roster]) => {
        if (!memory.settings.hints) return
        const label = (a: string) => input.label(0, a)
        first.tell([
          opening({ label, memory }).map(keyed),
          ...introduced(roster, label, Math.random()).map(({ name, line, odd }) => [
            [el('b', name), line],
            ...(odd ? [keyed(odd)] : []),
          ]),
        ])
      })
      .catch((error: unknown) => console.warn('Loading hints', error))
  const [roster, recorded] = await Promise.all([availableFighters(), isRecorded(FIRST)]),
    host = recorded ? arcadeHost() : null,
    ui = createUI(document.getElementById('ui'), { roster, online: !!host, account: !!host?.profile })
  const gl = first ? canvas.getContext('webgl2') : null
  const room = gl && createRoom(gl)
  if (first) {
    canvas.style.opacity = '0'
    ui.dark()
    ui.warm(room).catch(() => {})
    void helping()
      .then((yes) => (yes ? ui.letters() : undefined))
      .catch((e: unknown) => console.warn('letters', e))
  }
  const world = await making
  mark('world')
  const audio = createAudio(events, { muted: ask.has('muted') }),
    game = createGame({ world, ui, audio, events, host, bookmark, memory, input, visit })
  const fit = () =>
    world.size(
      innerWidth,
      innerHeight,
      Math.min(
        devicePixelRatio || 1,
        touch ? 1.5 : 2,
        Math.sqrt((3840 * 2160) / Math.max(1, innerWidth * innerHeight)),
      ),
    )
  addEventListener('pointerdown', () => audio.wake())
  addEventListener('keydown', () => audio.wake())
  Object.assign(window, { game, world, events })
  game.demo = ask.has('demo')
  window.film = (n = 1) => {
    for (let i = 0; i < n; i++) game.tick(1 / 60)
    return game.match.f.map((f) => [f.state, f.move, f.hp])
  }
  if (!first) {
    fit()
    addEventListener('resize', fit)
    game.start()
    window.film(1)
    return true
  }
  first.at(FILED)
  world.size(480, 270, 1)
  await game.warm(
    (k: number) => {
      first.at(FILED + (0.98 - FILED) * k)
      mark('warm ' + k.toFixed(2))
    },
    { brief: touch, room },
  )
  mark('done')
  fit()
  addEventListener('resize', fit)
  game.start()
  game.tick(1 / 60)
  await room?.(0)
  canvas.style.opacity = ''
  ui.dark(false)
  const line = createLine(world.gl)
  showing()
  await first.done(() => {
    visit?.ready()
    const version = group(location)
    const log =
      !game.demo && host && window.OWA ? playLog(version, (data) => window.parent.postMessage(data, '*')) : null
    if (!game.demo && version === 'h5-test') goldBars(game, ui, audio, (event) => log?.record(event))
    let last = performance.now()
    let turn = last
    let turns = 0
    let frame = 0
    const canSubmit = () => !document.hidden && !world.gl.getContext().isContextLost()
    const shouldRun = () => !document.hidden || !!game.flow.net
    const stopLoop = () => {
      if (!frame) return
      cancelAnimationFrame(frame)
      frame = 0
    }
    const loop = (t: number) => {
      frame = 0
      if (!shouldRun()) return
      game.beat((t - turn) / 1000)
      turn = t
      if (++turns >= game.every && (!canSubmit() || !line.full())) {
        turns = 0
        const gap = Math.max(0, (t - last) / 1000)
        last = t
        if (!ui.box.inert) {
          if (!document.hidden) log?.frame(gap, game, ui.open)
          const from = performance.now()
          game.tick(Math.min(0.05, gap), gap)
          game.spent.add('code', performance.now() - from)
          if (canSubmit()) {
            const card = line.took()
            if (card) game.spent.add('card', card)
            line.sent()
          }
        }
      }
      if (shouldRun()) frame = requestAnimationFrame(loop)
    }
    const resumeLoop = () => {
      last = turn = performance.now()
      if (!frame && shouldRun()) frame = requestAnimationFrame(loop)
    }
    document.addEventListener('visibilitychange', () => {
      last = turn = performance.now()
      log?.report()
      if (shouldRun()) resumeLoop()
      else stopLoop()
    })
    addEventListener('pageshow', () => {
      if (!document.hidden) resumeLoop()
    })
    if (shouldRun()) frame = requestAnimationFrame(loop)
  })
  return true
}
