// Keep the preview URL live. Enable the menu only after the owner approves the films.
const APPROVED = false

export function stageChoice(search = globalThis.location?.search) {
  const stage = new URLSearchParams(search).get('stage') === 'shrine' ? 'shrine' : 'foundry'
  if (APPROVED) globalThis.window?.ready?.then(() => showChoice(stage))
  return stage
}

function showChoice(stage) {
  const menu = document.querySelector('#ui .screen.title .menu')
  if (!menu || menu.querySelector('[data-stage-choice]')) return
  const nav = document.createElement('nav')
  nav.dataset.stageChoice = ''
  nav.className = 'tabs'
  nav.setAttribute('aria-label', 'Arena')
  // Leave the menu and its cast title in place, clear of the sound switch at the bottom.
  nav.style.cssText = 'position:fixed;top:calc(1em + var(--safe-t));right:calc(1em + var(--safe-r));margin:0;background:rgba(8,8,8,.8)'
  for (const [id, name] of [['foundry', 'Foundry'], ['shrine', 'Shrine']]) {
    const current = id === stage
    const item = document.createElement(current ? 'span' : 'a')
    item.className = 'tab'
    item.textContent = name
    item.style.cssText = 'display:flex;align-items:center;min-height:44px;font-size:1.4em;color:var(--bone);outline:revert'
    if (current) {
      item.setAttribute('aria-current', 'page')
      item.style.color = 'var(--hot)'
    } else {
      const url = new URL(location.href)
      if (id === 'foundry') url.searchParams.delete('stage')
      else url.searchParams.set('stage', id)
      item.href = url.href
      // The title also listens for Enter and Space to start a fight.
      item.addEventListener('keydown', e => {
        if (!['Enter', 'NumpadEnter', 'Space'].includes(e.code)) return
        e.stopPropagation()
        if (e.repeat || e.code === 'Space') e.preventDefault()
        if (!e.repeat && e.code === 'Space') item.click()
      })
    }
    nav.append(item)
  }
  menu.append(nav)
}
