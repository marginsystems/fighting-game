export const coachNames = ['Overlook', 'Juniper', 'Cathedral', 'Painted Rock', 'Copper Bell', 'Mirage']
export const carLength = 18
export const jamb = 0.235
export const shoulder = 0.59 - jamb / 2
export const vestibule = 1.47 + jamb / 2
export const saloonEnd = 17.73
export const saloonStart = (id: number): 1.94 | 0.19 => (id === 0 ? 1.94 : 0.19)
const bays = [7, 10, 8, 9, 10, 8]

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
