import type { Labels } from './contracts.ts'
import { el } from './dom.ts'
const NS = 'http://www.w3.org/2000/svg'
export function icon(d: string, cls = '', box = 24): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg'),
    p = document.createElementNS(NS, 'path')
  s.setAttribute('viewBox', `0 0 ${box} ${box}`)
  s.setAttribute('class', 'icon ' + cls)
  s.setAttribute('aria-hidden', 'true')
  p.setAttribute('d', d)
  p.setAttribute('fill', 'currentColor')
  s.append(p)
  return s
}
const ARROW = 'M12 3.6 20 12.6H14.6V20.4H9.4V12.6H4Z',
  TURN: Record<string, number> = {
    up: 0,
    upfwd: 45,
    fwd: 90,
    right: 90,
    downfwd: 135,
    down: 180,
    downback: 225,
    back: 270,
    left: 270,
    upback: 315,
  }
export function arrow(way: string): SVGSVGElement {
  const i = icon(ARROW, 'arrow')
  i.style.transform = `rotate(${TURN[way] ?? 0}deg)`
  return i
}
export const TICK = 'M9.2 18.6 3 12.4l1.9-1.9 4.3 4.3L19.1 4.9 21 6.8Z'
export const SHUT = 'M5.6 4 12 10.4 18.4 4 20 5.6 13.6 12 20 18.4 18.4 20 12 13.6 5.6 20 4 18.4 10.4 12 4 5.6Z'
export const FLAME =
  'M12.4 2.2c.5 3.2 5.6 5.4 5.6 11.1a6 6 0 0 1-12 .2c0-2.6 1.3-4.1 2.5-5.6.3 1.4.9 2.2 1.9 2.6-.4-3.1.2-6 2-8.3Z'
export const SPEAKER = 'M3.5 9h3.8L12.4 4.6V19.4L7.3 15H3.5Z',
  WAVES =
    'M14.6 8.6a4.8 4.8 0 0 1 0 6.8l1.3 1.3a6.6 6.6 0 0 0 0-9.4ZM17.4 5.8a8.8 8.8 0 0 1 0 12.4l1.3 1.3a10.6 10.6 0 0 0 0-15Z',
  CROSS =
    'M15 8.9 16.2 7.7 18.6 10.1 21 7.7 22.2 8.9 19.8 11.3 22.2 13.7 21 14.9 18.6 12.5 16.2 14.9 15 13.7 17.4 11.3Z'

const NAMES: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  Escape: 'Esc',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  Tab: 'Tab',
  Backspace: 'Back',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  NumpadEnter: 'Num Enter',
  NumpadAdd: 'Num +',
  NumpadSubtract: 'Num -',
  NumpadDecimal: 'Num .',
}
export const keyName = (code: string): string =>
  NAMES[code] ||
  String(code ?? '')
    .replace(/^Key|^Digit/, '')
    .replace(/^Numpad/, 'Num ')
const WAYS: Record<string, string> = {
  L: 'left',
  R: 'right',
  U: 'up',
  D: 'down',
  '←': 'left',
  '→': 'right',
  '↑': 'up',
  '↓': 'down',
}
export function cap(step: string, labels: Labels = {}): HTMLElement {
  const way = TURN[step] !== undefined ? step : WAYS[step]
  if (way) return el('span.key.way', { role: 'img', 'aria-label': way }, arrow(way))
  const sign = labels[step] ?? step
  return sign === FLAME ? el('span.key.way', { role: 'img', 'aria-label': 'Super' }, icon(FLAME)) : el('span.key', sign)
}
export const keyed = (text: string): (string | HTMLElement)[] =>
  String(text)
    .split(/(\[[^\]]+\])/)
    .filter(Boolean)
    .map((t) => {
      const k = t[0] === '[' && t.length > 2 ? t.slice(1, -1) : ''
      return k ? (/^[←→↑↓]$/.test(k) ? cap(k) : k === 'Fire' ? cap(FLAME) : el('span.key', k)) : t
    })
