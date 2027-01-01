const places = new Map([
  ['foundry', 'Foundry'],
  ['shrine', 'Shrine'],
  ['night-market', 'Night Market'],
  ['crossing', 'The Crossing'],
])
export const ARENAS = [...places].map(([id, name]) => ({ id, name }))
export const arenaName = (id: string | null): string =>
  (places.get(id ?? 'foundry') ?? 'Foundry').replace(/^(?!The )/, 'The ')

export const arenaOnly = (place: string): boolean => place === 'night-market' || place === 'crossing'
export const needsMachine = (id: string): boolean => id === 'gears' || id === 'furnace' || id === 'breaker'

export function stageChoice(search = globalThis.location?.search): string {
  const requested = new URLSearchParams(search).get('stage')
  return requested && places.has(requested) ? requested : 'foundry'
}

let mounted: string | null
export const activeStage = (): string => mounted ?? stageChoice()

export function mountChoice(stage: string | null): void {
  mounted = stage
}

export function address(id: string, href = globalThis.location?.href): string {
  const url = new URL(href)
  if (id === 'foundry') url.searchParams.delete('stage')
  else url.searchParams.set('stage', id)
  return url.href
}

let kept: string | null = null
interface StagePage {
  location: Pick<Location, 'href' | 'reload' | 'replace'>
  history: { state: unknown; replaceState(state: unknown, title: string, url: string): void }
}
export function remember(id: string, page: StagePage = globalThis): void {
  const url = address(id, page.location.href)
  kept = null
  if (url === page.location.href) return
  try {
    page.history.replaceState(page.history.state, '', url)
  } catch {
    kept = url
  }
}
export function reload(page: Pick<StagePage, 'location'> = globalThis): void {
  if (kept) page.location.replace(kept)
  else page.location.reload()
}
