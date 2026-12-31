// Turns keys, gamepads and pointers into a few wishes (up, down, left, right, ok, back) and hands them to the screen on top.
import { loop } from './spring.js'

const KEYS = {
  KeyW: ['up', 0], KeyS: ['down', 0], KeyA: ['left', 0], KeyD: ['right', 0], KeyJ: ['ok', 0], Space: ['ok', 0], KeyK: ['back', 0],
  ArrowUp: ['up', 1], ArrowDown: ['down', 1], ArrowLeft: ['left', 1], ArrowRight: ['right', 1], Enter: ['ok', 1], NumpadEnter: ['ok', 1], Numpad1: ['ok', 1], Numpad2: ['back', 1], Escape: ['back', -1], Backspace: ['back', -1],
}
// the browser or the system keeps these for itself, or closes the page with them
const KEPT = /^(Tab|F\d+|(Meta|OS|Control|Alt)(Left|Right)?|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Fn.*|Power|Sleep|WakeUp|(Audio|Browser|Launch|Media).*|Unidentified|)$/
export function createNav() {
  let top = null, stop = null, grab = null, side = null, device = 'keys', since = 0, typed = false; const held = new Map(), pressed = new Map(), said = new Set()
  const tell = (d) => { if (d !== device) { device = d; for (const f of said) f(d) } }
  // a wish is carried out right after everybody else has seen the key: the one that closes a menu never reaches the fighters as a blow
  const send = (cmd, player, from, repeat = false) => { tell(from); if (grab) { drop(); if (cmd === 'back' || cmd === 'ok') return } const to = top; if (to) setTimeout(() => to === top && to.on(cmd, { player, device: from, repeat })) }
  const drop = () => { const g = grab; grab = null; g?.(null) }
  const down = (e) => {
    if (!e.repeat) pressed.set(e.code, e.timeStamp); typed ||= !!e.code
    if (e.timeStamp < since) return          // the key that opened this screen
    if (e.repeat && (grab || (top && !(pressed.get(e.code) >= since)))) return e.preventDefault()          // held down since the screen before, or since the row that asks for a key
    if (grab) { if (KEPT.test(e.code)) return void (e.code === 'Tab' && e.preventDefault()); const g = grab; grab = null; g(e.code === 'Escape' ? null : e.code); e.preventDefault(); return }
    const k = KEYS[e.code] || (/^Key/.test(e.code) && KEYS['Key' + String(e.key).toUpperCase()]); if (!top || !k || e.ctrlKey || e.metaKey || e.altKey) return; if (e.repeat && (k[0] === 'ok' || k[0] === 'back')) return e.preventDefault()
    e.preventDefault(); send(k[0], k[1], 'keys', e.repeat)
  }
  const here = () => [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected !== false)
  // the same seats as in src/game/input.js: a single gamepad belongs to the second player, the first one has the better half of the keyboard
  const seat = (p, all) => (all.length === 1 ? 1 : all.indexOf(p))
  const pads = (first) => {
    const all = here(); for (const i of [...held.keys()]) if (!all.some((p) => p.index === i)) held.delete(i)          // pulled out: its stick holds nothing any more
    for (const p of all) {
      const b = (i) => !!p.buttons[i]?.pressed, [x = 0, y = 0] = p.axes, now = { up: b(12) || y < -.6, down: b(13) || y > .6, left: b(14) || x < -.6, right: b(15) || x > .6, ok: b(0), start: b(9), back: b(1), view: b(8) }, was = held.get(p.index) || {}
      for (const c in now) { if (!now[c]) was[c] = null; else if (first) was[c] = 1e9; else if (was[c] == null) { was[c] = .36; if (c === 'view') { if (!top) side?.() } else send(c === 'start' ? (top?.name === 'pause' ? 'back' : 'ok') : c, seat(p, all), 'pad') } }
      held.set(p.index, was)
    }
  }
  const who = (i) => { const all = here(), p = all.find((q) => q.index === i); return p ? seat(p, all) : 0 }
  const poll = (dt) => { pads(false); for (const [i, was] of held) for (const c of ['up', 'down', 'left', 'right']) if (was[c] != null && (was[c] -= dt) <= 0) { was[c] = .085; send(c, who(i), 'pad', true) } if (!top && !side) { stop = null; return false } }
  // whoever points somewhere else while a key is asked for does not want one any more
  const point = (e) => { drop(); tell(e.pointerType === 'touch' ? 'touch' : 'mouse') }; addEventListener('keydown', down); addEventListener('pointerdown', point, true)
  return {
    // typed: there is a keyboard, somebody has used it. use(device): what was used where this one does not listen, in the fight
    get device() { return device }, get typed() { return typed }, watch(f) { said.add(f) }, use: tell,
    // the screen that listens now, or null
    set(screen) { drop(); top = screen; since = performance.now(); if (screen) { pads(true); stop ||= loop(poll) } },
    // what the View button of a gamepad does while no menu is open, or null. A button that is already held down does not count
    aside(fn) { side = fn; if (fn && !top) { pads(true); stop ||= loop(poll) } },
    // the next key goes to this one function: for choosing keys. null means it was called off
    next(fn) { grab = fn },
    dispose() { drop(); removeEventListener('keydown', down); removeEventListener('pointerdown', point, true); top = null },
  }
}
