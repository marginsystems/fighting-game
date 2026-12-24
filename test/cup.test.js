// The tournament: 2000 matches at equal level, half of them with swapped sides. Neither fighter may win more than 55 percent.
import test from 'node:test'
import assert from 'node:assert/strict'
import { apart } from './threads.js'

// all levels play at the same time. No match is played twice
const LEVELS = [1, 2, 3, 4, 5], EACH = 400, games = LEVELS.map((level) => apart('share', { level, n: EACH }))
// 400 matches of two equals scatter by 2.5 percent: one level alone may be three times that away from the middle. The seeds are fixed, so the answer is always the same
LEVELS.forEach((level, i) => test(`level ${level} is close to even`, async () => { const w = await games[i]; assert.ok(w >= .425 && w <= .575, `Mako wins ${(w * 100).toFixed(1)}%`) }))
test('all levels together: neither side wins more than 55 percent', async () => { const w = (await Promise.all(games)).reduce((sum, x) => sum + x, 0) / LEVELS.length; assert.ok(w >= .45 && w <= .55, `Mako wins ${(w * 100).toFixed(1)}%`) })
