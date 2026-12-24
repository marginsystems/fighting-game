// Helpers for looking at the real game picture by picture. Open index.html?still&muted&demo&go=fight, then: await import('/dev/still.js')
import { IN } from '../src/sim/match.js'

const wake = () => { if (game.paused) game.flow.resume() }          // the game pauses itself when the window loses the focus
Object.assign(window, {
  IN,
  // n pictures, step rule steps apart, as one sheet over the page
  strip(n, step, cols = 5, skip = 0) {
    wake(); if (skip) film(skip); const v = document.getElementById('view'), w = Math.floor(innerWidth / cols), h = Math.round(w * v.height / v.width), s = window.sheet || (window.sheet = Object.assign(document.createElement('canvas'), { style: 'position:fixed;inset:0;z-index:99999;background:#000;width:100vw' }))
    s.width = innerWidth * 2; s.height = Math.ceil(n / cols) * h * 2; document.body.append(s); const c = s.getContext('2d'); c.scale(2, 2); c.font = '12px monospace'
    for (let i = 0; i < n; i++) { wake(); film(step); c.drawImage(v, (i % cols) * w, Math.floor(i / cols) * h, w, h); c.fillStyle = '#fff'; c.fillText(`${i} ${game.match.phase} ${game.match.f.map((x) => `${x.who} ${x.state}${x.move ? ':' + x.move : ''} ${x.hp}`).join(' | ')}`, (i % cols) * w + 4, Math.floor(i / cols) * h + 14) } return n
  },
  noSheet() { window.sheet?.remove(); window.sheet = null },
  // a finisher at once. left: who stands left, win: side of the winner, pick: 0 or 1, the first or second of his two
  async ending(left, win, pick, x0 = -.9, x1 = .9) {
    await Promise.all(world.cast.map((h) => h.body.inside?.preload?.())); game.begin({ who: [left, left === 'sable' ? 'mako' : 'sable'], hands: [null, null], rules: {} }); const m = game.match; m.start(3); m.fight(); m.f[win].wins = 2; m.winner = win
    m.daze(win === 0 ? x0 : x1, win === 0 ? x1 : x0); m.send('finish', { side: win }); wake(); film(30); game.tap(win, pick ? IN.Y : IN.X); film(2); return `${m.finisher} ${m.phase}`
  },
})
await window.ready; wake()
