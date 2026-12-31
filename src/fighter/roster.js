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
// lost: whether the graphics card is away right now (forget)
export function pairLoader(cast, load, swap, ready = null, settle = 250, { keep = 0, most = Infinity, fetch = null, ahead = true, hurry = () => {}, lost = null } = {}) {
  let current = null          // { ids, jobs: [{ id, actor, failed, used, fit }], answer }. used: settles when nobody makes this body ready any more, fit: it can be shown
  let spare = [], early = null, wishes = [], round = [], working = false, closed = false, held = false, waits = [], places = keep          // jobs that nobody asks for now, the one that is made ahead, who else may be wanted soon
  let awaited = null; const wait = (mine) => { if (!mine !== !awaited) hurry(!!mine); awaited = mine }
  // A browser may take the graphics card away and give it back empty, an iPhone does it when memory runs short. What was painted on it is gone then, and a body is made of such pictures: it turns black or is not drawn at all.
  // card: how often that has happened. Whoever was made for an earlier one is made again
  // aside: a choice that was loaded and not used yet when its card went
  let card = 0, show = null, aside = null; const born = new WeakMap(), worn = (h) => (born.get(h) || 0) !== card, good = (j) => !j.failed && j.card === card
  const job = (id) => { const at = card, j = { id, card: at, actor: (async () => { const h = await load(id); born.set(h, at); return h })(), failed: false }; j.actor.catch(() => { j.failed = true }); return j }
  const end = (j) => { j.actor.then(async (h) => { await j.used; h.body.dispose() }, () => {}) }
  // the oldest go first, and a second body of the same fighter before anybody else
  const trim = (room = places) => { while (spare.length > Math.max(0, room)) { const twin = spare.findIndex((j, i) => spare.some((k, n) => n > i && k.id === j.id)); end(spare.splice(Math.max(0, twin), 1)[0]) } }
  const rest = (jobs) => { for (const j of jobs) if (closed || !places || !good(j)) end(j); else spare.push(j); trim() }
  function cancel() {
    aside = null; if (!current) return
    const { jobs, over } = current; current = null; over?.(); wait(null); rest(jobs)
  }

  const preparePair = (ids) => { aside = null; return pick(ids) }
  function pick(ids, quiet = false) {
    if (!Array.isArray(ids) || ids.length !== 2 || !ROSTER.includes(ids[0]) || !ROSTER.includes(ids[1])) { cancel(); return Promise.reject(new RangeError('Invalid fighter pair')) }
    if (current && ids.every((id, i) => id === current.ids[i])) { current.quiet = false; return current.answer }          // looked at before and picked now: it is on its way already
    const old = current, mine = current = { ids: ids.slice(), jobs: [], answer: null, go: null, quiet }
    old?.over?.(); return mine.answer = made(mine, old)
  }

  const made = (mine, old) => { wait(mine); return bring(mine, old).finally(() => { if (awaited === mine) wait(null) }) }          // a choice that has been given up may still load for a long time, nobody waits for it
  async function bring(mine, old) {
    while (!(mine.go = await attempt(mine, old))) old = { jobs: mine.jobs.splice(0) }
    return () => { if (mine.go) return mine.go(); if (current === mine) cancel(); else if (aside === mine) aside = null; return false }          // it is made once more after a lost card, and not there yet
  }

  // gives nothing when the card went away in the middle of it
  async function attempt(mine, old) {
    const { ids, jobs } = mine, at = card, away = new Promise((go) => { mine.again = go }), past = cast.filter(worn), stock = cast.filter((h) => !worn(h)), left = old ? old.jobs.filter(good) : [], cut = () => current === mine && card !== at
    if (old) for (const j of old.jobs) if (!j.failed && !good(j)) end(j)
    try {
      // who stands there stays, who was on the way for the choice before comes along, and so does everybody who waits unseen
      const seats = ids.map((id) => { const at = stock.findIndex((h) => h.id === id); return at >= 0 ? stock.splice(at, 1)[0] : id })
      const take = (list, id) => { const at = list.findIndex((j) => j.id === id && good(j)); return at < 0 ? null : list.splice(at, 1)[0] }
      const seat = seats.map((h) => {
        if (typeof h !== 'string') return null; let j = take(left, h) || take(spare, h); if (!j && early?.id === h && good(early)) { j = early; early = null; wake() } if (j) jobs.push(j); return j
      })
      rest(left)
      const missing = seats.filter((h, i) => typeof h === 'string' && !seat[i]).length; if (missing) trim(Math.min(places, most - cast.length - jobs.length - missing))
      if (old && missing) { await new Promise((go) => setTimeout(go, settle)); if (current !== mine) return () => false; if (cut()) return null }
      const pair = await Promise.race([away, Promise.all(seats.map((h, i) => {
        if (typeof h !== 'string') return h
        if (!seat[i]) jobs.push(seat[i] = job(h))
        return seat[i].actor
      }))]); if (cut()) return null; if (!pair) return () => false
      const made = pair.filter((h, i) => seat[i]), raw = seat.filter((j) => j && !j.fit)
      if (ready && current === mine && raw.length) {
        const run = ready(pair.filter((h, i) => raw.includes(seat[i])).map((h) => h.body), () => current === mine || (keep > 0 && !closed))
        for (const j of raw) { j.used = Promise.allSettled([j.used, run]); j.fit = run }          // a body that is given up meanwhile is thrown away afterwards, not under the hands of ready()
      }
      if (current === mine) await Promise.race([away, Promise.all(seat.map((j) => j?.fit))]); if (cut()) return null
      return () => {
        if (current !== mine) return false
        current = null
        if (pair.some((h, i) => h !== cast[i])) { const kept = closed ? [] : stock.slice(0, places); swap(pair, [...past, ...stock.filter((h) => !kept.includes(h))], made, kept); rest(kept.map((h) => ({ id: h.id, card: born.get(h) || 0, actor: Promise.resolve(h), failed: false, fit: true }))) }
        work(); return true
      }
    } catch (error) {
      if (current === mine && lost?.()) await Promise.race([away, new Promise((go) => { mine.over = go })])          // nobody can be made without a card. It goes on when there is one again, or when somebody else is chosen
      if (cut()) return null
      if (current === mine) cancel()
      throw error
    }
  }

  // The card is back and empty. shown(apply): puts the new ones in place of the old ones
  function forget(shown = null) {
    card++; show = shown; for (const j of spare.splice(0)) end(j); if (early) { end(early); early = null; wake() }
    if (current && !current.go) return current.again()
    if (current) { aside = current; current = null; aside.go = null; for (const j of aside.jobs.splice(0)) end(j) } renew()
  }
  // Those who stand there are made again, unless somebody else was chosen meanwhile. Then they go anyway, or they are asked for once more when that choice is over. The choice that waited to be used comes after them
  async function renew() {
    if (current || !cast.some(worn)) return
    try { const coming = pick(cast.map((h) => h.id), true), mine = current, apply = await coming; if (current === mine && mine.quiet) { if (show) show(apply); else apply() } } catch (e) { console.warn('the fighters stay without their pictures:', e) }
    if (aside && !current) { const mine = current = aside; aside = null; made(mine, null).catch((e) => console.warn('the next fighter does not come:', e)) }
  }

  const here = (id) => cast.some((h) => h.id === id) || spare.some((j) => j.id === id && good(j))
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
  return { preparePair, cancel() { cancel(); renew() }, forget, soon, thin, hold, waiting: () => spare.map((j) => j.id) }
}
