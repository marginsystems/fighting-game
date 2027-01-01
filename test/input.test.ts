import test from 'node:test'
import assert from 'node:assert/strict'
import { createInput, ACTIONS } from '../src/game/input.ts'
import { IN } from '../src/sim/limits.ts'

const { L, R, U, D, A, B, C, S, T, G } = IN
type Extra = Pick<KeyboardEventInit, 'key' | 'ctrlKey' | 'repeat'>
function desk({ kept = {}, ...more }: { kept?: Record<string, string>; touch?: boolean } = {}) {
  const target = new EventTarget()
  const page = Object.assign(new EventTarget(), { hidden: false })
  const store = {
    getItem: (k: string) => kept[k] ?? null,
    setItem: (k: string, v: string) => {
      kept[k] = v
    },
  }
  const list: (ReturnType<typeof plug> | null)[] = [null, null, null, null]
  const input = createInput(target, { store, pads: () => list, page, ...more })
  const key = (type: string, code: string, extra?: Extra) => {
    const e = Object.assign(new Event(type, { cancelable: true }), { code, key: code, repeat: false, ...extra })
    target.dispatchEvent(e)
    return { stopped: e.defaultPrevented }
  }
  function plug(i: number) {
    const shaken: GamepadEffectParameters[] = []
    const p = {
      index: i,
      id: 'pad ' + i,
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      shaken,
      vibrationActuator: {
        playEffect(_kind: string, o: GamepadEffectParameters) {
          shaken.push(o)
          return Promise.resolve()
        },
      },
    }
    list[i] = p
    return p
  }
  return {
    input,
    page,
    kept,
    list,
    plug,
    down: (c: string, x?: Extra) => key('keydown', c, x),
    up: (c: string, x?: Extra) => key('keyup', c, x),
    blur: () => target.dispatchEvent(new Event('blur')),
    focus: () => target.dispatchEvent(new Event('focus')),
    visibility: () => page.dispatchEvent(new Event('visibilitychange')),
  }
}

test('both halves of the keyboard: apart for two players, together for one', () => {
  const d = desk()
  d.input.together = false
  d.down('KeyD')
  d.down('KeyJ')
  d.down('ArrowLeft')
  d.down('Numpad3')
  assert.equal(d.input.read(0), R | A)
  assert.equal(d.input.read(1), L | C)
  const o = desk()
  o.down('ArrowRight')
  o.down('KeyJ')
  assert.equal(o.input.read(0), R | A)
  assert.equal(o.input.read(1), 0)
})
test('where a finger is the main pointer the thumbs are named first, until a key is used', () => {
  const d = desk({ touch: true }),
    told: string[] = []
  d.input.on('device', (n) => told.push(n))
  assert.equal(d.input.device, 'touch')
  assert.equal(d.input.label(0, 'L'), '←')
  d.down('KeyD')
  assert.equal(d.input.device, 'keys')
  assert.equal(d.input.label(0, 'L'), 'A')
  assert.deepEqual(told, ['keys'])
  const was = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia')
  try {
    for (const matches of [true, false]) {
      Object.defineProperty(globalThis, 'matchMedia', {
        configurable: true,
        value: (q: string) => ({ matches: matches && q === '(pointer: coarse)' }),
      })
      assert.equal(desk().input.device, matches ? 'touch' : 'keys')
    }
  } finally {
    if (was) Object.defineProperty(globalThis, 'matchMedia', was)
    else Reflect.deleteProperty(globalThis, 'matchMedia')
  }
  assert.equal(desk().input.device, 'keys', 'nobody to ask')
})
test('a press between two steps is never lost, and two quick ones are two', () => {
  const d = desk()
  d.down('KeyJ')
  d.up('KeyJ')
  assert.equal(d.input.read(0), A)
  assert.equal(d.input.read(0), 0)
  d.down('KeyJ')
  assert.equal(d.input.read(0), A)
  d.up('KeyJ')
  d.down('KeyJ')
  assert.equal(d.input.read(0), 0, 'let go for one step')
  assert.equal(d.input.read(0), A, 'and pressed again')
  assert.equal(d.input.read(0), A)
  d.up('KeyJ')
  assert.equal(d.input.read(0), 0)
})
test('two whole taps between two steps are two, also in slow motion when steps are rare', () => {
  const d = desk(),
    tap = () => {
      d.down('KeyJ')
      d.up('KeyJ')
    },
    reads = (n: number) => Array.from({ length: n }, () => (d.input.read(0) & A ? 1 : 0)).join('')
  tap()
  tap()
  assert.equal(reads(5), '10100')
  d.down('KeyJ')
  assert.equal(reads(2), '11')
  d.up('KeyJ')
  tap()
  assert.equal(reads(4), '0100')
  for (let i = 0; i < 9; i++) tap()
  assert.equal(reads(6), '101000', 'hammering does not pile up')
})
test('overlapping direction keys keep walking without a false dash', () => {
  const d = desk(),
    read = () => d.input.read(0)
  d.down('KeyD')
  assert.equal(read(), R)
  d.down('ArrowRight')
  assert.equal(read(), R)
  d.up('KeyD')
  assert.equal(read(), R)
  d.up('ArrowRight')
  assert.equal(read(), 0)
  d.down('KeyD')
  d.up('KeyD')
  d.down('ArrowRight')
  assert.deepEqual([read(), read(), read()], [R, 0, R])
})
test('an overlapping button keeps a single strike while new buttons still register', () => {
  const d = desk(),
    pad = d.plug(0),
    read = () => d.input.read(0)
  d.input.touch(A)
  d.down('KeyJ')
  assert.deepEqual([read(), read(), read()], [A, A, A])
  pad.buttons[2].pressed = true
  pad.axes[0] = 1
  d.input.update()
  assert.equal(read(), A | R)
  d.up('KeyJ')
  d.input.touch(0)
  assert.equal(read(), A | R)
  pad.buttons[2].pressed = false
  d.input.update()
  assert.equal(read(), R)
})
test('letting go of one thing never takes away what another still holds', () => {
  const d = desk(),
    p = d.plug(0),
    now = () => {
      d.input.update()
      d.input.read(0)
      d.input.read(0)
      return d.input.read(0)
    }
  p.axes[0] = 1
  d.down('KeyD')
  assert.equal(now(), R)
  d.up('KeyD')
  assert.equal(now(), R, 'the stick still points right')
  d.down('KeyD')
  p.axes[0] = 0
  assert.equal(now(), R, 'the key is still down')
  d.up('KeyD')
  assert.equal(now(), 0)
  d.down('KeyJ')
  p.buttons[2].pressed = true
  d.input.touch(A)
  assert.equal(now(), A)
  p.buttons[2].pressed = false
  assert.equal(now(), A)
  d.input.touch(0)
  assert.equal(now(), A)
  d.up('KeyJ')
  assert.equal(now(), 0)
})
test('a button held while the page was away does not strike again', () => {
  const d = desk(),
    p = d.plug(0),
    now = () => {
      d.input.update()
      d.input.read(0)
      return d.input.read(0)
    }
  p.buttons[2].pressed = true
  p.axes[0] = 1
  assert.equal(now(), A | R)
  d.input.touch(B)
  assert.equal(now(), A | B | R)
  d.blur()
  d.input.touch(B)
  for (let i = 0; i < 5; i++) assert.equal(now(), 0, 'nobody walks while the page has lost the focus')
  d.focus()
  assert.equal(now(), R, 'back again only the direction that is really held counts at once')
  p.buttons[2].pressed = false
  d.input.touch(0)
  assert.equal(now(), R)
  p.buttons[2].pressed = true
  d.input.touch(B)
  assert.equal(now(), A | B | R)
})
test('left and right are neither, up and down are up, also from two devices', () => {
  const d = desk(),
    p = d.plug(0)
  d.down('KeyA')
  d.down('KeyD')
  assert.equal(d.input.read(0), 0)
  d.up('KeyA')
  assert.equal(d.input.read(0), R)
  d.down('KeyW')
  d.down('KeyS')
  assert.equal(d.input.read(0), R | U)
  d.up('KeyW')
  d.up('KeyS')
  p.axes[0] = -1
  d.input.update()
  assert.equal(d.input.read(0), 0, 'stick left, key right')
})
test('nothing keeps walking: lost focus, hidden page, command key, lifted finger, a gamepad that is pulled out', () => {
  const d = desk()
  d.down('KeyD')
  d.blur()
  assert.equal(d.input.read(0), 0)
  d.down('KeyD')
  d.page.hidden = true
  d.visibility()
  assert.equal(d.input.read(0), 0)
  d.down('KeyD')
  d.down('MetaLeft', { key: 'Meta' })
  assert.equal(d.input.read(0), 0)
  d.input.touch(R | A)
  assert.equal(d.input.read(0), R | A)
  d.input.touch(R)
  assert.equal(d.input.read(0), R)
  d.input.touch(0)
  assert.equal(d.input.read(0), 0)
  const p = d.plug(0)
  p.axes[0] = 1
  d.input.update()
  assert.equal(d.input.read(0), R)
  d.list[0] = null
  d.input.update()
  assert.equal(d.input.read(0), 0)
})
test('one of two keys for the same thing may be let go', () => {
  const d = desk()
  d.down('Numpad1')
  d.down('KeyJ')
  d.input.read(0)
  d.input.read(0)
  d.up('KeyJ')
  assert.equal(d.input.read(0), A)
  d.up('Numpad1')
  assert.equal(d.input.read(0), 0)
})
test('gamepad: buttons, stick with eight directions and a dead middle, seats, start pauses', () => {
  const d = desk(),
    p = d.plug(0),
    press = (n: number, on = true) => {
      p.buttons[n].pressed = on
    },
    at = (x: number, y: number) => {
      p.axes[0] = x
      p.axes[1] = y
      d.input.update()
      d.input.read(0)
      return d.input.read(0) & 15
    }
  assert.equal(at(0.2, 0.2), 0)
  assert.equal(at(1, 0), R)
  assert.equal(at(-1, 0), L)
  assert.equal(at(0, 1), D)
  assert.equal(at(0, -1), U)
  assert.equal(at(0.7, 0.7), R | D)
  assert.equal(at(-0.7, 0.7), L | D)
  assert.equal(at(0.7, -0.7), R | U)
  assert.equal(at(0, 0), 0)
  for (const [n, bit] of [
    [2, A],
    [3, B],
    [1, C],
    [0, S],
    [5, T],
    [7, T],
    [4, G],
    [6, G],
    [14, L],
  ]) {
    press(n)
    d.input.update()
    assert.equal(d.input.read(0), bit, `button ${n}`)
    press(n, false)
    d.input.update()
    d.input.read(0)
  }
  let paused = 0
  d.input.on('pause', () => paused++)
  press(9)
  d.input.update()
  d.input.update()
  assert.equal(paused, 1)
  press(9, false)
  d.input.update()
  assert.equal(d.input.device, 'pad')
  d.input.shake(0, 0.5, 0.2, 80)
  assert.equal(p.shaken.length, 1)
  d.input.rumble = false
  d.input.shake(0, 1, 1, 80)
  assert.equal(p.shaken.length, 1)
  d.input.together = false
  press(2)
  d.input.update()
  assert.equal(d.input.read(0), 0)
  assert.equal(d.input.read(1), A)
  press(2, false)
  d.input.update()
  const q = d.plug(1)
  q.buttons[1].pressed = true
  d.input.update()
  assert.equal(d.input.read(0), C)
})
test('while a menu is open nothing reaches the fight, and what closed the menu is not a punch', () => {
  const d = desk(),
    p = d.plug(0)
  d.input.active = false
  const e = d.down('KeyJ')
  assert.equal(e.stopped, false, 'the menu may use the key')
  p.buttons[0].pressed = true
  d.input.update()
  assert.equal(d.input.read(0), 0)
  d.input.active = true
  d.input.update()
  assert.equal(d.input.read(0), 0)
  p.buttons[0].pressed = false
  d.input.update()
  p.buttons[0].pressed = true
  d.input.update()
  assert.equal(d.input.read(0), S)
})
test('keys can be changed, change places when they are taken, are remembered and can be reset', async () => {
  const d = desk(),
    wait = d.input.listen(0, 'A')
  d.down('KeyP')
  assert.equal(await wait, 'KeyP')
  d.down('KeyP')
  assert.equal(d.input.read(0), A)
  d.up('KeyP')
  d.input.read(0)
  d.down('KeyJ')
  assert.equal(d.input.read(0), 0)
  d.input.change(0, 'B', 'KeyP')
  assert.deepEqual(d.input.keys(0).A, ['KeyK'])
  assert.deepEqual(d.input.keys(0).B, ['KeyP'])
  d.input.change(0, 'C', 'ArrowLeft')
  assert.deepEqual(d.input.keys(1).L, ['KeyL'], 'across both players too')
  const again = desk({ kept: d.kept })
  assert.deepEqual(again.input.keys(0), d.input.keys(0))
  again.input.reset()
  assert.deepEqual(again.input.keys(0).A, ['KeyJ'])
  for (const i of [0, 1]) for (const a of ACTIONS) assert.ok(d.input.keys(i)[a].length, `${i} ${a} has a key`)
  const held = d.input.listen(0, 'S')
  d.down('Enter', { repeat: true })
  d.down('MetaLeft', { key: 'Meta' })
  d.down('ControlLeft', { ctrlKey: true })
  assert.equal(await held, 'ControlLeft', 'the key that opened the choice does not count')
  d.down('ControlLeft', { ctrlKey: true })
  assert.equal(d.input.read(0), S)
  d.down('KeyD', { ctrlKey: true })
  assert.equal(d.input.read(0), S | R)
  d.up('ControlLeft')
  d.up('KeyD')
  d.input.read(0)
  const plain = desk()
  plain.down('KeyD', { ctrlKey: true })
  assert.equal(plain.input.read(0), 0, 'ctrl and D is a bookmark')
  const no = d.input.listen(0, 'T')
  d.down('Escape')
  assert.equal(await no, null)
  assert.equal(
    desk({ kept: { 'last-rites-controls': '{"v":1,"keys":[{"L":5}]}' } }).input.keys(0).A[0],
    'KeyJ',
    'broken memory is ignored',
  )
  const empty = [0, 1].map((i) => ({ ...desk().input.keys(i), A: [] }))
  assert.equal(
    desk({ kept: { 'last-rites-controls': JSON.stringify({ v: 1, keys: empty }) } }).input.keys(0).A[0],
    'KeyJ',
    'nothing without a key',
  )
})
test('the ways of a gamepad and of the thumbs are arrows, like in the list of moves', () => {
  const { input } = desk()
  for (const on of ['pad', 'touch'] as const)
    assert.equal(['L', 'R', 'U', 'D'].map((a) => input.label(0, a, on)).join(''), '←→↑↓')
})
test('keys have names a person knows', () => {
  const { input } = desk()
  assert.equal(input.label(0, 'A', 'keys'), 'J')
  assert.equal(input.label(1, 'L', 'keys'), '←')
  assert.equal(input.label(1, 'A', 'keys'), ',')
  assert.equal(input.label(0, 'T', 'pad'), 'RT')
})

test('the second player sees the laptop keys, both sets still play and a single new key takes over', () => {
  const d = desk(),
    { input } = d
  input.together = false
  const label = (a: string) => input.label(1, a, 'keys')
  assert.deepEqual(['A', 'B', 'C', 'S', 'T', 'G'].map(label), [',', '.', '/', ';', "'", 'Shift'])
  for (const key of ['Semicolon', 'Numpad4']) {
    d.down(key)
    assert.equal(input.read(1), S)
    d.up(key)
    input.read(1)
  }
  input.change(1, 'S', 'KeyP')
  assert.equal(label('S'), 'P')
  input.change(1, 'S', 'Numpad7')
  assert.equal(label('S'), 'Num 7')
  assert.equal(desk({ kept: d.kept }).input.label(1, 'S', 'keys'), 'Num 7')
})

test('a second player on a pad keeps the right super key when the first player moves', () => {
  const d = desk(),
    p = d.plug(0)
  d.input.together = false
  p.buttons[2].pressed = true
  d.input.update()
  d.down('KeyD')
  const label = (i: number) => d.input.label(i, 'T', d.input.deviceFor(i))
  assert.deepEqual([label(0), label(1)], ['I', 'RT'])
  p.connected = false
  d.input.update()
  assert.equal(label(1), "'")
  d.input.touch(A)
  assert.equal(label(0), 'Fire')
})

test('unplugging the only pad restores the solo prompt', () => {
  const d = desk(),
    pad = d.plug(0)
  pad.buttons[3].pressed = true
  d.input.update()
  assert.equal(d.input.deviceFor(0), 'pad')
  pad.connected = false
  d.input.update()
  assert.equal(d.input.deviceFor(0), 'keys')
})

test('player two can change strike keys mid-hold or release and tap the other', () => {
  const d = desk(),
    read = () => d.input.read(1)
  d.input.together = false
  d.down('Numpad1')
  assert.equal(read(), A)
  d.down('Comma')
  assert.deepEqual([read(), read()], [A, A])
  d.up('Numpad1')
  assert.equal(read(), A)
  d.up('Comma')
  d.down('Numpad1')
  d.up('Numpad1')
  assert.deepEqual([read(), read(), read()], [0, A, 0])
})
test('a letter on a key counts where its place has nothing to do: the A, W and M of a French keyboard, and nothing else changes', () => {
  const d = desk(),
    held = (code: string, key: string) => {
      d.down(code, { key })
      const bits = d.input.read(0)
      d.up(code, { key: key.toUpperCase() })
      d.input.read(0)
      return bits
    }
  assert.equal(held('KeyQ', 'a'), L, 'the hint says A')
  assert.equal(held('KeyA', 'q'), L, 'the place goes on counting')
  assert.equal(held('KeyZ', 'w'), U)
  assert.equal(held('KeyW', 'z'), U)
  assert.equal(held('KeyJ', 'j'), A)
  assert.equal(d.input.read(0), 0, 'nothing is left hanging')
  assert.equal(d.down('KeyQ', { key: 'a' }).stopped, true)
  assert.equal(
    d.down('KeyQ', { key: 'a', repeat: true }).stopped,
    true,
    'the page does not scroll or search while it is held',
  )
  d.up('KeyQ')
  const e = desk()
  for (const [code, key] of [
    ['KeyQ', 'q'],
    ['KeyZ', 'z'],
    ['KeyM', 'm'],
    ['Digit1', 'a'],
    ['KeyF', 'ф'],
    ['KeyG', 'Dead'],
    ['KeyG', undefined],
  ] as const) {
    assert.equal(e.down(code, { key }).stopped, false, code)
    assert.equal(e.input.read(0), 0)
  }
  const f = desk()
  f.input.change(0, 'A', 'KeyQ')
  f.down('KeyQ', { key: 'a' })
  assert.equal(f.input.read(0), A)
})
test('a new key in the settings is still the place that was pressed', async () => {
  const d = desk(),
    asked = d.input.listen(0, 'A')
  d.down('KeyQ', { key: 'a' })
  assert.equal(await asked, 'KeyQ')
  assert.deepEqual(d.input.keys(0).L, ['KeyA'])
})
