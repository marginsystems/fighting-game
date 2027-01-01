import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validIndex } from '../src/audio/bank.ts'

test('an audio bank must describe its files and give each cue a finite range', () => {
  const bank: unknown = JSON.parse(readFileSync('public/audio/bank.json', 'utf8'))
  assert.ok(validIndex(bank))
  const file = bank.files[0].name
  assert.equal(validIndex({ ...bank, sounds: { call: [[file, 0, 1]] } }), true)
  assert.equal(
    validIndex({
      ...bank,
      sounds: {
        call: [
          [file, 0, 1],
          ['missing', 0, 1],
        ],
      },
    }),
    false,
  )
  assert.equal(validIndex({ ...bank, sounds: { call: [[file, 0, 1, 0, 1, 2]] } }), false)
  for (const length of [0, -1, NaN, Infinity]) {
    assert.equal(validIndex({ ...bank, sounds: { hall: [[file, 0, length]] } }), false)
  }
  assert.equal(validIndex({ ...bank, sounds: { hall: [[file, -1, 1]] } }), false)
  assert.equal(validIndex({ ...bank, files: [...bank.files, bank.files[0]] }), false)
  assert.equal(validIndex({ ...bank, files: [{ ...bank.files[0], bytes: 0 }], sounds: {} }), false)
  assert.equal(validIndex(null), false)
  assert.equal(validIndex({ ...bank, files: [{ ...bank.files[0], bytes: '25' }] }), false)
  assert.equal(validIndex({ ...bank, without: [false] }), false)
  assert.equal(validIndex({ ...bank, sounds: { call: [[file, 0]] } }), false)
  assert.equal(validIndex({ ...bank, sounds: { call: [[file, 0, Infinity]] } }), false)
})

test('sound and speech boundaries stay inside the source and the cue', () => {
  const file = { name: 'voice', url: 'voice.mp4', v: '1', bytes: 1, sec: 1 }
  const valid = (...range: number[]) =>
    validIndex({ mark: 0, files: [file], sounds: { call: [[file.name, ...range]] } })
  assert.ok(valid(0, 1))
  assert.ok(valid(0.5, 0.5, 1, 0.5))
  assert.ok(valid(0.5, 0.5, 0, 0))
  assert.equal(valid(2, 1), false)
  assert.equal(valid(0.5, 0.51), false)
  assert.equal(valid(0, 1, 2), false)
  for (const word of [-1, NaN, Infinity, 0.6]) assert.equal(valid(0, 0.5, 0, word), false)
  assert.equal(validIndex({ mark: 0, files: [file], sounds: { call: [] } }), false)
})
