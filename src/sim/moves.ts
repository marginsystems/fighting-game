import type { FighterId, Finisher, Kit, KitDraft, Kits, Move } from './types.ts'
import { createMage } from './kits/ranger.ts'
import { bram } from './kits/bram.ts'
import { flint } from './kits/flint.ts'
import { grok } from './kits/grok.ts'
import { freeKits } from './kits/free.ts'
import { HEIGHTS } from './kits/heights.ts'
import { mako } from './kits/mako.ts'
import { sable } from './kits/sable.ts'
import { vesper } from './kits/vesper.ts'
import { wren } from './kits/wren.ts'
import { FINISHERS } from './kits/scenes.ts'

export { CINEMA, CINEMA_RECORDED, FINISHERS } from './kits/scenes.ts'

export const STYLE: Record<FighterId, string> = {
  sable: 'sable',
  mako: 'mako',
  vesper: 'sable',
  flint: 'mako',
  wren: 'sable',
  bram: 'mako',
  grok: 'mako',
  ranger: 'sable',
}

const RITES = FINISHERS.mako.map(({ keys }) => ({ ...FINISHERS.grok[0], keys })),
  RITE = RITES.slice(0, 1)

export const finishersOf = (kit: FighterId, foe?: FighterId, can?: (id: string) => boolean): Finisher[] => {
  const shared = FINISHERS[STYLE[kit]] ?? []
  if (kit === 'grok' && foe === 'ranger') return !can ? RITES : can(RITE[0].id) ? RITE : shared
  const own = Object.hasOwn(FINISHERS, kit) ? FINISHERS[kit] : shared
  return can && own.some((f) => !shared.some((g) => g.id === f.id) && !can(f.id)) ? shared : own
}

function complete(draft: KitDraft, heights: Record<string, readonly number[] | undefined>): Kit {
  const moves = Object.entries(draft.moves).map<[string, Move]>(([id, m]) => {
    const clip = m.clip || id,
      hits = (m.hits ?? []).map((h, i) => ({ ...h, meet: heights[clip]?.[i] }))
    return [id, { ...m, id, clip, hits, shots: m.shots ?? [], hot: id.endsWith('+') }]
  })
  return { ...draft, moves: Object.fromEntries(moves) }
}

const PEOPLE: Kits = {
  sable: complete(sable, HEIGHTS.sable),
  mako: complete(mako, HEIGHTS.mako),
  vesper: complete(vesper, HEIGHTS.vesper),
  flint: complete(flint, HEIGHTS.flint),
  wren: complete(wren, HEIGHTS.wren),
  bram: complete(bram, HEIGHTS.bram),
  grok: complete(grok, HEIGHTS.grok),
}
const FREED = freeKits(PEOPLE)
const mage = createMage(FREED.sable, PEOPLE.sable)

export const FIGHTERS: Kits = { ...PEOPLE, ranger: mage }
export const FREE: Kits = { ...FREED, ranger: mage }
export const FREE_RULES = { fighters: FREE, meets: true }
