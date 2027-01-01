// @ts-nocheck
import assert from 'node:assert/strict'
import { createEvents } from '../src/events.ts'
import { createGame } from '../src/game/game.ts'
import { createMemory } from '../src/game/settings.ts'
import { createInput } from '../src/game/input.ts'
import { Director } from '../src/view/camera.ts'

const nothing = () =>
  new Proxy(
    {},
    {
      get: (o, k) => o[k] ?? (() => {}),
      set: (o, k, v) => {
        o[k] = v
        return true
      },
    },
  )
export function table({ screens = true, camera = false, kept = {}, touch = false, roster, ...more } = {}) {
  const on = {},
    target = {
      addEventListener: (n, f) => {
        on[n] = f
      },
      removeEventListener() {},
    },
    page = {
      hidden: false,
      listeners: {},
      addEventListener(n, f) {
        ;(this.listeners[n] ||= []).push(f)
      },
      removeEventListener() {},
    }
  const store = {
      getItem: (k) => kept[k] ?? null,
      setItem: (k, v) => {
        kept[k] = v
      },
    },
    events = createEvents(),
    seen = [],
    said = [],
    sent = {},
    shot = []
  const ui = {
    open: null,
    text: '',
    knows: {},
    hud: {
      show(v) {
        ui.bars = v
      },
      set(d) {
        ui.last = d
      },
      combo() {},
    },
    call(name) {
      said.push(name)
      return Promise.resolve()
    },
    prompt(text) {
      ui.text = text
    },
    letterbox(v) {
      ui.wide = v
    },
    toast(t) {
      ui.toasted = t
    },
    set(v) {
      Object.assign(ui.knows, v)
    },
    training(d) {
      ui.numbers = d
    },
  }
  ui.finishers = Object.assign(
    (list, o) => {
      ui.offer = list?.length ? { list, ...o } : null
    },
    {
      step: (id, n, done = false) => {
        ui.typed = [id, n, done]
      },
    },
  )
  if (screens) {
    for (const n of ['title', 'select', 'pause', 'result'])
      ui[n] = (d) => {
        ui.open = n
        seen.push(n)
        sent[n] = d
      }
    ui.versus = (...d) => {
      ui.open = null
      seen.push('versus')
      sent.versus = d
      return Promise.resolve(true)
    }
    ui.close = () => {
      ui.open = null
      return Promise.resolve()
    }
  }
  const world = {
    roster,
    cast: ['sable', 'mako'].map((who) => ({ who, body: { hurt() {} } })),
    resets: 0,
    size(w, h, r) {
      world.sized = [w, h, r]
    },
    reset() {
      world.resets++
    },
    update() {},
    wander(m, me) {
      world.me = { ...me }
    },
    render() {},
    fx: nothing(),
    stage: nothing(),
    director: {
      calm: 1,
      play(keys, base) {
        shot.push(base)
        return { t: 0 }
      },
      stop() {},
      blow() {},
      quake() {},
      toScreen: () => [0, 0],
    },
  }
  if (camera) {
    const d = (world.director = new Director(16 / 9))
    world.reset = (m) => {
      world.resets++
      d.reset(...m.f)
    }
    world.update = (m, a, df, dt, real) => d.update(real, ...m.f)
    world.wander = (m, me, a, df, dt, real) => d.update(real, ...m.f)
  }
  const audio = {
      songs: [],
      music(n) {
        audio.songs.push(n)
      },
      slow(k) {
        audio.k = k
      },
      volume(kind, v) {
        audio.loud[kind] = v
      },
      setMuted(v) {
        audio.muted = v
      },
      muted: false,
      loud: {},
    },
    memory = createMemory(store),
    input = createInput(target, { store, pads: () => [], page, touch })
  const g = createGame({ world, ui, audio, events, input, memory, page, cinema: null, ...more }),
    key = (code, down = true) =>
      on[down ? 'keydown' : 'keyup']?.({ code, key: code, repeat: false, preventDefault() {} })
  const run = (seconds) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) g.tick(1 / 60)
    },
    until = (fn, most = 60) => {
      for (let i = 0; i < most * 60; i++) {
        if (fn()) return i / 60
        g.tick(1 / 60)
      }
      assert.fail('it never happened: ' + fn)
    }
  const soon = () => new Promise((r) => setImmediate(r)),
    win = (side = 0) => {
      until(() => g.match.phase === 'fight')
      g.match.f[1 - side].hp = 1
      g.match.f[1 - side].x = g.match.f[side].x + g.match.f[side].face * 0.7
      g.match.f[1 - side].safe = 0
    }
  const enter = async (mode = 'ladder', p1 = 'sable') => {
    if (mode === 'online') memory.data.who = p1
    g.start()
    g.act('play', { mode })
    g.act('pick', { p1, p2: p1 === 'sable' ? 'mako' : 'sable', mode })
    await soon()
  }
  const friend = async (p1) => {
    await enter('online', p1)
    until(() => g.flow.place === 'fight')
    g.act('pause')
    g.act('friend')
    await soon()
  }
  return {
    enter,
    friend,
    g,
    ui,
    audio,
    world,
    events,
    memory,
    input,
    seen,
    said,
    sent,
    shot,
    key,
    run,
    until,
    soon,
    win,
    page,
    kept,
    tap: (code) => {
      key(code)
      run(0.05)
      key(code, false)
    },
  }
}
