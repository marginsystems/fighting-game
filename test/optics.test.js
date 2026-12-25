import test from 'node:test'
import assert from 'node:assert/strict'
import { Optics } from '../src/view/optics.js'

test('the floor mirror follows the main image through resize, with MSAA or supersampling', () => {
  for (const supported of [true, false]) {
    const context = { RGBA16F: 1, DEPTH_COMPONENT24: 2, getInternalformatParameter: (_, f) => supported || f === 1 ? [4] : [] }
    const optics = new Optics({ getContext: () => context })
    for (const [w, h] of [[1280, 720], [393, 851]]) {
      optics.size(w, h)
      const scale = supported ? 1 : 2
      for (const target of [optics.main, optics.mirror]) {
        assert.deepEqual([target.width, target.height, target.samples], [w * scale, h * scale, supported ? 4 : 0])
      }
    }
    optics.dispose()
  }
})
