// Sound and music. Hears the match through the events, stays silent until the first key, click or touch, and goes quiet with the page.
import { loadBank } from './bank.js'
import { createMixer } from './mixer.js'
import { createStageSound } from './conductor.js'
import { createMenus } from './menus.js'
import { createRecord } from './record.js'
import { heard } from './heard.js'

const env = import.meta.env || {}, HOME = () => new URL((env.BASE_URL || './') + 'audio/', document.baseURI).href
const held = {}, shrine = () => new URLSearchParams(globalThis.location?.search).get('stage') === 'shrine'
// one decoded copy for everybody who asks, and a new try after a failure
export const load = ({ small = matchMedia('(pointer: coarse)').matches, onProgress } = {}) => (held[small] ||= loadBank({ base: HOME(), also: shrine() ? 'shrine.json' : null, small, onProgress }).catch((e) => { delete held[small]; throw e }))

// on the page of the game the sounds come while the world is still being built, not after it.
// The arcade starts a game from its feed on a phone without sound. Unpacked the sounds are 150 MB, and Safari closes a page that grows too large. So a phone inside another page unpacks them only
// when that page says that they can be heard, or at the first touch when it says nothing
const guest = () => window.parent !== window && matchMedia('(pointer: coarse)').matches, page = !!globalThis.document?.getElementById('first') && !new URLSearchParams(location.search).has('muted'), ahead = () => { load().catch(() => {}) }
if (page) { if (!guest() || heard.quiet === false) ahead(); else heard.wakers.add(ahead) }

export function createAudio(events, { muted = false } = {}) {
  const volumes = {}, wish = { song: undefined }; let ctx = null, bank = null, M = null, show = null, woken = false, fed = -1e9, told = false, building = false, still = false, off = 0, film = null
  const fetchAll = () => (bank ||= load().catch((e) => { bank = null; console.warn('sound could not be loaded', e); throw e }))
  const phone = guest(), unheard = () => muted || (phone && heard.quiet === true), waits = () => unheard() || (phone && heard.quiet === null)
  if (!waits()) fetchAll().catch(() => {}); if (phone) heard.wakers.add(() => { if (woken) A.wake() })
  // sound must never stop the game
  const safe = (fn) => { try { return fn() } catch (e) { if (!told) { told = true; console.warn('sound', e) } } }
  const tape = (fn) => { if (film) safe(() => fn(film.show, film.t)) }      // a film that is being made hears the same, by its own clock
  const build = (b) => { M = createMixer(ctx, b, { seed: (Date.now() & 0xffff) | 1 }); show = createStageSound(M); for (const [k, v] of Object.entries(volumes)) M.volume(k, v); M.out.gain.value = 0; M.mute(muted); show.start(ctx.currentTime + .05); if (wish.song !== undefined) show.song(wish.song, ctx.currentTime + .05); setTimeout(() => { if (menus.open === 'title') A.say('title') }, 600) }

  const A = {
    get muted() { return muted }, get ready() { return waits() ? Promise.resolve() : fetchAll().then(() => {}, () => {}) }, get context() { return ctx }, get mixer() { return M },
    wake() {
      woken = true; if (unheard() || document.hidden) return
      if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; try { ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 }) } catch { ctx = new AC() } }
      if (!M && !building) { building = true; fetchAll().then((b) => { if (!M) safe(() => build(b)) }, () => {}).finally(() => { building = false }) }      // after a lost connection the next touch tries again
      if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {})
    },
    setMuted(on) { muted = !!on; clearTimeout(off); if (M) M.mute(muted); if (!muted) { if (woken) A.wake(); else if (!waits()) fetchAll().catch(() => {}) } else if (ctx) off = setTimeout(() => ctx.suspend(), 120) },
    // kind: master, hits, voices, crowd, place, music. amount: 0 to 1
    volume(kind, amount) { volumes[kind] = amount; if (M) M.volume(kind, amount) },
    // name: menu, fight, victory, or nothing for silence
    music(name) { wish.song = name || null; if (show) safe(() => show.song(wish.song, ctx.currentTime)); tape((s, t) => s.song(wish.song, t)) },
    // the pause: the game may say so, otherwise the running one is looked at
    pause(on = true) { if (M && still !== !!on) { still = !!on; M.still(still) } },
    say(name) { if (show) safe(() => show.say(name, ctx.currentTime)); tape((s, t) => s.say(name, t)) },
    duck(amount = .5, seconds = .5) { if (M) for (const g of ['music', 'place', 'crowd', 'body', 'hits']) M.duck(g, -22 * amount, ctx.currentTime, seconds, .4) },
    // pace of time from the game, 1 = normal. Without it the slow events are followed
    slow(k) { if (show) safe(() => show.slow(k, ctx.currentTime)); tape((s, t) => s.slow(k, t)) },
    // once per picture: the match, for steps, music and crowd. stage may offer floor(x, z): steel, puddle, grate
    update(match, real, stage) { fed = performance.now(); if (show && ctx.state === 'running') safe(() => show.update(match, ctx.currentTime, stage)); if (film) { film.t += real || 0; tape((s, t) => s.update(match, t, stage)) } },
    // for films made picture by picture, see record.js. From here on everything is also written down, as loud as it was mixed, whatever the player has set
    async record(o) {
      const f = createRecord(await load({ small: false }), o); f.show.start(0); if (wish.song !== undefined) f.show.song(wish.song, 0); f.show.update(window.game?.match, 0, window.world?.stage); film = f
    },
    async recorded(o) { const f = film; film = null; return f?.done(o) },
  }
  if (typeof window !== 'undefined') window.sound = A
  // behind the loading picture the game plays its scenes once to itself. Nobody hears that: the flow asks for its first piece when it is ready
  const early = () => wish.song === undefined && !!window.game?.flow
  events?.on('*', (data, name) => { if (early()) return; if (show && ctx.state === 'running') safe(() => show.hear(name, data, ctx.currentTime)); tape((s, t) => s.hear(name, data, t)) })
  // a finger wakes the sound only when it lifts, so listen for that here too
  for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, () => { if (!M || ctx.state !== 'running') A.wake() }, { passive: true, capture: true })
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (!muted) ctx.resume()?.catch?.(() => {}) }); addEventListener('pagehide', () => ctx?.suspend())
  const menus = createMenus(globalThis.document?.getElementById('ui'), (what, d) => { if (show && ctx.state === 'running') safe(() => show.menu(what, d, ctx.currentTime)); tape((s, t) => s.menu(what, d, t)) })
  // until the game hands over the match itself, follow the running one
  const follow = () => { requestAnimationFrame(follow); safe(() => menus.update()); if (early()) return; if (show && ctx.state === 'running') safe(() => { show.music.idle(window.game?.match, ctx.currentTime); if (window.game) A.pause(window.game.paused) }); if (show && performance.now() - fed > 400 && ctx.state === 'running') safe(() => show.update(window.game?.paused ? null : window.game?.match, ctx.currentTime, window.world?.stage)) }
  if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(follow)
  return A
}
