// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'

const told = [],
  own = globalThis.addEventListener
globalThis.addEventListener = (n, f) => {
  if (n === 'message') told.push(f)
}
const { heard } = await import('../src/audio/heard.ts')
globalThis.addEventListener = own
let nth = 0
async function start({ phone = true, inside = true, first = null } = {}) {
  const asked = [],
    listen = () => {},
    parent = {},
    win = {}
  const old = {}
  const put = (k, v) => {
    old[k] = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true })
  }
  win.parent = inside ? parent : win
  put('window', win)
  put('addEventListener', listen)
  put('matchMedia', () => ({ matches: phone }))
  put('location', { search: '' })
  put('requestAnimationFrame', undefined)
  put('document', {
    hidden: false,
    baseURI: 'http://game/',
    getElementById: (id) => (id === 'first' ? {} : null),
    addEventListener() {},
  })
  put('fetch', (url) => {
    asked.push(url)
    return new Promise(() => {})
  })
  win.AudioContext = class {
    state = 'suspended'
    resume() {}
    suspend() {}
  }
  heard.quiet = first
  heard.wakers.clear()
  const { createAudio } = await import(`../src/audio/index.ts?${++nth}`),
    audio = createAudio(null)
  return {
    asked,
    audio,
    say: (data) => {
      for (const f of told) f({ source: parent, data })
    },
    end: () => {
      for (const [k, d] of Object.entries(old))
        if (d) Object.defineProperty(globalThis, k, d)
        else delete globalThis[k]
    },
  }
}

test('a phone in the arcade leaves the sounds packed until they can be heard', async () => {
  const g = await start()
  try {
    assert.equal(g.asked.length, 0)
    g.say({ owa: 'volume', level: 1, muted: true })
    g.audio.wake()
    assert.equal(g.asked.length, 0, 'a touch does not bring them either')
    g.say({ owa: 'volume', level: 1, muted: false })
    assert.equal(g.asked.length, 1)
  } finally {
    g.end()
  }
})

test('what the page said before the code of the sounds was there counts as well', async () => {
  for (const [first, n] of [
    [true, 0],
    [false, 1],
  ]) {
    const g = await start({ first })
    try {
      g.audio.wake()
      assert.equal(g.asked.length, n)
    } finally {
      g.end()
    }
  }
})

test('a page that says nothing about the sound gets it with the first touch', async () => {
  const g = await start()
  try {
    g.audio.wake()
    assert.equal(g.asked.length, 1)
  } finally {
    g.end()
  }
})

test('a computer, and a phone with the game on its own, load the sounds at once', async () => {
  for (const o of [{ phone: false }, { inside: false }]) {
    const g = await start(o)
    try {
      assert.equal(g.asked.length, 1, JSON.stringify(o))
    } finally {
      g.end()
    }
  }
})
