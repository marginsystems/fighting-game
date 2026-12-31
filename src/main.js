// Starts the game behind the loading picture.
import { DefaultLoadingManager } from 'three'
import { createEvents } from './events.js'
import { createWorld, FIRST } from './view/world.js'
import { showing } from './fighter/actor/steps.js'
import { createLine } from './view/line.js'
import { availableFighters, isRecorded } from './fighter/cast.js'
import { createUI } from './ui/index.js'
import { createAudio } from './audio/index.js'
import { arcadeHost } from './game/online.js'
import { createGame } from './game/game.js'
import { createMemory, createBookmark } from './game/settings.js'
import { createInput } from './game/input.js'
import { opening } from './game/hints.js'
import { keyed } from './ui/glyphs.js'
import { fonts } from './ui/fonts.js'
import { playLog } from './game/play-log.js'
import { group } from './game/reward.js'
import { goldBars } from './ui/reward.js'

// the times of the start, to be read in the developer tools
const mark = (name) => performance.mark('start: ' + name)

export async function start(first, visit) {
  const ask = new URLSearchParams(location.search), canvas = document.getElementById('view'), events = createEvents(); first?.count(DefaultLoadingManager, { files: 60, to: .62 })
  // Phones and tablets, told by touch, get the light version: the full one asks for more than a gigabyte, and Safari closes the page for that. A computer gets it only when its player has chosen it in the settings
  const touch = matchMedia('(pointer: coarse)').matches, bookmark = createBookmark(), memory = createMemory(), input = createInput(), making = createWorld({ canvas, pair: bookmark.was?.pair || FIRST, quality: ask.get('quality') || (touch || memory.settings.quality === 'light' ? 'low' : 'high') }); making.catch(() => {})          // what goes wrong there is told below
  if (first) Promise.all([input.ready, fonts()]).then(() => first.tell(opening({ label: (a) => input.label(0, a), memory }).map(keyed)))
  // The interface does not need the place and the bodies, only who there is. Its rehearsal is two hundred pictures long, one after the other: while the files come nobody waits for them, after everything else it was half of the wait
  const [roster, recorded] = await Promise.all([availableFighters(), isRecorded(FIRST)]), host = recorded ? arcadeHost() : null, ui = createUI(document.getElementById('ui'), { roster, online: !!host, account: !!host?.profile }); if (first) ui.warm().catch(() => {})
  const world = await making; mark('world'); const audio = createAudio(events, { muted: ask.has('muted') }), game = createGame({ world, ui, audio, events, host, bookmark, memory, input, visit })
  // every dot of the screen, up to two per point (one and a half on a phone) and as many as a 4K screen has. What the machine cannot hold at 60 pictures a second, quality.js takes back
  const fit = () => world.size(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, touch ? 1.5 : 2, Math.sqrt(3840 * 2160 / Math.max(1, innerWidth * innerHeight)))); addEventListener('pointerdown', () => audio.wake()); addEventListener('keydown', () => audio.wake())
  Object.assign(window, { game, world, events }); game.demo = ask.has('demo')
  // for pictures: ?still runs nothing by itself. film(n) moves the game n pictures of 1/60 s on
  window.film = (n = 1) => { for (let i = 0; i < n; i++) game.tick(1 / 60); return game.match.f.map((f) => [f.state, f.move, f.hp]) }
  if (!first) { fit(); addEventListener('resize', fit); game.start(); film(1); return true }
  // everything that shows up later is drawn once now, small and unseen
  first.at(.66); world.size(480, 270, 1); await game.warm((k) => { first.at(.66 + .32 * k); mark('warm ' + k.toFixed(2)) }, { brief: touch }); mark('done'); fit(); addEventListener('resize', fit); game.start(); game.tick(1 / 60)
  // as many pictures as the card can take, each with the keys of the last moment (view/line.js)
  const line = createLine(world.gl); showing()
  first.done(() => {
    visit?.ready()
    const version = group(location)
    const log = !game.demo && host && window.OWA
      ? playLog(version, data => window.parent.postMessage(data, '*')) : null
    if (!game.demo && version === 'h5-test') goldBars(game, ui, audio, event => log?.record(event))
    let last = performance.now()
    document.addEventListener('visibilitychange', () => { last = performance.now(); log?.report() })
    const loop = (t) => {
      if (!line.full()) {
        const gap = Math.max(0, (t - last) / 1000)
        last = t
        if (!ui.box.inert) {
          if (!document.hidden) log?.frame(gap, game, ui.open)
          game.tick(Math.min(.05, gap), gap)
          line.sent()
        }
      }
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  })
  return true
}
