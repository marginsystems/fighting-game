// The arenas one can choose from, and which of them stands there. The tabs that show them are in src/ui/arenas.js.
const places = new Map([['foundry', 'Foundry'], ['shrine', 'Shrine'], ['night-market', 'Night Market'], ['crossing', 'The Crossing']])
export const ARENAS = [...places].map(([id, name]) => ({ id, name }))
// as in "The Shrine is on the way"
export const arenaName = id => places.get(id).replace(/^(?!The )/, 'The ')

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

// Called with the arena that actually stands there.
export function mountChoice(stage) { mounted = stage }

// The address of the game with this arena in it. The first one needs no word.
export function address(id, href = globalThis.location?.href) {
  const url = new URL(href)
  if (id === 'foundry') url.searchParams.delete('stage')
  else url.searchParams.set('stage', id)
  return url.href
}

// The address follows an arena that has changed without a new start, so a
// reload brings the same one back. A page that may not write its address
// (a game inside a closed frame) goes there when it is loaded again.
let kept = null
export function remember(id, page = globalThis) {
  const url = address(id, page.location.href)
  kept = null
  if (url === page.location.href) return
  try { page.history.replaceState(page.history.state, '', url) } catch { kept = url }
}
export function reload(page = globalThis) {
  if (kept) page.location.replace(kept)
  else page.location.reload()
}
