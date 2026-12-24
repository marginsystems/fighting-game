// The tournament: 800 matches at equal level, half of them with swapped sides. Neither fighter may win more than 55 percent.
import test from 'node:test'
import assert from 'node:assert/strict'
import { share } from './duel.js'

const LEVELS = [1, 2, 3, 4, 5], known = {}, wins = (level) => known[level] ??= share(level, 160)          // every test can run alone, no match is played twice
// 160 matches of two equals scatter by 4 percent. One level alone may be twice that away from the middle (19 of 20 equal pairs stay inside); the seeds are fixed, so the answer is always the same
for (const level of LEVELS) test(`level ${level} is close to even`, () => { const w = wins(level); assert.ok(w >= .42 && w <= .58, `Mako wins ${(w * 100).toFixed(1)}%`) })
test('all levels together: neither side wins more than 55 percent', () => { const w = LEVELS.reduce((sum, level) => sum + wins(level), 0) / LEVELS.length; assert.ok(w >= .45 && w <= .55, `Mako wins ${(w * 100).toFixed(1)}%`) })
