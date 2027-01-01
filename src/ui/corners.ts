import type { CornerRow } from './contracts.ts'
import { el } from './dom.ts'
import { cap } from './glyphs.ts'
import { turning } from './controls.ts'
import { move, SOFT } from './spring.ts'

const names = { walk: 'Walk', block: 'Hold back to block', strike: 'Strike', special: 'Special', throw: 'Throw' }
const key = (k: string) => (/^[←→↑↓]$/.test(k) ? cap(k) : el('span.key', k))

export function createCorners(root: HTMLElement): (side: number, rows: CornerRow[]) => void {
  const sides = [0, 1].map((side) => {
    const box = el('div.lessons.p' + (side + 1), { role: 'group', 'aria-label': 'Player ' + (side + 1) + ' controls' })
    root.append(box)
    const out = side ? 20 : -20
    const rows = Object.entries(names).map(([id, name]) => {
      const keys = turning('buttons'),
        line = el('div.lesson', keys.box, el('span', name))
      box.append(line)
      return { id, keys, motion: move(line, { x: out, yp: 0, o: 0 }) }
    })
    return (remaining: CornerRow[]) => {
      for (const { id, keys, motion } of rows) {
        const index = remaining.findIndex((row) => row.id === id)
        if (index < 0) {
          if (motion.goal('o')) motion.to({ x: out, o: 0 }, { f: 9, z: 1 })
          continue
        }
        const labels = remaining[index].keys,
          yp = (index + 1 - remaining.length) * 100
        keys.set(JSON.stringify(labels), () => labels.map(key))
        if (!motion.at('o')) motion.set({ yp })
        motion.to({ yp, x: 0, o: 1 }, SOFT, motion.goal('yp') !== yp ? 0.07 : 0)
      }
    }
  })
  return (side: number, remaining: CornerRow[]) => sides[side](remaining)
}
