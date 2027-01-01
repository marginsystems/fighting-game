import * as THREE from 'three'
import type { Builder } from './coachBuilder.ts'
import {
  backrest,
  cushion,
  sunward,
  seatAt,
  occupied,
  loneSide,
  jamb,
  ledgeEdge,
  tableEdge,
  tableHalf,
  tableTop,
  tableWall,
} from './coachLayout.ts'
import type { CoachWindow } from './coachLayout.ts'
import { black, brass, bronze, colours, shadow } from './coachLivery.ts'

const { PI, sin, cos } = Math
const walnut = 0x7a4a30,
  mahogany = 0x5e3a28

function curtains({ sheet, plate }: Builder, { x, width, bay }: CoachWindow, id: number, low: boolean) {
  const { curtain } = colours(id)
  for (const side of [-1, 1]) {
    const edge = x + side * width * 0.5
    const fullness = 0.123 + 0.023 * ((bay + 2 * side + id + 4) % 4)
    const hem = (v: number) => fullness * (0.54 + (v - 0.3) ** 2 * 2.28)
    sheet('velvet', curtain, fullness, 1, low ? 6 : 16, low ? 4 : 10, (u, v) => {
      const reach = side < 0 ? u : 1 - u
      const fold = sin(reach * PI * 5 + 0.36 * v)
      return [
        edge - side * (reach * hem(v) - 0.012),
        tableTop + v * (2.045 - tableTop),
        1.268 + 0.024 * fold + reach * 0.018,
        0.62 + 0.38 * fold,
      ]
    })
    plate('brass', brass, edge - side * hem(0.3) * 0.49, 1.371, 1.317, hem(0.3) + 0.019, 0.035)
    if (!low) {
      plate('brass', bronze, edge - side * hem(0.3) * 0.7, 1.29, 1.319, 0.012, 0.15)
      plate('brass', brass, edge - side * hem(0.3) * 0.7, 1.209, 1.321, 0.029, 0.067)
    }
  }
}

function seat({ box, sheet }: Builder, x: number, side: number, cloth: number, low: boolean) {
  const z0 = 0.44,
    z1 = ledgeEdge - 0.01,
    depth = z1 - z0
  const top = 1.5
  const cols = low ? 6 : 18,
    rows = low ? 4 : 7
  const height = (u: number) => top - cushion - 0.1 * Math.max(0, 1 - u * 5) ** 2
  const thick = (u: number, v: number) => {
    const edge = Math.min(1, u * 9) * Math.min(1, (1 - v) * 7)
    return Math.sqrt(Math.max(0, edge))
  }
  const spine = (v: number) => x + side * (0.06 + 0.08 * v)
  const order = (u: number) => (side > 0 ? u : 1 - u)
  sheet('velvet', cloth, depth, 0.7, cols, rows, (u, v) => {
    const s = order(u)
    const channel = Math.abs(sin(PI * 6 * s + PI / 2)) ** 0.7
    const k = thick(s, v)
    const bulge = (0.045 + 0.022 * channel) * k
    return [spine(v) - side * bulge, cushion + height(s) * v, z0 + depth * s, (0.5 + 0.5 * channel) * (0.7 + 0.3 * k)]
  })
  sheet('velvet', cloth, depth, 0.7, cols, 3, (u, v) => {
    const s = 1 - order(u)
    return [spine(v) + side * 0.06 * thick(s, v), cushion + height(s) * v, z0 + depth * s, 0.6]
  })
  box('velvet', cloth, x - side * 0.2, cushion - 0.06, (z0 + z1) / 2, 0.46, 0.12, depth)
  if (low) return
  sheet('wood', walnut, depth, 0.03, 6, 1, (u, v) => {
    const s = order(u)
    return [spine(1) + side * (v * 0.05 - 0.02), cushion + height(s) + 0.012 * sin(PI * v) + 0.004, z0 + depth * s]
  })
}

function table({ box, sheet }: Builder, { x, width, bay }: CoachWindow, id: number, low: boolean) {
  const lone = occupied(id, bay, width) === 1 ? loneSide(id, bay) : 0
  const half = lone ? tableHalf(width) * 0.8 : tableHalf(width),
    span = width / 2 + jamb / 2,
    mid = x + sunward - lone * 0.14
  const slab = (cx: number, w: number, z0: number, z1: number) => {
    box('wood', walnut, cx, tableTop - 0.012, (z0 + z1) / 2, w, 0.024, z1 - z0)
    box('brass', bronze, cx, tableTop - 0.014, z0 - 0.002, w, 0.006, 0.006)
  }
  slab(x, span * 2, ledgeEdge, tableWall + 0.02)
  slab(mid, half * 2, tableEdge, ledgeEdge)
  for (const s of [-1, 1])
    box(
      'brass',
      bronze,
      mid + s * (half + 0.002),
      tableTop - 0.018,
      (tableEdge + ledgeEdge) / 2,
      0.006,
      0.008,
      ledgeEdge - tableEdge,
    )
  box('wood', mahogany, mid, tableTop - 0.06, tableEdge + 0.04, half * 2 - 0.06, 0.06, 0.02)
  for (const s of [-1, 1])
    sheet('wood', mahogany, 0.3, 0.25, 1, 1, (u, v) => [
      mid + s * 0.02,
      tableTop - 0.03 - 0.25 * v * (s > 0 ? u : 1 - u),
      (s > 0 ? u : 1 - u) * 0.3 + tableEdge + 0.05,
      0.7,
    ])
  if (low) return
  const pick = id === 1 && bay === 6 ? 0 : (id * 5 + bay * 3) % 4
  const at = lone ? mid - lone * (half - 0.07) : mid + (id === 1 && bay === 6 ? 0.07 : 0),
    z = tableEdge + (lone ? 0.1 : 0.07)
  if (pick < 3) tumbler(sheet, at, z, pick)
  else if (lone) tumbler(sheet, at, z + 0.04, 1)
}

function tumbler(sheet: Builder['sheet'], x: number, z: number, kind: number) {
  const cup = kind % 2 === 0
  const h = cup ? 0.055 : 0.09,
    r = cup ? 0.038 : 0.03
  const turn = (u: number, rad: number, y: number, k: number): [number, number, number, number] => [
    x + rad * sin(2 * PI * u),
    tableTop + y,
    z + rad * cos(2 * PI * u),
    k,
  ]
  if (cup) {
    sheet('velvet', 0xa8a294, 0.3, 0.02, 12, 1, (u, v) =>
      turn(u, 0.065 * (1 - v) + 0.001, 0.004 + 0.008 * (1 - v), 0.9),
    )
    sheet('velvet', 0xa8a294, 0.24, h, 12, 3, (u, v) =>
      turn(u, r * (0.7 + 0.3 * sin(v * 1.6)), 0.01 + h * v, 0.8 + 0.2 * v),
    )
    sheet('velvet', 0x1c0f08, 0.2, 0.03, 12, 1, (u, v) => turn(u, r * (1 - v) + 0.001, h + 0.002, 1))
  } else {
    sheet('brass', 0x8a5a2a, 0.2, h, 12, 2, (u, v) => turn(u, r * (0.85 + 0.15 * v), h * 0.6 * v, 0.7 + 0.3 * v))
    sheet('brass', 0x9aa0a0, 0.2, 0.04, 12, 1, (u, v) => turn(u, r * (0.94 + 0.06 * v), h * (0.6 + 0.4 * v), 0.8))
  }
}

function rearWindow({ box, plate, sheet }: Builder, { x, width, bay }: CoachWindow, id: number, low: boolean) {
  const k = (id * 11 + bay * 7) % 9
  const hero = id === 1 && bay === 6
  const blind = hero ? 0.2 : 0.08 + k * 0.035
  const inner = Math.min(width - 0.56, 0.95)
  const span = width + jamb
  const pier = (span - inner) / 2
  const y0 = 1.36,
    y1 = 1.94
  for (const s of [-1, 1]) box('wood', mahogany, x + s * (inner / 2 + pier / 2), 1.62, -1.27, pier, 1.3, 0.1)
  box('wood', mahogany, x, (0.97 + y0) / 2, -1.27, inner, y0 - 0.97, 0.1)
  box('wood', mahogany, x, (y1 + 2.27) / 2, -1.27, inner, 2.27 - y1, 0.1)
  box('wood', walnut, x, y0 - 0.01, -1.22, inner + 0.1, 0.035, 0.1)
  for (const s of [-1, 1])
    box('wood', walnut, x + s * (inner / 2 + 0.02), (y0 + y1) / 2, -1.215, 0.04, y1 - y0 + 0.04, 0.03)
  box('wood', walnut, x, y1 + 0.02, -1.215, inner + 0.08, 0.04, 0.03)
  const glow = 0.75 + 0.25 * ((k % 4) / 3)
  sheet('vista', new THREE.Color(glow, glow, glow), inner, y1 - y0, 1, 1, (u, v) => [
    x + inner * (u - 0.5),
    y0 + (y1 - y0) * v,
    -1.3,
    1,
    u,
    v,
  ])
  sheet('lens', new THREE.Color(0.13, 0.1, 0.07), inner, blind, 8, 6, (u, v) => [
    x + inner * (u - 0.5),
    y1 - blind * (1 - v),
    -1.27,
    (0.6 + 0.4 * sin(PI * u)) * (1.15 - 0.6 * v),
  ])
  plate('wood', 0x3a2016, x, y1 - blind, -1.26, inner, 0.022)
  const { curtain } = colours(id)
  for (const s of [-1, 1])
    sheet('velvet', curtain, 0.14, y1 - y0, low ? 4 : 8, 4, (u, v) => {
      const r = s < 0 ? u : 1 - u
      const fold = sin(r * PI * 4)
      return [
        x + s * (inner / 2 + 0.03 - r * (0.1 + 0.08 * v * v)),
        y0 + (y1 - y0 + 0.04) * v,
        -1.2 + 0.015 * fold,
        0.6 + 0.4 * fold,
      ]
    })
  if (!low) {
    plate('brass', bronze, x, y1 - blind - 0.04, -1.255, 0.012, 0.07)
    for (const s of [-1, 1]) {
      const cx = x + s * (inner / 2 + pier / 2 + 0.02)
      box('wood', 0x6e4630, cx, 1.42, -1.215, pier - 0.14, 0.42, 0.015)
      box('brass', bronze, cx, 1.64, -1.205, pier - 0.14, 0.01, 0.01)
    }
    box('wood', 0x6e4630, x, 1.16, -1.215, inner - 0.1, 0.24, 0.015)
  }
}

function rack({ box, drum }: Builder, { x, width, bay }: CoachWindow, id: number, low: boolean) {
  const y = 2.04
  for (const z of [-1.12, -1.0, -0.9]) box('brass', bronze, x, y, z, width + jamb, 0.018, 0.018)
  box('brass', brass, x, y + 0.03, -0.86, width + jamb, 0.025, 0.02)
  box('brass', bronze, x - width / 2 - jamb / 2, y - 0.06, -1.05, 0.025, 0.14, 0.36)
  if (low) return
  const k = (id * 7 + bay * 11) % 5
  const hide = [0x5a3620, 0x3b2a22, 0x6b4a2c, 0x2f3236, 0x4a2a20][k]
  if (k !== 3) {
    const w = 0.5 + 0.08 * k,
      cx = x + (k % 2 ? 0.2 : -0.18)
    box('velvet', hide, cx, y + 0.12, -1.04, w, 0.21, 0.3)
    for (const s of [-0.3, 0.3]) box('velvet', 0x24170f, cx + s * w, y + 0.12, -1.04, 0.03, 0.22, 0.31)
  } else drum('velvet', 0x6d6250, x - 0.1, y + 0.11, -1.03, 0.1, 0.26, 'y', 12)
}

function lamp({ drum, sheet, box }: Builder, { x, width, bay }: CoachWindow, id: number, low: boolean) {
  const edge = x - width / 2 - jamb / 2
  const hot = (id + bay * 7) % 5 !== 0
  const light = hot ? new THREE.Color(2.0, 1.05, 0.42) : new THREE.Color(0.12, 0.09, 0.06)
  const sides = low ? 6 : 12
  box('brass', bronze, edge, 1.8, -1.21, 0.07, 0.14, 0.03)
  box('brass', brass, edge, 1.77, -1.15, 0.02, 0.02, 0.12)
  drum('brass', brass, edge, 1.78, -1.09, 0.03, 0.03, 'y', sides)
  sheet('lens', light, 0.4, 0.13, sides, 4, (u, v) => {
    const radius = 0.025 + 0.035 * sin(PI * (0.12 + 0.8 * v))
    return [edge + radius * sin(2 * PI * u), 1.79 + 0.11 * v, -1.09 + radius * cos(2 * PI * u), 0.5 + 0.5 * sin(PI * v)]
  })
}

export function cabin(b: Builder, start: number, end: number): void {
  const { box } = b
  const x = (end + start) * 0.5
  const width = end - start
  box('velvet', 0x2a2420, x, 0.199, 0, width, 0.046, 2.79)
  box('velvet', 0x8c8272, x, 2.262, -0.0, width, 0.012, 2.6)
  box('wood', 0x371c14, x, 2.282, -0.159, width, 0.03, 2.47)
  box('metal', shadow, x, 0.484, -1.36, width, 1.194, 0.1)
  box('wood', mahogany, x, 0.6, -1.23, width, 0.8, 0.02)
  box('wood', mahogany, x, 0.68, 1.285, width, 0.92, 0.015)
  box('metal', black, start + 0.031, 1.629, 0, 0.062, 1.316, 2.781)
  box('metal', black, end - 0.737, 1.629, 0, 1.474, 1.316, 2.781)
}

export function furnish(b: Builder, slot: CoachWindow, id: number, low: boolean): void {
  const cloth = [0x4e181a, 0x1f3a38, 0x4e1c20, 0x45301f, 0x24344a, 0x4e181a][id]
  rearWindow(b, slot, id, low)
  rack(b, slot, id, low)
  for (const side of [-1, 1]) seat(b, slot.x + side * (seatAt(id, slot, side) + backrest), side, cloth, low)
  table(b, slot, id, low)
  lamp(b, slot, id, low)
  curtains(b, slot, id, low)
}
