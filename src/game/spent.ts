export interface Spent {
  turn: number
  code: number
  draw: number
  card: number
}
export interface Purse {
  add(part: keyof Spent, ms: number): void
  take(): Spent
}

const PARTS = ['turn', 'code', 'draw', 'card'] as const

export function createPurse(): Purse {
  const sums: Spent = { turn: 0, code: 0, draw: 0, card: 0 }
  const times: Spent = { turn: 0, code: 0, draw: 0, card: 0 }
  return {
    add(part, ms) {
      if (!(ms >= 0) || ms > 1000) return
      sums[part] += ms
      times[part]++
    },
    take() {
      const out: Spent = { turn: 0, code: 0, draw: 0, card: 0 }
      for (const part of PARTS) {
        out[part] = times[part] ? Math.round(sums[part] / times[part]) : 0
        sums[part] = times[part] = 0
      }
      out.code = Math.max(0, out.code - out.draw)
      return out
    },
  }
}
