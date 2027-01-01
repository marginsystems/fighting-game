import { DISPLAY } from './fonts.ts'

const CAP = 0.8,
  AIR = 0.115,
  TIP = 0.6,
  SLIM = 0.16,
  font = (n: number) => `900 ${n}px ${DISPLAY}, sans-serif`
let T: { l: number; r: number; las: number; ri: number; rest: number } | null = null
function shares() {
  if (T) return T
  const c = document.createElement('canvas'),
    k = c.getContext('2d', { willReadFrequently: true }),
    n = 200
  if (!k) throw new Error('Cannot draw title without a canvas context')
  c.width = 240
  c.height = 240
  k.font = font(n)
  k.fillText('T', 20, 200)
  const row = k.getImageData(0, 150, 240, 1).data,
    w = (t: string) => k.measureText(t).width / n
  let a = 0,
    b = 239
  while (a < 239 && row[a * 4 + 3] < 128) a++
  while (b > a && row[b * 4 + 3] < 128) b--
  return (T = {
    l: (a - 20) / n,
    r: (b - 19) / n,
    las: w('LAST') - w('T'),
    ri: w('RIT') - w('T'),
    rest: w('RITES') - w('RIT') + w('T'),
  })
}
export const LOGO = {
  text: 'LAST RITES',
  plan(): { w: number; h: number } {
    const t = shares()
    return { w: t.las + t.rest, h: CAP * 2 + AIR + TIP }
  },
  draw(ink: CanvasRenderingContext2D, s: number, x: number, y: number): void {
    const t = shares(),
      stem = x + t.las * s,
      a = y + CAP * s,
      b = a + (AIR + CAP) * s,
      l = stem + t.l * s,
      r = stem + t.r * s
    ink.font = font(s)
    if ('letterSpacing' in ink) ink.letterSpacing = '0px'
    ink.fillText('LAST', x, a)
    ink.fillText('RITES', stem - t.ri * s, b)
    ink.beginPath()
    ink.moveTo(l, a - s * 0.2)
    ink.lineTo(r, a - s * 0.2)
    ink.lineTo(r, b - s * 0.05)
    ink.lineTo(r - (r - l) * 0.07, b + SLIM * s)
    ink.lineTo((l + r) / 2, b + TIP * s)
    ink.lineTo(l + (r - l) * 0.07, b + SLIM * s)
    ink.lineTo(l, b - s * 0.05)
    ink.closePath()
    ink.fill()
  },
  foot(s: number): [number, number, number, number] {
    const t = shares(),
      { w, h } = LOGO.plan()
    return [(t.las + (t.l + t.r) / 2 - w / 2) * s, ((t.r - t.l) / 2) * s, (h / 2 - CAP * 1.55 - AIR) * s, (-h / 2) * s]
  },
}
