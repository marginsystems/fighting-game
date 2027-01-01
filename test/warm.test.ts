import test from 'node:test'
import assert from 'node:assert/strict'
import type { GameUI } from '../src/game/contracts.ts'
import { table } from './table.ts'

test('a failure in the steel lettering during shader preparation reaches the caller', async () => {
  const { g, ui } = table()
  const failure = new Error('unable to prepare the letters')
  Object.assign(ui, { letters: () => Promise.reject(failure) } satisfies Pick<GameUI, 'letters'>)
  await assert.rejects(
    g.warm(() => {}, { brief: true }),
    (error: unknown) => error === failure,
  )
})
