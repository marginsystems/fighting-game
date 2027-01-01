import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sortOf } from '../src/stage/sort.ts'

test('every surface of the foundry has its number, and the shader knows each of them', () => {
  const all: [sort: number, ...Parameters<typeof sortOf>][] = [
    [0, 'concrete', 'dots', ''],
    [0, 'yellow', 'mapped', ''],
    [1, 'black', 'mapped', '', { plain: true }],
    [2, 'paint', 'moving', '', { flakes: true }],
    [3, 'steel', 'mapped', ''],
    [0, 'steel', 'moving', 'gear_2'],
    [3, 'steel', 'moving', 'barrier_l'],
    [4, 'sheet', 'dots', ''],
    [5, 'concrete', 'mapped', ''],
    [0, 'tread', 'mapped', ''],
  ]
  for (const [sort, ...what] of all) assert.equal(sortOf(...what), sort, what.slice(0, 3).join(' '))
  const text = readFileSync(new URL('../src/stage/steel.ts', import.meta.url), 'utf8')
  for (const n of [1, 2, 3, 4, 5]) assert.match(text, new RegExp(`uSort == ${n}\\)`))
  assert.ok(!/#ifdef (PLAIN|FLAKES|RUNS|SHEET|WET)/.test(text), 'a text of its own for each is a shader of its own')
})
