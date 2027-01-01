export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x)
export const sign = (x: number): 1 | -1 => (x < 0 ? -1 : 1)
