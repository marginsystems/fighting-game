// The trailer, made of the real game and played picture by picture. tools/trailer.mjs opens index.html?still&muted&demo&go=fight, loads this file
// and asks for one picture after the other. Every fight in it is a fight of two computers, played again from its button presses.
import { Match, IN } from '../src/sim/match.js'
import { CINEMA_RECORDED } from '../src/sim/moves.js'
import { createAI } from '../src/game/ai.js'
import { version } from '../package.json'

export const PIC = 1 / 60, BAR = 100          // one bar of the music is exactly 100 pictures
const view = document.getElementById('view'), ui = document.getElementById('ui'), look = document.head.appendChild(document.createElement('style'))
const wake = () => { if (game.paused) game.flow.resume() }
const waitFor = async (what, most = 200) => { for (let i = 0; i < most && !what(); i++) { film(2); await new Promise((r) => setTimeout(r, 15)) } return what() }
// what of the interface is in the picture
const show = (what) => { look.textContent = { none: '#ui{opacity:0!important}', hud: '#ui .speaker,#ui .hint,#ui .note,#ui .numbers{opacity:0!important}', title: '#ui .menu,#ui .speaker,#ui .hint,#ui .note{opacity:0!important}' }[what] || '' }
// pictures nobody sees: the game runs on, nothing is drawn but the last one
const quiet = (n, rate = 1) => { const draw = world.render; world.render = () => {}; for (let i = 0; i < n; i++) { wake(); game.tick(PIC * rate) } world.render = draw }
const place = (x0, x1, meter = 3) => { game.begin({ who: ['sable', 'mako'], hands: [null, null], rules: {} }); const m = game.match; m.start(1); m.fight(); [x0, x1].forEach((x, i) => { const f = m.f[i]; f.x = f.prevX = x; f.meter = meter; f.go('idle') }); world.reset(m); wake(); return m }

// the button presses of a fight between two computers, found with tools/rounds.mjs
function keysOf(seed, levels) {
  const m = new Match('sable', 'mako', { send() {} }, { finishers: false, scenes: CINEMA_RECORDED }), P = createAI({ who: 'sable', level: levels[0], seed: seed * 2 + 1 }), Q = createAI({ who: 'mako', level: levels[1], seed: seed * 7 + 3 }), keys = []; m.start(1); m.fight()
  for (let i = 0; i < 4200 && m.phase === 'fight'; i++) { const a = P.read(m.f[0], m.f[1], m), b = Q.read(m.f[1], m.f[0], m); keys.push([a, b]); m.step(a, b) }
  return keys
}
function replay(seed, levels, from, lead = 80) {
  if (game.free) throw new Error('Trailer replays need the recorded cast. See docs/MOCAP.md.')
  const keys = keysOf(seed, levels); let i = 0; const hand = (s) => ({ read: () => { const k = keys[i]?.[s] ?? 0; if (s) i++; return k } })
  game.begin({ who: ['sable', 'mako'], hands: [hand(0), hand(1)], rules: { finishers: false } }); const m = game.match; m.start(1); m.fight()
  while (i < from - lead) { m.step(...keys[i]); i++ } world.reset(m); wake(); quiet(lead)
}
async function finisher(side, pick, x0 = -.9, x1 = .9) {
  await Promise.all(world.cast.map((h) => h.body.inside?.preload?.())); game.begin({ who: ['sable', 'mako'], hands: [null, null], rules: {} }); const m = game.match; m.start(3); m.fight(); m.f[side].wins = 2; m.winner = side
  m.daze(side ? x1 : x0, side ? x0 : x1); m.send('finish', { side }); wake(); quiet(30); game.tap(side, pick ? IN.Y : IN.X); quiet(1)
}

// the title, from the middle of the whip of the camera that leads to it
async function titled() { place(-.95, .95); quiet(110); game.flow.go('title'); await waitFor(() => game.flow.place === 'title', 40); quiet(10) }
// words of the film, in the typefaces of the game. They come up on a spring, worked out for every picture
const spring = (t, f = 2.2, z = .82) => { if (t <= 0) return 0; const w = 6.2832 * f, d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + z * w / d * Math.sin(d * t)) }
const box = document.body.appendChild(document.createElement('div')); box.style.cssText = 'position:fixed;inset:0;z-index:50;pointer-events:none;color:#f1f0ed'
const text = (id, css) => box.querySelector(`#${id}`) || Object.assign(box.appendChild(document.createElement('div')), { id, style: `position:absolute;white-space:nowrap;${css}` })
const at = (e, words, t, from) => { const k = spring(t); e.textContent = words; e.style.opacity = Math.max(0, Math.min(1, t * 9)); e.style.transform = `translate(${from[0] * (1 - k)}vw, ${from[1] * (1 - k)}vw)` }
const BIG = 'font:800 8.6vw/1 "LR Display",sans-serif;letter-spacing:.005em;text-shadow:0 .1vw .5vw #0009', SMALL = 'font:560 1.7vw/1.25 "LR Text",sans-serif;text-shadow:0 .1vw .4vw #000c'
function tag(name, line, i) { at(text('name', `left:4.4vw;bottom:7.6vw;${BIG}`), name, (i - 3) * PIC, [-5, 0]); at(text('line', `left:4.7vw;bottom:4.8vw;${SMALL};font-size:2vw`), line, (i - 9) * PIC, [-4, 0]) }
function lines(i) {
  at(text('one', `left:4.6vw;bottom:12.4vw;font:700 4.4vw/1 "LR Display",sans-serif;text-shadow:0 .1vw .5vw #0009`), 'Play it free in your browser', (i - 58) * PIC, [0, 1.6])
  at(text('two', `left:4.7vw;bottom:8.4vw;${SMALL};font-size:2vw`), 'openwebarcade.com/games/last-rites', (i - 68) * PIC, [0, 1.6]); at(text('three', `left:4.7vw;bottom:5.55vw;${SMALL};font-size:1.35vw;letter-spacing:.08em`), `VERSION ${version}  ·  MADE WITH THREE.JS`, (i - 78) * PIC, [0, 1.6])
}
// len: pictures. see: what of the interface. rate(i): speed of time in picture i. cuts: only these pictures of the piece, [from, to]. They begin and end away from the cuts of the scene itself, or a picture flashes up
export const PIECES = {
  // the end of a finisher comes first: the last cut, she lands in front of us and shuts her eyes, and in the moment he comes apart behind her the title stands there
  hook: { len: 1.5 * BAR, see: 'none', cuts: [[163, 232], [264, 345]], start: () => finisher(0, 0) },
  title: { len: BAR, see: 'title', start: () => titled() },
  sable: { len: BAR / 2, see: 'none', rate: () => .74, start: () => finisher(0, 0), each: (i) => tag('SABLE', 'Blades and long kicks', i) },
  mako: { len: BAR / 2, see: 'none', rate: () => .74, start: () => finisher(1, 0), each: (i) => tag('MAKO', 'Fists like hammers', i) },
  // four rounds between two computers: her counter in bullet time and the chase through the air, his, a parry that turns the fight, and both throws
  rush: { len: 2 * BAR, see: 'hud', start: () => replay(125, [5, 5], 330) },
  heavy: { len: 1.5 * BAR, see: 'hud', start: () => replay(279, [5, 5], 156) },
  parry: { len: 1.5 * BAR, see: 'hud', start: () => replay(269, [5, 5], 105) },
  toss: { len: BAR, see: 'none', cuts: [[24, 124]], start() { place(-.4, .4); quiet(20); game.match.begin(game.match.f[0], 'G'); quiet(4) } },
  drop: { len: BAR, see: 'none', cuts: [[30, 130]], start() { place(-.45, .45); quiet(20); game.match.begin(game.match.f[1], 'G'); quiet(4) } },
  lastlight: { len: 2 * BAR, see: 'none', cuts: [[6, 68], [192, 242], [300, 388]], start() { place(-.7, .7); quiet(20); game.match.begin(game.match.f[0], 'T') } },
  steelmill: { len: 2 * BAR, see: 'none', cuts: [[0, 66], [130, 180], [267, 351]], start() { place(-.7, .7); quiet(20); game.match.begin(game.match.f[1], 'T') } },
  // Mako on his last sliver of health, the crushing finish on the next downbeat, then the replay from the other side
  ko: { len: 3 * BAR, see: 'hud', cuts: [[14, 234], [237, 317]], start: () => replay(439, [5, 5], 1476) },
  gears: { len: 3 * BAR, see: 'none', cuts: [[35, 232], [296, 340], [341, 400]], start: () => finisher(0, 1) },
  cuts: { len: 2.5 * BAR, see: 'none', cuts: [[104, 130], [138, 158], [290, 420], [424, 498]], start: () => finisher(0, 0) },
  breaker: { len: 2.5 * BAR, see: 'none', cuts: [[66, 126], [232, 290], [360, 418], [477, 551]], start: () => finisher(1, 1) },
  furnace: { len: 3 * BAR, see: 'none', cuts: [[90, 246], [440, 584]], start: () => finisher(1, 0) },
  end: { len: 3 * BAR, see: 'title', start: () => titled(), each: (i) => lines(i) },
}
export const ORDER = ['hook', 'title', 'sable', 'mako', 'rush', 'heavy', 'parry', 'toss', 'drop', 'lastlight', 'steelmill', 'ko', 'gears', 'cuts', 'breaker', 'furnace', 'end']

let now = null; const RING = .5
window.trailer = {
  ORDER, PIECES, BAR,
  async begin(name) {
    const P = PIECES[name], cuts = P.cuts || [[0, P.len]]; show(P.see); await P.start?.(); now = { P, name, cuts, cut: 0, i: 0, at: 0, late: 0 }
    if (cuts[0][0]) quiet(cuts[0][0]); now.at = cuts[0][0]; await this.listen(); return cuts.reduce((n, [a, b]) => n + b - a, 0)
  },
  listen: () => { now.late = 0; return window.sound.record({ seconds: 16, without: ['music'] }) },
  // the sound of the piece until now, as base64. It rings on for the time that ran slowly and half a second into the next cut
  async heard() { const wav = await window.sound.recorded({ tail: now.late + RING }); return btoa([...new Uint8Array(await new Response(wav).arrayBuffer())].reduce((s, b) => s + String.fromCharCode(b), '')) },
  // one picture. true: here begins another cut, and the sound until now has to be fetched first
  next() { const { P, cuts } = now; if (now.at >= cuts[now.cut][1]) return true; wake(); P.each?.(now.i); const k = P.rate?.(now.i) ?? 1; now.late += PIC * (1 - k); game.tick(PIC * k); now.i++; now.at++; return false },
  async jump() { const c = now.cuts[++now.cut]; if (!c) return false; quiet(c[0] - now.at); now.at = c[0]; await this.listen(); return true },
}
await window.ready; wake()
