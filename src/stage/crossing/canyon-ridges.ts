import type { Bluff } from './canyon-bluffs.ts'
import type { Random } from './canyon-stone.ts'

export const passLength = 271 / 0.44

export function skyline(random: Random): Bluff[] {
  const hills: Bluff[] = []
  for (let i = -8; i <= 8; i++) {
    const x = i * 36 + (random() - 0.5) * 9
    const top = -5 + (5 + 27 * random()) * Math.min(1, Math.abs(x) / 127)
    hills.push([x, top, -225 + 14 * random(), 32 + random() * 18, 19, -84])
    hills.push([x + 19, top * 0.7, -191 - random() * 20, 20 + random() * 8, 17, -81])
  }
  return hills
}

export function monuments(random: Random): Bluff[] {
  const shapes: Bluff[] = [
    [-70, 23, -134, 31, 20, -65],
    [-42, 11, -121, 15, 7, -58],
    [-34, 1.8, -122, 5, 5, -41],
    [-29, 4.7, -124, 2, 3, -39],
    [-23, -9, -128, 6, 4, -40],
    [-3, -15, -132, 14, 14, -52],
    [13, -3, -137, 15, 5, -58],
    [9, 6.1, -145, 5.3, 3.9, -39],
    [11, 8.4, -143, 1.9, 2.6, -27],
    [14.3, 3.8, -148, 1.25, 2, -31],
    [19, 2, -141, 1.3, 1.4, -26],
    [58, 4, -153, 16, 9, -67],
    [68, 9.5, -132, 5.1, 5.1, -49],
    [76, 18, -136, 11, 8, -66],
    [77, 24, -138, 4, 4, -48],
  ]
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = side * (105 + i * 27)
      const top = 1 + 29 * random()
      shapes.push([x, top, -145 + random() * 18, 10 + random() * 15, 12, -58])
      shapes.push([x - 9, top - random() * 9, -119, 3 + random() * 6, 8, -40])
    }
  }
  return shapes
}

export function ravines(random: Random): Bluff[] {
  const shapes: Bluff[] = [
    [-47, 12, -76, 16, 10, -40],
    [-33, -1, -71, 7, 7, -41],
    [-21, -12, -76, 8, 7, -26],
    [11, -20, -75, 17, 9, -38],
    [34, -13, -73, 15, 8, -34],
    [51, -1, -82, 6, 6, -39],
  ]
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = side * (64 + i * 25)
      const top = 11 * Math.sin(i * 1.5 + side) + 4 * random()
      const width = 8 + random() * 13
      shapes.push([x, top, -84 + 8 * random(), width, 11, -47])
      shapes.push([x + 8, top - 4, -72, width * 0.62, 7, -35])
      if (i % 2) shapes.push([x + 13, top + 3, -71, 2 + random() * 3, 4, -25])
    }
  }
  return shapes
}

export function chimneys(random: Random): Bluff[] {
  const shapes: Bluff[] = [
    [-26.5, 16, -56, 9, 6, -33],
    [-20.6, 18.8, -48, 9, 8, -32],
    [-24, 8, -42, 6, 4, -24],
    [-16.1, 9.4, -45, 2.6, 3, -23],
    [-14.1, 4.8, -44, 1.4, 1.7, -18],
    [-16, -7, -39, 5, 4, -18],
    [20, 6.8, -48, 8.2, 6.4, -32],
    [19.7, 4, -43.5, 2.1, 2.4, -22],
    [24, 5.2, -48, 4, 5.5, -31],
    [22, -5.4, -42, 5, 4, -22],
    [28.5, 8.2, -51, 2.3, 2.6, -31],
    [29.7, 12.2, -51, 1.63, 2.2, -27],
    [31.8, 5.8, -50.1, 1.4, 2.3, -24],
    [33.5, 1.3, -53, 2.1, 3.7, -33],
  ]
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = (55 + 31 * i) * side
      const y = i === 0 ? -13 : 9 * Math.cos(i * 2.8 + 1.9 * side) + 2 * random() - 5
      const z = -40 + 8 * random()
      shapes.push([x, y, z, 8 + 5 * random(), 8, -33])
      shapes.push([x + 6, y - 2, z + 2.5, 4.5, 5, -25])
      shapes.push([x - 9, y + 4, z - 3, 3, 3, -27])
      shapes.push([x - 3, y - 6, z + 6, 7, 5, -19])
    }
  }
  return shapes
}

export function talus(): Bluff[] {
  const rim: Bluff[] = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = side * (23 + i * 44)
      const y = -9 + 4 * Math.sin(i * side + 1)
      rim.push([x, y, -27, 5, 5.3, -15], [x - 5, y - 1, -24, 3.2, 3, -15])
      if (i > 0) rim.push([x + 4, y + 2, -26, 1.96, 2, -17])
    }
  }
  return rim
}
