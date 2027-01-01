import { MathUtils } from 'three'

const { smoothstep } = MathUtils
export function createRoute() {
  let tail = -38
  return {
    get tail() {
      return tail
    },
    get wake() {
      return smoothstep(tail, -10, 1) * (1 - smoothstep(tail, 1, 23))
    },
    move(distance: number) {
      tail = ((tail + distance * 0.44 + 161) % 271) - 161
    },
    reveal() {
      tail = -26.4
    },
    reset() {
      tail = -38
    },
  }
}
