// Who steps into the ring. With the recorded fighters in public/local they are used, otherwise the free bodies with our own clips (see docs/MOCAP.md).
import { coat } from './shared/craft.js'
import { isDirect3D } from '../view/ahead.js'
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
import { installedRoster, styleOf } from './roster.js'
import { breath } from './actor/steps.js'

const BASE = import.meta.env?.BASE_URL ?? '/', MAKE = { mako: createMako, sable: createSable }, CLIPS = { mako: MAKO, sable: SABLE }
let list = null
const local = () => import.meta.env?.RECORDED_CAST === false ? null : (list ||= fetch(BASE + 'local/manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null))
export const availableFighters = async () => installedRoster(await local())
// whether these come with a recorded body. Known long before the bodies are there
export const isRecorded = async (ids) => { const own = (await local())?.fighters; return ids.every((id) => !!(own?.[id] || own?.[styleOf(id)])) }

// Cache only compressed bytes. Painting a body consumes its source textures,
// and two instances cannot share the skeleton, facial poses or wound targets.
const files = new Map()
function bytes(url) {
  if (!files.has(url)) {
    const request = fetch(url).then((r) => {
      if (!r.ok) throw new Error('Fighter download failed (' + r.status + ')')
      return r.arrayBuffer()
    })
    files.set(url, request)
    request.catch(() => { if (files.get(url) === request) files.delete(url) })
  }
  return files.get(url)
}

// asks for the files of somebody who may come next, while another one is still being made
export async function fetchFighter(id) {
  const fighters = (await local())?.fighters, own = fighters?.[id] || fighters?.[styleOf(id)]; if (!own || id === 'ranger') return
  for (const file of [own.file, own.takes]) if (file) bytes(BASE + 'local/' + file).catch(() => {})
}

// a phone does not hold on to the files of a finished fighter, the browser has them on disk. What is on its way for somebody else stays
export async function createFighterOf(id, how) {
  const used = [], h = await create(id, how, (url) => { used.push(url); return bytes(url) })
  if (how.quality === 'low') for (const url of used) files.delete(url)
  return h
}
async function create(id, { renderer, quality, stage }, bytes) {
  const who = styleOf(id), fighters = (await local())?.fighters
  const own = fighters?.[id] || fighters?.[who], h = { id, who, clock: 0, cycle: 0, face: 0 }
  if (id === 'ranger') {
    const { createDawn } = await import('../../ranger/fighter.js')
    const dawn = await createDawn(stage, path => bytes(BASE + path), quality === 'low'); dawn.body.craft = coat(dawn.body.meshes, !isDirect3D(renderer)); return dawn          // Flint's double turns her to stone like everybody else
  }
  if (own) {
    const skin = fighters[id] ? id : who
    const url = BASE + 'local/' + own.file, takes = own.takes && BASE + 'local/' + own.takes
    const [data, bin, outfit] = await Promise.all([bytes(url), takes && bytes(takes), dressActor({ who: skin, renderer, quality })])
    let actor
    try {
      actor = await loadActor(url, { ...own, data, takes: bin && ((bones) => unpack(bin, bones)) })
    } catch (error) {
      files.delete(url)
      files.delete(takes)
      throw error
    }
    await breath(); const anim = new Player(actor.bones, actor.takes, SCORE[skin] || SCORE[who]); await breath(); const body = await MocapBody.make(skin, actor, anim, outfit)
    return Object.assign(h, { mocap: true, body, anim, balls: new Balls(anim, own.big || 1), choose: chooseTake, bone: (b) => body.where(b) })
  }
  const body = await MAKE[who]({ renderer, quality }); return Object.assign(h, { mocap: false, body, anim: new Animator(body.skeleton, CLIPS[who]), choose: chooseClip, bone: (b) => body.where(b) })
}
