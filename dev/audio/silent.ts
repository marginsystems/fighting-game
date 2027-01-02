import type { GameAudio, GameInput, GameUI, GameWorld } from '../../src/game/contracts.ts'
import type { TapeData } from '../../src/game/replay.ts'
import type { Events } from '../../src/events.ts'
import type { Match } from '../../src/sim/match.ts'
import type { Vec3 } from '../../src/math.ts'
import { Group, Scene, Vector3 } from 'three'
import { createGame, type Game } from '../../src/game/game.ts'
import { DEFAULT_KEYS } from '../../src/game/keys.ts'
import { Director } from '../../src/view/camera.ts'
import { add, rot } from '../../src/math.ts'
import { Animator } from '../../src/anim/animator.ts'
import { choose } from '../../src/anim/choose.ts'
import * as MAKO from '../../src/anim/mako.ts'
import * as SABLE from '../../src/anim/sable.ts'
import { skeleton as mako } from '../../src/fighter/mako/skeleton.ts'
import { skeleton as sable } from '../../src/fighter/sable/skeleton.ts'

const hammer = import.meta.env ? (await import('../../src/stage/hammer.ts')).createHammer : null,
  layout = import.meta.env
    ? (await import('../../src/stage/layout.json', { with: { type: 'json' } })).default
    : undefined

export function silentInput(read: GameInput['read'] = () => 0): GameInput {
  return {
    active: true,
    together: false,
    device: 'keys',
    deviceFor: () => 'keys',
    read,
    label: (_, action) => action,
    keys: (side) => DEFAULT_KEYS[side],
    touch() {},
    change: () => false,
    clear() {},
  }
}

export function silentUI(): GameUI {
  return {
    open: null,
    hud: { show() {}, set() {}, combo() {} },
    lobby() {},
    versus: Object.assign(() => Promise.resolve(true), { skip() {} }),
    result() {},
  }
}

function body(who: string): GameWorld['cast'][number] {
  const anim = new Animator(who === 'sable' ? sable : mako, who === 'sable' ? SABLE : MAKO),
    where = (bone: string, off?: number[]): Vec3 => {
      const i = anim.rig.index(bone)
      return off ? add(anim.rig.p[i], rot(anim.rig.q[i], off)) : anim.rig.p[i]
    }
  return {
    who,
    id: who,
    anim,
    choose,
    mocap: false,
    clock: 0,
    cycle: 0,
    face: 0,
    body: { group: new Group(), where, hurt() {}, meshes: [] },
    bone: where,
  }
}

export function silentWorld(who: string[]): GameWorld {
  const director = new Director(),
    h = hammer?.({}, { uBlockAt: { value: new Vector3() }, uBlockCol: { value: new Vector3() } })
  return {
    cast: who.map(body),
    scene: new Scene(),
    post: null,
    mocap: false,
    recorded: false,
    guests: null,
    hasMage: false,
    blood: true,
    room: 2,
    laying: 0,
    stage: { layout, props: { hammer: h?.api }, slam() {}, wall: () => 0 },
    director,
    fx: {
      clear() {},
      shots() {},
      hit() {},
      block() {},
      parry() {},
      slam() {},
      wall() {},
      dust() {},
      burst() {},
    },
    enter() {},
    render() {},
    wander() {},
    update(_m, _a, _df, dt = 0) {
      h?.update(dt)
      return director.now
    },
    reset: () => h?.reset(),
  }
}

interface SilentOptions {
  who: string[]
  events: Events
  read?: (side: number, match: Match) => number
  tape?: TapeData | null
  audio?: GameAudio
}

export function silentGame({
  who,
  events,
  read = (): number => 0,
  tape = null,
  audio = {},
}: SilentOptions): Game & { stage: GameWorld['stage'] } {
  const world = silentWorld(who),
    browser: { replay?: Window['replay'] } | undefined = globalThis.window,
    replay = browser?.replay
  const game: Game = createGame({
    world,
    ui: silentUI(),
    audio,
    events,
    input: silentInput((i) => read(i, game.match)),
    page: null,
  })
  if (replay) window.replay = replay
  game.demo = true
  game.start()
  if (tape) game.flow.watch(tape)
  else game.begin({ who, hands: [null, null], rules: {} })
  return Object.assign(game, { stage: world.stage })
}
