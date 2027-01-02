import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector4 } from 'three'
import { quiet, type Gestures } from '../src/view/post.ts'

const none = () => ({ value: 0 })
const four = () => ({ value: new Vector4(0, 0, 0, 0) })
const calm = (): Gestures => ({
  uBlow: four(),
  uCut: four(),
  uStill: four(),
  uSplit: four(),
  uPan: { value: new Vector2() },
  uZoom: none(),
  uFringe: none(),
  uLines: none(),
  uWarpOn: none(),
  uInk: none(),
  uBars: none(),
})

const GESTURES: Record<string, (u: Gestures) => void> = {
  zoom: (u) => (u.uZoom.value = 0.2),
  'push of a blow': (u) => u.uBlow.value.set(0.1, 0, 0, 0),
  'split colours': (u) => (u.uFringe.value = 0.4),
  'split colours of a blow': (u) => u.uBlow.value.set(0, 0.2, 0, 0),
  scratches: (u) => u.uBlow.value.set(0, 0, 0.3, 0),
  lines: (u) => (u.uLines.value = 1),
  pan: (u) => u.uPan.value.set(0.02, 0),
  'hot air': (u) => (u.uWarpOn.value = 1),
  cut: (u) => u.uCut.value.set(0.3, 0.02, 0, 0),
  'light of a cut': (u) => u.uCut.value.set(0.3, 0, 0, 1),
  'black and white': (u) => (u.uInk.value = 1),
  'held picture': (u) => u.uStill.value.set(1, 0, 0, 0),
  rays: (u) => u.uStill.value.set(0, 0, 1, 0),
  'broken picture': (u) => u.uSplit.value.set(1, 1, 1, 0),
  bars: (u) => (u.uBars.value = 1),
}

test('a phone works out the big gestures only while one is to be seen', () => {
  assert.ok(quiet(calm()))
  for (const [name, show] of Object.entries(GESTURES)) {
    const u = calm()
    show(u)
    assert.ok(!quiet(u), name)
  }
})

test('the flash of a blow alone is in the quiet picture as well', () => {
  const u = calm()
  u.uBlow.value.w = 0.4
  assert.ok(quiet(u))
})
