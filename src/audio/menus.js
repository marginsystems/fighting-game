// What one hears of the menus. The interface does not speak about itself, so this looks at the page: the row that takes the focus, a value that changes, a screen that opens, the two names before a fight.
const OK = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyJ', 'Numpad1']), BACK = new Set(['Escape', 'Backspace', 'KeyK', 'Numpad2']), PRESS = '[role=menuitem],[role=switch],[role=radio],[role=button],[role=tab],.row'
const WATCH = { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'aria-checked', 'aria-valuenow', 'aria-selected', 'data-who'] }

// tell(what, data): move, ok, back, look { who }, screen { name }, versus { names }
export function createMenus(root, tell) {
  if (!root || typeof MutationObserver === 'undefined') return { get open() { return null }, update() {} }
  let calm = 0, last = -1e9, hand = -1e9, focus = null, wait = null; const pads = new Map(), now = () => performance.now(), screen = () => root.querySelector('.screen:not([hidden])'), nameOf = (e) => [...e.classList].find((c) => c !== 'screen') || ''
  // a choice is louder than the step that led to it, and nothing rattles
  const say = (what, gap = 55) => { const t = now(); if (t - last < gap || t - hand > 300) return; last = t; tell(what) }
  const press = (what) => { last = now(); tell(what) }

  // the interface moves the focus by itself when a screen opens: only a hand on keys, mouse, glass or pad makes a step
  for (const n of ['keydown', 'pointerdown', 'pointermove', 'wheel']) addEventListener(n, () => { hand = now() }, { capture: true, passive: true })
  root.addEventListener('focusin', (e) => { if (e.target === focus) return; focus = e.target; if (now() > calm && screen()) say('move') })
  root.addEventListener('click', (e) => { if (screen() && e.target.closest?.(PRESS)) press('ok') }, true)
  addEventListener('keydown', (e) => { if (e.repeat || !(OK.has(e.code) || BACK.has(e.code)) || !screen()) return; press(OK.has(e.code) ? 'ok' : 'back') }, true)
  new MutationObserver((list) => {
    let moved = false, who = ''
    for (const { target: e, attributeName: a, oldValue } of list) {
      if (a !== 'hidden') { if (oldValue !== null && e.getAttribute(a) !== oldValue) { moved = true; if (a === 'data-who') who ||= e.dataset.who } continue }
      if (e.hidden || oldValue === null) continue
      if (e.classList.contains('screen')) { calm = now() + 520; focus = null; tell('screen', { name: nameOf(e) }) }
      else if (e.classList.contains('versus')) { clearTimeout(wait); wait = setTimeout(() => { if (!e.hidden) tell('versus', { names: (e.getAttribute('aria-label') || '').toLowerCase().split(' against ') }) }) }
    }
    if (!moved || now() < calm || !screen()) return; say('move', 75); if (who) tell('look', { who })
  }).observe(root, WATCH)

  return {
    get open() { const s = screen(); return s ? nameOf(s) : null },
    // a gamepad sends nothing to the page, so it is asked once per picture
    update() {
      for (const p of navigator.getGamepads?.() || []) {
        if (!p) continue; const b = (i) => !!p.buttons[i]?.pressed, ok = b(0) || b(9), back = b(1), was = pads.get(p.index) || { ok: true, back: true }; if (p.buttons.some((x) => x.pressed) || p.axes.some((x) => Math.abs(x) > .5)) hand = now()
        if (((ok && !was.ok) || (back && !was.back)) && screen()) press(ok && !was.ok ? 'ok' : 'back'); pads.set(p.index, { ok, back })
      }
    },
  }
}
