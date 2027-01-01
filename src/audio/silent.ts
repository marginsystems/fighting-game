// @ts-nocheck
import * as THREE from 'three'
import { createGame } from '../game/game.ts'
import { Animator } from '../anim/animator.ts'
import * as MAKO from '../anim/mako.ts'
import * as SABLE from '../anim/sable.ts'
import * as MK from '../fighter/mako/skeleton.ts'
import * as SK from '../fighter/sable/skeleton.ts'

const hammer = import.meta.env ? (await import('../stage/hammer.ts')).createHammer : null,
  layout = import.meta.env ? (await import('../stage/layout.json')).default : null

export const quiet = (over = {}) =>
  new Proxy(function () {}, {
    get: (_, k) => (k in over ? over[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : quiet()),
    apply: () => quiet(),
    set: (_, k, v) => {
      over[k] = v
      return true
    },
  })
const bones = (m) => Object.values(m).find((x) => x?.bones && x?.index),
  body = (who) => ({
    who,
    anim: new Animator(bones(who === 'sable' ? SK : MK), who === 'sable' ? SABLE : MAKO),
    clock: 0,
    cycle: 0,
    face: 0,
    body: quiet({ group: new THREE.Group(), bones: null, meshes: [] }),
  })

export function silentWorld(who) {
  const h = hammer?.({}, { uBlockAt: { value: new THREE.Vector3() }, uBlockCol: { value: new THREE.Color() } }),
    stage = quiet({ layout, props: { hammer: h?.api } })
  return quiet({
    cast: who.map(body),
    scene: new THREE.Scene(),
    post: null,
    mocap: false,
    recorded: false,
    guests: null,
    hasMage: false,
    stage,
    update: (m, a, df, dt = 0) => h?.update(dt),
    reset: () => h?.reset(),
  })
}

export function silentGame({ who, events, read = () => 0, tape = null, audio = {} }) {
  const world = silentWorld(who),
    replay = globalThis.window?.replay
  const game = createGame({
    world,
    ui: quiet({ open: null }),
    audio: quiet(audio),
    events,
    input: quiet({ read: (i) => read(i, game.match) }),
    players: 2,
    page: null,
  })
  if (replay) window.replay = replay
  if (tape && !game.flow) throw new Error('a tape can only be played with the flow of the game, src/game/flow.ts')
  game.stage = world.stage
  game.demo = !!game.flow
  game.start()
  if (tape) game.flow.watch(tape)
  else if (game.flow) game.begin({ who, hands: [null, null], rules: {} })
  return game
}
