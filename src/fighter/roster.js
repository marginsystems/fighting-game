// A roster ID selects the body and takes. The combat rules key off the style.
export const ROSTER = Object.freeze(['sable', 'mako', 'vesper', 'flint'])
export function styleOf(id) {
  if (id === 'sable' || id === 'vesper') return 'sable'
  if (id === 'mako' || id === 'flint') return 'mako'
  throw new RangeError('Unknown fighter')
}

export function installedRoster(manifest) {
  return ROSTER.filter((id) => styleOf(id) === id || manifest?.fighters?.[id]?.file)
}

// Keep the live pair intact until both fighters are ready. A body may move to
// the other side, but a mirror match needs two independent rigs and materials.
export function pairLoader(cast, load, swap) {
  let current = null
  function cancel() {
    if (!current) return
    for (const h of current) h.body.dispose()
    current = null
  }

  async function preparePair(ids) {
    cancel()
    if (!Array.isArray(ids) || ids.length !== 2 || !ROSTER.includes(ids[0]) || !ROSTER.includes(ids[1])) throw new RangeError('Invalid fighter pair')
    const made = current = [], stock = cast.slice()
    try {
      const pair = await Promise.all(ids.map(async (id) => {
        const available = stock.findIndex((h) => h.id === id)
        if (available >= 0) return stock.splice(available, 1)[0]
        const actor = await load(id)
        if (current === made) made.push(actor)
        else actor.body.dispose()
        return actor
      }))
      return () => {
        if (current !== made) return false
        current = null
        if (pair.some((h, i) => h !== cast[i])) swap(pair, stock, made)
        return true
      }
    } catch (error) {
      if (current === made) cancel()
      throw error
    }
  }
  return { preparePair, cancel }
}
