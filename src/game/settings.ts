// @ts-nocheck
import { ROSTER } from '../fighter/roster.ts'
export const DEFAULTS = {
  sound: true,
  master: 0.9,
  music: 1,
  effects: 1,
  voices: 1,
  blood: true,
  camera: 1,
  rate: false,
  quality: 'auto',
  rumble: true,
  hints: true,
}
const QUALITY = ['auto', 'full', 'light'],
  KEEP = 'last-rites',
  VERSION = 1

const good = (key, v) => {
  const d = DEFAULTS[key]
  if (typeof v !== typeof d) return d
  if (typeof d === 'number') return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d
  return key === 'quality' && !QUALITY.includes(v) ? d : v
}
const safe = (fn) => {
  try {
    return fn()
  } catch {
    return null
  }
}

export function createMemory(store = safe(() => globalThis.localStorage)) {
  const kept = safe(() => JSON.parse(store.getItem(KEEP))),
    old = kept && kept.v === VERSION ? kept : {},
    hears = new Set()
  const settings = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, good(k, old.settings?.[k])]))
  const whole = (n) => (Number.isInteger(n) && n >= 0 && n < 1e6 ? n : 0)
  const data = {
    best: whole(old.best),
    rung: whole(old.rung),
    fights: whole(old.fights),
    who: ROSTER.includes(old.who) ? old.who : 'sable',
    taught: Array.isArray(old.taught) ? old.taught.filter((x) => typeof x === 'string').slice(0, 20) : [],
  }
  data.skills = Array.isArray(old.skills)
    ? ['punish', 'space', 'air', 'confirm'].filter((id) => old.skills.includes(id))
    : []
  data.applied = data.skills.filter((id) => Array.isArray(old.applied) && old.applied.includes(id))
  const save = () => safe(() => store.setItem(KEEP, JSON.stringify({ v: VERSION, settings, ...data })))
  return {
    settings,
    data,
    save,
    get lasts() {
      save()
      return !!safe(() => store.getItem(KEEP))
    },
    set(key, value) {
      if (!(key in DEFAULTS)) return
      const v = good(key, value)
      if (v === settings[key]) return
      settings[key] = v
      save()
      for (const fn of hears) fn(key, v)
    },
    on(fn) {
      hears.add(fn)
      return () => hears.delete(fn)
    },
  }
}

const PLACE = 'last-rites-place',
  MODES = ['ladder', 'versus', 'training', 'online']
export function createBookmark(store = safe(() => globalThis.sessionStorage)) {
  const count = (n) => Number.isInteger(n) && n >= 0 && n < 1e6,
    two = (a, fits) => Array.isArray(a) && a.length === 2 && a.every(fits)
  const d = safe(() => JSON.parse(store.getItem(PLACE)))
  safe(() => store.removeItem(PLACE))
  const good_ =
    d &&
    MODES.includes(d.mode) &&
    two(d.pair, (id) => ROSTER.includes(id)) &&
    two(d.sets, count) &&
    (d.mode !== 'ladder' || (d.run && [d.run.rung, d.run.streak, d.run.falls].every(count)))
  const keep = (what) =>
    !!safe(() => {
      store.setItem(PLACE, JSON.stringify(what))
      return store.getItem(PLACE)
    })
  return {
    was: good_ ? d : null,
    keep,
    get works() {
      const ok = keep(0)
      safe(() => store.removeItem(PLACE))
      return ok
    },
  }
}
