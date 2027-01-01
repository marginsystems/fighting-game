import type { createAudio } from '../src/audio/index.ts'
import test from 'node:test'
import assert from 'node:assert/strict'

import { createEvents } from '../src/events.ts'
import { isRecord } from '../src/data.ts'

type Volume = { source: object; data: unknown }
interface StartOptions {
  phone?: boolean
  inside?: boolean
  first?: boolean | null
}
const told: ((message: Volume) => void)[] = []
function globals() {
  const old = new Map<string, PropertyDescriptor | undefined>()
  return {
    put: (k: string, v: unknown) => {
      old.set(k, Object.getOwnPropertyDescriptor(globalThis, k))
      Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true })
    },
    end: () => {
      for (const [k, desc] of old) {
        if (desc) Object.defineProperty(globalThis, k, desc)
        else Reflect.deleteProperty(globalThis, k)
      }
      old.clear()
    },
  }
}
async function listenForVolume() {
  const { put, end } = globals()
  put('addEventListener', (name: string, fn: (message: Volume) => void) => {
    if (name === 'message') told.push(fn)
  })
  try {
    return (await import('../src/audio/heard.ts')).heard
  } finally {
    end()
  }
}
function audioModule(v: unknown): v is { createAudio: typeof createAudio } {
  return isRecord(v) && typeof v.createAudio === 'function'
}
const heard = await listenForVolume()
let nth = 0
async function start({ phone = true, inside = true, first = null }: StartOptions = {}) {
  const asked: string[] = [],
    parent = {},
    { put, end } = globals()
  class AudioContext {
    state = 'suspended'
    resume() {}
    suspend() {}
  }
  const win = { parent, AudioContext }
  try {
    win.parent = inside ? parent : win
    put('window', win)
    put('addEventListener', () => {})
    put('matchMedia', () => ({ matches: phone }))
    put('location', { search: '' })
    put('requestAnimationFrame', undefined)
    put('document', {
      hidden: false,
      baseURI: 'http://game/',
      getElementById: (id: string) => (id === 'first' ? {} : null),
      addEventListener() {},
    })
    put('fetch', (url: string) => {
      asked.push(url)
      return new Promise(() => {})
    })
    heard.quiet = first
    heard.wakers.clear()
    const mod: unknown = await import(`../src/audio/index.ts?${++nth}`)
    assert.ok(audioModule(mod))
    const audio = mod.createAudio(createEvents())
    return {
      asked,
      audio,
      say: (data: unknown) => {
        for (const f of told) f({ source: parent, data })
      },
      end,
    }
  } catch (error) {
    end()
    throw error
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
  ] as const) {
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
