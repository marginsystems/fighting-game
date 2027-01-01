import * as T from 'three'
import { grain, iron, ochre, oxide, shade } from './deck-joinery.ts'
import type { Joinery, Pigment } from './deck-joinery.ts'

export type CargoWall = { wall: T.Group; side: number; angle: number; velocity: number }

export function loadCargo(group: T.Group, { box, rod, pin, boards, rand, flush }: Joinery): CargoWall[] {
  const walls: CargoWall[] = []
  for (const side of [-1, 1]) {
    const wall = new T.Group()
    wall.name = side < 0 ? 'West cargo' : 'East cargo'
    wall.position.x = side * 5.14
    function caseOf(x: number, y: number, z: number, width: number, height: number, depth: number, colour: Pigment) {
      const count = Math.ceil(height / 0.21)
      const b = height / count
      for (let k = 0; k < count; k++) {
        box(x, y + b * (k + 0.5), z, width, b - 0.006, depth, shade(colour, 0.86 + 0.24 * rand()), boards)
      }
      for (const s of [-1, 1]) {
        const xp = x + s * (width / 2 - 0.074)
        box(xp, y + height / 2, z, 0.13, height, depth + 0.083, grain, boards)
        box(x + s * (width * 0.5 + 0.013), y + height / 2, z, 0.029, height, depth * 0.27, iron)
        for (const k of [-1, 1]) {
          const t = y + height / 2 + k * (height / 2 - 0.066)
          box(xp, t, z, 0.145, 0.106, depth + 0.118, oxide)
          pin(xp, t, z + depth / 2 + 0.059)
        }
        box(x, y + height / 2 + s * (height / 2 - 0.059), z, width + 0.02, 0.105, depth + 0.073, grain, boards)
      }
      const a = width - 0.26,
        c = height - 0.22
      box(
        x,
        y + height * 0.5,
        z + depth * 0.5 + 0.017,
        Math.hypot(a, c),
        0.088,
        0.035,
        grain,
        boards,
        side * Math.atan2(c, a),
      )
    }
    caseOf(side * 0.91, 0, -0.92, 1.72, 1.11, 1.51, [1.5, 1.43, 1.28])
    caseOf(side * 0.81, 1.11, -0.95, 1.43, 0.93, 1.36, [0.75, 0.9, 0.88])
    caseOf(side * 1.19, 0, 0.67, 1.59, 1.09, 1.51, [0.84, 0.9, 0.94])
    for (const z of [-1.58, -0.25, 1.6]) {
      box(side * 0.027, 0.68, z, 0.132, 1.78, 0.129, oxide)
      for (let j = 0; j < 5; j++) {
        const y = 0.15 + j * 0.293
        box(0, y, z, 0.197, 0.096, 0.17, j === 4 ? ochre : iron)
        pin(0, y, z + 0.088)
      }
    }
    for (let j = 0; j < 5; j++)
      box(side * 0.103, 0.143 + j * 0.293, 0.01, 0.082, 0.26, 3.36, shade(grain, 0.62 + rand() * 0.29), boards)
    for (const z of [-1.36, -0.55]) {
      rod(new T.Vector3(-side * 0.066, 1.26, z), new T.Vector3(side * 0.25, 2.076, z), 0.028, ochre)
      rod(new T.Vector3(side * 0.25, 2.076, z), new T.Vector3(side * 1.5, 2.076, z), 0.028, ochre)
    }
    flush(wall)
    group.add(wall)
    walls.push({ wall, side, angle: 0, velocity: 0 })
  }
  return walls
}
