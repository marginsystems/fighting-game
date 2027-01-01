import type { MoveId } from '../types.ts'

type Heights = Record<MoveId, readonly number[]>

const sable: Heights = {
  A: [1.32],
  B: [1.14],
  C: [1.5],
  dA: [0.46],
  dB: [0.2],
  dC: [1.36],
  jA: [0.92],
  jB: [1.0],
  jC: [0.7],
  fS: [0.95, 0.95, 1.0],
  dS: [0.9, 0.85, 1.25],
  bS: [1.2],
  jS: [0.6],
}
const mako: Heights = {
  A: [1.4],
  B: [1.44],
  C: [1.46],
  dA: [0.46],
  dB: [0.24],
  dC: [1.36],
  jA: [0.92],
  jB: [1.12],
  jC: [1.0],
  S: [1.42, 1.46, 1.42, 1.46],
  fS: [1.12],
  dS: [0.35],
  jS: [1.0],
}

export const HEIGHTS = {
  sable,
  mako,
  vesper: { ...sable, B: [0.97, 1.4], C: [1.56], fS: [1.4, 1.4], dS: [1.0, 1.5] },
  flint: { ...mako, B: [0.94], C: [1.65], S: [1.3], fS: [1.42], dS: [0.15] },
  wren: {
    ...sable,
    A: [0.98],
    AA: [1.44],
    B: [1.35],
    C: [1.52],
    fC: [1.46],
    dA: [0.12],
    dB: [0.12],
    S: [1.0],
    fS: [1.25, 1.25],
    dS: [0.14, 1.4],
  },
  bram: { ...mako, A: [1.5], AA: [1.45], B: [1.34], C: [1.46], S: [1.2], dS: [0.4] },
} satisfies Record<string, Heights>
