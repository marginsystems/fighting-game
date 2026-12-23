// Keys to the bits the rules read. Player 1: WASD + J K L U I. Player 2: arrows + numpad.
import { IN } from '../sim/match.js'
const P1 = { KeyA: IN.L, KeyD: IN.R, KeyW: IN.U, KeyS: IN.D, KeyJ: IN.A, KeyK: IN.B, KeyL: IN.C, KeyU: IN.S, KeyI: IN.T }, P2 = { ArrowLeft: IN.L, ArrowRight: IN.R, ArrowUp: IN.U, ArrowDown: IN.D, Numpad1: IN.A, Numpad2: IN.B, Numpad3: IN.C, Numpad4: IN.S, Numpad5: IN.T }
export function createInput(target = window) {
  const held = [0, 0], set = (e, on) => { [P1, P2].forEach((m, i) => { const b = m[e.code]; if (b) { held[i] = on ? held[i] | b : held[i] & ~b; e.preventDefault() } }) }
  const down = (e) => !e.repeat && set(e, true), up = (e) => set(e, false), blur = () => { held[0] = held[1] = 0 }
  target.addEventListener('keydown', down); target.addEventListener('keyup', up); target.addEventListener('blur', blur)
  return { read: (i) => held[i], dispose() { target.removeEventListener('keydown', down); target.removeEventListener('keyup', up); target.removeEventListener('blur', blur) } }
}
