import assert from 'node:assert/strict'

export function present<T>(value: T | null | undefined): T {
  assert.ok(value !== null && value !== undefined)
  return value
}
