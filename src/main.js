// Starts the game.
import { createEvents } from './events.js'
import { createWorld } from './view/world.js'
import { createUI } from './ui/index.js'
import { createAudio } from './audio/index.js'
import { createGame } from './game/game.js'

const ask = new URLSearchParams(location.search), canvas = document.getElementById('view'), events = createEvents()
window.ready = (async () => {
  const world = await createWorld({ canvas, quality: ask.get('quality') || 'high' }), audio = createAudio(events, { muted: ask.has('muted') }), ui = createUI(document.getElementById('ui'), {}), game = createGame({ world, ui, audio, events })
  const fit = () => world.size(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5)); fit(); addEventListener('resize', fit); addEventListener('pointerdown', () => audio.wake()); addEventListener('keydown', () => audio.wake())
  game.demo = ask.has('demo'); game.start(); Object.assign(window, { game, world, events })
  // for pictures: ?still runs nothing by itself. film(n) moves the game n pictures of 1/60 s on
  window.film = (n = 1) => { for (let i = 0; i < n; i++) game.tick(1 / 60); return game.match.f.map((f) => [f.state, f.move, f.hp]) }
  if (ask.has('still')) { film(1); return true }
  let last = performance.now(); const loop = (t) => { game.tick(Math.min(.05, (t - last) / 1000)); last = t; requestAnimationFrame(loop) }; requestAnimationFrame(loop); return true
})()
