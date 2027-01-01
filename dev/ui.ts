import type { Action, HudPlayer, HudState, Result } from '../src/ui/contracts.ts'
import { canvasOf, element, report, shortcut } from './page.ts'
import { createUI } from '../src/ui/index.ts'
import { paint } from './backdrop.ts'
import { FINISHERS } from '../src/sim/moves.ts'
import { frameData } from '../src/sim/frames.ts'

const ask = new URLSearchParams(location.search),
  view = canvasOf(),
  fit = () => paint(view, innerWidth, innerHeight, { bright: +(ask.get('bright') || 1) })
const state = {
  time: 87,
  round: 1,
  p1: { who: 'sable', name: 'SABLE', hp: 1, meter: 0, wins: 0 },
  p2: { who: 'mako', name: 'MAKO', hp: 1, meter: 0, wins: 0 },
}
const ui = createUI(element('ui'), {
  onAction: (...action) => {
    const [name, data] = action
    show(action).catch(report)
    console.info('action', name, JSON.stringify(data ?? ''))
  },
  roster: ask.get('roster')?.split(','),
})
fit()
addEventListener('resize', fit)
let mode = 'ladder',
  pair: [string, string] = ['sable', 'mako']
const RESULT: Partial<Result> = {
  who: 'sable',
  streak: 3,
  best: 7,
  rows: [
    ['Damage', 1840, 1215],
    ['Best combo', 9, 4],
    ['Hits landed', 42, 31],
    ['Parries', 3, 1],
  ],
}
const begin = async () => {
  await ui.versus(...pair)
  set({ time: 99, p1: { hp: 1, meter: 0, wins: 0 }, p2: { hp: 1, meter: 0, wins: 0 } })
  ui.hud.fresh()
  ui.hud.show(true)
  ui.touch.show(true)
  ui.training(mode === 'training' ? { who: pair[0], ...frameData(pair[0], 'A') } : false)
  await ui.call('round', 1)
  await ui.call('fight')
}
const title = () => ui.title({ best: 7 })
const pause = () => ui.pause({ who: pair[0], training: mode === 'training' })
async function show([name, data]: Action) {
  switch (name) {
    case 'play':
      mode = data.mode
      ui.select({ mode })
      break
    case 'pick':
      pair = [data.p1, data.p2 ?? pair[1]]
      await begin()
      break
    case 'resume':
      await ui.close()
      break
    case 'pause':
      pause()
      break
    case 'select':
      ui.select({ mode, p1: pair[0], p2: pair[1] })
      break
    case 'title':
      title()
      break
    case 'rematch':
      await begin()
      break
    case 'restart':
      await Promise.all([ui.close(), begin()])
      break
    case 'back':
      if (data.from === 'select') title()
      break
    case 'finisher':
      ui.finishers.step(data.id, 9, true)
      setTimeout(() => {
        ui.finishers().catch(report)
      }, 700)
      break
  }
}
type Change = Partial<Omit<HudState, 'p1' | 'p2' | 'time'>> & {
  time?: number
  p1?: Partial<HudPlayer>
  p2?: Partial<HudPlayer>
}
const set = ({ p1, p2, ...more }: Change = {}) => {
  Object.assign(state, more)
  if (p1) state.p1 = { ...state.p1, ...p1 }
  if (p2) state.p2 = { ...state.p2, ...p2 }
  ui.hud.set(state)
}
const film = (n = 1) => {
  for (let i = 0; i < n; i++) ui.update(1 / 60)
}
const hit = (from: number, by: number, hits: number, damage: number) => {
  const to = from ? 'p1' : 'p2',
    me = from ? 'p2' : 'p1'
  set({ [to]: { hp: Math.max(0, state[to].hp - by) }, [me]: { meter: Math.min(3, state[me].meter + by * 2) } })
  if (hits) ui.hud.combo(me, hits, damage)
}
Object.assign(window, {
  ui,
  set,
  film,
  hit,
  state,
  RESULT,
  FINISHERS,
  frameData,
  ready: ui.ready.then(() => {
    set()
    return true
  }),
})
type Shortcuts = Partial<Record<string, () => void | Promise<unknown>>>
const demo = Object.assign(window, { wide: false })
const keys: Shortcuts = {
  1: () => ui.call('round', { n: 1 }),
  2: () => ui.call('fight'),
  3: () => ui.call('ko'),
  4: () => ui.call('finish'),
  5: () => {
    let n = 1,
      d = 0
    const go = () => {
      d += 34
      hit(0, 0.034, ++n, d)
      if (n < 12) setTimeout(go, 220)
      else ui.hud.combo('p1', 0)
    }
    go()
  },
  6: () => ui.call('counter', { side: 'p1' }),
  7: () => ui.call('parry', { side: 'p2' }),
  8: () => ui.letterbox((demo.wide = !demo.wide)),
  9: () => set({ time: state.time - 1 }),
  0: () => {
    set({ time: 99, p1: { hp: 1 }, p2: { hp: 1 } })
    ui.hud.fresh()
  },
}
const ENDS = FINISHERS.sable
const letters: Shortcuts = {
  t: title,
  c: () => ui.select({ mode: 'versus' }),
  v: () => ui.versus(...pair),
  p: pause,
  m: () => ui.moves('mako'),
  n: () => ui.settings(),
  o: () => ui.options(),
  x: () => ui.result(RESULT),
  f: () => ui.finishers(ENDS, { time: 5 }),
  h: () => ui.touch.show(!ui.touch.on, true),
}
addEventListener('keydown', (e) => {
  shortcut(keys[e.key])
  if (!ui.open && !e.repeat) shortcut(letters[e.key])
})
