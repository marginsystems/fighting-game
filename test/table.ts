import assert from 'node:assert/strict'
import { createEvents } from '../src/events.ts'
import { createGame } from '../src/game/game.ts'
import { createMemory } from '../src/game/settings.ts'
import { createShots } from '../src/game/shots.ts'
import { createInput } from '../src/game/input.ts'
import { silentWorld, silentUI } from '../dev/audio/silent.ts'
import type { GameOptions, GameWorld, GameUI, GameAudio } from '../src/game/contracts.ts'
import type {
  Coach,
  FinisherOptions,
  FloorDisplay,
  HudState,
  Lobby,
  Pause,
  Result,
  School,
  Selection,
  TrainingFrame,
  UIConfig,
} from '../src/ui/contracts.ts'
import type { Finisher } from '../src/sim/types.ts'
import type { Director } from '../src/view/camera.ts'

export type StorageMap = Record<string, string>
export interface TableOptions extends Partial<GameOptions> {
  screens?: boolean
  camera?: boolean
  kept?: StorageMap
  touch?: boolean
  roster?: string[]
}

interface Sent {
  title: { best?: number }
  select: Selection
  pause: Pause
  versus?: Parameters<GameUI['versus']>
  result?: Partial<Result>
  school?: School
  coach?: Coach | null
  opponent?: 'idle' | 'ready' | 'search' | 'room'
  lobby?: Lobby
}

interface TestUI extends GameUI {
  open: string | null
  text: string
  knows: Partial<UIConfig>
  bars?: boolean
  last?: HudState
  offer?: ({ list: Finisher[] } & FinisherOptions) | null
  wide?: boolean
  toasted?: string
  numbers?: boolean | TrainingFrame
  finishers: NonNullable<GameUI['finishers']>
  typed?: [string, number, boolean] | null
  signs?: FloorDisplay | null
}

interface TestWorld extends GameWorld {
  resets: number
  sized?: [number, number, number?]
  me?: Parameters<GameWorld['wander']>[1]
}

interface TestAudio extends GameAudio {
  setMuted: NonNullable<GameAudio['setMuted']>
  muted: boolean
  songs: (string | null | undefined)[]
  loud: Record<string, number>
  k?: number
}

export function table({
  screens = true,
  camera = false,
  kept = {},
  touch = false,
  roster,
  ...more
}: TableOptions = {}): Table {
  const target = new EventTarget(),
    page = Object.assign(new EventTarget(), {
      hidden: false,
      listeners: {
        visibilitychange: [
          () => {
            page.dispatchEvent(new Event('visibilitychange'))
          },
        ],
      },
    })
  const store = {
      getItem: (k: string) => kept[k] ?? null,
      setItem: (k: string, v: string) => {
        kept[k] = v
      },
    },
    events = createEvents(),
    seen: string[] = [],
    said: string[] = [],
    sent: Sent = { title: {}, select: {}, pause: {} },
    shot: Parameters<Director['play']>[1][] = []
  const ui: TestUI = {
    ...silentUI(),
    text: '',
    knows: {},
    hud: {
      show(v) {
        ui.bars = v
      },
      set(d) {
        ui.last = d
      },
      combo() {},
    },
    call(name) {
      said.push(name)
      return Promise.resolve()
    },
    prompt(text) {
      ui.text = text
      return Promise.resolve()
    },
    letterbox(v) {
      ui.wide = v
      return Promise.resolve()
    },
    toast(t) {
      ui.toasted = t
      return Promise.resolve()
    },
    set(v) {
      Object.assign(ui.knows, v)
    },
    training(d) {
      ui.numbers = d
    },
    finishers: Object.assign(
      (list?: Finisher[], options?: FinisherOptions) => {
        ui.offer = list?.length ? { list, ...options } : null
        return Promise.resolve()
      },
      {
        step(id: string, n: number, done = false) {
          ui.typed = [id, n, done]
        },
        remaining() {},
      },
    ),
  }
  if (screens) {
    const open = (name: string) => {
      ui.open = name
      seen.push(name)
    }
    ui.title = (data = {}) => {
      open('title')
      sent.title = data
    }
    ui.select = (data = {}) => {
      open('select')
      sent.select = data
    }
    ui.pause = (data = {}) => {
      open('pause')
      sent.pause = data
    }
    ui.result = (data) => {
      open('result')
      sent.result = data
    }
    ui.versus = Object.assign(
      (...d: Parameters<GameUI['versus']>) => {
        ui.open = null
        seen.push('versus')
        sent.versus = d
        return Promise.resolve(true)
      },
      { skip() {} },
    )
    ui.close = () => {
      ui.open = null
      return Promise.resolve()
    }
  }
  const world: TestWorld = {
    ...silentWorld(['sable', 'mako']),
    roster,
    recorded: undefined,
    resets: 0,
    size(w, h, r) {
      world.sized = [w, h, r]
    },
    reset(m) {
      world.resets++
      if (camera) world.director.reset(...m.f)
    },
    update(m, _a, _df, _dt, real) {
      return camera ? world.director.update(real, ...m.f) : world.director.now
    },
    wander(m, me, _a, _df, _dt, real) {
      if (camera) world.director.update(real, ...m.f)
      else world.me = { ...me }
    },
  }
  const shots = createShots((more.world ?? world).director)
  if (!camera) {
    shots.whip = (change) => change()
    const d = world.director
    d.play = (_keys, base) => {
      shot.push(base)
      return { t: 0, blend: 0, look: () => d.now }
    }
    d.blow = d.quake = d.stop = () => {}
    d.toScreen = () => [0, 0]
  }
  const audio: TestAudio = {
      songs: [],
      music(n) {
        audio.songs.push(n)
      },
      slow(k) {
        audio.k = k
      },
      volume(kind, v) {
        audio.loud[kind] = v
      },
      setMuted(v) {
        audio.muted = v
      },
      muted: false,
      loud: {},
    },
    memory = createMemory(store),
    input = createInput(target, { store, pads: () => [], page, touch })
  const g = createGame({ world, ui, audio, events, input, memory, page, shots, cinema: null, ...more }),
    key = (code: string, down = true) => {
      const e = new Event(down ? 'keydown' : 'keyup', { cancelable: true })
      target.dispatchEvent(Object.assign(e, { code, key: code, repeat: false }))
    }
  const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) g.tick(1 / 60)
    },
    until = (fn: () => unknown, most = 60) => {
      for (let i = 0; i < most * 60; i++) {
        if (fn()) return i / 60
        g.tick(1 / 60)
      }
      assert.fail('it never happened: ' + fn.toString())
    }
  const soon = () => new Promise<void>((r) => setImmediate(r)),
    win = (side = 0) => {
      until(() => g.match.phase === 'fight')
      g.match.f[1 - side].hp = 1
      g.match.f[1 - side].x = g.match.f[side].x + g.match.f[side].face * 0.7
      g.match.f[1 - side].safe = 0
    }
  const enter = async (mode = 'ladder', p1 = 'sable') => {
    if (mode === 'online') memory.data.who = p1
    g.start()
    g.act('play', { mode })
    g.act('pick', { p1, p2: p1 === 'sable' ? 'mako' : 'sable', mode })
    await soon()
  }
  const friend = async (p1: string) => {
    await enter('online', p1)
    until(() => g.flow.place === 'fight')
    g.act('pause')
    g.act('friend')
    await soon()
  }
  return {
    enter,
    friend,
    g,
    ui,
    audio,
    world,
    events,
    memory,
    input,
    seen,
    said,
    sent,
    shot,
    key,
    run,
    until,
    soon,
    win,
    page,
    kept,
    tap: (code: string) => {
      key(code)
      run(0.05)
      key(code, false)
    },
  }
}

export interface Table {
  enter: (mode?: string, p1?: string) => Promise<void>
  friend: (p1: string) => Promise<void>
  g: ReturnType<typeof createGame>
  ui: TestUI
  audio: TestAudio
  world: TestWorld
  events: ReturnType<typeof createEvents>
  memory: ReturnType<typeof createMemory>
  input: ReturnType<typeof createInput>
  seen: string[]
  said: string[]
  sent: Sent
  shot: Parameters<Director['play']>[1][]
  key: (code: string, down?: boolean) => void
  run: (seconds: number) => void
  until: (fn: () => unknown, most?: number) => number
  soon: () => Promise<void>
  win: (side?: number) => void
  page: EventTarget & { hidden: boolean; listeners: { visibilitychange: (() => void)[] } }
  kept: StorageMap
  tap: (code: string) => void
}
