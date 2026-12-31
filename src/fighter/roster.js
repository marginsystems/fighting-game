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
// ready(bodies, wanted, free): what newcomers need before they can be shown. Meanwhile the live pair goes on; wanted() turns false when somebody else was chosen, free() is waited for between two steps of somebody who is made ahead.
// settle: ms before a choice that replaces an unfinished one starts to load, so that running past four names does not load four fighters.
// keep: how many finished bodies may wait unseen. A body takes one to three seconds to make, so nobody who has been here is thrown away while there is room,
// and soon(ids) makes the ones who may be chosen next, one after the other, whenever nobody waits for a choice and nobody fights (hold). most: how many bodies may exist at the same time
// hurry(on): somebody waits for a choice. ahead: false for phones, soon(ids) only asks for the files of the next one then
export function pairLoader(cast, load, swap, ready = null, settle = 250, { keep = 0, most = Infinity, fetch = null, ahead = true, hurry = () => {} } = {}) {
  let current = null          // { ids, jobs: [{ id, actor, failed, used, fit }], answer }. used: settles when nobody makes this body ready any more, fit: it can be shown
  let spare = [], early = null, wishes = [], round = [], working = false, closed = false, held = false, waits = [], places = keep          // jobs that nobody asks for now, the one that is made ahead, who else may be wanted soon
  let awaited = null; const wait = (mine) => { if (!mine !== !awaited) hurry(!!mine); awaited = mine }
  const job = (id) => { const j = { id, actor: (async () => load(id))(), failed: false }; j.actor.catch(() => { j.failed = true }); return j }
  const end = (j) => { j.actor.then(async (h) => { await j.used; h.body.dispose() }, () => {}) }
  // the oldest go first, and a second body of the same fighter before anybody else
  const trim = (room = places) => { while (spare.length > Math.max(0, room)) { const twin = spare.findIndex((j, i) => spare.some((k, n) => n > i && k.id === j.id)); end(spare.splice(Math.max(0, twin), 1)[0]) } }
  const rest = (jobs) => { for (const j of jobs) if (closed || !places || j.failed) end(j); else spare.push(j); trim() }
  function cancel() {
    if (!current) return
    const { jobs } = current; current = null; wait(null); rest(jobs)
  }

  function preparePair(ids) {
    if (!Array.isArray(ids) || ids.length !== 2 || !ROSTER.includes(ids[0]) || !ROSTER.includes(ids[1])) { cancel(); return Promise.reject(new RangeError('Invalid fighter pair')) }
    if (current && ids.every((id, i) => id === current.ids[i])) return current.answer          // looked at before and picked now: it is on its way already
    const old = current, mine = current = { ids: ids.slice(), jobs: [], answer: null }
    wait(mine); return mine.answer = bring(mine, old).finally(() => { if (awaited === mine) wait(null) })          // a choice that has been given up may still load for a long time, nobody waits for it
  }

  async function bring(mine, old) {
    const { ids, jobs } = mine, stock = cast.slice(), left = old ? old.jobs.filter((j) => !j.failed) : []
    try {
      // who stands there stays, who was on the way for the choice before comes along, and so does everybody who waits unseen
      const seats = ids.map((id) => { const at = stock.findIndex((h) => h.id === id); return at >= 0 ? stock.splice(at, 1)[0] : id })
      const take = (list, id) => { const at = list.findIndex((j) => j.id === id && !j.failed); return at < 0 ? null : list.splice(at, 1)[0] }
      const seat = seats.map((h) => {
        if (typeof h !== 'string') return null; let j = take(left, h) || take(spare, h); if (!j && early?.id === h && !early.failed) { j = early; early = null; wake() } if (j) jobs.push(j); return j
      })
      rest(left)
      const missing = seats.filter((h, i) => typeof h === 'string' && !seat[i]).length; if (missing) trim(Math.min(places, most - cast.length - jobs.length - missing))
      if (old && missing) { await new Promise((go) => setTimeout(go, settle)); if (current !== mine) return () => false }
      const pair = await Promise.all(seats.map((h, i) => {
        if (typeof h !== 'string') return h
        if (!seat[i]) jobs.push(seat[i] = job(h))
        return seat[i].actor
      }))
      const made = pair.filter((h, i) => seat[i]), raw = seat.filter((j) => j && !j.fit)
      if (ready && current === mine && raw.length) {
        const run = ready(pair.filter((h, i) => raw.includes(seat[i])).map((h) => h.body), () => current === mine || (keep > 0 && !closed))
        for (const j of raw) { j.used = Promise.allSettled([j.used, run]); j.fit = run }          // a body that is given up meanwhile is thrown away afterwards, not under the hands of ready()
      }
      if (current === mine) await Promise.all(seat.map((j) => j?.fit))
      return () => {
        if (current !== mine) return false
        current = null
        if (pair.some((h, i) => h !== cast[i])) { const kept = closed ? [] : stock.slice(0, places); swap(pair, stock.filter((h) => !kept.includes(h)), made, kept); rest(kept.map((h) => ({ id: h.id, actor: Promise.resolve(h), failed: false, fit: true }))) }
        work(); return true
      }
    } catch (error) {
      if (current === mine) cancel()
      throw error
    }
  }

  const here = (id) => cast.some((h) => h.id === id) || spare.some((j) => j.id === id && !j.failed)
  function soon(ids) {
    if (closed) return; places = keep; if (!ahead) { const id = ids.find((id) => ROSTER.includes(id) && !here(id)); if (id) fetch?.(id); return }
    wishes = ids.filter((id, i) => ROSTER.includes(id) && ids.indexOf(id) === i && !cast.some((h) => h.id === id)).slice(0, keep); round = wishes.slice(); work()
  }
  async function work() {
    if (working) return; working = true
    try {
      while (wishes.length && !current && !closed && !held) {
        const id = wishes.shift(); if (here(id)) continue
        const full = Math.min(keep, most - cast.length) - 1; while (spare.length > full && spare.some((j) => !round.includes(j.id))) end(spare.splice(spare.findIndex((j) => !round.includes(j.id)), 1)[0]); if (spare.length > full) break
        const j = early = job(id), then = wishes.find((k) => !here(k)); if (then) fetch?.(then)          // the files of the next one come meanwhile
        try {
          const h = await j.actor; await free(j)
          if (early === j && ready) { const run = ready([h.body], () => !closed, () => free(j)); j.used = Promise.allSettled([run]); j.fit = run; await run }
        } catch { if (early === j) early = null; continue }          // whoever is really wanted is asked for once more, and then the player is told
        if (early === j) { early = null; j.fit = true; rest([j]) }
      }
    } finally { working = false }
  }
  // on: somebody fights. Making a body takes the card from the picture, on a slow machine .2 to .5 s at a time, so nobody is made ahead until the fight is over. Whoever is chosen comes at once all the same
  // free(job): waits as long as somebody fights and nobody has asked for this one
  function hold(on) { if (held === !!on) return; held = !!on; if (held) return; wake(); work() }
  function wake() { for (const go of waits.splice(0)) go() }
  async function free(j) { while (held && !closed && early === j) await new Promise((go) => waits.push(go)) }
  // room: how many may go on waiting until the next soon(). Without a number: the ring is closed
  function thin(room = -1) { wishes = []; places = Math.max(0, room); if (room < 0) { closed = true; hold(false); if (early) end(early); early = null; cancel() } trim() }
  return { preparePair, cancel, soon, thin, hold, waiting: () => spare.map((j) => j.id) }
}
