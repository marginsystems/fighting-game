import { context } from './page.ts'
import { chance } from '../src/math.ts'
export function paint(canvas: HTMLCanvasElement, w: number, h: number, { bright = 1 } = {}): void {
  canvas.width = w
  canvas.height = h
  const c = context(canvas),
    r = chance(12),
    floor = h * 0.7
  const fill = (g: CanvasGradient) => {
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
    },
    soft = (x: number, y: number, s: number, col: string, a: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, s)
      g.addColorStop(0, col)
      g.addColorStop(1, 'transparent')
      c.globalAlpha = a
      c.fillStyle = g
      c.fillRect(x - s, y - s, s * 2, s * 2)
      c.globalAlpha = 1
    }
  let g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#1b242b')
  g.addColorStop(0.35, '#2a2a29')
  g.addColorStop(0.7, '#1b1613')
  g.addColorStop(1, '#0c0b0b')
  fill(g)
  c.filter = `blur(${w / 420}px)`
  for (let i = 0; i < 9; i++) {
    const x = w * (i / 8),
      t = w * 0.012 * (1 + r())
    c.fillStyle = `rgba(12,14,16,${0.55 + r() * 0.3})`
    c.fillRect(x - t / 2, 0, t, floor)
    c.fillRect(0, h * (0.12 + 0.07 * (i % 3)), w, h * 0.008)
  }
  for (let i = 0; i < 7; i++) {
    const x = w * (0.06 + i * 0.15)
    g = c.createLinearGradient(x, 0, x + w * 0.1, h * 0.6)
    g.addColorStop(0, 'rgba(150,185,205,.30)')
    g.addColorStop(1, 'transparent')
    c.fillStyle = g
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x + w * 0.05, 0)
    c.lineTo(x + w * 0.16, h * 0.66)
    c.lineTo(x + w * 0.03, h * 0.66)
    c.fill()
  }
  c.globalCompositeOperation = 'screen'
  soft(w * 0.5, h * 0.36, h * 0.62, '#ff7a22', 0.75 * bright)
  soft(w * 0.5, h * 0.34, h * 0.22, '#ffd9a0', 0.95 * bright)
  c.fillStyle = '#fff1d0'
  c.globalAlpha = bright
  c.fillRect(w * 0.494, h * 0.2, w * 0.012, h * 0.4)
  c.globalAlpha = 1
  soft(w * 0.86, h * 0.42, h * 0.3, '#ff5a14', 0.55 * bright)
  for (let i = 0; i < 90; i++)
    soft(
      w * r(),
      h * (0.08 + r() * 0.5),
      h * (0.004 + 0.014 * r()),
      r() < 0.7 ? '#ffb266' : '#a9cbe0',
      0.25 + r() * 0.5,
    )
  c.globalCompositeOperation = 'source-over'
  for (let i = 0; i < 46; i++) {
    const x = w * r(),
      s = h * (0.02 + r() * 0.008),
      y = h * (0.44 + r() * 0.14)
    c.fillStyle = `rgba(14,12,12,${0.6 + r() * 0.35})`
    c.beginPath()
    c.arc(x, y, s, 0, 7)
    c.fill()
    c.fillRect(x - s * 1.7, y + s * 0.9, s * 3.4, h * 0.3)
  }
  g = c.createLinearGradient(0, floor, 0, h)
  g.addColorStop(0, '#3a2a1f')
  g.addColorStop(0.25, '#211b18')
  g.addColorStop(1, '#0d0c0d')
  c.fillStyle = g
  c.fillRect(0, floor - h * 0.02, w, h)
  c.globalCompositeOperation = 'screen'
  c.save()
  c.scale(1, 0.28)
  soft(w * 0.5, floor * 3.9, h * 0.8, '#ff8a35', 0.55 * bright)
  c.restore()
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  const body = (x: number, k: number, tall: number, dark: string, lit: string) => {
    c.save()
    c.translate(x, h * 0.9)
    c.scale(k * tall, tall)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    const u = h * 0.1
    const limb = (pts: [number, number][], t: number, col: string) => {
      c.strokeStyle = col
      c.lineWidth = t * u
      c.beginPath()
      pts.forEach(([a, b], i) => (i ? c.lineTo(a * u, -b * u) : c.moveTo(a * u, -b * u)))
      c.stroke()
    }
    for (const [dx, col] of [
      [0, dark],
      [0.07, lit],
    ] satisfies [number, string][]) {
      const t = dx ? 0.72 : 1
      c.save()
      c.translate(dx * u, -dx * u * 0.6)
      limb(
        [
          [-0.7, 0],
          [-0.55, 1.3],
          [-0.1, 2.6],
        ],
        0.62 * t,
        col,
      )
      limb(
        [
          [0.95, 0],
          [0.75, 1.4],
          [0.05, 2.6],
        ],
        0.66 * t,
        col,
      )
      limb(
        [
          [0, 2.6],
          [0.12, 3.6],
          [0.2, 4.5],
        ],
        1.25 * t,
        col,
      )
      limb(
        [
          [0.1, 4.55],
          [0.75, 3.8],
          [1.35, 4.5],
        ],
        0.46 * t,
        col,
      )
      limb(
        [
          [0.25, 4.6],
          [0.95, 4.2],
          [1.7, 4.75],
        ],
        0.42 * t,
        col,
      )
      limb(
        [
          [0.32, 5.35],
          [0.36, 5.45],
        ],
        0.74 * t,
        col,
      )
      c.restore()
    }
    c.restore()
  }
  c.filter = `blur(${w / 900}px)`
  body(w * 0.33, 1, 1.12, '#15171a', '#53636c')
  body(w * 0.67, -1, 1.22, '#1a1412', '#8a5d41')
  c.filter = 'none'
  g = c.createRadialGradient(w / 2, h * 0.5, h * 0.35, w / 2, h * 0.5, w * 0.62)
  g.addColorStop(0, 'transparent')
  g.addColorStop(1, 'rgba(0,0,0,.62)')
  fill(g)
  const n = c.getImageData(0, 0, w, h),
    d = n.data
  for (let i = 0; i < d.length; i += 4) {
    const k = (r() - 0.5) * 13
    d[i] += k
    d[i + 1] += k
    d[i + 2] += k
  }
  c.putImageData(n, 0, 0)
}
