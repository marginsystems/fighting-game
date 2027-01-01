// @ts-nocheck
export const DEFAULT_KEYS = [
  {
    L: ['KeyA'],
    R: ['KeyD'],
    U: ['KeyW'],
    D: ['KeyS'],
    A: ['KeyJ'],
    B: ['KeyK'],
    C: ['KeyL'],
    S: ['KeyU'],
    T: ['KeyI'],
    G: ['KeyO'],
  },
  {
    L: ['ArrowLeft'],
    R: ['ArrowRight'],
    U: ['ArrowUp'],
    D: ['ArrowDown'],
    A: ['Numpad1', 'Comma'],
    B: ['Numpad2', 'Period'],
    C: ['Numpad3', 'Slash'],
    S: ['Numpad4', 'Semicolon'],
    T: ['Numpad5', 'Quote'],
    G: ['Numpad6', 'ShiftRight'],
  },
]

export const keyToShow = (codes) =>
  Array.isArray(codes) ? (codes.find((code) => !code.startsWith('Numpad')) ?? codes[0]) : codes
