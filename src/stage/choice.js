const places = new Map([['foundry', 'Foundry'], ['shrine', 'Shrine'], ['night-market', 'Night Market'], ['crossing', 'The Crossing']])

// Picture and sound must agree on which finishers need a machine.
export const arenaOnly = place => place === 'night-market' || place === 'crossing'
export const needsMachine = id => id === 'gears' || id === 'furnace' || id === 'breaker'

export function stageChoice(search = globalThis.location?.search) {
  const requested = new URLSearchParams(search).get('stage')
  return places.has(requested) ? requested : 'foundry'
}

// The mixer starts after the world loads. A failed download keeps its URL
// for retry, so read the mounted stage before falling back to the request.
let mounted
export const activeStage = () => mounted ?? stageChoice()

// Select the arena that actually loaded. Keep a failed choice available for retry.
export function mountChoice(stage) {
  mounted = stage
  globalThis.window?.ready?.then(() => showChoice(stage), () => {})
}

function showChoice(stage) {
  const title = document.querySelector('#ui .screen.title')
  if (!title || title.querySelector('[data-stage-choice]')) return
  const nav = document.createElement('nav')
  nav.dataset.stageChoice = ''
  nav.className = 'tabs'
  const label = document.createElement('span')
  label.textContent = 'Stage'
  label.style.cssText = 'font:600 clamp(10px,1.25vmin,14px) Archivo,sans-serif;letter-spacing:.15em;text-transform:uppercase;color:var(--dim);padding:0 1.2em'
  const compact = title.clientWidth < 480
  if (!compact) nav.append(label)
  nav.setAttribute('aria-label', 'Arena')
  // Leave the menu and its cast title in place, clear of the sound switch at the bottom.
  nav.style.cssText = 'position:absolute;z-index:3;top:calc(12px + var(--safe-t));right:calc(14px + var(--safe-r));flex-wrap:nowrap;align-items:center;margin:0;gap:0;background:rgba(13,11,11,.85);border:1px solid rgba(240,231,204,.24)'
  for (const [id, name] of places) {
    const current = id === stage
    const item = document.createElement(current ? 'span' : 'a')
    item.className = 'tab'
    item.textContent = name
    item.style.cssText = 'display:flex;align-items:center;min-height:44px;font-size:clamp(15px,2.35vmin,28px);color:var(--bone);outline:revert;text-decoration:none;padding:0 clamp(5px,1.45vw,.8em);letter-spacing:.03em;border-left:1px solid #ffffff29'
    if (compact) item.style.cssText += ';font-size:clamp(11px,3.25vw,15px);padding:0 1.15vw'
    if (current) {
      item.setAttribute('aria-current', 'page')
      item.style.color = 'var(--hot)'
      item.style.boxShadow = 'inset 0 -2px var(--hot)'
      item.style.background = 'rgba(232,95,37,.11)'
      item.style.cursor = 'default'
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
  title.append(nav)
}
