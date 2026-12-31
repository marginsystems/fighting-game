// A match without a picture, for sound that is written into a file: the real rules, the real scenes with their own pace and cues, two bodies nobody draws.
import * as THREE from 'three'
import { createGame } from '../game/game.js'
import { Animator } from '../anim/animator.js'
import * as MAKO from '../anim/mako.js'
import * as SABLE from '../anim/sable.js'
import * as MK from '../fighter/mako/skeleton.js'
import * as SK from '../fighter/sable/skeleton.js'

// the steam hammer runs by itself and always the same way, so its blows come when they come in the picture. Node cannot read its numbers without help
const hammer = import.meta.env ? (await import('../stage/hammer.js')).createHammer : null, layout = import.meta.env ? (await import('../stage/layout.json')).default : null

// takes every call and every value, and does nothing. over: what is real all the same
export const quiet = (over = {}) => new Proxy(function () {}, { get: (_, k) => (k in over ? over[k] : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : quiet()), apply: () => quiet(), set: (_, k, v) => { over[k] = v; return true } })
const bones = (m) => Object.values(m).find((x) => x?.bones && x?.index), body = (who) => ({ who, anim: new Animator(bones(who === 'sable' ? SK : MK), who === 'sable' ? SABLE : MAKO), clock: 0, cycle: 0, face: 0, body: quiet({ group: new THREE.Group(), bones: null, meshes: [] }) })          // no bones to cut: a finisher then takes its own numbers

// a world that nobody looks at
export function silentWorld(who) {
  const h = hammer?.({}, { uBlockAt: { value: new THREE.Vector3() }, uBlockCol: { value: new THREE.Color() } }), stage = quiet({ layout, props: { hammer: h?.api } }); return quiet({ cast: who.map(body), scene: new THREE.Scene(), post: null, mocap: false, recorded: false, guests: null, hasMage: false, stage, update: (m, a, df, dt = 0) => h?.update(dt), reset: () => h?.reset() })
}

// read(side, match): the buttons that side holds now. tape: a fight that was played before (src/game/replay.js), it brings its own. audio: who wants to hear how the game bends time. Comes back started
export function silentGame({ who, events, read = () => 0, tape = null, audio = {} }) {
  const world = silentWorld(who), replay = globalThis.window?.replay
  const game = createGame({ world, ui: quiet({ open: null }), audio: quiet(audio), events, input: quiet({ read: (i) => read(i, game.match) }), players: 2, page: null })
  if (replay) window.replay = replay          // the game somebody plays on this page keeps its own
  if (tape && !game.flow) throw new Error('a tape can only be played with the flow of the game, src/game/flow.js')
  // with the flow the game first plays by itself and is then given this match. Without it start() already runs this match, from "round one" on
  game.stage = world.stage; game.demo = !!game.flow; game.start(); if (tape) game.flow.watch(tape); else if (game.flow) game.begin({ who, hands: [null, null], rules: {} }); return game
}
