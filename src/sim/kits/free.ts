import type { Box, FighterId, Hit, Kit, Kits, Move, MoveId, Span } from '../types.ts'

interface Bend extends Partial<Pick<Move, 'step' | 'total' | 'pace'>> {
  to?: number[]
  box?: Box
  at?: Span
  fit?: Hit['fit']
}

const SEEN: Record<FighterId, [body: Partial<Kit>, moves: Record<MoveId, Bend>]> = {
  sable: [
    { wide: 0.3, front: 0.13, throwReach: 1.0, chin: 1.17 },
    {
      A: { step: 0.3 },
      B: { to: [1.17] },
      C: { step: 0.85, to: [0.97], fit: { sable: 0.87, mako: 1.07 } },
      dA: { step: 0.1, to: [1.02] },
      dB: { step: 0.35, to: [0.92] },
      dC: { step: 0.45, to: [0.78] },
      jA: { box: [-0.05, 0.4, 1.0, 0.85] },
      jB: { box: [-0.05, 0.75, 0.98, 1.2] },
      jC: { at: [12, 16], box: [-0.05, 0.3, 1.0, 1.35] },
      fS: { to: [1.04, 1.0, 0.9] },
      'fS+': { to: [1.04, 1.0, 0.9] },
      dS: { to: [1.02, 1.0, 1.0] },
      'dS+': { to: [1.02, 1.0, 1.0] },
      bS: { to: [1.04] },
      'bS+': { to: [1.04] },
      jS: { box: [-0.05, 0.05, 0.68, 0.65] },
      'jS+': { box: [-0.05, 0.05, 0.7, 0.7] },
      T: { to: [0.98], fit: 0 },
    },
  ],
  mako: [
    { wide: 0.46, front: 0.19, throwReach: 1.25, tall: 2.02, low: 1.42, chin: 1.45, hp: 1080 },
    {
      A: { to: [1.05] },
      B: { to: [1.1] },
      C: { to: [1.3] },
      dA: { to: [1.21] },
      dB: { step: 0.4, to: [1.04] },
      dC: { step: 0.65, total: 45, pace: [[1, 11, 0.78]], at: [11, 15], to: [0.75] },
      jA: { box: [-0.1, 0.5, 0.76, 1.2] },
      jB: { box: [-0.1, 0.6, 1.04, 1.3] },
      jC: { box: [-0.45, -0.05, 0.6, 0.8], fit: 0 },
      S: { fit: 0 },
      'S+': { fit: 0 },
      'fS+': { to: [0.97] },
      dS: { fit: 1.1 },
      'dS+': { fit: 1.1 },
      jS: { box: [-0.5, 0.7, 0.8, 1.3], fit: 0 },
      'jS+': { box: [-0.6, 0.65, 0.9, 1.35], fit: 0 },
      T: { to: [1.3], fit: 0 },
    },
  ],
}
const bend = (m: Move, { to, box, at, fit, ...rest }: Bend = {}): Move => ({
  ...m,
  ...rest,
  hits: m.hits.map((h, i) => ({
    ...h,
    ...(at && { from: at[0], to: at[1] }),
    box: box || (to ? [h.box[0], h.box[1], to[i]!, h.box[3]] : h.box),
    meet: undefined,
    ...(fit !== undefined && { fit }),
  })),
})
export const freeKits = (kits: Kits): Kits =>
  Object.fromEntries(
    Object.entries(SEEN).map(([who, [body, moves]]) => {
      const kit = kits[who]
      return [
        who,
        {
          ...kit,
          ...body,
          moves: Object.fromEntries(Object.entries(kit.moves).map(([id, m]) => [id, bend(m, moves[id])])),
        },
      ]
    }),
  )
