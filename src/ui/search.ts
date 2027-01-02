import type { Act, SearchSign } from './contracts.ts'
import { turning } from './controls.ts'
import { el } from './dom.ts'
import { icon, SHUT } from './glyphs.ts'
import { HIT, move, SNAP, SOFT, wheels } from './spring.ts'

const WORD = { search: 'Searching', lost: 'Reconnecting', room: 'Room open' }

interface SearchStrip {
  box: HTMLElement
  set(sign: SearchSign | null): void
}

function dial(start: number) {
  const far = el('span.seek-min'),
    near = el('span.seek-sec'),
    box = el('span.seek-time', { 'aria-hidden': 'true' }, far, ':', near),
    minutes = wheels(far, 2),
    seconds = wheels(near, 2, { lead: true }),
    set = (n: number, now = false) => {
      minutes.set(Math.floor(n / 60), now)
      seconds.set(n % 60, now)
    }
  set(start, true)
  return { box, set }
}

export function createSearchStrip({ root, act }: { root: HTMLElement; act: Act }): SearchStrip {
  const face = turning('seek-face'),
    button = el(
      'button.seek',
      {
        type: 'button',
        tabindex: '-1',
        'aria-label': 'Cancel',
        onclick: (e) => {
          e.stopPropagation()
          button.blur()
          if (now && now.what !== 'found') act('find')
        },
      },
      face.box,
    ),
    box = el('div.seeking', { role: 'status' }, button),
    shown = move(button, { y: -10, o: 0 })
  let now: SearchSign | null = null,
    count: ReturnType<typeof dial>['set'] | null = null
  root.append(box)
  return {
    box,
    set(sign) {
      if (!sign) {
        if (!now) return
        now = null
        button.style.pointerEvents = 'none'
        root.removeAttribute('data-seek')
        shown.to({ y: -10, o: 0 }, SNAP)
        return
      }
      const { what, name, seconds } = sign,
        came = !now
      if (came || what !== now?.what) {
        button.style.pointerEvents = what === 'found' ? 'none' : 'auto'
        root.setAttribute('data-seek', what)
        face.set(what + name, () => {
          if (what === 'found') {
            const left = el('span.seek-left'),
              digit = wheels(left, 1)
            digit.set(seconds, true)
            count = (n) => digit.set(n)
            return [el('span.seek-long', 'Opponent found.'), 'Fight', el('b', name), 'in', left]
          }
          const time = dial(seconds)
          count = time.set
          return [WORD[what], time.box, el('span.seek-shut', icon(SHUT))]
        })
        if (what === 'found') shown.kick({ y: -140 }, HIT)
      } else if (seconds !== now?.seconds) count?.(seconds)
      if (came) shown.to({ y: 0, o: 1 }, SOFT)
      now = { ...sign }
    },
  }
}
