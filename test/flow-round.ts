import assert from 'node:assert/strict'
import type { Table } from './table.ts'

import { present } from './present.ts'

export function offer(ui: Table['ui']): NonNullable<Table['ui']['offer']> {
  return present(ui.offer)
}

export function installWindow(stub: object): () => void {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { value: stub, configurable: true, writable: true })
  return (): void => {
    if (old) Object.defineProperty(globalThis, 'window', old)
    else Reflect.deleteProperty(globalThis, 'window')
  }
}
export function beat(t: Table, side = 0): Promise<void> {
  const { g, until, tap } = t
  until(() => g.match.phase === 'fight', 9)
  let n = 0
  while (g.match.phase === 'fight' && n++ < 400) {
    t.win(side)
    if (side === 0) tap('KeyJ')
    else {
      const f = g.match.f[0]
      f.hp = 1
      t.run(0.2)
    }
  }
  assert.notEqual(g.match.phase, 'fight', 'the round ended')
  return Promise.resolve()
}
export const twice = async (t: Table): Promise<void> => {
  await beat(t)
  t.until(() => t.g.match.phase === 'fight' && t.g.match.round === 2, 9)
  await beat(t)
}
export const lose = (t: Table): void => {
  for (let i = 0; i < 2; i++) {
    t.until(() => t.g.match.phase === 'fight' && t.g.match.round === i + 1, 9)
    t.g.match.time = 1
    t.g.match.f[0].hp = 100
    t.run(0.1)
    assert.equal(t.g.match.phase, 'ending')
  }
  t.until(() => t.g.flow.place === 'result', 9)
}
