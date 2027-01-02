import { FIGHTERS } from '../sim/moves.ts'

const OK = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyJ', 'Numpad1']),
  BACK = new Set(['Escape', 'Backspace', 'KeyK', 'Numpad2']),
  PRESS = '[role=menuitem],[role=switch],[role=radio],[role=button],[role=tab],.row'
const WATCH = {
  subtree: true,
  attributes: true,
  attributeOldValue: true,
  attributeFilter: ['hidden', 'aria-checked', 'aria-valuenow', 'aria-selected', 'data-who'],
}

export interface MenuData {
  name?: string
  names?: string[]
  who?: string
}

export function idOf(label: string): string {
  const name = label.trim().toLowerCase()
  return Object.keys(FIGHTERS).find((id) => FIGHTERS[id].name.toLowerCase() === name) ?? name
}

interface Menus {
  readonly open: string | null
  update(): void
}

export function createMenus(root: HTMLElement | null, tell: (what: string, d?: MenuData) => void): Menus {
  if (!root || typeof MutationObserver === 'undefined')
    return {
      get open() {
        return null
      },
      update() {},
    }
  let calm = 0,
    last = -1e9,
    hand = -1e9,
    focus: EventTarget | null = null,
    wait: ReturnType<typeof setTimeout> | undefined
  const pads = new Map<number, { ok: boolean; back: boolean }>(),
    now = () => performance.now(),
    screen = () => root.querySelector('.screen:not([hidden])'),
    nameOf = (e: Element) => [...e.classList].find((c: string) => c !== 'screen') || ''
  const say = (what: string, gap = 55) => {
    const t = now()
    if (t - last < gap || t - hand > 300) return
    last = t
    tell(what)
  }
  const press = (what: string) => {
    last = now()
    tell(what)
  }

  for (const n of ['keydown', 'pointerdown', 'pointermove', 'wheel'])
    addEventListener(
      n,
      () => {
        hand = now()
      },
      { capture: true, passive: true },
    )
  root.addEventListener('focusin', (e) => {
    if (e.target === focus) return
    focus = e.target
    if (now() > calm && screen()) say('move')
  })
  root.addEventListener(
    'click',
    (e) => {
      if (screen() && e.target instanceof Element && e.target.closest(PRESS)) press('ok')
    },
    true,
  )
  addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || !(OK.has(e.code) || BACK.has(e.code)) || !screen()) return
      press(OK.has(e.code) ? 'ok' : 'back')
    },
    true,
  )
  new MutationObserver((list) => {
    let moved = false,
      who = ''
    for (const { target: e, attributeName: a, oldValue } of list) {
      if (!(e instanceof HTMLElement) || !a) continue
      if (a !== 'hidden') {
        if (oldValue !== null && e.getAttribute(a) !== oldValue) {
          moved = true
          if (a === 'data-who') who ||= e.dataset.who || ''
        }
        continue
      }
      if (e.hidden || oldValue === null) continue
      if (e.classList.contains('screen')) {
        calm = now() + 520
        focus = null
        tell('screen', { name: nameOf(e) })
      } else if (e.classList.contains('versus')) {
        clearTimeout(wait)
        wait = setTimeout(() => {
          if (!e.hidden) tell('versus', { names: (e.getAttribute('aria-label') || '').split(' against ').map(idOf) })
        })
      }
    }
    if (!moved || now() < calm || !screen()) return
    say('move', 75)
    if (who) tell('look', { who })
  }).observe(root, WATCH)

  return {
    get open() {
      const s = screen()
      return s ? nameOf(s) : null
    },
    update() {
      for (const p of navigator.getGamepads?.() || []) {
        if (!p) continue
        const b = (i: number) => !!p.buttons[i]?.pressed,
          ok = b(0) || b(9),
          back = b(1),
          was = pads.get(p.index) || { ok: true, back: true }
        if (p.buttons.some((x) => x.pressed) || p.axes.some((x) => Math.abs(x) > 0.5)) hand = now()
        if (((ok && !was.ok) || (back && !was.back)) && screen()) press(ok && !was.ok ? 'ok' : 'back')
        pads.set(p.index, { ok, back })
      }
    },
  }
}
