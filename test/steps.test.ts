// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { built, hurry, known, next, rows, showing, through } from '../src/fighter/actor/steps.ts'

test('a step gets what it waited for, and the end gives the result', async () => {
  const at = []
  assert.equal(
    await through(
      (function* () {
        yield
        at.push(yield Promise.resolve(7))
        return at[0] + 1
      })(),
    ),
    8,
  )
  assert.deepEqual(at, [7])
})

test('when what a step waits for fails, it can clean up, and the failure goes on', async () => {
  let clean = 0
  await assert.rejects(
    through(
      (function* () {
        try {
          yield Promise.reject(new Error('the card is gone'))
        } finally {
          clean++
        }
      })(),
    ),
    /gone/,
  )
  assert.equal(clean, 1)
  assert.equal(
    await through(
      (function* () {
        try {
          yield Promise.reject(new Error('no'))
        } catch {
          yield
        }
        return 'another way'
      })(),
    ),
    'another way',
  )
})

test('while pictures are shown the card is asked rarely, and for all programs in the same moment', async () => {
  const start = performance.now(),
    asked = [],
    made = []
  let turn = 0
  const beat = setInterval(() => turn++, 1)
  const program = (ms) => ({
      isReady() {
        asked.push(turn)
        return performance.now() - start >= ms
      },
      getUniforms() {
        asked.push(turn)
      },
      getAttributes() {},
    }),
    of = new Map()
  const renderer = {
      compile(scene) {
        const m = scene.mesh.material
        of.set(m, { currentProgram: program(m.ms) })
        made.push(m)
      },
      properties: { get: (m) => of.get(m) },
    },
    set = (...ms) => {
      const mesh = { material: 'own' }
      return [mesh, { mesh }, null, ms.map((x) => ({ ms: x }))]
    }
  try {
    showing()
    const one = set(5, 30, 60),
      two = set(80)
    await through(built(renderer, one, two))
    assert.equal(made.length, 4, 'all of them are asked for before anybody waits')
    assert.equal(one[0].material, 'own')
    assert.equal(two[0].material, 'own')
    assert.ok(new Set(asked).size <= 2, `${new Set(asked).size} moments with questions`)
    assert.ok(performance.now() - start >= 80)
    showing(false)
    asked.length = 0
    await through(built(renderer, set(0)))
    assert.equal(asked.length, 2, 'behind the loading picture nobody waits for the clock')
  } finally {
    clearInterval(beat)
    showing(false)
  }
})

test('programs that take long to tell about themselves do not hold up the page in one piece', async () => {
  let now = 0,
    turns = 0
  const real = performance.now,
    tick = setInterval(() => turns++, 0)
  performance.now = () => now
  try {
    const slow = Array.from({ length: 6 }, () => ({
      getUniforms() {
        now += 12
      },
      getAttributes() {},
    }))
    const before = turns
    await known(slow)
    assert.ok(turns - before >= 1, 'there was room in between')
    const quick = Array.from({ length: 40 }, () => ({
      getUniforms() {
        now += 0.1
      },
    }))
    const at = turns
    await known(quick)
    assert.equal(turns, at, 'quick ones go together')
  } finally {
    performance.now = real
    clearInterval(tick)
  }
})

test('a target is filled in a few pieces while pictures are shown, in one when somebody waits, and is left as it was', async () => {
  const run = async () => {
    const at = [],
      box = {
        set(...v) {
          this.v = v
        },
        clone: () => ({ v: [0, 0, 64, 64] }),
        copy(b) {
          this.v = b.v
        },
      },
      target = {
        height: 64,
        width: 64,
        scissor: box,
        scissorTest: false,
        textures: [{ generateMipmaps: true }, { generateMipmaps: false }],
      }
    await through(
      rows(
        {},
        target,
        (last) => at.push([...box.v, target.scissorTest, last, ...target.textures.map((t) => t.generateMipmaps)]),
        3,
      ),
    )
    assert.deepEqual(
      [box.v, target.scissorTest, ...target.textures.map((t) => t.generateMipmaps)],
      [[0, 0, 64, 64], false, true, false],
    )
    return at
  }
  const frame = globalThis.requestAnimationFrame
  globalThis.requestAnimationFrame = (f) => setTimeout(f, 1)
  try {
    assert.equal((await run()).length, 1, 'behind the loading picture')
    showing()
    const at = await run()
    assert.equal(at.length, 3)
    assert.equal(
      at.reduce((n, a) => n + a[3], 0),
      64,
      'every row once',
    )
    assert.ok(
      at.every((a) => a[1] % 2 === 0),
      'pairs of rows stay together, the card works in squares of two',
    )
    assert.deepEqual(
      at.map((a) => a[6]),
      [false, false, true],
      'smaller sizes only at the end',
    )
    assert.ok(at.every((a) => a[7] === false))
    hurry(true)
    assert.equal(next(), undefined)
    assert.equal((await run()).length, 1, 'somebody waits for this one')
    hurry(false)
    assert.ok(next()?.then)
  } finally {
    showing(false)
    globalThis.requestAnimationFrame = frame
  }
})

test('a program that went with its graphics card is not waited for', async () => {
  const never = {
      isReady: () => false,
      getUniforms() {
        throw new Error('gone')
      },
    },
    info = { programs: [never] },
    mesh = { material: 'own' }
  const renderer = { info, compile() {}, properties: { get: () => ({ currentProgram: never }) } },
    end = through(built(renderer, [mesh, {}, null, [{}]]))
  await new Promise((go) => setTimeout(go, 20))
  info.programs = []
  await end
  assert.equal(mesh.material, 'own')
})
