import { isRecord, isList, finite } from '../src/data.ts'
import type { Hand } from './duel.ts'
import { cpus } from 'node:os'
import { startWorker } from './threads.ts'
import { isMainThread, parentPort, workerData } from 'node:worker_threads'
import { FIGHTERS, STYLE } from '../src/sim/moves.ts'
import { keysOf } from '../src/sim/frames.ts'
import { IN } from '../src/sim/limits.ts'
import { chance } from '../src/math.ts'
import { duel } from './duel.ts'

export const KITS = Object.keys(FIGHTERS),
  PAIRS = KITS.flatMap((a, i) => KITS.slice(i + 1).map((b) => [a, b])),
  BUTTONS = ['A', 'B', 'C', 'S', 'T', 'dA', 'dB', 'dC', 'fS', 'dS', 'G']
export const hammer =
  (id: string, walk = false): Hand =>
  (seed) => {
    const r = chance(seed * 17 + 3)
    let hold = 0,
      wait = r() * 20
    return (me, foe) => {
      if (hold-- > 0) return keysOf(id, me.face)
      if (wait-- > 0) return walk ? (foe.x > me.x ? IN.R : IN.L) : 0
      hold = 2 + r() * 3
      wait = 4 + r() * 5
      return keysOf(id, me.face)
    }
  }
interface Pair {
  a: string
  b: string
  level: number
  n: number
}
interface Hammer {
  a: string
  id: string
  walk?: boolean
}
type Job = Pair & ({ job: 'pair' } | ({ job: 'hammer' } & Hammer))
type Part = Job & { from: number; k: number }
function chunk(part: unknown): part is Part {
  if (
    !isRecord(part) ||
    typeof part.a !== 'string' ||
    typeof part.b !== 'string' ||
    !finite(part.level) ||
    !finite(part.n) ||
    !finite(part.from) ||
    !finite(part.k)
  )
    return false
  return (
    part.job === 'pair' ||
    (part.job === 'hammer' &&
      typeof part.id === 'string' &&
      (part.walk === undefined || typeof part.walk === 'boolean'))
  )
}
const JOBS = {
  pair({ a, b, level, from, n }: Part) {
    let w = 0
    for (let i = from; i < from + n; i++) {
      const turn = i % 2,
        [p, q] = turn ? [b, a] : [a, b],
        m = duel({ who: p, level, seed: i * 2 + 1 }, { who: q, level, seed: i * 7 + 3 })
      w += m.winner < 0 ? 0.5 : m.winner === turn ? 1 : 0
    }
    return w
  },
  hammer({ a, b, level, id, walk, from, n }: Extract<Part, { job: 'hammer' }>) {
    let w = 0
    for (let i = from; i < from + n; i++)
      if (duel({ who: a, play: hammer(id, walk)(i) }, { who: b, level, seed: i * 7 + 3 }).winner === 0) w++
    return w
  },
}
export async function play(jobs: Job[], threads = cpus().length): Promise<number[]> {
  const parts = jobs.flatMap((job, k) => {
      const out: Part[] = []
      for (let from = 0; from < job.n; from += 20) out.push({ ...job, k, from, n: Math.min(20, job.n - from) })
      return out
    }),
    sum = jobs.map(() => 0)
  let next = 0
  const workers = Array.from({ length: Math.min(threads, parts.length) }, () =>
    startWorker(new URL(import.meta.url), { kits: true }),
  )
  try {
    await Promise.all(
      workers.map(
        (w) =>
          new Promise<void>((done, fail) => {
            const give = () => {
              if (next < parts.length) w.postMessage(parts[next++])
              else done()
            }
            w.on('message', (reply: unknown) => {
              if (
                !isList(reply) ||
                reply.length !== 2 ||
                !reply.every(finite) ||
                !Number.isInteger(reply[0]) ||
                reply[0] < 0 ||
                reply[0] >= sum.length
              ) {
                fail(new TypeError('Invalid tournament result'))
                return
              }
              const [k, v] = reply
              sum[k] += v
              give()
            })
            w.once('error', fail)
            w.once('exit', (code) => fail(new Error('Tournament worker stopped early (' + code + ')')))
            give()
          }),
      ),
    )
  } finally {
    await Promise.all(workers.map((w) => w.terminate()))
  }
  return sum.map((v, k) => v / jobs[k].n)
}
export async function cup(
  n: number,
  { pairs = PAIRS, levels = [1, 2, 3, 4, 5] } = {},
): Promise<Record<string, number[]>> {
  const jobs = pairs.flatMap(([a, b]) => levels.map((level) => ({ job: 'pair' as const, a, b, level, n }))),
    all = await play(jobs)
  return Object.fromEntries(
    pairs.map(([a, b], i) => {
      const own = all.slice(i * levels.length, (i + 1) * levels.length)
      return [a + ' ' + b, [own.reduce((x, y) => x + y, 0) / own.length, ...own]]
    }),
  )
}
export const overall = (table: Record<string, number[]>): Record<string, number> =>
  Object.fromEntries(
    KITS.map((k) => {
      const own = Object.entries(table).flatMap(([name, [all]]) => {
        const [a, b] = name.split(' ')
        return a === k ? [all] : b === k ? [1 - all] : []
      })
      return [k, own.reduce((x, y) => x + y, 0) / own.length]
    }),
  )
export const rivals = (kit: string): string[] => KITS.filter((k) => STYLE[k] !== STYLE[kit])
export async function mash(rows: Hammer[], n: number, levels = [1, 2, 3, 4, 5]): Promise<number[][]> {
  const jobs = rows.flatMap((row, i) =>
      levels.flatMap((level, l) => rivals(row.a).map((b) => ({ job: 'hammer' as const, ...row, b, level, n, i, l }))),
    ),
    all = await play(jobs)
  return rows.map((_, i) =>
    levels.map((_, l) => {
      const own = all.filter((_, k) => jobs[k].i === i && jobs[k].l === l)
      return own.reduce((x, y) => x + y, 0) / own.length
    }),
  )
}

if (!isMainThread && isRecord(workerData) && workerData.kits) {
  const port = parentPort
  if (!port) throw new Error('Tournament worker has no parent')
  port.on('message', (part: unknown) => {
    if (!chunk(part)) throw new TypeError('Invalid tournament request')
    port.postMessage([part.k, part.job === 'hammer' ? JOBS.hammer(part) : JOBS.pair(part)])
  })
} else if (isMainThread && process.argv[1]?.endsWith('kits.ts')) {
  const args = process.argv.slice(2),
    show = (v: number) => (v * 100).toFixed(1).padStart(7),
    t = Date.now()
  if (args[0] === 'hammer') {
    const n = +args[1] || 40,
      named = (all: string[]) => {
        const some = args.slice(2).filter((x) => all.includes(x))
        return some.length ? some : all
      },
      rows = named(KITS).flatMap((a) => named(BUTTONS).flatMap((id) => [false, true].map((walk) => ({ a, id, walk })))),
      all = await mash(rows, n)
    console.log('one button hammered: wins at level 1 to 5')
    rows.forEach((row, i) =>
      console.log(row.a.padEnd(7), (row.id + (row.walk ? ' walking' : '')).padEnd(11), all[i].map(show).join('')),
    )
  } else {
    const n = +args[0] || 200,
      levels = args.length > 1 ? args.slice(1).map(Number) : [1, 2, 3, 4, 5],
      table = await cup(n, { levels })
    console.log(''.padEnd(15), '    all' + levels.map((l) => ('level ' + l).padStart(7)).join(''))
    for (const [name, row] of Object.entries(table)) console.log(name.padEnd(15), row.map(show).join(''))
    console.log(
      Object.entries(overall(table))
        .map(([k, v]) => k + show(v))
        .join('   '),
    )
  }
  console.log(`${((Date.now() - t) / 1000).toFixed(0)} s on ${cpus().length} threads`)
}
