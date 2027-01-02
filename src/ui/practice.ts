import type { Act, Training } from './contracts.ts'
import type { Items } from './controls.ts'
import type { Sheet } from './sheet.ts'
import { el } from './dom.ts'
import { comboId } from '../game/drills.ts'
import { icon, TICK } from './glyphs.ts'

interface PracticeOptions {
  paged: (name: string, label: string, items: Items) => Sheet
  config: Training
  done: () => readonly string[]
  act: Act
  changed: () => void
  who: () => string | undefined
  moves: () => void
}
const PARTNER: [Training['dummy'], string][] = [
  ['stand', 'Stand'],
  ['crouch', 'Crouch'],
  ['jump', 'Jump'],
  ['throw', 'Grab'],
  ['replay', 'Replay'],
  ['fight', 'Fight'],
]
const GUARD: [Training['guard'], string][] = [
  ['never', 'Never'],
  ['after', 'After a hit'],
  ['always', 'Always'],
  ['mixed', 'Mixed'],
]

export function practiceScreen({ paged, config, done, act, changed, who, moves }: PracticeOptions): Sheet {
  const ROUTES = (['1', '2', '3', '4', '5'] as const).map((drill) => {
    const tick = icon(TICK)
    return { drill, tick, e: el('span.combo-no', drill, tick) }
  })
  const train =
    <K extends keyof Training>(name: K) =>
    (value: Training[K]) => {
      config[name] = value
      changed()
      act('train', { name, value })
    }
  const s = paged('options', 'Training', [
    { kind: 'pick', text: 'Partner', name: 'dummy', value: config.dummy, options: PARTNER, change: train('dummy') },
    { kind: 'pick', text: 'Blocks', name: 'guard', value: config.guard, options: GUARD, change: train('guard') },
    {
      kind: 'pick',
      text: 'Combo drill',
      name: 'drill',
      value: config.drill,
      options: [['all', 'In turn'], ...ROUTES.map(({ drill, e }): [string, HTMLElement] => [drill, e]), ['off', 'Off']],
      change: train('drill'),
    },
    { kind: 'switch', text: 'Refill health', name: 'refill', value: config.refill, change: train('refill') },
    { kind: 'switch', text: 'Full meter', name: 'meter', value: config.meter, change: train('meter') },
    { kind: 'switch', text: 'Hit boxes', name: 'boxes', value: config.boxes, change: train('boxes') },
    { kind: 'switch', text: 'Numbers', name: 'numbers', value: config.numbers, change: train('numbers') },
    { text: 'Record partner', role: 'button', note: 'You move them, 10 s', go: () => act('record') },
    { text: 'Moves', role: 'button', go: moves },
  ])
  s.fill = () => {
    for (const { drill, tick } of ROUTES)
      tick.style.display = done().includes(comboId(who() ?? '', Number(drill) - 1)) ? '' : 'none'
    for (const n of ['dummy', 'guard', 'drill', 'refill', 'meter', 'boxes', 'numbers'] as const)
      s.list?.value(n, config[n])
  }
  return s
}
