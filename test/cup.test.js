// The tournament: 2000 matches at equal level with each of the two tables of numbers, half of them with swapped sides. Neither fighter may win more than 55 percent.
import test from 'node:test'
import assert from 'node:assert/strict'
import { apart } from './threads.js'

// all levels play at the same time. No match is played twice
const LEVELS = [1, 2, 3, 4, 5], EACH = 400, TABLES = ['recorded', 'free'], all = TABLES.map((name) => LEVELS.map((level) => apart('share', { level, n: EACH, free: name === 'free' })))
// 400 matches of two equals scatter by 2.5 percent: one level alone may be three times that away from the middle. The seeds are fixed, so the answer is always the same
TABLES.forEach((name, k) => LEVELS.forEach((level, i) => test(`level ${level} is close to even (${name})`, async () => { const w = await all[k][i]; assert.ok(w >= .425 && w <= .575, `Mako wins ${(w * 100).toFixed(1)}%`) })))
for (const [k, name] of TABLES.entries()) test(`all levels together: neither side wins more than 55 percent (${name})`, async () => { const w = (await Promise.all(all[k])).reduce((sum, x) => sum + x, 0) / LEVELS.length; assert.ok(w >= .45 && w <= .55, `Mako wins ${(w * 100).toFixed(1)}%`) })
