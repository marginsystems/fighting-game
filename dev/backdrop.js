// A dark hall with a bright pour in the middle, painted by hand, so the interface can be judged over something like the real picture.
import { chance } from '../src/math.js'
export function paint(canvas, w, h, { bright = 1 } = {}) {
  canvas.width = w; canvas.height = h; const c = canvas.getContext('2d'), r = chance(12), floor = h * .70
  const fill = (g) => { c.fillStyle = g; c.fillRect(0, 0, w, h) }, soft = (x, y, s, col, a) => { const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2); c.globalAlpha = 1 }
  let g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b242b'); g.addColorStop(.35, '#2a2a29'); g.addColorStop(.7, '#1b1613'); g.addColorStop(1, '#0c0b0b'); fill(g)
  c.filter = `blur(${w / 420}px)`
  for (let i = 0; i < 9; i++) { const x = w * (i / 8), t = w * .012 * (1 + r()); c.fillStyle = `rgba(12,14,16,${.55 + r() * .3})`; c.fillRect(x - t / 2, 0, t, floor); c.fillRect(0, h * (.12 + .07 * (i % 3)), w, h * .008) }
  for (let i = 0; i < 7; i++) { const x = w * (.06 + i * .15); g = c.createLinearGradient(x, 0, x + w * .1, h * .6); g.addColorStop(0, 'rgba(150,185,205,.30)'); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w * .05, 0); c.lineTo(x + w * .16, h * .66); c.lineTo(x + w * .03, h * .66); c.fill() }
  c.globalCompositeOperation = 'screen'; soft(w * .5, h * .36, h * .62, '#ff7a22', .75 * bright); soft(w * .5, h * .34, h * .22, '#ffd9a0', .95 * bright); c.fillStyle = '#fff1d0'; c.globalAlpha = bright; c.fillRect(w * .494, h * .20, w * .012, h * .40); c.globalAlpha = 1; soft(w * .86, h * .42, h * .30, '#ff5a14', .55 * bright)
  for (let i = 0; i < 90; i++) soft(w * r(), h * (.08 + r() * .5), h * (.004 + .014 * r()), r() < .7 ? '#ffb266' : '#a9cbe0', .25 + r() * .5); c.globalCompositeOperation = 'source-over'
  for (let i = 0; i < 46; i++) { const x = w * r(), s = h * (.020 + r() * .008), y = h * (.44 + r() * .14); c.fillStyle = `rgba(14,12,12,${.6 + r() * .35})`; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); c.fillRect(x - s * 1.7, y + s * .9, s * 3.4, h * .3) }
  g = c.createLinearGradient(0, floor, 0, h); g.addColorStop(0, '#3a2a1f'); g.addColorStop(.25, '#211b18'); g.addColorStop(1, '#0d0c0d'); c.fillStyle = g; c.fillRect(0, floor - h * .02, w, h); c.globalCompositeOperation = 'screen'; c.save(); c.scale(1, .28); soft(w * .5, floor * 3.9, h * .8, '#ff8a35', .55 * bright); c.restore(); c.globalCompositeOperation = 'source-over'; c.filter = 'none'
  // two rough bodies in the light, so there is something to stand clear of
  const body = (x, k, tall, dark, lit) => {
    c.save(); c.translate(x, h * .90); c.scale(k * tall, tall); c.lineCap = 'round'; c.lineJoin = 'round'; const u = h * .1
    const limb = (pts, t, col) => { c.strokeStyle = col; c.lineWidth = t * u; c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(a * u, -b * u) : c.moveTo(a * u, -b * u))); c.stroke() }
    for (const [dx, col] of [[0, dark], [.07, lit]]) { const t = dx ? .72 : 1; c.save(); c.translate(dx * u, -dx * u * .6); limb([[-.7, 0], [-.55, 1.3], [-.1, 2.6]], .62 * t, col); limb([[.95, 0], [.75, 1.4], [.05, 2.6]], .66 * t, col); limb([[0, 2.6], [.12, 3.6], [.2, 4.5]], 1.25 * t, col); limb([[.1, 4.55], [.75, 3.8], [1.35, 4.5]], .46 * t, col); limb([[.25, 4.6], [.95, 4.2], [1.7, 4.75]], .42 * t, col); limb([[.32, 5.35], [.36, 5.45]], .74 * t, col); c.restore() }
    c.restore()
  }
  c.filter = `blur(${w / 900}px)`; body(w * .33, 1, 1.12, '#15171a', '#53636c'); body(w * .67, -1, 1.22, '#1a1412', '#8a5d41'); c.filter = 'none'
  g = c.createRadialGradient(w / 2, h * .5, h * .35, w / 2, h * .5, w * .62); g.addColorStop(0, 'transparent'); g.addColorStop(1, 'rgba(0,0,0,.62)'); fill(g)
  const n = c.getImageData(0, 0, w, h), d = n.data; for (let i = 0; i < d.length; i += 4) { const k = (r() - .5) * 13; d[i] += k; d[i + 1] += k; d[i + 2] += k } c.putImageData(n, 0, 0)
}
