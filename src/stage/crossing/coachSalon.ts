import * as THREE from 'three'
import type { Builder } from './coachBuilder.ts'
import type { CoachWindow } from './coachLayout.ts'
import { black, brass, bronze, colours, shadow } from './coachLivery.ts'

function curtains({ sheet, plate }: Builder, { x, width, bay }: CoachWindow, id: number, low: boolean) {
  const { curtain } = colours(id)
  for (const side of [-1, 1]) {
    const edge = x + side * width * 0.5
    const fullness = 0.123 + 0.023 * ((bay + 2 * side + id + 4) % 4)
    const hem = (v: number) => fullness * (0.54 + (v - 0.3) ** 2 * 2.28)
    sheet('velvet', curtain, fullness, 1, low ? 6 : 14, low ? 4 : 8, (u, v) => {
      const reach = side < 0 ? u : 1 - u
      const fold = Math.sin(reach * Math.PI * 5 + 0.36 * v)
      return [
        edge - side * (reach * hem(v) - 0.012),
        1.078 + v * 0.967,
        1.268 + 0.024 * fold + reach * 0.018,
        (0.71 + 0.35 * fold) * (1 - 0.51 * v),
      ]
    })
    plate('brass', brass, edge - side * hem(0.3) * 0.49, 1.371, 1.317, hem(0.3) + 0.019, 0.035)
    if (!low) {
      plate('brass', bronze, edge - side * hem(0.3) * 0.7, 1.29, 1.319, 0.012, 0.15)
      plate('brass', brass, edge - side * hem(0.3) * 0.7, 1.209, 1.321, 0.029, 0.067)
    }
  }
}

function bench({ box, plate, sheet }: Builder, { x, width }: CoachWindow, low: boolean) {
  const top = (u: number) => 1.379 - 0.105 * (2 * u - 1) ** 8
  const point = (u: number) => x + width * (u - 0.5)
  sheet('velvet', 0x862718, width, 0.65, low ? 8 : 24, 4, (u, v) => {
    const pleat = Math.abs(Math.sin(Math.PI * 8 * u))
    return [
      point(u),
      0.734 + (top(u) - 0.734) * v,
      0.406 + 0.026 * pleat - 0.048 * v,
      (0.47 + 0.4 * pleat) * (0.51 + 0.49 * v),
    ]
  })
  box('velvet', 0x58201a, x, 0.738, 0.784, width, 0.108, 0.82)
  sheet('brass', bronze, width, 0.036, low ? 8 : 18, 1, (u, v) => [point(u), top(u) + (v - 0.5) * 0.036, 0.39])
  if (low) return
  for (const side of [-1, 1]) {
    const center = x + side * width * 0.245
    sheet('velvet', 0xad815e, 0.35, 0.19, 6, 3, (u, v) => [
      center + (u - 0.5) * 0.35,
      1.218 + 0.19 * v - 0.022 * Math.sin(Math.PI * u),
      0.415 + Math.sin(Math.PI * v) * 0.024,
      0.44 + 0.12 * Math.cos(Math.PI * 6 * u),
    ])
    plate('velvet', 0x8b432e, center, 1.219, 0.426, 0.35, 0.009)
  }
}

function rearWindow({ box, plate, sheet }: Builder, { x, width, bay }: CoachWindow, id: number, low: boolean) {
  const blind = 0.48 + ((id * 11 + bay * 7) % 9) * 0.063
  const inner = width - 0.226
  const offset = x - width * 0.5
  box('wood', 0x6f3521, offset - 0.1175, 1.672, -1.29, 0.467, 1.274, 0.136)
  box('wood', 0xa4582e, x, 1.117, -1.246, width, 0.129, 0.114)
  box('wood', 0x602e1c, x, 2.207, -1.249, width, 0.253, 0.124)
  sheet('velvet', 0xc17c43, inner, blind, 6, 4, (u, v) => [
    x + inner * (u - 0.5),
    2.101 - blind * (1 - v),
    -1.218,
    (0.45 + 0.38 * Math.sin(Math.PI * u)) * (1 - 0.71 * v),
  ])
  plate('wood', 0x523020, x, 2.101 - blind, -1.206, inner, 0.034)
  if (!low) {
    for (let j = 0.055; j < blind; j += 0.055) plate('wood', 0x6e381b, x, 2.101 - j, -1.215, inner, 0.008)
  }
}

function lamp({ drum, sheet }: Builder, { x, width, bay }: CoachWindow, id: number, low: boolean) {
  const edge = x + (bay % 2 ? -1 : 1) * width * 0.323
  const hot = (id + bay * 7) % 5 !== 0
  const glass = hot ? new THREE.Color(1.53, 0.73, 0.28) : new THREE.Color(0.24, 0.12, 0.05)
  const sides = low ? 6 : 10
  drum('brass', bronze, edge, 2.14, -0.42, 0.019, 0.284, 'y', sides)
  drum('brass', brass, edge, 2.018, -0.42, 0.062, 0.067, 'y', sides)
  sheet('lens', glass, 0.58, 0.146, sides, 4, (u, v) => {
    const radius = 0.038 + Math.sin(Math.PI * v) * 0.054
    return [
      edge + radius * Math.sin(Math.PI * 2 * u),
      1.868 + 0.13 * v,
      -0.42 + radius * Math.cos(Math.PI * 2 * u),
      0.42 + 0.66 * Math.sin(Math.PI * v),
    ]
  })
  drum('brass', bronze, edge, 1.868, -0.42, 0.042, 0.03, 'y', sides)
}

export function cabin(b: Builder, start: number, end: number): void {
  const { box } = b
  const x = (end + start) * 0.5
  const width = end - start
  box('velvet', 0x201914, x, 0.199, 0, width, 0.046, 2.79)
  box('wood', 0x371c14, x, 2.282, -0.159, width, 0.056, 2.47)
  box('metal', shadow, x, 0.484, -1.339, width, 1.194, 0.15)
  box('metal', black, start + 0.031, 1.629, 0, 0.062, 1.316, 2.781)
  box('metal', black, end - 0.737, 1.629, 0, 1.474, 1.316, 2.781)
}

export function furnish(b: Builder, slot: CoachWindow, id: number, low: boolean): void {
  rearWindow(b, slot, id, low)
  bench(b, slot, low)
  lamp(b, slot, id, low)
  curtains(b, slot, id, low)
}
