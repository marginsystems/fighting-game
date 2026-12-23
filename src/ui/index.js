// The interface: fight display, announcements and, soon, every screen. It shows what it is told and sends wishes through onAction(name, data). No rules of the game in here.
import './ui.css'
import { move, drive, after, still, SNAP, SOFT } from './spring.js'
import { el, clamp } from './dom.js'
import { fonts } from './fonts.js'
import { createFoundry } from './forge.js'
import { createHud } from './hud.js'
import { createCalls } from './calls.js'

// 'Press [Enter]' becomes words and a key
export const keyed = (text) => String(text).split(/(\[[^\]]+\])/).filter(Boolean).map((t) => (t[0] === '[' && t.length > 2 ? el('span.key', t.slice(1, -1)) : t))

export function createUI(root, { onAction = () => {} } = {}) {
  const canvas = el('canvas.forge', { 'aria-hidden': 'true' }), foundry = createFoundry(canvas), hud = createHud(), calls = createCalls({ hud, foundry }), up = el('i'), down = el('i'), film = el('div.film', { 'aria-hidden': 'true' }, up, down), help = el('div.prompt', { role: 'status' }), news = el('div.toast', { role: 'status' }), box = el('div.ui', film, hud.box, calls.box, canvas, news, help)
  root.replaceChildren(box); const bars = [move(up, { yp: -101 }), move(down, { yp: 101 })], hint = move(help, { y: 14, o: 0 }), toast = move(news, { y: -10, o: 0 })
  let wide = false, hudWas = false, turn = 0, driven = false
  const size = () => { const w = box.clientWidth || innerWidth, h = box.clientHeight || innerHeight, tall = h > w, low = h < 520 && !tall; box.dataset.shape = tall ? 'tall' : low ? (w < 560 ? 'mini' : 'low') : 'wide'; box.style.setProperty('--u', clamp(Math.min(w / 1720, h / 968), .62, 2.4).toFixed(4)); foundry?.size(w, h); hud.size(); calls.size(w, h) }
  addEventListener('resize', size); size(); const ready = fonts().then(size), quiet = () => Promise.resolve()
  const ui = {
    box, ready, onAction, open: null,
    hud: {
      show: (on = true) => hud.show(on), tag: hud.tag, combo: hud.combo, fresh: hud.fresh,
      set(s) { if (still && !driven) drive(1 / 60); hud.set(s) },
    },
    // only for pages that make their pictures one by one (?still): moves everything on by so many seconds
    update(real) { driven = true; drive(real) },
    call: (name, data) => calls.call(name, data),
    // casts every word of a fight ahead of time; call it behind the loading picture and wait for it
    warm: () => calls.warm(),
    // black bars for a scene; the fight display steps aside and comes back
    letterbox(on = true) { if (on === wide) return quiet(); wide = on; if (on) { hudWas = hud.shown !== false; hud.show(false) } else if (hudWas) hud.show(true); bars[0].to({ yp: on ? 0 : -101 }, SOFT); return bars[1].to({ yp: on ? 0 : 101 }, SOFT) },
    prompt(text) { if (!text) return hint.to({ y: 14, o: 0 }, SNAP); help.replaceChildren(el('span', keyed(text))); return hint.to({ y: 0, o: 1 }, SNAP) },
    toast(text, seconds = 1.8) { const mine = ++turn; news.replaceChildren(el('span', keyed(text))); toast.set({ y: -10 }); toast.to({ y: 0, o: 1 }, SNAP); return after(seconds).then(() => (mine === turn ? toast.to({ y: -8, o: 0 }, SNAP) : null)) },
    // these screens arrive with the next pull request
    versus: quiet, title() {}, select() {}, pause() {}, moves() {}, result() {}, finishers() {}, close: quiet, touch: { show() {}, ready() {} }, sound() {},
    dispose() { removeEventListener('resize', size); root.replaceChildren() },
  }
  return ui
}
