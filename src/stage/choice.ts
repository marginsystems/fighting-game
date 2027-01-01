// @ts-nocheck
const places = new Map([
  ['foundry', 'Foundry'],
  ['shrine', 'Shrine'],
  ['night-market', 'Night Market'],
  ['crossing', 'The Crossing'],
])
export const ARENAS = [...places].map(([id, name]) => ({ id, name }))
export const arenaName = (id) => places.get(id).replace(/^(?!The )/, 'The ')

export const arenaOnly = (place) => place === 'night-market' || place === 'crossing'
export const needsMachine = (id) => id === 'gears' || id === 'furnace' || id === 'breaker'

export function stageChoice(search = globalThis.location?.search) {
  const requested = new URLSearchParams(search).get('stage')
  return places.has(requested) ? requested : 'foundry'
}

let mounted
export const activeStage = () => mounted ?? stageChoice()

export function mountChoice(stage) {
  mounted = stage
}

export function address(id, href = globalThis.location?.href) {
  const url = new URL(href)
  if (id === 'foundry') url.searchParams.delete('stage')
  else url.searchParams.set('stage', id)
  return url.href
}

let kept = null
export function remember(id, page = globalThis) {
  const url = address(id, page.location.href)
  kept = null
  if (url === page.location.href) return
  try {
    page.history.replaceState(page.history.state, '', url)
  } catch {
    kept = url
  }
}
export function reload(page = globalThis) {
  if (kept) page.location.replace(kept)
  else page.location.reload()
}
