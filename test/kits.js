// Tournaments between all fighters, each with their own numbers, and people who hammer one button. For the tests and for tuning, on all threads:
//   node test/kits.js 200 [level ...]      the share of 200 matches a level that the row wins against the column
//   node test/kits.js hammer 40 [kit or button ...]  how often somebody wins who knows only one button, level by level, over all rivals of the other style
import { cpus } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { FIGHTERS, STYLE } from '../src/sim/moves.js'
import { keysOf } from '../src/sim/frames.js'
import { IN } from '../src/sim/match.js'
import { chance } from '../src/math.js'
import { duel } from './duel.js'

export const KITS = Object.keys(FIGHTERS), PAIRS = KITS.flatMap((a, i) => KITS.slice(i + 1).map((b) => [a, b])), BUTTONS = ['A', 'B', 'C', 'S', 'T', 'dA', 'dB', 'dC', 'fS', 'dS', 'G']
// one move again and again, as unevenly as a hand does it. walk: goes forward between two presses
export const hammer = (id, walk = false) => (seed) => { const r = chance(seed * 17 + 3); let hold = 0, wait = r() * 20; return (me, foe) => { if (hold-- > 0) return keysOf(id, me.face); if (wait-- > 0) return walk ? (foe.x > me.x ? IN.R : IN.L) : 0; hold = 2 + r() * 3; wait = 4 + r() * 5; return keysOf(id, me.face) } }
const JOBS = {
  // matches that a wins against b at equal level, half of them on each side. A draw is half a win
  pair({ a, b, level, from, n }) { let w = 0; for (let i = from; i < from + n; i++) { const turn = i % 2, [p, q] = turn ? [b, a] : [a, b], m = duel({ who: p, level, seed: i * 2 + 1 }, { who: q, level, seed: i * 7 + 3 }); w += m.winner < 0 ? .5 : m.winner === turn ? 1 : 0 } return w },
  hammer({ a, b, level, id, walk, from, n }) { let w = 0; for (let i = from; i < from + n; i++) if (duel({ who: a, play: hammer(id, walk)(i) }, { who: b, level, seed: i * 7 + 3 }).winner === 0) w++; return w },
}
// many jobs in small pieces, whoever is free takes the next one. The answers come in the order of the jobs, as shares
export async function play(jobs, threads = cpus().length) {
  const parts = jobs.flatMap((job, k) => { const out = []; for (let from = 0; from < job.n; from += 20) out.push({ ...job, k, from, n: Math.min(20, job.n - from) }); return out }), sum = jobs.map(() => 0); let next = 0
  await Promise.all(Array.from({ length: Math.min(threads, parts.length) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { kits: true } }), give = () => { if (next < parts.length) w.postMessage(parts[next++]); else { w.terminate(); done() } }
    w.on('message', ([k, v]) => { sum[k] += v; give() }); w.on('error', fail); give()
  })))
  return sum.map((v, k) => v / jobs[k].n)
}
// the share that a wins against b: { 'vesper sable': [all levels together, level 1, ...] }
export async function cup(n, { pairs = PAIRS, levels = [1, 2, 3, 4, 5] } = {}) {
  const jobs = pairs.flatMap(([a, b]) => levels.map((level) => ({ job: 'pair', a, b, level, n }))), all = await play(jobs)
  return Object.fromEntries(pairs.map(([a, b], i) => { const own = all.slice(i * levels.length, (i + 1) * levels.length); return [a + ' ' + b, [own.reduce((x, y) => x + y, 0) / own.length, ...own]] }))
}
// what each of them wins over all their pairings
export const overall = (table) => Object.fromEntries(KITS.map((k) => { const own = Object.entries(table).flatMap(([name, [all]]) => { const [a, b] = name.split(' '); return a === k ? [all] : b === k ? [1 - all] : [] }); return [k, own.reduce((x, y) => x + y, 0) / own.length] }))
export const rivals = (kit) => KITS.filter((k) => STYLE[k] !== STYLE[kit])
// how often one button wins, over all rivals: for each row { a, id, walk } the shares level by level
export async function mash(rows, n, levels = [1, 2, 3, 4, 5]) {
  const jobs = rows.flatMap((row, i) => levels.flatMap((level, l) => rivals(row.a).map((b) => ({ job: 'hammer', ...row, b, level, n, i, l })))), all = await play(jobs)
  return rows.map((_, i) => levels.map((_, l) => { const own = all.filter((_, k) => jobs[k].i === i && jobs[k].l === l); return own.reduce((x, y) => x + y, 0) / own.length }))
}

if (!isMainThread && workerData?.kits) parentPort.on('message', (part) => parentPort.postMessage([part.k, JOBS[part.job](part)]))
else if (isMainThread && process.argv[1]?.endsWith('kits.js')) {
  const args = process.argv.slice(2), show = (v) => (v * 100).toFixed(1).padStart(7), t = Date.now()
  if (args[0] === 'hammer') {
    const n = +args[1] || 40, named = (all) => { const some = args.slice(2).filter((x) => all.includes(x)); return some.length ? some : all }, rows = named(KITS).flatMap((a) => named(BUTTONS).flatMap((id) => [false, true].map((walk) => ({ a, id, walk })))), all = await mash(rows, n)
    console.log('one button hammered: wins at level 1 to 5'); rows.forEach((row, i) => console.log(row.a.padEnd(7), (row.id + (row.walk ? ' walking' : '')).padEnd(11), all[i].map(show).join('')))
  } else {
    const n = +args[0] || 200, levels = args.length > 1 ? args.slice(1).map(Number) : [1, 2, 3, 4, 5], table = await cup(n, { levels })
    console.log(''.padEnd(15), '    all' + levels.map((l) => ('level ' + l).padStart(7)).join('')); for (const [name, row] of Object.entries(table)) console.log(name.padEnd(15), row.map(show).join('')); console.log(Object.entries(overall(table)).map(([k, v]) => k + show(v)).join('   '))
  }
  console.log(`${((Date.now() - t) / 1000).toFixed(0)} s on ${cpus().length} threads`)
}
