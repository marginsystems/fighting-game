import type { MageMember } from '../fighter/cast.ts'
import type { Match } from '../sim/match.ts'
import type { Scene } from './scene.ts'

interface Player {
  mocap?: boolean
  tape?: unknown
  id?: string | number
}

export const facesMage = (cast: readonly Player[]): boolean =>
  cast.some((h) => h.mocap === true && h.id === 'grok') && cast.some((h) => h.tape !== undefined)

export const allowed = (id: string, m: Match | null): boolean =>
  id === 'horizon' || (id === 'win_grok' && m?.finisher === 'horizon')

export function standIn({ body }: MageMember): ReturnType<Scene['body']> {
  return {
    group: body.group,
    where: (bone: string) => {
      const p = body.where(bone)
      if (!p) throw new Error('Dawn Mage has no joint ' + bone)
      return p
    },
    hurt: () => {},
  }
}
