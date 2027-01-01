import type { WebGLRenderer } from 'three'
import type { RigWalk } from '../../ranger/ranger.ts'
import type { Dawn } from '../../ranger/fighter.ts'
import type { TakeState } from '../anim/mocap/choose.ts'
import type { Gait, Wardrobe } from '../anim/roam/gait.ts'
import type { Stride } from '../anim/stride.ts'
import type { Stage } from '../stage/index.ts'
import type { createFighter } from './create.ts'
type Fighter = Awaited<ReturnType<typeof createFighter>>
import type { RosterManifest } from './roster.ts'
import { isRecord, finite } from '../data.ts'
import type { Actor } from './recording.ts'
import type { RenderBody } from './create.ts'
import type { Xray } from './shared/xray.ts'
import type { Skeleton } from 'three'
import { coat } from './shared/craft.ts'
import { loadActor, MocapBody } from './mixamo.ts'
import { Player } from '../anim/mocap/player.ts'
import { SCORE } from '../anim/mocap/score.ts'
import { Balls } from '../anim/mocap/apart.ts'
import { unpack } from '../anim/mocap/pack.ts'
import { choose as chooseTake } from '../anim/mocap/choose.ts'
import { choose as chooseClip } from '../anim/choose.ts'
import { Animator } from '../anim/animator.ts'
import * as MAKO from '../anim/mako.ts'
import * as SABLE from '../anim/sable.ts'
import { createMako } from './mako/index.ts'
import { createSable } from './sable/index.ts'
import { dressActor } from './outfit.ts'
import { installedRoster, styleOf } from './roster.ts'
import { breath } from './actor/steps.ts'

const BASE = import.meta.env?.BASE_URL ?? '/',
  MAKE = { mako: createMako, sable: createSable },
  CLIPS = { mako: MAKO, sable: SABLE }
interface CastOptions {
  renderer: WebGLRenderer
  quality: string
  stage?: Stage
}

interface BodyState {
  went?: number
  kindled?: boolean
}

interface Performer extends Stride {
  id: string
  who: string
  clock: number
  cycle: number
  face: number
  clip?: string
  before?: number | null
  x?: number
  place?: number
  mode?: string
  stateKey?: string
  enter?: number
  won?: number
  champion?: boolean
  primed?: number
}

type RecordedBody = MocapBody & RenderBody & { skeleton: Skeleton; inside: Xray }
function prepared(body: MocapBody): body is RecordedBody {
  return (
    'skeleton' in body &&
    'inside' in body &&
    'group' in body &&
    'shade' in body &&
    'lamps' in body &&
    'u' in body &&
    'bones' in body &&
    'parts' in body &&
    'meshes' in body &&
    'craft' in body &&
    'act' in body &&
    'wounds' in body &&
    'fire' in body &&
    'pose' in body &&
    body.pose instanceof Float32Array &&
    'who' in body
  )
}
export interface RecordedMember extends Performer, Omit<TakeState, 'anim' | 'body'> {
  mocap: true
  body: RecordedBody & BodyState
  anim: Player
  balls: Balls
  roams?: { gait: Gait; wear: Wardrobe; w: number; went: number } | null
  choose: typeof chooseTake
  bone(name: string): number[]
  tape?: never
}
export interface FreeMember extends Performer {
  mocap: false
  body: Fighter & BodyState
  anim: Animator
  choose: typeof chooseClip
  bone(name: string): number[]
  roams?: RigWalk | null
  balls?: never
  tape?: never
}
export type MageMember = Dawn & Performer & { body: Dawn['body'] & BodyState }
export type CastMember = RecordedMember | FreeMember | MageMember
export type FighterBody = CastMember['body']

function manifest(data: unknown): RosterManifest | null {
  if (!isRecord(data) || !isRecord(data.fighters)) return null
  const fighters: RosterManifest['fighters'] = {}
  for (const [id, entry] of Object.entries(data.fighters)) {
    if (!isRecord(entry) || typeof entry.file !== 'string' || !entry.file) continue
    fighters[id] = {
      file: entry.file,
      takes: typeof entry.takes === 'string' ? entry.takes : undefined,
      tall: finite(entry.tall) ? entry.tall : undefined,
      big: finite(entry.big) ? entry.big : undefined,
    }
  }
  return { fighters }
}

let list: Promise<RosterManifest | null> | null = null
const local = () =>
  import.meta.env?.RECORDED_CAST === false
    ? null
    : (list ||= fetch(BASE + 'local/manifest.json')
        .then(async (r) => (r.ok ? manifest(await r.json()) : null))
        .catch(() => null))
export const availableFighters = async () => installedRoster(await local())
export const isRecorded = async (ids: string[]) => {
  const own = (await local())?.fighters
  return ids.every((id) => !!(own?.[id] || own?.[styleOf(id)]))
}

const files = new Map<string | URL | Request, Promise<ArrayBuffer>>()
function fetchBytes(url: string | URL | Request) {
  const found = files.get(url)
  if (found) return found
  {
    const request = fetch(url).then((r) => {
      if (!r.ok) throw new Error('Fighter download failed (' + r.status + ')')
      return r.arrayBuffer()
    })
    files.set(url, request)
    request.catch(() => {
      if (files.get(url) === request) files.delete(url)
    })
    return request
  }
}

export async function fetchFighter(id: string) {
  const fighters = (await local())?.fighters,
    own = fighters?.[id] || fighters?.[styleOf(id)]
  if (!own || id === 'ranger') return
  for (const file of [own.file, own.takes]) if (file) fetchBytes(BASE + 'local/' + file).catch(() => {})
}

export async function createFighterOf(id: string, how: CastOptions): Promise<CastMember> {
  const used: (string | URL | Request)[] = [],
    h = await create(id, how, (url: string | URL | Request) => {
      used.push(url)
      return fetchBytes(url)
    })
  if (how.quality === 'low') for (const url of used) files.delete(url)
  return h
}
async function create(
  id: string,
  { renderer, quality, stage }: CastOptions,
  bytes: typeof fetchBytes,
): Promise<CastMember> {
  const who = styleOf(id),
    fighters = (await local())?.fighters
  const own = fighters?.[id] || fighters?.[who],
    h = { id, who, clock: 0, cycle: 0, face: 0 }
  if (id === 'ranger') {
    const { createDawn } = await import('../../ranger/fighter.ts')
    const dawn = await createDawn(stage, (path: string) => bytes(BASE + path), quality === 'low')
    dawn.body.craft = coat(dawn.body.meshes)
    return dawn
  }
  if (own) {
    const skin = fighters?.[id] ? id : who
    const url = BASE + 'local/' + own.file,
      takes = own.takes && BASE + 'local/' + own.takes
    const [data, bin, outfit] = await Promise.all([
      bytes(url),
      takes && bytes(takes),
      dressActor({ who: skin, renderer, quality }),
    ])
    let actor: Actor
    try {
      actor = await loadActor(url, { tall: own.tall, data, takes: bin ? (bones) => unpack(bin, bones) : undefined })
    } catch (error) {
      files.delete(url)
      if (takes) files.delete(takes)
      throw error
    }
    await breath()
    const anim = new Player(actor.bones, actor.takes, SCORE[skin] || SCORE[who])
    await breath()
    const body = await MocapBody.make(skin, actor, anim, outfit)
    if (!prepared(body)) throw new Error('Recorded fighter preparation incomplete for ' + skin)
    return {
      ...h,
      mocap: true,
      body,
      anim,
      balls: new Balls(anim, own.big || 1),
      choose: chooseTake,
      bone: (b: string) => body.where(b),
    }
  }
  if (who !== 'sable' && who !== 'mako') throw new RangeError('Missing free fighter rig')
  const body = await MAKE[who]({ renderer, quality })
  return {
    ...h,
    mocap: false,
    body,
    anim: new Animator(body.skeleton, CLIPS[who]),
    choose: chooseClip,
    bone: (b: string) => body.where(b),
  }
}
