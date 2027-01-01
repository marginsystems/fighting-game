import type layout from './layout.json'
export const WIDE = 0
const TONGUE = 1

const f = (
  kind: number,
  x: number,
  y: number,
  z: number,
  calm: number,
  roar: number,
  pace: number,
  tall = 1,
  { door = 0, open = 0, shut = 0 }: { door?: number; open?: number; shut?: number } = {},
) => ({
  kind,
  x,
  y,
  z,
  calm,
  roar,
  pace,
  tall,
  door,
  open,
  shut,
})
const FURNACE = [
  f(TONGUE, -0.98, -0.1, -1.62, 1.0, 1.4, 0.1),
  f(TONGUE, -0.02, 0.12, -2.05, 1.05, 1.5, 0.47),
  f(TONGUE, 0.96, -0.08, -2.1, 1.0, 1.4, 0.81),
  f(WIDE, 0.2, -1.1, -1.85, 1.35, 1.6, 0.37, 1.15),
  f(WIDE, -0.8, -1.1, -1.5, 1.2, 1.45, 0.02, 1.15),
  f(WIDE, 1.0, -1.1, -1.65, 1.15, 1.4, 0.68, 1.2),
  f(WIDE, -0.35, -1.1, -1.05, 0.8, 0.26, 0.21, 1.1),
  f(WIDE, 0.62, -1.1, -1.0, 0.72, 0.24, 0.88, 1.1),
  f(WIDE, -1.0, -1.08, -0.42, 0, 0.95, 0.55, 1.35, { open: 1 }),
  f(WIDE, 1.02, -1.08, -0.4, 0, 0.9, 0.15, 1.4, { open: 1 }),
  f(WIDE, -0.45, -1.06, 0.02, 0, 0.38, 0.73, 0.9, { open: 1 }),
  f(WIDE, 0.3, -1.06, 0.04, 0, 0.34, 0.31, 0.9, { open: 1 }),
  f(WIDE, 0.92, -1.06, 0.02, 0, 0.42, 0.95, 1, { open: 1 }),
  f(WIDE, -0.62, -1.06, 0.43, 0, 0.66, 0.44, 1.2, { door: 1, open: 1 }),
  f(WIDE, 0.12, -1.06, 0.44, 0, 0.8, 0.09, 1.2, { door: 1, open: 1 }),
  f(WIDE, 0.8, -1.06, 0.43, 0, 0.6, 0.63, 1.2, { door: 1, open: 1 }),
  f(TONGUE, -1.23, -0.85, 0.42, 0, 1.0, 0.12, 0.9, { shut: 1 }),
  f(TONGUE, -1.25, 0.05, 0.42, 0, 0.8, 0.58, 0.9, { shut: 1 }),
  f(TONGUE, 1.24, -0.62, 0.42, 0, 0.95, 0.83, 0.9, { shut: 1 }),
  f(TONGUE, 1.25, 0.3, 0.42, 0, 0.75, 0.27, 0.9, { shut: 1 }),
  f(WIDE, -0.6, 1.12, 0.34, 0, 0.5, 0.4, 0.9, { shut: 1 }),
  f(WIDE, 0.35, 1.14, 0.34, 0, 0.58, 0.77, 0.9, { shut: 1 }),
  f(WIDE, -0.74, -1.07, 0.43, 0, 0.36, 0.93, 0.8, { shut: 1 }),
  f(WIDE, -0.05, -1.07, 0.44, 0, 0.3, 0.33, 0.8, { shut: 1 }),
  f(WIDE, 0.66, -1.07, 0.43, 0, 0.4, 0.66, 0.8, { shut: 1 }),
]
const MOULDS = [
  [2, -0.4, 0.34, 0.62, 0.05],
  [2, 0.42, 0.3, 0.56, 0.42],
  [2, 0.44, -0.3, 0.7, 0.71],
  [2, -0.42, -0.32, 0.66, 0.25],
  [1, 0.28, 0.36, 0.46, 0.15],
  [1, -0.34, 0.1, 0.38, 0.6],
  [3, -0.3, 0.34, 0.4, 0.85],
  [3, 0.26, -0.05, 0.33, 0.35],
]

const PITS = [
  [1, -0.5, 0.52, 0.66, 0.08],
  [1, 0.08, 0.56, 0.8, 0.52],
  [1, 0.56, 0.52, 0.58, 0.81],
  [3, -0.48, 0.54, 0.74, 0.33],
  [3, 0.14, 0.56, 0.6, 0.67],
  [3, 0.56, 0.52, 0.7, 0.02],
  [2, -0.38, 0.02, 0.2, 0.45],
  [2, 0.44, 0.02, 0.24, 0.9],
]

const COALS = [
  [WIDE, -0.02, 0.03, 0.36, 0.17],
  [TONGUE, 0.08, -0.04, 0.8, 0.62],
  [TONGUE, -0.1, -0.06, 0.62, 0.31],
]

export type Flame = ReturnType<typeof f> & { at: number[] }
export function flames(L: typeof layout): Flame[] {
  const F = L.furnace,
    M = L.moulds,
    G = L.pits,
    a = (F.yaw * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  return [
    ...FURNACE.map((q) => ({ ...q, at: [F.at[0] + q.x * c + q.z * s, F.at[1] + q.y, F.at[2] - q.x * s + q.z * c] })),
    ...MOULDS.map(([i, x, z, size, pace]) => ({
      ...f(TONGUE, 0, 0, 0, size, size, pace),
      at: [M.x[i] + x, M.y + 0.09, M.z + z],
    })),
    ...PITS.map(([i, x, y, size, pace]) => ({
      ...f(WIDE, 0, 0, 0, size, size, pace, 1.1),
      at: [G.x[i] + x, L.low + G.mouth[1] + y, G.z - 0.16],
    })),
    ...COALS.map(([kind, x, z, size, pace]) => ({
      ...f(kind, 0, 0, 0, size, size, pace),
      at: [L.barrel.at[0] + x, L.low + L.barrel.fire, L.barrel.at[1] + z],
    })),
  ]
}
