import { ROSTER } from '../fighter/roster.ts'
import { clamp } from '../math.ts'
import { practiceFrom } from './practice.ts'
import { comboId } from './drills.ts'
import { STRINGS } from '../sim/frames.ts'
import { finite, isList, isRecord, readStored, safe } from '../data.ts'
import type { SaveStore } from '../data.ts'
import { LESSON_IDS } from './lessons.ts'

export type Quality = 'auto' | 'full' | 'light'

export interface Settings {
  sound: boolean
  master: number
  music: number
  effects: number
  voices: number
  blood: boolean
  camera: number
  rate: boolean
  quality: Quality
  rumble: boolean
  hints: boolean
}
export type Setting = keyof Settings
type Listener = (key: Setting, value: Settings[Setting]) => void

export const DEFAULTS: Settings = {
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
const KEEP = 'last-rites',
  VERSION = 1

const setting = (key: string): key is Setting => Object.hasOwn(DEFAULTS, key)
const count = (n: unknown): n is number => finite(n) && Number.isInteger(n) && n >= 0 && n < 1e6
const fighter = (id: unknown): id is string => typeof id === 'string' && ROSTER.includes(id)

function valid<K extends Setting>(key: K, value: unknown): value is Settings[K] {
  if (key === 'quality') return value === 'auto' || value === 'full' || value === 'light'
  return typeof DEFAULTS[key] === 'number' ? finite(value) : typeof value === 'boolean'
}

function assign<K extends Setting>(settings: Settings, key: K, value: unknown) {
  const clean = finite(value) ? clamp(value) : value
  const next = valid(key, clean) ? clean : DEFAULTS[key]
  if (next === settings[key]) return false
  settings[key] = next
  return true
}

function progress(old: Record<string, unknown>) {
  const learned = isList(old.skills) ? old.skills : [],
    applied = isList(old.applied) ? old.applied : [],
    skills = LESSON_IDS.filter((id) => learned.includes(id))
  return {
    best: count(old.best) ? old.best : 0,
    rung: count(old.rung) ? old.rung : 0,
    fights: count(old.fights) ? old.fights : 0,
    who: fighter(old.who) ? old.who : 'sable',
    taught: isList(old.taught) ? old.taught.filter((x) => typeof x === 'string').slice(0, 20) : [],
    training: practiceFrom(old.training),
    combos: Object.entries(STRINGS)
      .flatMap(([who, routes]) => routes.map((_, i) => comboId(who, i)))
      .filter((id) => isList(old.combos) && old.combos.includes(id)),
    skills,
    applied: skills.filter((id) => applied.includes(id)),
  }
}

export interface Memory {
  settings: Settings
  data: ReturnType<typeof progress>
  save(): void
  readonly lasts: boolean
  set(key: string, value: Settings[Setting]): void
  on(fn: Listener): () => boolean
}

export function createMemory(store: SaveStore | null = safe(() => globalThis.localStorage)): Memory {
  const kept = readStored(store, KEEP),
    old = kept?.v === VERSION ? kept : {},
    hears = new Set<Listener>(),
    settings = { ...DEFAULTS },
    data = progress(old)
  if (isRecord(old.settings)) {
    for (const key in DEFAULTS) if (setting(key)) assign(settings, key, old.settings[key])
  }
  const save = () => safe(() => store?.setItem(KEEP, JSON.stringify({ v: VERSION, settings, ...data })))
  return {
    settings,
    data,
    save,
    get lasts() {
      save()
      return !!safe(() => store?.getItem(KEEP))
    },
    set(key, value) {
      if (!setting(key) || !assign(settings, key, value)) return
      save()
      for (const fn of hears) fn(key, settings[key])
    },
    on(fn) {
      hears.add(fn)
      return () => hears.delete(fn)
    },
  }
}

const PLACE = 'last-rites-place'
type PlaceStore = SaveStore & Pick<Storage, 'removeItem'>
interface SavedRun {
  rung: number
  streak: number
  falls: number
}
interface Place {
  mode: string
  pair: string[]
  sets: number[]
  run: SavedRun | null
}
export type ReturnPlace = Place &
  ({ mode: 'ladder'; run: SavedRun } | { mode: 'versus' | 'training' | 'online'; run: null })

export interface Bookmark {
  readonly was: ReturnPlace | null
  keep(what: Place): boolean
  readonly works: boolean
}

function restore(saved: Record<string, unknown> | null): ReturnPlace | null {
  if (!saved) return null
  const { mode, pair, sets, run } = saved
  if (!isList(pair) || pair.length !== 2 || !pair.every(fighter)) return null
  if (!isList(sets) || sets.length !== 2 || !sets.every(count)) return null
  if (mode === 'versus' || mode === 'training' || mode === 'online') return { mode, pair, sets, run: null }
  if (mode !== 'ladder' || !isRecord(run)) return null
  const { rung, streak, falls } = run
  if (!count(rung) || !count(streak) || !count(falls)) return null
  return { mode, pair, sets, run: { rung, streak, falls } }
}

export function createBookmark(store: PlaceStore | null = safe(() => globalThis.sessionStorage)): Bookmark {
  const was = restore(readStored(store, PLACE))
  const clear = () => safe(() => store?.removeItem(PLACE))
  clear()
  const keep = (what: 0 | Place) =>
    !!safe(() => {
      store?.setItem(PLACE, JSON.stringify(what))
      return store?.getItem(PLACE)
    })
  return {
    was,
    keep,
    get works() {
      const ok = keep(0)
      clear()
      return ok
    },
  }
}
