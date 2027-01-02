import type { Coach } from './contracts.ts'
import { turning } from './controls.ts'
import { el } from './dom.ts'
import { arrow, icon, keyed, SHUT, TICK } from './glyphs.ts'
import { move, SNAP, SOFT, type Motion } from './spring.ts'

interface Cap {
  labels: string[]
  glow: Motion
}
interface CoachPanel {
  box: HTMLElement
  show(data: Coach | null): void
  held(labels: readonly string[]): void
}
const PAIRS: Record<string, string[]> = { '↙': ['↓', '←'], '↘': ['↓', '→'] }

const pace = ({ state, speed }: Coach) =>
  state === 'watch' ? 'Watch' : speed < 0.7 ? 'Slow' : speed < 1 ? 'Faster' : 'Full speed'

export function createCoach(leave: () => void): CoachPanel {
  const name = turning('title'),
    speed = turning('pace'),
    line = turning('cue'),
    why = el('p'),
    fills = [0, 1, 2].map(() => {
      const fill = el('i')
      return { fill, m: move(fill, { sx: 0, o: 0 }) }
    }),
    pips = el(
      'span.pips',
      { role: 'img' },
      fills.map(({ fill }) => el('span.pip', fill)),
    ),
    out = el('button.lesson-exit', { type: 'button', onclick: leave }, arrow('left'), el('span', 'Lessons')),
    box = el(
      'section.coach',
      { 'aria-label': 'Lesson' },
      el('div.progress', name.box, pips, speed.box),
      el('div.told', { role: 'status' }, line.box),
      why,
      out,
    ),
    m = move(box, { y: -22, o: 0 })
  let caps: Cap[] = [],
    down: readonly string[] = []
  const light = (now = false) => {
    for (const { labels, glow } of caps) {
      const o = labels.every((label) => down.includes(label)) ? 1 : 0
      if (now) glow.set({ o })
      else glow.to({ o }, o ? SNAP : SOFT)
    }
  }
  const said = ({ line: text, state }: Coach) => {
    const names = (text.match(/\[[^\]]+\]/g) ?? []).map((token) => token.slice(1, -1)),
      parts = keyed(text)
    caps = parts
      .filter((part) => part instanceof HTMLElement)
      .map((key, i) => {
        const glow = el('i.glow', { 'aria-hidden': 'true' })
        key.append(glow)
        return { labels: PAIRS[names[i]] ?? [names[i]], glow: move(glow, { o: 0 }) }
      })
    light(true)
    const mark = state === 'good' ? icon(TICK) : state === 'retry' ? icon(SHUT) : null
    return el('span.say' + (state && '.' + state), ...(mark ? [mark] : []), ...parts)
  }
  return {
    box,
    show(d) {
      box.inert = !d
      if (!d) {
        down = []
        m.to({ y: -22, o: 0 }, SOFT)
        return
      }
      m.to({ y: 0, o: 1 }, SOFT)
      name.set(d.name, () => d.name)
      speed.set(pace(d), () => el('span', pace(d), d.state === 'watch' && el('span.more', ' first. Strike to skip')))
      why.textContent = d.why
      fills.forEach(({ m: fill }, i) => fill.to(i < d.wins ? { sx: 1, o: 1 } : { sx: 0, o: 0 }, SNAP))
      pips.setAttribute('aria-label', `${d.wins} of 3`)
      line.set(d.line + d.state + d.attempts, () => said(d))
    },
    held(labels) {
      down = labels
      light()
    },
  }
}
