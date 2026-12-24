// Sound and music. Hears the match through the events, stays silent until the first key, click or touch, and goes quiet with the page.
import { loadBank } from './bank.js'
import { createMixer } from './mixer.js'
import { createStageSound } from './conductor.js'
import { createMenus } from './menus.js'

const env = import.meta.env || {}, HOME = () => new URL((env.BASE_URL || './') + 'audio/', document.baseURI).href
const held = {}
// one decoded copy for everybody who asks, and a new try after a failure
export const load = ({ small = matchMedia('(pointer: coarse)').matches, onProgress } = {}) => (held[small] ||= loadBank({ base: HOME(), small, onProgress }).catch((e) => { delete held[small]; throw e }))

export function createAudio(events, { muted = false } = {}) {
  const volumes = {}, wish = { song: undefined }; let ctx = null, bank = null, M = null, show = null, woken = false, fed = -1e9, told = false, building = false, still = false, off = 0
  const fetchAll = () => (bank ||= load().catch((e) => { bank = null; console.warn('sound could not be loaded', e); throw e }))
  if (!muted) fetchAll().catch(() => {})
  // sound must never stop the game
  const safe = (fn) => { try { return fn() } catch (e) { if (!told) { told = true; console.warn('sound', e) } } }
  const build = (b) => { M = createMixer(ctx, b, { seed: (Date.now() & 0xffff) | 1 }); show = createStageSound(M); for (const [k, v] of Object.entries(volumes)) M.volume(k, v); M.out.gain.value = 0; M.mute(muted); show.start(ctx.currentTime + .05); if (wish.song !== undefined) show.song(wish.song, ctx.currentTime + .05); setTimeout(() => { if (menus.open === 'title') A.say('title') }, 600) }

  const A = {
    get muted() { return muted }, get ready() { return muted ? Promise.resolve() : fetchAll().then(() => {}, () => {}) }, get context() { return ctx }, get mixer() { return M },
    wake() {
      woken = true; if (muted || document.hidden) return
      if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; try { ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 }) } catch { ctx = new AC() } }
      if (!M && !building) { building = true; fetchAll().then((b) => { if (!M) safe(() => build(b)) }, () => {}).finally(() => { building = false }) }      // after a lost connection the next touch tries again
      if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {})
    },
    setMuted(on) { muted = !!on; clearTimeout(off); if (M) M.mute(muted); if (!muted) { if (woken) A.wake(); else fetchAll().catch(() => {}) } else if (ctx) off = setTimeout(() => ctx.suspend(), 120) },
    // kind: master, hits, voices, crowd, place, music. amount: 0 to 1
    volume(kind, amount) { volumes[kind] = amount; if (M) M.volume(kind, amount) },
    // name: menu, fight, victory, or nothing for silence
    music(name) { wish.song = name || null; if (show) safe(() => show.song(wish.song, ctx.currentTime)) },
    // the pause: the game may say so, otherwise the running one is looked at
    pause(on = true) { if (M && still !== !!on) { still = !!on; M.still(still) } },
    say(name) { if (show) safe(() => show.say(name, ctx.currentTime)) },
    duck(amount = .5, seconds = .5) { if (M) for (const g of ['music', 'place', 'crowd', 'body', 'hits']) M.duck(g, -22 * amount, ctx.currentTime, seconds, .4) },
    // pace of time from the game, 1 = normal. Without it the slow events are followed
    slow(k) { if (show) safe(() => show.slow(k, ctx.currentTime)) },
    // once per picture: the match, for steps, music and crowd. stage may offer floor(x, z): steel, puddle, grate
    update(match, real, stage) { fed = performance.now(); if (show && ctx.state === 'running') safe(() => show.update(match, ctx.currentTime, stage)) },
  }
  // behind the loading picture the game plays its scenes once to itself. Nobody hears that: the flow asks for its first piece when it is ready
  const early = () => wish.song === undefined && !!window.game?.flow
  events?.on('*', (data, name) => { if (show && ctx.state === 'running' && !early()) safe(() => show.hear(name, data, ctx.currentTime)) })
  // a finger wakes the sound only when it lifts, so listen for that here too
  for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, () => { if (!M || ctx.state !== 'running') A.wake() }, { passive: true, capture: true })
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (!muted) ctx.resume()?.catch?.(() => {}) }); addEventListener('pagehide', () => ctx?.suspend())
  const menus = createMenus(globalThis.document?.getElementById('ui'), (what, d) => { if (show && ctx.state === 'running') safe(() => show.menu(what, d, ctx.currentTime)) })
  // until the game hands over the match itself, follow the running one
  const follow = () => { requestAnimationFrame(follow); safe(() => menus.update()); if (early()) return; if (show && ctx.state === 'running') safe(() => { show.music.idle(window.game?.match, ctx.currentTime); if (window.game) A.pause(window.game.paused) }); if (show && performance.now() - fed > 400 && ctx.state === 'running') safe(() => show.update(window.game?.paused ? null : window.game?.match, ctx.currentTime, window.world?.stage)) }
  if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(follow)
  return A
}
