// Lists of a shader are sent only when they changed (src/view/sparing.js). What the program holds afterwards must be the same as with three.js alone.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { WebGLUniforms } from 'three/src/renderers/webgl/WebGLUniforms.js'
import { sparing } from '../src/view/sparing.js'

const LIST = [['uNumbers[0]', 0x1406, 5], ['uTwo[0]', 0x8b50, 3], ['uThree[0]', 0x8b51, 4], ['uColours[0]', 0x8b51, 2], ['uFour[0]', 0x8b52, 6], ['uTurn[0]', 0x8b5c, 2], ['uOne', 0x1406, 1], ['uLamp[0].at', 0x8b51, 1], ['uLamp[1].at', 0x8b51, 1]]
// a card that only remembers what each place of the program was given
function card() {
  const held = {}, calls = { n: 0 }, put = (at, d) => { calls.n++; held[at] = Array.from(d instanceof Float32Array ? d : new Float32Array(d)) }
  return { held, calls, ACTIVE_UNIFORMS: 1, getProgramParameter: () => LIST.length, getActiveUniform: (p, i) => ({ name: LIST[i][0], type: LIST[i][1], size: LIST[i][2] }), getUniformLocation: (p, n) => n,
    uniform1f: (at, x) => put(at, [x]), uniform3f: (at, x, y, z) => put(at, [x, y, z]), uniform1fv: put, uniform2fv: put, uniform3fv: put, uniform4fv: put, uniformMatrix4fv: (at, turned, d) => put(at, d) }
}

test('a list is sent only when it changed, and the program always holds what three.js alone would give it', () => {
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, plain = card(), saving = card(), all = (n, f) => Array.from({ length: n }, f)
  const values = { uNumbers: { value: all(5, rand) }, uTwo: { value: all(3, () => new THREE.Vector2()) }, uThree: { value: new Float32Array(12) }, uColours: { value: all(2, () => new THREE.Color()) }, uFour: { value: all(6, () => new THREE.Vector4()) }, uTurn: { value: all(2, () => new THREE.Matrix4()) }, uOne: { value: 0 }, uLamp: { value: all(2, () => ({ at: new THREE.Vector3() })) } }
  const a = new WebGLUniforms(plain, {}), b = new WebGLUniforms(saving, {}), old = WebGLUniforms.upload, steps = []
  // a fight: most lists stay as they are from one picture to the next
  for (let i = 0; i < 400; i++) steps.push(rand())
  const move = (k) => { const v = values; if (k < .08) v.uNumbers.value[2] = rand(); else if (k < .16) v.uTwo.value[1].set(rand(), -rand()); else if (k < .24) v.uThree.value[7] = rand() * 1e-9; else if (k < .30) v.uColours.value[1].setRGB(rand(), rand(), rand()); else if (k < .38) v.uFour.value[5].w = rand() * 1e6; else if (k < .44) v.uTurn.value[1].makeRotationY(rand()); else if (k < .5) v.uOne.value = rand(); else if (k < .55) v.uLamp.value[1].at.z = rand(); else if (k < .57) v.uNumbers.value = all(5, rand); else if (k < .58) v.uTwo.value[0].x = NaN; else if (k < .60) v.uTwo.value[0].x = 1 }
  try {
    const program = { isReady: () => true, getUniforms: () => b }; assert.equal(sparing({ info: { programs: [] } }), false); assert.equal(sparing({ info: { programs: [program] } }), true); assert.notEqual(WebGLUniforms.upload, old); const mine = WebGLUniforms.upload; sparing({ info: { programs: [program] } }); assert.equal(WebGLUniforms.upload, mine)
    for (const k of steps) { move(k); old(plain, a.seq, values, null); mine(saving, b.seq, values, null); assert.deepEqual(saving.held, plain.held) }
    assert.ok(saving.calls.n < plain.calls.n * .25, `${saving.calls.n} of ${plain.calls.n} calls`)
  } finally { WebGLUniforms.upload = old; delete WebGLUniforms.spares }
})
