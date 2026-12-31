// Another arena while the game goes on. The wish comes from the title, the new arena is built behind the one that stands there (src/view/world.js), and it melts in as soon as nobody fights and no scene plays.
import { activeStage, arenaName, arenaOnly, needsMachine, remember } from '../stage/choice.js'

const MACHINES = ['gears', 'furnace', 'breaker'].filter(needsMachine)
const safe = (fn) => { try { return fn() } catch (e) { console.warn('arenas', e) } }

// free(): whether it may come in right now. match(): the match that runs behind the menus
export function createArenas({ world, cinema, audio, ui, free, match, keep = remember, later = (ms, go) => { const t = setTimeout(go, ms); return () => clearTimeout(t) } }) {
  // machines: whether the finishers that need one have been prepared. The first arena can be one without them
  let here = activeStage(), wish = null, ready = null, busy = false, told = false, waits = [], machines = !arenaOnly(here)
  const show = (share = 0) => safe(() => ui.arena?.({ here, wish, share })), quiet = () => { if (told) { told = false; safe(() => ui.toast?.('', 0)) } }
  const over = () => { quiet(); for (const go of waits.splice(0)) go() }
  const drop = () => { const r = ready; ready = null; if (r) safe(() => r.stage.dispose()) }
  function off() { wish = null; drop(); show(); over() }

  function pick(id) {
    if (!world.arrive || id === (wish || here)) return
    if (id === here) return off()
    wish = id; drop(); show(.42); safe(() => audio.ahead?.(id)); if (!busy) bring()
  }
  // one at a time: whoever chooses twice gets the second one, and the first is given up on the way
  async function bring() {
    busy = true; let tries = 0
    while (wish && !ready) {
      const id = wish, mine = () => wish === id
      try {
        const stage = await world.arrive(id, mine, (k) => { if (mine()) show(Math.max(.42, k)) })
        if (stage) { if (mine()) ready = { id, stage }; else stage.dispose() }
      } catch (e) {
        if (!mine()) continue
        if (e?.again && tries++ < 3) { await new Promise((go) => later(700 * tries, go)); continue }          // the browser took the graphics card away meanwhile
        console.warn('the arena did not come', e); off(); safe(() => ui.toast?.(`${arenaName(id)} could not load. Try again.`, 3))
      }
    }
    busy = false
  }
  function enter() {
    const { id, stage } = ready; ready = null; safe(() => cinema.settle?.()); world.enter(stage, id); here = id; wish = null
    safe(() => audio.arena?.(id)); safe(() => keep(id)); show(1)
    if (!machines && !arenaOnly(id) && !world.hasMage) { machines = true; const { ahead } = world, m = match(); if (m && ahead && world.sketch) safe(() => ahead.dry(() => cinema.warm?.(m, () => { world.update(m, 1, 1, 1 / 60, 1 / 60, cinema.over); world.sketch() }, MACHINES))) }
    over()
  }
  return {
    pick, show, get here() { return here }, get wish() { return wish },
    update() { if (ready && free()) enter() },
    // before a fight: nothing when no arena is on its way, otherwise a promise. One that takes too long is given up, and the fight begins where one is
    settled(seconds = 25) {
      if (!wish) return null; told = true; safe(() => ui.toast?.(`${arenaName(wish)} is on the way`, seconds + 5)); const stop = later(seconds * 1000, off)
      return new Promise((go) => waits.push(go)).then(stop)
    },
  }
}
