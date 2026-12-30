import { STYLE } from '../sim/moves.js'

// A roster ID selects the body, the takes and the numbers. Sounds, scenes and finishers key off the style.
export const ROSTER = Object.freeze(Object.keys(STYLE))
export function styleOf(id) {
  if (!Object.hasOwn(STYLE, id)) throw new RangeError('Unknown fighter')
  return STYLE[id]
}

export function installedRoster(manifest) {
  return ROSTER.filter((id) => id === 'ranger' || styleOf(id) === id || manifest?.fighters?.[id]?.file)
}

// Keep the live pair intact until both fighters are ready. A body may move to
// the other side, but a mirror match needs two independent rigs and materials.
// ready(bodies, wanted): what newcomers need before they can be shown. Meanwhile the live pair goes on; wanted() turns false when somebody else was chosen.
// settle: ms before a choice that replaces an unfinished one starts to load, so that running past four names does not load four fighters.
export function pairLoader(cast, load, swap, ready = null, settle = 250) {
  let current = null          // { ids, jobs: [{ id, actor, failed, used }], answer }. used: settles when nobody makes this body ready any more
  const drop = (jobs) => { for (const j of jobs) j.actor.then(async (h) => { await j.used; h.body.dispose() }, () => {}) }
  function cancel() {
    if (!current) return
    const { jobs } = current; current = null; drop(jobs)
  }

  function preparePair(ids) {
    if (!Array.isArray(ids) || ids.length !== 2 || !ROSTER.includes(ids[0]) || !ROSTER.includes(ids[1])) { cancel(); return Promise.reject(new RangeError('Invalid fighter pair')) }
    if (current && ids.every((id, i) => id === current.ids[i])) return current.answer          // looked at before and picked now: it is on its way already
    const old = current, mine = current = { ids: ids.slice(), jobs: [], answer: null }
    return mine.answer = bring(mine, old)
  }

  async function bring(mine, old) {
    const { ids, jobs } = mine, stock = cast.slice(), left = old ? old.jobs.filter((j) => !j.failed) : []
    try {
      // who stands there stays, who was on the way for the choice before comes along
      const seats = ids.map((id) => { const at = stock.findIndex((h) => h.id === id); return at >= 0 ? stock.splice(at, 1)[0] : id })
      const seat = seats.map((h) => { if (typeof h !== 'string') return null; const at = left.findIndex((j) => j.id === h); if (at < 0) return null; const [j] = left.splice(at, 1); jobs.push(j); return j })
      drop(left)
      if (old && seats.some((h, i) => typeof h === 'string' && !seat[i])) { await new Promise((go) => setTimeout(go, settle)); if (current !== mine) return () => false }
      const pair = await Promise.all(seats.map((h, i) => {
        if (typeof h !== 'string') return h
        if (!seat[i]) { const j = seat[i] = { id: h, actor: (async () => load(h))(), failed: false }; j.actor.catch(() => { j.failed = true }); jobs.push(j) }
        return seat[i].actor
      }))
      const made = pair.filter((h, i) => seat[i])
      if (ready && current === mine && made.length) {
        const run = ready(made.map((h) => h.body), () => current === mine)
        for (const j of jobs) j.used = Promise.allSettled([j.used, run])          // a body that is given up meanwhile is thrown away afterwards, not under the hands of ready()
        await run
      }
      return () => {
        if (current !== mine) return false
        current = null
        if (pair.some((h, i) => h !== cast[i])) swap(pair, stock, made)
        return true
      }
    } catch (error) {
      if (current === mine) cancel()
      throw error
    }
  }
  return { preparePair, cancel }
}
