// Every sound on a key, whole moments as the fight sends them, volumes, and the sound of a demo match as a file.
import { createAudio, load } from '../src/audio/index.js'
import { createEvents } from '../src/events.js'
import { renderMatch, renderTape, renderSound, toWav } from '../src/audio/render.js'

const events = createEvents(), audio = createAudio(events, { muted: false }), main = document.querySelector('main'), note = document.getElementById('note'), keys = '1234567890qwertyuiopasdfghjklzxcvbnm'.split('')
const row = (title) => { const s = document.createElement('section'); s.innerHTML = `<h2>${title}</h2><div class="row"></div>`; main.append(s); return s.lastChild }
// a press before everything is loaded waits for it
const button = (to, label, fn, key = '', shift = false) => {
  const b = document.createElement('button'), run = async () => { b.classList.add('on'); audio.wake(); await audio.ready; fn(); setTimeout(() => b.classList.remove('on'), 140) }; b.innerHTML = (key ? `<i>${shift ? 'Shift ' : ''}${key}</i>` : '') + label; b.onclick = run
  if (key) addEventListener('keydown', (e) => { if (e.code === (/\d/.test(key) ? 'Digit' : 'Key') + key.toUpperCase() && e.shiftKey === shift && !e.repeat) run() }); to.append(b); return b
}
const send = (list) => () => list.forEach(([ms, name, data]) => setTimeout(() => events.send(name, data), ms))
const hit = (kind, side = 1, more = {}) => ['hit', { x: side ? .6 : -.6, y: 1.3, dmg: { light: 34, solid: 60, heavy: 100, crush: 130, lash: 30 }[kind], side, by: 1 - side, kind, dir: side ? 1 : -1, level: 'mid', ...more }]
const swing = (who, move, side = 0) => ['swing', { who, side, move, x: side ? .6 : -.6, y: 1, level: { A: 'light', B: 'solid', C: 'heavy' }[move], special: false }]
export const moments = {
  'light blow': [[0, ...swing('sable', 'A')], [83, ...hit('light', 1, { level: 'high' })]], 'solid blow': [[0, ...swing('sable', 'B')], [133, ...hit('solid')]], 'heavy kick': [[0, ...swing('sable', 'C')], [233, ...hit('heavy', 1, { level: 'high' })]], 'crushing blow': [[0, ...swing('mako', 'C')], [333, ...hit('crush')]], 'counter': [[0, ...swing('mako', 'B')], [200, ...hit('heavy', 1, { counter: true })], [200, 'slow', { why: 'counter' }]],
  'blocked': [[0, ...swing('sable', 'B')], [133, 'block', { x: .5, y: 1.2, side: 1, by: 0, kind: 'solid', dir: 1 }]], 'heavy blocked': [[0, ...swing('mako', 'C')], [333, 'block', { x: .5, y: 1.2, side: 1, by: 0, kind: 'heavy', dir: 1 }]], 'parry': [[0, ...swing('mako', 'B')], [200, 'parry', { x: .4, y: 1.3, side: 1 }]], 'chain lash': [[0, 'swing', { who: 'mako', side: 0, move: 'S', x: -.8, special: true }], [280, ...hit('lash')], [380, ...hit('lash')], [480, ...hit('lash')], [580, ...hit('lash')]],
  'throwing knife': [[0, 'swing', { who: 'sable', side: 0, move: 'S', x: -1.4, special: true }], [233, 'shot', { x: -1, y: 1.2, side: 0, look: 'knife' }], [520, ...hit('solid', 1, { move: 'shot' })]], 'floor wave': [[0, 'swing', { who: 'mako', side: 0, move: 'dS', x: -1.4, special: true }], [316, 'slam', { x: -1, y: 0, power: 1, side: 0 }], [333, 'shot', { x: -.6, y: .1, side: 0, look: 'wave' }]],
  'jump and land': [[0, 'jump', { side: 0, x: -1 }], [740, 'land', { side: 0, x: -.6 }]], 'dash': [[0, 'dash', { side: 0, x: -1.5, dir: 1 }]], 'into the wall': [[0, 'wall', { x: 4.5, y: 1.2, side: 1, dir: 1 }], [900, 'land', { x: 4, side: 1, heavy: true, fall: true }]], 'into the floor': [[0, 'slam', { x: .5, y: 0, power: 1, side: 1 }], [500, 'land', { x: .9, side: 1, heavy: true, fall: true }]],
  'round one': [[0, 'round', { n: 1, final: false }], [1900, 'fight', {}]], 'final round': [[0, 'round', { n: 3, final: true }], [1900, 'fight', {}]], 'super, Last Light': [[0, 'super', { who: 'sable', side: 0, x: -.8, name: 'LAST LIGHT' }], [0, 'slow', { why: 'super', side: 0 }]], 'super, Steel Mill': [[0, 'super', { who: 'mako', side: 0, x: -.8, name: 'STEEL MILL' }], [0, 'slow', { why: 'super', side: 0 }]],
  'time': [[0, 'timeup', {}]], 'last rites': [[0, 'finish', { side: 1, by: 0 }]], ...Object.fromEntries([['cuts', 'sable', 'THOUSAND CUTS'], ['gears', 'sable', 'INTO THE GEARS'], ['furnace', 'mako', 'FURNACE'], ['breaker', 'mako', 'BONEBREAKER']].map(([id, who, name]) => [name.toLowerCase(), [[0, 'finisher', { id, who, side: 0, x: 0, name }]]])),
  'perfect win': [[0, 'win', { side: 0, who: 'sable', perfect: true }]], 'win': [[0, 'win', { side: 0, who: 'mako', perfect: false }]],
  'knock-out': [[0, ...swing('mako', 'C')], [333, ...hit('crush', 1, { dead: true })], [333, 'slow', { why: 'ko' }], [333, 'ko', { side: 1, by: 0, x: .5, y: 1, match: false }], [1700, 'land', { x: 1.6, side: 1, heavy: true, fall: true }]],
}
const first = row('Moments'); Object.entries(moments).forEach(([n, list], i) => button(first, n, send(list), keys[i], true))
const vol = row('Volumes'); for (const k of ['master', 'hits', 'voices', 'crowd', 'place', 'music']) { const d = document.createElement('div'); d.className = 'bar'; d.innerHTML = `<span>${k}</span><b style="--v:100%"></b>`; d.lastChild.onpointerdown = (e) => { const v = Math.max(0, Math.min(1, e.offsetX / 92)); d.lastChild.style.setProperty('--v', v * 100 + '%'); audio.volume(k, v) }; vol.append(d) }
const files = row('Write a file'); button(files, 'demo match, 60 s', async () => save(await renderMatch(1, { seconds: 60 }), 'match.wav'))
const save = (raw, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([raw], { type: 'audio/wav' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); note.textContent = name + ' is written' }
window.ready = load().then((bank) => {
  const names = Object.keys(bank.sounds), kinds = [['Blows', /^(blow|skin|cloth|leather|steel|block|parry|tech)/], ['Air', /^(whoosh|blade_air|chain_air|throw)/], ['Bodies', /^(step|splash|grate|scuff|move|jump|land|fall|slam|wall|quake|chain$|blade_stop|debris)/], ['Foundry', /^(furnace|rain|works|hammer|clang|hoist|steam|groan|pour|thunder)$/], ['Menus', /^ui_/], ['Voices', /^(call|mako|sable)_/], ['The rest', /./]], used = new Set(); let k = 0
  for (const [title, rule] of kinds) { const list = names.filter((n) => !used.has(n) && rule.test(n)); if (!list.length) continue; const to = row(title); for (const n of list) { used.add(n); let h = null; button(to, `${n} ${bank.sounds[n].length > 1 ? bank.sounds[n].length : ''}`, () => { const M = audio.mixer; if (!M) return; const loop = bank.sounds[n][0].loop; if (h && loop) { M.stop(h, M.now, .2); h = null } else h = M.play(n, { group: 'ui', loop }) }, keys[k++]) } }
  note.textContent = `${names.length} names, ${names.reduce((a, n) => a + bank.sounds[n].length, 0)} sounds`; return true
})
Object.assign(window, { audio, events, renderMatch, renderTape, renderSound, toWav, moments })
