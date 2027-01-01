export const coachNames = ['Overlook', 'Juniper', 'Cathedral', 'Painted Rock', 'Copper Bell', 'Mirage']
export const carLength = 18
export const jamb = 0.235
export const shoulder = 0.59 - jamb / 2
export const vestibule = 1.47 + jamb / 2
export const saloonEnd = 17.73
export const saloonStart = (id: number): 1.94 | 0.19 => (id === 0 ? 1.94 : 0.19)
const bays = [7, 10, 8, 9, 10, 8]

export const sill = 1.115
export const transom = 1.96
export const glass = 1.36
export const cushion = 0.82
export const tableTop = 1.125
export const tableEdge = 0.9
export const ledgeEdge = 1.12
export const tableWall = 1.26
export const seatDepth = 0.86

export type CoachWindow = { bay: number; x: number; width: number }

export function coachWindows(id: number): CoachWindow[] {
  const start = saloonStart(id)
  const span = (saloonEnd - start - shoulder - vestibule) / bays[id]
  return Array.from({ length: bays[id] }, (_, bay) => ({
    bay,
    x: start + shoulder + jamb / 2 + (bay + 0.5) * span,
    width: span - jamb,
  }))
}

const seatOffset = (width: number): number => Math.min(0.48, 0.39 + (width - 1.313) * 0.3)
export const tableHalf = (width: number): number => seatOffset(width) - 0.2
export const backrest = 0.16
export const sunward = 0.07

export function occupied(car: number, bay: number, width: number): 0 | 1 | 2 {
  if ((bay + 2 * car) % 6 === 3) return 0
  return width > 1.23 && [0, 3, 6].includes((bay + car * 13) % 8) ? 2 : 1
}
export const loneSide = (car: number, bay: number): 1 | -1 => ((car + bay * 3) % 3 === 0 ? 1 : -1)
export function seatAt(car: number, { bay, width }: CoachWindow, side: number): number {
  const lone = occupied(car, bay, width) === 1 && loneSide(car, bay) === side
  return seatOffset(width) - (lone ? 0.16 : 0) + side * sunward
}
