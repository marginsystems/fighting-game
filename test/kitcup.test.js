// The tournament of the fighters with moves of their own: everybody against everybody at equal level. Sable against Mako is played in cup.test.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cup, mash, overall, KITS, PAIRS } from './kits.js'

// 800 matches a pairing scatter by 1.8 percent. The seeds are fixed, so the answer is always the same
const all = cup(160, { pairs: PAIRS.filter(([a, b]) => a !== 'sable' || b !== 'mako') })
test('no fighter wins more than 60 percent of a pairing over all levels', async () => { for (const [pair, [w]] of Object.entries(await all)) assert.ok(w >= .40 && w <= .60, `${pair}: ${(w * 100).toFixed(1)}%`) })
test('and everybody wins between 45 and 55 percent of everything', async () => { for (const [kit, w] of Object.entries(overall({ ...await all, 'sable mako': [.5] }))) assert.ok(w >= .45 && w <= .55, `${kit}: ${(w * 100).toFixed(1)}%`) })
test('to throw the ball of fire again and again wins no more than Sable\'s knives do, standing or walking', async () => {
  const rows = [false, true].flatMap((walk) => ['sable', 'vesper'].map((a) => ({ a, id: 'S', walk }))), won = (await mash(rows, 60)).map((x) => x.reduce((a, b) => a + b, 0) / x.length)
  for (const i of [0, 2]) assert.ok(won[i + 1] <= won[i] + .02, `vesper ${won[i + 1].toFixed(3)}, sable ${won[i].toFixed(3)}`)
})
test('no button of the new ones alone beats a good rival more often than the best one of Sable and Mako', async () => {
  const ids = ['A', 'B', 'C', 'S', 'T', 'fS'], rows = KITS.flatMap((a) => ids.map((id) => ({ a, id }))), won = await mash(rows, 40, [3, 5]), best = (from, to, l) => Math.max(...won.slice(from, to).map((x) => x[l]))
  for (const l of [0, 1]) for (let k = 2; k < KITS.length; k++) { const own = best(k * 6, k * 6 + 6, l), old = best(0, 12, l); assert.ok(own <= old + .03, `${KITS[k]}, level ${[3, 5][l]}: ${own.toFixed(3)} against ${old.toFixed(3)}`) }
})
