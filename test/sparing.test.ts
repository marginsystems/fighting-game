import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { isList, isRecord } from '../src/data.ts'
import { WebGLUniforms as uniformClass } from 'three/src/renderers/webgl/WebGLUniforms.js'
import { sparing } from '../src/view/sparing.ts'

const LIST: [name: string, type: number, size: number][] = [
  ['uNumbers[0]', 0x1406, 5],
  ['uTwo[0]', 0x8b50, 3],
  ['uThree[0]', 0x8b51, 4],
  ['uColours[0]', 0x8b51, 2],
  ['uFour[0]', 0x8b52, 6],
  ['uTurn[0]', 0x8b5c, 2],
  ['uOne', 0x1406, 1],
  ['uLamp[0].at', 0x8b51, 1],
  ['uLamp[1].at', 0x8b51, 1],
]
function card() {
  const held: Record<string, number[]> = {},
    calls = { n: 0 },
    put = (at: string, d: Float32Array | number[]) => {
      calls.n++
      held[at] = Array.from(d instanceof Float32Array ? d : new Float32Array(d))
    }
  return {
    held,
    calls,
    ACTIVE_UNIFORMS: 1,
    getProgramParameter: () => LIST.length,
    getActiveUniform: (_p: object, i: number) => ({ name: LIST[i][0], type: LIST[i][1], size: LIST[i][2] }),
    getUniformLocation: (_p: object, n: string) => n,
    uniform1f: (at: string, x: number) => put(at, [x]),
    uniform3f: (at: string, x: number, y: number, z: number) => put(at, [x, y, z]),
    uniform1fv: put,
    uniform2fv: put,
    uniform3fv: put,
    uniform4fv: put,
    uniformMatrix4fv: (at: string, _turned: boolean, d: Float32Array) => put(at, d),
  }
}

type Card = ReturnType<typeof card>
interface UniformAPI {
  new (gl: Card, program: object): object
  upload: (gl: Card, seq: unknown[], values: Record<string, { value: unknown }>, textures: unknown) => void
  spares?: boolean
}
function hasUpload(v: unknown): v is UniformAPI {
  return typeof v === 'function' && 'upload' in v && typeof v.upload === 'function'
}
function sequence(uniforms: object) {
  assert.ok(isRecord(uniforms) && isList(uniforms.seq))
  return uniforms.seq
}

test('a list is sent only when it changed, and the program always holds what three.js alone would give it', () => {
  const WebGLUniforms: unknown = uniformClass
  assert.ok(hasUpload(WebGLUniforms))
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    plain = card(),
    saving = card(),
    all = <T>(n: number, f: () => T) => Array.from({ length: n }, f)
  const values = {
    uNumbers: { value: all(5, rand) },
    uTwo: { value: all(3, () => new THREE.Vector2()) },
    uThree: { value: new Float32Array(12) },
    uColours: { value: all(2, () => new THREE.Color()) },
    uFour: { value: all(6, () => new THREE.Vector4()) },
    uTurn: { value: all(2, () => new THREE.Matrix4()) },
    uOne: { value: 0 },
    uLamp: { value: all(2, () => ({ at: new THREE.Vector3() })) },
  }
  const a = new WebGLUniforms(plain, {}),
    b = new WebGLUniforms(saving, {}),
    old = WebGLUniforms.upload,
    steps: number[] = []
  for (let i = 0; i < 400; i++) steps.push(rand())
  const move = (k: number) => {
    const v = values
    if (k < 0.08) v.uNumbers.value[2] = rand()
    else if (k < 0.16) v.uTwo.value[1].set(rand(), -rand())
    else if (k < 0.24) v.uThree.value[7] = rand() * 1e-9
    else if (k < 0.3) v.uColours.value[1].setRGB(rand(), rand(), rand())
    else if (k < 0.38) v.uFour.value[5].w = rand() * 1e6
    else if (k < 0.44) v.uTurn.value[1].makeRotationY(rand())
    else if (k < 0.5) v.uOne.value = rand()
    else if (k < 0.55) v.uLamp.value[1].at.z = rand()
    else if (k < 0.57) v.uNumbers.value = all(5, rand)
    else if (k < 0.58) v.uTwo.value[0].x = NaN
    else if (k < 0.6) v.uTwo.value[0].x = 1
  }
  try {
    const program = { isReady: () => true, getUniforms: () => b }
    assert.equal(sparing({ info: { programs: [] } }), false)
    assert.equal(sparing({ info: { programs: [program] } }), true)
    assert.notEqual(WebGLUniforms.upload, old)
    const mine = WebGLUniforms.upload
    sparing({ info: { programs: [program] } })
    assert.equal(WebGLUniforms.upload, mine)
    for (const k of steps) {
      move(k)
      old(plain, sequence(a), values, null)
      mine(saving, sequence(b), values, null)
      assert.deepEqual(saving.held, plain.held)
    }
    assert.ok(saving.calls.n < plain.calls.n * 0.25, `${saving.calls.n} of ${plain.calls.n} calls`)
  } finally {
    WebGLUniforms.upload = old
    delete WebGLUniforms.spares
  }
})

test('a malformed row falls back to the renderer and invalidates the cached upload', () => {
  const WebGLUniforms: unknown = uniformClass
  assert.ok(hasUpload(WebGLUniforms))
  const gl = card()
  const uniforms = new WebGLUniforms(gl, {})
  const original = WebGLUniforms.upload
  let delegated = 0
  const uniform = {
    id: 'rows',
    addr: 'rows',
    size: 2,
    type: 0x8b50,
    setValue() {
      delegated++
    },
  }
  const send = (value: unknown) => WebGLUniforms.upload(gl, [uniform], { rows: { value } }, null)
  try {
    assert.ok(sparing({ info: { programs: [{ getUniforms: () => uniforms }] } }))
    const first = new THREE.Vector2(1, 2)
    const second = new THREE.Vector2(3, 4)
    send([first, second])
    first.x = 9
    send([first, null])
    assert.equal(delegated, 1)
    assert.equal(gl.calls.n, 1)
    send([first, second])
    assert.deepEqual(gl.held.rows, [9, 2, 3, 4])
    send([first, second])
    assert.equal(gl.calls.n, 2)
    send([first])
    assert.equal(delegated, 2)
    send([first, second])
    assert.equal(gl.calls.n, 3)
  } finally {
    WebGLUniforms.upload = original
    delete WebGLUniforms.spares
  }
})

test('on a phone every sampler points to the slot where its own texture is bound', () => {
  const WebGLUniforms: unknown = uniformClass
  assert.ok(hasUpload(WebGLUniforms))
  const names = ['tRoom', 'tMap', 'tBake', 'tNormal']
  const told: Record<string, number> = {}
  const bound: unknown[] = []
  let binds = 0
  let next = 0
  const gl = {
    ...card(),
    getProgramParameter: () => names.length,
    getActiveUniform: (_p: object, i: number) => ({ name: names[i], type: 0x8b5e, size: 1 }),
    getParameter: (name: number) => (name === 0x8872 ? 16 : 32),
    uniform1i: (at: string, unit: number) => (told[at] = unit),
  }
  const textures = {
    allocateTextureUnit: () => next++,
    setTexture2D(texture: unknown, unit: number) {
      if (bound[unit] !== texture) binds++
      bound[unit] = texture
    },
  }
  const original = WebGLUniforms.upload
  const room = new THREE.Texture()
  const bake = new THREE.Texture()
  const looks = Array.from({ length: 6 }, () => ({
    uniforms: new WebGLUniforms(gl, {}),
    values: {
      tRoom: { value: room },
      tMap: { value: new THREE.Texture() },
      tBake: { value: bake },
      tNormal: { value: new THREE.Texture() },
    },
  }))
  const round = () => {
    for (const { uniforms, values } of looks) {
      next = 0
      for (const name of names) delete told[name]
      const list = sequence(uniforms)
      for (const u of list) if (isRecord(u)) u.cache = []
      WebGLUniforms.upload(gl, list, values, textures)
      for (const [name, { value }] of Object.entries(values)) assert.equal(bound[told[name]], value, name)
      assert.equal(new Set(Object.values(told)).size, names.length)
    }
  }
  try {
    assert.ok(sparing({ info: { programs: [{ getUniforms: () => looks[0].uniforms }] } }, true))
    round()
    binds = 0
    round()
    assert.equal(binds, looks.length * 2, 'only the two textures of its own')
    assert.ok(told.tRoom >= 16 && told.tBake >= 16)
  } finally {
    WebGLUniforms.upload = original
    delete WebGLUniforms.spares
  }
})

test('a phone does not tell a program again where a lamp stands that is off', () => {
  const WebGLUniforms: unknown = uniformClass
  assert.ok(hasUpload(WebGLUniforms))
  const names = ['pointLights[0].position', 'pointLights[0].color', 'pointLights[1].position', 'pointLights[1].color']
  const gl = {
    ...card(),
    getProgramParameter: () => names.length,
    getActiveUniform: (_p: object, i: number) => ({ name: names[i], type: 0x8b51, size: 1 }),
  }
  const original = WebGLUniforms.upload
  const uniforms = new WebGLUniforms(gl, {})
  const lamps = [0, 1].map(() => ({ position: new THREE.Vector3(1, 2, 3), color: new THREE.Color(0, 0, 0) }))
  const send = () => {
    gl.calls.n = 0
    for (const { position } of lamps) position.x += 1
    WebGLUniforms.upload(gl, sequence(uniforms), { pointLights: { value: lamps } }, null)
    return gl.calls.n
  }
  try {
    assert.ok(sparing({ info: { programs: [{ getUniforms: () => uniforms }] } }, true))
    send()
    assert.equal(send(), 0)
    lamps[1].color.setRGB(1, 0.5, 0)
    assert.equal(send(), 3, 'one lights up: both places and its colour')
    assert.deepEqual(gl.held['pointLights[1].position'], lamps[1].position.toArray())
    assert.equal(send(), 2)
    lamps[1].color.setRGB(0, 0, 0)
    assert.ok(send() > 0, 'the program has to hear that it went out')
    assert.deepEqual(gl.held['pointLights[1].color'], [0, 0, 0])
    assert.equal(send(), 0)
  } finally {
    WebGLUniforms.upload = original
    delete WebGLUniforms.spares
  }
})
