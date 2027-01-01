import type { RewardEvent } from '../game/play-log.ts'
import type { Game } from '../game/game.ts'
import type { UI } from './index.ts'
import type { Audio } from '../game/services.ts'
import { titleReward } from '../game/reward.ts'
import { el } from './dom.ts'

export function goldBars(game: Game, ui: UI, audio: Audio, record: (event: RewardEvent) => void): void {
  const label = el('b'),
    note = el('small'),
    button = el('button.gold', { type: 'button', hidden: true }, label, note)
  const eligible = () => game.flow.atTitle && ui.open === 'title' && !document.hidden
  const report = (error: unknown): void => console.warn('Reward', error)
  const reward = titleReward({
    eligible,
    storage: () => sessionStorage,
    audio,
    record,
    grant: () => ui.box.classList.add('gilded'),
    lock(on: boolean) {
      game.input.clear()
      ui.lockMenu(on)
    },
    draw(state: string, message?: string) {
      button.hidden = state === 'hidden'
      button.setAttribute('aria-busy', String(state === 'loading'))
      label.textContent = state === 'ready' ? 'Watch test ad' : state === 'loading' ? 'Checking…' : 'Gold health bars'
      note.textContent = state === 'ready' ? 'Gold bars this session' : 'Optional test ad'
      if (message) ui.toast(message).catch(report)
    },
  })
  if (!reward) return
  button.addEventListener('click', (e) => {
    if (e.isTrusted && e.detail < 2) reward.tap()?.catch(report)
  })
  button.addEventListener('keydown', (e) => {
    if (/^(Enter|NumpadEnter|Space)$/.test(e.code)) {
      e.stopPropagation()
      if (e.repeat) e.preventDefault()
    }
  })
  ui.box.append(button)
  const cancel = () => reward.cancel()
  ui.onScreen = cancel
  document.addEventListener('visibilitychange', cancel)
  addEventListener('pagehide', cancel)
}
