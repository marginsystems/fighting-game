// What the player likes: sound, blood, camera, picture. Kept in this browser and checked when it is read, so a broken memory never breaks the game.
import { ROSTER } from '../fighter/roster.js'
export const DEFAULTS = {
  sound: true, master: .9, music: 1, effects: 1, voices: 1,      // volumes 0 to 1
  blood: true, camera: 1,                                        // camera: how much it moves with a blow, 0 to 1
  quality: 'auto',                                               // auto: as large as the machine holds at 60 pictures a second. full: always the whole picture. light: the version phones get, for a computer with a weak graphics chip. Only the player chooses it, and it needs a new start
  rumble: true, hints: true,
}
const QUALITY = ['auto', 'full', 'light'], KEEP = 'last-rites', VERSION = 1

const good = (key, v) => {
  const d = DEFAULTS[key]; if (typeof v !== typeof d) return d
  if (typeof d === 'number') return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d
  return key === 'quality' && !QUALITY.includes(v) ? d : v
}
const safe = (fn) => { try { return fn() } catch { return null } }

/* one small memory for the whole game: settings, how far the ladder went, what was taught.
   store: something like localStorage. It may be missing or full, then things are kept until the page closes */
export function createMemory(store = safe(() => globalThis.localStorage)) {
  const kept = safe(() => JSON.parse(store.getItem(KEEP))), old = kept && kept.v === VERSION ? kept : {}, hears = new Set()
  const settings = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, good(k, old.settings?.[k])]))
  const whole = (n) => (Number.isInteger(n) && n >= 0 && n < 1e6 ? n : 0)
  const data = { best: whole(old.best), rung: whole(old.rung), fights: whole(old.fights), who: ROSTER.includes(old.who) ? old.who : 'sable', taught: Array.isArray(old.taught) ? old.taught.filter((x) => typeof x === 'string').slice(0, 20) : [] }
  const save = () => safe(() => store.setItem(KEEP, JSON.stringify({ v: VERSION, settings, ...data })))
  return {
    settings, data, save,
    set(key, value) { if (!(key in DEFAULTS)) return; const v = good(key, value); if (v === settings[key]) return; settings[key] = v; save(); for (const fn of hears) fn(key, v) },
    on(fn) { hears.add(fn); return () => hears.delete(fn) },
  }
}
