// First round on the same screen. Keep the keys at the outside edges so a list can
// grow shorter, change hands or turn around without moving the words sideways.
import { el } from './dom.js'
import { cap } from './glyphs.js'
import { turning } from './controls.js'
import { move, SOFT } from './spring.js'

const names = { walk: 'Walk', block: 'Hold back to block', strike: 'Strike', special: 'Special', throw: 'Throw' }
const key = (k) => /^[←→↑↓]$/.test(k) ? cap(k) : el('span.key', k)

export function createCorners(root) {
  const sides = [0, 1].map((side) => {
    const box = el('div.lessons.p' + (side + 1), { role: 'group', 'aria-label': 'Player ' + (side + 1) + ' controls' })
    root.append(box)
    const out = side ? 20 : -20
    const rows = Object.entries(names).map(([id, name]) => {
      const keys = turning('buttons'), line = el('div.lesson', keys.box, el('span', name))
      box.append(line)
      return { id, keys, motion: move(line, { x: out, yp: 0, o: 0 }) }
    })
    return (remaining) => {
      for (const { id, keys, motion } of rows) {
        const index = remaining.findIndex((row) => row.id === id)
        if (index < 0) {
          if (motion.goal('o')) motion.to({ x: out, o: 0 }, { f: 9, z: 1 })
          continue
        }
        const labels = remaining[index].keys, yp = (index + 1 - remaining.length) * 100
        keys.set(JSON.stringify(labels), () => labels.map(key))
        if (!motion.at('o')) motion.set({ yp })
        // Let the completed line fade before its neighbour takes its place.
        motion.to({ yp, x: 0, o: 1 }, SOFT, motion.goal('yp') !== yp ? .07 : 0)
      }
    }
  })
  return (side, remaining) => sides[side](remaining)
}
