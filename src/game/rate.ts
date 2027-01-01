const PIECE = 0.5
const STOOD = 0.25
const ENOUGH = 3

export interface Ran {
  mean: number
  low: number
}

export interface PictureRate {
  tick(real: number, plays: boolean): number | null
  readonly ran: Ran | null
  clear(): void
}

export function createRate(): PictureRate {
  let pictures = 0
  let time = 0
  let allPictures = 0
  let allTime = 0
  let low = Infinity
  return {
    tick(real: number, plays: boolean): number | null {
      if (!plays || !(real > 0) || real > STOOD) {
        pictures = time = 0
        return null
      }
      pictures++
      time += real
      if (time < PIECE) return null
      const now = Math.round(pictures / time)
      allPictures += pictures
      allTime += time
      low = Math.min(low, now)
      pictures = time = 0
      return now
    },
    get ran(): Ran | null {
      return allTime >= ENOUGH ? { mean: Math.round(allPictures / allTime), low } : null
    },
    clear() {
      pictures = time = allPictures = allTime = 0
      low = Infinity
    },
  }
}
