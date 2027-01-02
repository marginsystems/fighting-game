import type { SearchSign } from '../ui/contracts.ts'
import type { FlowState } from './flow-state.ts'

const NOTICE = 3000,
  SETTLE = 600,
  FIRST = 0.5,
  LONGEST = 8,
  TWICE = 2

interface SearchOptions {
  state: FlowState
  dial: () => void
  now?: () => number
}

interface Search {
  start(): void
  host(): void
  stop(): void
  hide(): void
  wake(): boolean
  waiting(): void
  ended(code?: string): boolean
  found(name: string): Promise<void>
  settled(): void
  readonly fresh: boolean
  update(real: number): void
  sign(): SearchSign | null
}

export function createSearch({ state, dial, now = () => performance.now() }: SearchOptions): Search {
  let began = 0,
    wait = 0,
    tries = 0,
    away = false,
    lost = false,
    rival = '',
    enters = 0
  const begin = () => {
    wait = tries = 0
    away = lost = false
    dial()
  }
  const drop = () => {
    wait = 0
    state.seek?.close()
    state.seek = null
  }
  return {
    start() {
      state.searching = true
      began = now()
      begin()
    },
    host() {
      state.searching = true
      began = now()
      wait = tries = 0
      away = lost = false
    },
    stop() {
      state.searching = away = false
      state.room = ''
      drop()
    },
    hide() {
      if (!state.searching) return
      away = true
      drop()
    },
    wake() {
      const held = away
      if (state.searching && (away || wait > 0)) begin()
      return held && state.searching
    },
    waiting() {
      tries = 0
      lost = false
    },
    ended(code) {
      state.seek = null
      if (state.room || code === 'version' || (code === 'busy' && tries >= TWICE)) {
        state.searching = false
        state.room = ''
        return false
      }
      lost = code !== 'timeout'
      wait = code === 'timeout' ? 0.05 : Math.min(LONGEST, FIRST * 1.8 ** tries++)
      return true
    },
    found(name) {
      state.searching = false
      state.room = ''
      rival = name
      enters = now() + NOTICE
      return new Promise<void>((go) => setTimeout(go, NOTICE))
    },
    settled() {
      rival = ''
    },
    get fresh() {
      return now() - began < SETTLE
    },
    update(real) {
      if (wait > 0 && (wait -= real) <= 0) {
        wait = 0
        dial()
      }
    },
    sign() {
      if (rival) return { what: 'found', name: rival, seconds: Math.max(1, Math.ceil((enters - now()) / 1000)) }
      if (!state.searching || away) return null
      return {
        what: state.room ? 'room' : lost ? 'lost' : 'search',
        name: '',
        seconds: Math.floor((now() - began) / 1000),
      }
    },
  }
}
