// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { apart } from './threads.ts'

const LEVELS = [1, 2, 3, 4, 5],
  EACH = 400,
  TABLES = ['recorded', 'free'],
  all = TABLES.map((name) => LEVELS.map((level) => apart('share', { level, n: EACH, free: name === 'free' })))
TABLES.forEach((name, k) =>
  LEVELS.forEach((level, i) =>
    test(`level ${level} is close to even (${name})`, async () => {
      const w = await all[k][i]
      assert.ok(w >= 0.425 && w <= 0.575, `Mako wins ${(w * 100).toFixed(1)}%`)
    }),
  ),
)
for (const [k, name] of TABLES.entries())
  test(`all levels together: neither side wins more than 55 percent (${name})`, async () => {
    const w = (await Promise.all(all[k])).reduce((sum, x) => sum + x, 0) / LEVELS.length
    assert.ok(w >= 0.45 && w <= 0.55, `Mako wins ${(w * 100).toFixed(1)}%`)
  })
