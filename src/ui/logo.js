// The logo. LAST and RITES share one long T: a dagger, its hilt between the two bars, its blade below. Drawn with our own typeface, cast in steel by forge.js.
import { DISPLAY } from './fonts.js'

const CAP = .80, AIR = .115, TIP = .60, SLIM = .16, font = (n) => `900 ${n}px ${DISPLAY}, sans-serif`
let T = null
// where the stem of the T stands and how wide the letters run, as shares of the type size
function shares() {
  if (T) return T; const c = document.createElement('canvas'), k = c.getContext('2d', { willReadFrequently: true }), n = 200; c.width = 240; c.height = 240; k.font = font(n); k.fillText('T', 20, 200)
  const row = k.getImageData(0, 150, 240, 1).data, w = (t) => k.measureText(t).width / n; let a = 0, b = 239; while (a < 239 && row[a * 4 + 3] < 128) a++; while (b > a && row[b * 4 + 3] < 128) b--
  return T = { l: (a - 20) / n, r: (b - 19) / n, las: w('LAST') - w('T'), ri: w('RIT') - w('T'), rest: w('RITES') - w('RIT') + w('T') }
}
export const LOGO = {
  text: 'LAST RITES',
  // width and height at a type size of 1
  plan() { const t = shares(); return { w: t.las + t.rest, h: CAP * 2 + AIR + TIP } },
  draw(ink, s, x, y) {
    const t = shares(), stem = x + t.las * s, a = y + CAP * s, b = a + (AIR + CAP) * s, l = stem + t.l * s, r = stem + t.r * s; ink.font = font(s); if ('letterSpacing' in ink) ink.letterSpacing = '0px'
    ink.fillText('LAST', x, a); ink.fillText('RITES', stem - t.ri * s, b); ink.beginPath(); ink.moveTo(l, a - s * .2); ink.lineTo(r, a - s * .2); ink.lineTo(r, b - s * .05); ink.lineTo(r - (r - l) * .07, b + SLIM * s); ink.lineTo((l + r) / 2, b + TIP * s); ink.lineTo(l + (r - l) * .07, b + SLIM * s); ink.lineTo(l, b - s * .05); ink.closePath(); ink.fill()
  },
  // the part that is still hot: middle and half width of the stem, where the heat begins and where it is strongest, measured from the middle of the logo, y up
  foot(s) { const t = shares(), { w, h } = LOGO.plan(); return [(t.las + (t.l + t.r) / 2 - w / 2) * s, (t.r - t.l) / 2 * s, (h / 2 - CAP * 1.55 - AIR) * s, -h / 2 * s] },
}
