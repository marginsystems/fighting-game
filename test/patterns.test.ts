import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LAYERS, patternOf } from '../src/fighter/shared/kit.ts'

function wide(name: string) {
  const b = readFileSync(new URL(`../public/fighters/shared/${name}.webp`, import.meta.url)),
    kind = b.toString('latin1', 12, 16)
  if (kind === 'VP8X') return 1 + b.readUIntLE(24, 3)
  if (kind === 'VP8L') return 1 + (b.readUInt16LE(21) & 0x3fff)
  return b.readUInt16LE(26) & 0x3fff
}

test('no phone fetches a pattern that is larger than what it keeps of it', () => {
  for (const name of LAYERS) {
    assert.equal(wide(patternOf(name, 512)), 512, name)
    assert.equal(patternOf(name, 1024), name, 'a computer takes the large one')
  }
  assert.ok(LAYERS.some((name) => wide(name) === 1024))
})
