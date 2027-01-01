import { canvasOf, context } from './page.ts'
await window.ready
const { game, world } = window
const page: Window & { sheet?: HTMLCanvasElement | null } = window
import { startDaze } from '../src/sim/ending.ts'
import { IN } from '../src/sim/limits.ts'

const wake = () => {
  if (game.paused) game.flow.resume()
}
Object.assign(window, {
  IN,
  strip(n: number, step: number, cols = 5, skip = 0) {
    wake()
    if (skip) window.film(skip)
    const v = canvasOf(),
      w = Math.floor(innerWidth / cols),
      h = Math.round((w * v.height) / v.width),
      s =
        page.sheet ||
        (page.sheet = Object.assign(document.createElement('canvas'), {
          style: 'position:fixed;inset:0;z-index:99999;background:#000;width:100vw',
        }))
    s.width = innerWidth * 2
    s.height = Math.ceil(n / cols) * h * 2
    document.body.append(s)
    const c = context(s)
    c.scale(2, 2)
    c.font = '12px monospace'
    for (let i = 0; i < n; i++) {
      wake()
      window.film(step)
      c.drawImage(v, (i % cols) * w, Math.floor(i / cols) * h, w, h)
      c.fillStyle = '#fff'
      c.fillText(
        `${i} ${game.match.phase} ${game.match.f.map((x) => `${x.who} ${x.state}${x.move ? ':' + x.move : ''} ${x.hp}`).join(' | ')}`,
        (i % cols) * w + 4,
        Math.floor(i / cols) * h + 14,
      )
    }
    return n
  },
  noSheet() {
    page.sheet?.remove()
    page.sheet = null
  },
  async ending(left: string, win: number, pick: number, x0 = -0.9, x1 = 0.9) {
    await Promise.all(world.cast.flatMap((h) => ('inside' in h.body && h.body.inside ? [h.body.inside.preload()] : [])))
    game.begin({ who: [left, left === 'sable' ? 'mako' : 'sable'], hands: [null, null], rules: {} })
    const m = game.match
    m.start(3)
    m.fight()
    m.f[win].wins = 2
    m.winner = win
    startDaze(m, win === 0 ? x0 : x1, win === 0 ? x1 : x0)
    m.send('finish', { side: win })
    wake()
    window.film(30)
    game.tap(win, pick ? IN.Y : IN.X)
    window.film(2)
    return `${m.finisher} ${m.phase}`
  },
})
wake()
