import { keysOf } from '../dev/trailer-round.ts'
import { createEvents, type TapedEvent } from '../src/events.ts'
interface Highlight {
  seed: number
  from: number
  sum: number
  text: string
}
type Strike = Extract<TapedEvent, { name: 'hit' }>

const [rounds = 400, level = 5] = process.argv.slice(2, 4).map(Number),
  only = new RegExp(process.argv[4] || '.'),
  WINDOW = 190,
  fights: Highlight[] = [],
  ends: Highlight[] = []
function play(seed: number) {
  const events = createEvents()
  events.tape(true)
  keysOf(seed, [level, level], events)
  return events.log
}
const hits = (list: TapedEvent[]) => list.filter((e): e is Strike => e.name === 'hit' && e.data.dmg > 0),
  tell = (list: TapedEvent[]) =>
    list
      .map(
        (e) =>
          `${e.t}:${e.name === 'hit' ? 'SM'[e.data.by] + (e.data.move ?? '?') + (e.data.counter ? '!' : '') + (e.data.launch ? '^' : '') + (e.data.air ? '~' : '') + (e.data.last ? '#' : '') : e.name === 'slow' ? 'slow-' + e.data.why : e.name === 'cinema' ? 'scene-' + e.data.id : e.name}`,
      )
      .join(' ')
for (let seed = 1; seed <= rounds; seed++) {
  const seen = play(seed),
    loud = seen.filter((e) =>
      ['hit', 'block', 'parry', 'wall', 'cinema', 'slow', 'throw', 'shot', 'slam', 'ko'].includes(e.name),
    ),
    ko = seen.find((e) => e.name === 'ko')
  for (let from = 0; from < 3600; from += 15) {
    const w = loud.filter((e) => e.t >= from && e.t < from + WINDOW),
      h = hits(w)
    if (h.length < 7 || w.some((e) => e.name === 'cinema' || e.name === 'throw' || e.name === 'ko')) continue
    const each = [0, 1].map((s) => h.filter((e) => e.data.by === s).length),
      marks = [from, ...w.map((e) => e.t), from + WINDOW]
    let gap = 0
    for (let k = 1; k < marks.length; k++) gap = Math.max(gap, marks[k] - marks[k - 1])
    const kinds = new Set(h.map((e) => e.data.by + String(e.data.move))).size,
      sum =
        h.length +
        2 * Math.min(...each, 4) +
        1.5 * kinds +
        5 * h.filter((e) => e.data.counter).length +
        2 * h.filter((e) => e.data.launch).length +
        0.8 * h.filter((e) => e.data.air).length +
        3 * w.filter((e) => e.name === 'wall').length +
        4 * w.filter((e) => e.name === 'parry').length -
        0.25 * Math.max(0, gap - 24)
    fights.push({ seed, from, sum, text: tell(w.filter((e) => e.name !== 'slam')) })
  }
  if (ko && ko.data.by >= 0) {
    const last = hits(seen).at(-1),
      before = hits(seen).filter((e) => e.t > ko.t - 110)
    if (!last || last.data.y < 0.75) continue
    ends.push({
      seed,
      from: ko.t,
      sum:
        before.length +
        4 * (last.data.launch ? 1 : 0) +
        3 * (last.data.air ? 1 : 0) +
        (last.data.kind === 'heavy' || last.data.kind === 'crush' ? 4 : 0) +
        last.data.dmg / 20 +
        1.5 * new Set(before.map((e) => e.data.move)).size,
      text: `${last.data.kind} ${last.data.move} ${last.data.dmg} y ${last.data.y.toFixed(2)} | ${tell(loud.filter((e) => e.t > ko.t - 130 && e.name !== 'slam'))}`,
    })
  }
}
const best = (list: Highlight[], n: number) => {
  const out: Highlight[] = []
  for (const e of list.filter((x) => only.test(x.text)).sort((a, b) => b.sum - a.sum)) {
    if (!out.some((o) => o.seed === e.seed && Math.abs(o.from - e.from) < WINDOW)) out.push(e)
    if (out.length >= n) break
  }
  return out
}
console.log('fights')
for (const e of best(fights, 14)) console.log(e.seed, e.from, e.sum.toFixed(1), e.text)
console.log('last blows')
for (const e of best(ends, 14)) console.log(e.seed, e.from, e.sum.toFixed(1), e.text)
