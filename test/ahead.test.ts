// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import { Ahead, Turns } from '../src/view/ahead.ts'
import { naming, titled } from '../src/fighter/shared/glsl.ts'

const DONE = 0x91b1
const fake = () => {
  const log = [],
    done = new Set()
  return {
    log,
    done,
    linkProgram: (p) => log.push('link ' + p),
    getProgramParameter: (p, what) => (what === DONE ? done.has(p) : 'about ' + p),
    useProgram: (p) => log.push('use ' + p),
    deleteProgram: (p) => log.push('drop ' + p),
  }
}

const until = async (is) => {
  while (!is()) await new Promise((go) => setTimeout(go, 1))
}

test('one thread stays free: no more programs than there is room for are built at the same time', () => {
  const c = fake()
  let again = null
  const t = new Turns(c, (f) => {
    again = f
  })
  c.linkProgram('a')
  c.linkProgram('b')
  c.linkProgram('c')
  assert.deepEqual(c.log, ['link a', 'link b', 'link c'])
  t.room = 2
  for (const p of ['d', 'e', 'f', 'g']) c.linkProgram(p)
  assert.deepEqual(c.log.slice(3), ['link d', 'link e'])
  assert.equal(c.getProgramParameter('f', DONE), false)
  assert.equal(c.getProgramParameter('d', DONE), false)
  again()
  assert.equal(c.log.length, 5)
  c.done.add('d')
  again()
  assert.deepEqual(c.log.slice(5), ['link f'])
  c.done.add('e').add('f')
  again()
  assert.deepEqual(c.log.slice(6), ['link g'])
})

test('the clock of the page brings the next one', async () => {
  const c = fake(),
    own = globalThis.setTimeout
  globalThis.setTimeout = function (...x) {
    if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation')
    return own(...x)
  }
  try {
    const t = new Turns(c)
    t.room = 1
    c.linkProgram('a')
    c.linkProgram('b')
  } finally {
    globalThis.setTimeout = own
  }
  c.done.add('a')
  await new Promise((go) => own(go, 40))
  assert.deepEqual(c.log, ['link a', 'link b'])
})

test('what is asked for in a rush goes before all that waits, in its own order', () => {
  const c = fake()
  let again = null
  const t = new Turns(c, (f) => {
      again = f
    }),
    log = () => c.log.filter((l) => l.startsWith('link')).map((l) => l.slice(5))
  t.room = 1
  for (const p of ['a', 'b', 'c']) c.linkProgram(p)
  new Ahead({ getContext: () => null }).rush.call({ turns: t }, () => {
    c.linkProgram('x')
    c.linkProgram('y')
  })
  assert.equal(t.rush, 0)
  c.linkProgram('d')
  for (const p of ['a', 'x', 'y', 'b', 'c']) {
    c.done.add(p)
    again()
  }
  assert.deepEqual(log(), ['a', 'x', 'y', 'b', 'c', 'd'])
})
test('a program that is needed is built at once, one that is thrown away never', () => {
  const c = fake(),
    t = new Turns(c, () => {})
  t.room = 1
  for (const p of ['a', 'b', 'c', 'd']) c.linkProgram(p)
  assert.equal(c.getProgramParameter('c', 1), 'about c')
  c.useProgram('d')
  c.deleteProgram('b')
  assert.deepEqual(c.log, ['link a', 'link c', 'link d', 'use d', 'drop b'])
  assert.equal(t.wait.length, 0)
  c.done.add('a').add('c').add('d')
  t.next()
  c.linkProgram('e')
  assert.equal(c.log.at(-1), 'link e')
})

test('fighters whose parts are written the same share a program, others do not', () => {
  const one = { key: ' vesper' },
    two = { key: ' flint' },
    a = naming('fighter skin ', one, () => 'the same text'),
    b = naming('fighter skin ', two, () => 'the same text'),
    c = naming('fighter skin ', two, () => 'the same texT')
  assert.equal(a(), b())
  assert.notEqual(a(), c())
  let text = 'plain',
    n = 0
  const body = { key: '' },
    name = naming('x ', body, () => {
      n++
      return text
    }),
    was = name()
  text = 'looked into'
  assert.equal(name(), was)
  assert.equal(n, 1)
  body.key = 'c.r'
  assert.notEqual(name(), was)
  assert.match(titled('abc'), /^3 [0-9a-z]+$/)
})

test(
  'the wait asks only for the oldest program that is not done, takes newcomers along and leaves out what was thrown away',
  { timeout: 20000 },
  async () => {
    const made = (name) => ({
        name,
        ok: false,
        asked: 0,
        known: 0,
        isReady() {
          this.asked++
          return this.ok
        },
        getUniforms() {
          this.known++
        },
        getAttributes() {},
      }),
      [a, b, c, d] = ['a', 'b', 'c', 'd'].map(made),
      gl = { info: { programs: [a, b, c] }, getContext: () => null },
      said = []
    let over = false
    const wait = new Ahead(gl)
      .ready((k) => said.push(k), null, 1)
      .then(() => {
        over = true
      })
    await until(() => a.asked > 2)
    assert.equal(b.asked + c.asked, 0)
    a.ok = true
    await until(() => b.asked > 1)
    assert.equal(c.asked, 0)
    assert.equal(over, false)
    gl.info.programs = [a, c, d]
    c.ok = true
    await until(() => d.asked > 1)
    assert.equal(over, false)
    d.ok = true
    await wait
    assert.deepEqual(
      [a, b, c, d].map((p) => p.known),
      [1, 0, 1, 1],
    )
    assert.ok(said.every((k) => k >= 0 && k <= 1))
  },
)

test('while others are still being built, what is done is drawn with once, and only once', async () => {
  const made = (name) => ({
      name,
      ok: false,
      isReady() {
        return this.ok
      },
      getUniforms() {},
      getAttributes() {},
    }),
    [a, b, c] = ['a', 'b', 'c'].map(made),
    at = new Map([
      ['skin', a],
      ['cloth', b],
      ['hall', c],
    ]),
    log = []
  const gl = {
      info: { programs: [a, b, c] },
      getContext: () => null,
      properties: { get: (m) => ({ currentProgram: at.get(m) }) },
      renderBufferDirect: (cam, scene, g, m) => {
        log.push(m)
      },
    },
    real = gl.renderBufferDirect,
    ahead = new Ahead(gl),
    draw = () => {
      for (const m of ['hall', 'skin', 'cloth', 'new']) gl.renderBufferDirect(null, null, null, m)
    }
  assert.equal(ahead.some(draw), 0)
  a.ok = true
  assert.equal(ahead.some(draw), 1)
  assert.equal(ahead.some(draw), 0)
  assert.deepEqual(log, ['skin'])
  assert.equal(gl.renderBufferDirect, real)
  assert.throws(() =>
    ahead.some(() => {
      throw new Error('broken')
    }),
  )
  assert.equal(gl.renderBufferDirect, real, 'a picture that breaks leaves nothing behind')
  let over = false
  const wait = ahead.ready(null, null, 1, draw).then(() => {
      over = true
    }),
    rest = () => new Promise((go) => setTimeout(go, 20))
  c.ok = true
  await rest()
  assert.equal(over, false)
  b.ok = true
  await wait
  assert.ok(log.filter((m) => m === 'skin').length === 1 && !log.includes('new'))
  const f = made('f'),
    g = made('g')
  let looks = 0,
    late = false
  gl.info.programs = [f, g]
  f.ok = true
  const last = new Ahead(gl).ready(null, null, 1, () => {
    looks++
    if (!late) return false
  })
  await until(() => looks > 2)
  late = true
  const before = looks
  await until(() => looks > before)
  const once = looks
  await rest()
  assert.equal(looks, once, 'nothing new is done: the same picture is not drawn again')
  g.ok = true
  await last
  const warn = console.warn,
    d = made('d'),
    e = made('e')
  let tries = 0,
    told = 0
  console.warn = () => {
    told++
  }
  gl.info.programs = [d, e]
  d.ok = true
  try {
    const still = new Ahead(gl)
      .ready(null, null, 1, () => {
        tries++
        throw new Error('broken')
      })
      .then(() => 'all there')
    await until(() => tries > 0)
    await rest()
    assert.equal(tries, 1, 'not again and again')
    e.ok = true
    assert.equal(await still, 'all there', 'the wait ends when everything is built')
    assert.equal(told, 1)
  } finally {
    console.warn = warn
  }
})

test('what is left is drawn with bit by bit: so many for each picture, and once for each way it is mixed with what lies behind', () => {
  const made = (ok = true) => ({ isReady: () => ok }),
    [skin, hall, late] = [made(), made(), made(false)],
    solid = { p: skin },
    clear = { p: skin, transparent: true, blending: 1 },
    wall = { p: hall },
    slow = { p: late },
    own = { p: made() },
    log = []
  const gl = {
      info: { programs: [] },
      getContext: () => null,
      properties: { get: (m) => ({ currentProgram: m.p }) },
      renderBufferDirect: (cam, scene, g, m) => {
        log.push(m)
      },
    },
    ahead = new Ahead(gl),
    draw = () => {
      for (const m of [solid, clear, wall, slow, own]) gl.renderBufferDirect(null, null, null, m)
    }
  ahead.met({
    traverseVisible: (f) => {
      f({ material: solid })
      f({ material: [wall], customDepthMaterial: undefined })
    },
  })
  assert.equal(ahead.some(draw, 1), 1)
  assert.deepEqual(log, [clear], 'the skin stands there already, but not as something to look through')
  assert.equal(ahead.some(draw, 1), 1)
  assert.deepEqual(log, [clear, own], 'nothing that is not there yet, and nothing twice')
  assert.equal(ahead.some(draw), 0)
  assert.equal(ahead.behind, 1, 'one is still on its way: whoever waits for all of them has to come back')
  late.isReady = () => true
  assert.equal(ahead.some(draw), 1)
  assert.equal(ahead.some(draw), 0)
  assert.equal(ahead.behind, 0)
})

test('until the start is over nothing is left out because it lies beside the picture', () => {
  const [near, far, own] = [
      { isMesh: true, frustumCulled: true },
      { isMesh: true, frustumCulled: true },
      { isMesh: true, frustumCulled: false },
    ],
    ahead = new Ahead({ getContext: () => null })
  const back = ahead.everywhere({
    traverseVisible: (f) => [near, { isGroup: true, frustumCulled: true }, far, own].forEach(f),
  })
  assert.ok([near, far, own].every((o) => !o.frustumCulled))
  back()
  back()
  assert.deepEqual(
    [near, far, own].map((o) => o.frustumCulled),
    [true, true, false],
  )
})
