// Who steps into the ring. With the recorded fighters in public/local they are used, otherwise the free bodies with our own clips (see docs/MOCAP.md).
import * as THREE from 'three'
import { loadActor, MocapBody } from './mixamo.js'
import { Player } from '../anim/mocap/player.js'
import { SCORE } from '../anim/mocap/score.js'
import { Balls } from '../anim/mocap/apart.js'
import { unpack } from '../anim/mocap/pack.js'
import { choose as chooseTake } from '../anim/mocap/choose.js'
import { choose as chooseClip } from '../view/driver.js'
import { Animator } from '../anim/animator.js'
import * as MAKO from '../anim/mako.js'
import * as SABLE from '../anim/sable.js'
import { createMako } from './mako/index.js'
import { createSable } from './sable/index.js'
import { dressActor } from './outfit.js'

const BASE = import.meta.env?.BASE_URL ?? '/', MAKE = { mako: createMako, sable: createSable }, CLIPS = { mako: MAKO, sable: SABLE }
let list = null
const local = () => import.meta.env?.RECORDED_CAST === false ? null : (list ||= fetch(BASE + 'local/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null))

export async function createFighterOf(who, { renderer, quality }) {
  const own = (await local())?.fighters?.[who], h = { who, clock: 0, cycle: 0, face: 0 }
  if (own) {
    const at = (f) => BASE + 'local/' + f, bin = own.takes ? await fetch(at(own.takes)).then((r) => r.arrayBuffer()) : null, actor = await loadActor(at(own.file), { ...own, takes: bin && ((bones) => unpack(bin, bones)) }), anim = new Player(actor.bones, actor.takes, SCORE[who]), body = new MocapBody(who, actor, anim, await dressActor({ who, renderer, quality }))
    return Object.assign(h, { mocap: true, body, anim, balls: new Balls(anim, own.big || 1), choose: chooseTake, bone: (b) => body.where(b) })
  }
  const body = await MAKE[who]({ renderer, quality }); return Object.assign(h, { mocap: false, body, anim: new Animator(body.skeleton, CLIPS[who]), choose: chooseClip, bone: (b) => body.where(b) })
}
void THREE
