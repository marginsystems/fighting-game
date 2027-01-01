// @ts-nocheck
import { titleReward } from '../game/reward.ts'
import { el } from './dom.ts'

export function goldBars(game, ui, audio, record) {
  const label = el('b'),
    note = el('small'),
    button = el('button.gold', { type: 'button', hidden: true }, label, note)
  const eligible = () => game.flow.atTitle && ui.open === 'title' && !document.hidden
  const reward = titleReward({
    eligible,
    storage: () => sessionStorage,
    audio,
    record,
    grant: () => ui.box.classList.add('gilded'),
    lock(on) {
      game.input.clear()
      ui.lockMenu(on)
    },
    draw(state, message) {
      button.hidden = state === 'hidden'
      button.setAttribute('aria-busy', String(state === 'loading'))
      label.textContent = state === 'ready' ? 'Watch test ad' : state === 'loading' ? 'Checking…' : 'Gold health bars'
      note.textContent = state === 'ready' ? 'Gold bars this session' : 'Optional test ad'
      if (message) ui.toast(message)
    },
  })
  if (!reward) return
  button.addEventListener('click', (e) => {
    if (e.isTrusted && e.detail < 2) reward.tap()
  })
  button.addEventListener('keydown', (e) => {
    if (/^(Enter|NumpadEnter|Space)$/.test(e.code)) {
      e.stopPropagation()
      if (e.repeat) e.preventDefault()
    }
  })
  ui.box.append(button)
  ui.onScreen = reward.cancel
  document.addEventListener('visibilitychange', reward.cancel)
  addEventListener('pagehide', reward.cancel)
}
