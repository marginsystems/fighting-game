// Every part of the interface over a dark picture, joined to a small flow one can click through: title, choice, versus, fight, pause, result.
// Keys 1 to 9 start things of the fight, letters open a screen at once: t title, c choice, v versus, p pause, m moves, n settings, o training, x result, f finisher, h thumbs.
// With ?still pictures are made one by one: ui.update(seconds), film(n). With ?roster=sable,mako,vesper these fighters stand in the row of names.
import { createUI } from '../src/ui/index.js'
import { paint } from './backdrop.js'
import { FINISHERS } from '../src/sim/moves.js'
import { frameData } from '../src/sim/frames.js'

const ask = new URLSearchParams(location.search), view = document.getElementById('view'), fit = () => paint(view, innerWidth, innerHeight, { bright: +(ask.get('bright') || 1) })
const state = { time: 87, round: 1, p1: { who: 'sable', name: 'SABLE', hp: 1, meter: 0, wins: 0 }, p2: { who: 'mako', name: 'MAKO', hp: 1, meter: 0, wins: 0 } }
const ui = createUI(document.getElementById('ui'), { onAction: (name, data) => { console.info('action', name, JSON.stringify(data ?? '')); flow[name]?.(data) }, roster: ask.get('roster')?.split(',') })
fit(); addEventListener('resize', fit)
// what the game would do with the wishes of the interface
let mode = 'ladder', pair = ['sable', 'mako']; const RESULT = { who: 'sable', streak: 3, best: 7, rows: [['Damage', 1840, 1215], ['Best combo', 9, 4], ['Hits landed', 42, 31], ['Parries', 3, 1]] }
const begin = async () => { await ui.versus(...pair); set({ time: 99, p1: { hp: 1, meter: 0, wins: 0 }, p2: { hp: 1, meter: 0, wins: 0 } }); ui.hud.fresh(); ui.hud.show(true); ui.touch.show(true); ui.training(mode === 'training' ? { who: pair[0], ...frameData(pair[0], 'A') } : false); await ui.call('round', 1); await ui.call('fight') }
const flow = {
  play: (d) => { mode = d.mode; ui.select({ mode }) }, pick: (d) => { pair = [d.p1, d.p2]; begin() }, resume: () => ui.close(), pause: () => ui.pause({ who: pair[0], training: mode === 'training' }), select: () => ui.select({ mode, p1: pair[0], p2: pair[1] }), title: () => ui.title({ best: 7 }), rematch: begin, restart: () => { ui.close(); begin() },
  back: (d) => { if (d.from === 'select') ui.title({ best: 7 }) }, finisher: (d) => { ui.finishers.step(d.id, 9, true); setTimeout(() => ui.finishers(), 700) },
}
const set = (more = {}) => { for (const k in more) state[k] = k === 'p1' || k === 'p2' ? { ...state[k], ...more[k] } : more[k]; ui.hud.set(state) }
// moves the page on by n pictures of 1/60 s
const film = (n = 1) => { for (let i = 0; i < n; i++) ui.update(1 / 60) }
const hit = (from, by, hits, damage) => { const to = from ? 'p1' : 'p2', me = from ? 'p2' : 'p1'; set({ [to]: { hp: Math.max(0, state[to].hp - by) }, [me]: { meter: Math.min(3, state[me].meter + by * 2) } }); if (hits) ui.hud.combo(me, hits, damage) }
Object.assign(window, { ui, set, film, hit, state, RESULT, FINISHERS, frameData, ready: ui.ready.then(() => { set(); return true }) })
const keys = { 1: () => ui.call('round', { n: 1 }), 2: () => ui.call('fight'), 3: () => ui.call('ko'), 4: () => ui.call('finish'), 5: () => { let n = 1, d = 0; const go = () => { d += 34; hit(0, .034, ++n, d); if (n < 12) setTimeout(go, 220); else ui.hud.combo('p1', 0) }; go() }, 6: () => ui.call('counter', { side: 'p1' }), 7: () => ui.call('parry', { side: 'p2' }), 8: () => ui.letterbox((window.wide = !window.wide)), 9: () => set({ time: state.time - 1 }), 0: () => { set({ time: 99, p1: { hp: 1 }, p2: { hp: 1 } }); ui.hud.fresh() } }
const ENDS = FINISHERS.sable
const letters = { t: flow.title, c: () => ui.select({ mode: 'versus' }), v: () => ui.versus(...pair), p: flow.pause, m: () => ui.moves('mako'), n: () => ui.settings(), o: () => ui.options(), x: () => ui.result(RESULT), f: () => ui.finishers(ENDS, { time: 5 }), h: () => ui.touch.show(!ui.touch.on, true) }
addEventListener('keydown', (e) => { keys[e.key]?.(); if (!ui.open && !e.repeat) letters[e.key]?.() })
