// Every part of the interface over a dark picture. Keys 1 to 9 start things. With ?still pictures are made one by one: ui.update(seconds), film(n).
import { createUI } from '../src/ui/index.js'
import { paint } from './backdrop.js'

const ask = new URLSearchParams(location.search), view = document.getElementById('view'), fit = () => paint(view, innerWidth, innerHeight, { bright: +(ask.get('bright') || 1) })
const state = { time: 87, round: 1, p1: { who: 'sable', name: 'SABLE', hp: 1, meter: 0, wins: 0 }, p2: { who: 'mako', name: 'MAKO', hp: 1, meter: 0, wins: 0 } }
const ui = createUI(document.getElementById('ui'), { onAction: (name, data) => console.info('action', name, data ?? '') })
fit(); addEventListener('resize', fit)
const set = (more = {}) => { for (const k in more) state[k] = k === 'p1' || k === 'p2' ? { ...state[k], ...more[k] } : more[k]; ui.hud.set(state) }
// moves the page on by n pictures of 1/60 s
const film = (n = 1) => { for (let i = 0; i < n; i++) ui.update(1 / 60) }
const hit = (from, by, hits, damage) => { const to = from ? 'p1' : 'p2', me = from ? 'p2' : 'p1'; set({ [to]: { hp: Math.max(0, state[to].hp - by) }, [me]: { meter: Math.min(3, state[me].meter + by * 2) } }); if (hits) ui.hud.combo(me, hits, damage) }
Object.assign(window, { ui, set, film, hit, state, ready: ui.ready.then(() => { set(); return true }) })
const keys = { 1: () => ui.call('round', { n: 1 }), 2: () => ui.call('fight'), 3: () => ui.call('ko'), 4: () => ui.call('finish'), 5: () => { let n = 1, d = 0; const go = () => { d += 34; hit(0, .034, ++n, d); if (n < 12) setTimeout(go, 220); else ui.hud.combo('p1', 0) }; go() }, 6: () => ui.call('counter', { side: 'p1' }), 7: () => ui.call('parry', { side: 'p2' }), 8: () => ui.letterbox((window.wide = !window.wide)), 9: () => set({ time: state.time - 1 }), 0: () => { set({ time: 99, p1: { hp: 1 }, p2: { hp: 1 } }); ui.hud.fresh() } }
addEventListener('keydown', (e) => keys[e.key]?.())
