import test from 'node:test'
import assert from 'node:assert/strict'
import { aside, createAside, helping, type Asked, type Helper } from '../src/aside/index.ts'
import { distances } from '../src/aside/distances.ts'
import { press } from '../src/aside/press.ts'

const tick = () => new Promise((go) => setImmediate(go))
function helper() {
  const asked: Asked[] = [],
    w: Helper & { ended: number } = {
      ended: 0,
      onmessage: null,
      onerror: null,
      postMessage: (a) => asked.push(a),
      terminate: () => w.ended++,
    },
    say = (data: { id: number; made?: unknown; error?: string }) => w.onmessage?.({ data } as MessageEvent)
  return { w, asked, say, fail: () => w.onerror?.({} as ErrorEvent) }
}

test('each answer of the second core finds the one who asked, also out of order', async () => {
  const h = helper(),
    a = createAside(() => h.w),
    one = a.aside('distances', [0, 0, 0, 255], 1, 1, 2),
    two = a.aside('distances', [0, 0, 0, 0], 1, 1, 2)
  await tick()
  assert.equal(h.asked.length, 0, 'nothing is handed over before somebody is there')
  h.say({ id: 0 })
  assert.equal(await a.helping(), true)
  await tick()
  assert.deepEqual(
    h.asked.map((x) => x.job),
    ['distances', 'distances'],
  )
  const [x, y] = h.asked
  h.say({ id: y.id, made: 'second' })
  assert.equal(await two, 'second')
  const { warn } = console,
    told: unknown[] = []
  console.warn = (...x) => told.push(x.join(' '))
  try {
    h.say({ id: x.id, error: 'no ink' })
    assert.equal(await one, null, 'whoever asked does it alone')
  } finally {
    console.warn = warn
  }
  assert.match(String(told), /no ink/)
})
test('without a second core everybody is told to do it alone, and nobody waits for ever', async () => {
  assert.equal(await helping(), false, 'here is no worker')
  assert.equal(await aside('distances', [0, 0, 0, 0], 1, 1, 2), null)
  const silent = helper(),
    a = createAside(() => silent.w, 20)
  assert.equal(await a.aside('distances', [0, 0, 0, 0], 1, 1, 2), null)
  assert.equal(silent.w.ended, 1)
  const dumb = helper(),
    c = createAside(() => dumb.w, 1000, 20),
    asked = [c.aside('distances', [0, 0, 0, 0], 1, 1, 2), c.aside('distances', [0, 0, 0, 0], 1, 1, 2)]
  dumb.say({ id: 0 })
  assert.deepEqual(await Promise.all(asked), [null, null], 'it was there and then said nothing more')
  assert.equal(await c.aside('distances', [0, 0, 0, 0], 1, 1, 2), null)
  assert.equal(dumb.w.ended, 1)
  const late = helper(),
    b = createAside(() => late.w),
    wait = b.aside('distances', [0, 0, 0, 0], 1, 1, 2)
  late.say({ id: 0 })
  await tick()
  late.fail()
  assert.equal(await wait, null, 'it broke off in the middle')
  assert.equal(await b.helping(), false)
})
test('how far every point is from the edge of a letter: inside more than nothing, outside less', () => {
  const n = 41,
    r = 12,
    ink = new Uint8ClampedArray(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      ink[(y * n + x) * 4 + 3] = 255 * Math.min(1, Math.max(0, r - Math.hypot(x - 20, y - 20) + 0.5))
  const far = distances(ink, n, n, 0)
  for (let y = 0; y < n; y += 3)
    for (let x = 0; x < n; x += 3) {
      const real = r - Math.hypot(x - 20, y - 20)
      assert.ok(Math.abs(far[y * n + x] - real) < 1, `${x} ${y}: ${far[y * n + x]} for ${real}`)
    }
})
test('a bone that looks out of the skin is pressed back under it', () => {
  const skin: number[] = [],
    ways: number[] = []
  for (let x = -6; x <= 6; x++)
    for (let z = -6; z <= 6; z++) {
      skin.push(x * 0.01, 1, z * 0.01)
      ways.push(0, 1, 0)
    }
  const p = Float32Array.from([0, 1.004, 0, 0.01, 0.99, 0, 0.5, 1.2, 0]),
    steps = press({
      p,
      nodes: [{ name: 'spine1', from: 0, to: 3 }],
      skin: Float64Array.from(skin),
      ways: Float64Array.from(ways),
      kin: new Int32Array(skin.length / 3).fill(1 << 16),
      tall: 1,
      mouth: [0, 1.6, 0],
    })
  while (!steps.next().done);
  assert.ok(p[1] < 0.9955 && p[1] > 0.97, `${p[1]}`)
  assert.ok(p[4] <= 0.99)
  assert.ok(Math.abs(p[7] - 1.2) < 1e-6, 'what lies far away stays')
})
