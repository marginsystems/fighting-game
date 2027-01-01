import * as THREE from 'three'
import { builder } from './coachBuilder.ts'
import type { Builder } from './coachBuilder.ts'
import { canopy, chassis, veranda } from './coachFrame.ts'
import {
  carLength,
  coachNames,
  coachWindows,
  jamb,
  saloonEnd,
  saloonStart,
  shoulder,
  vestibule,
} from './coachLayout.ts'
import type { CoachWindow } from './coachLayout.ts'
import { brass, bronze, colours, finishes, iron, shadow } from './coachLivery.ts'
import type { CoachOptions } from './coachLivery.ts'
import { cabin, furnish } from './coachSalon.ts'
import { sash } from './coachSash.ts'

function vestibuleDoor({ sheet, plate, box }: Builder) {
  box('metal', shadow, 17.035, 1.236, 1.469, 1.131, 2.094, 0.034)
  box('wood', 0x7a4322, 17.035, 1.236, 1.487, 1.013, 2.04, 0.025)
  plate('velvet', 0x7d4021, 17.035, 1.659, 1.505, 0.723, 0.94)
  sheet('lens', 0xb2895a, 0.69, 0.892, 4, 4, (u, v) => [
    17.035 + (u - 0.5) * 0.69,
    1.223 + v * 0.892,
    1.509,
    0.15 + 0.52 * Math.sin(u * Math.PI) * v,
  ])
  for (let i = 0; i <= 2; i++) plate('brass', bronze, 16.854 + i * 0.181, 1.661, 1.517, 0.013, 0.99)
  plate('brass', brass, 17.035, 1.904, 1.521, 0.742, 0.016)
  plate('brass', brass, 17.388, 1.055, 1.529, 0.162, 0.028)
  for (const dir of [-1, 1]) {
    box('brass', bronze, 17.035 + dir * 0.374, 1.661, 1.512, 0.026, 1.002, 0.026)
    box('brass', brass, 17.035 + dir * 0.535, 0.897, 1.541, 0.034, 1.146, 0.037)
    for (const y of [0.35, 1.46]) box('brass', bronze, 17.035 + dir * 0.535, y, 1.501, 0.058, 0.058, 0.118)
  }
  for (const y of [1.162, 2.14]) box('brass', bronze, 17.035, y, 1.512, 0.77, 0.032, 0.034)
  for (let j = 0; j < 3; j++) {
    box('metal', iron, 17.035, 0.124 - j * 0.208, 1.388 + j * 0.087, 1.159, 0.072, 0.244)
    box('brass', bronze, 17.035, 0.134 - j * 0.208, 1.517 + j * 0.087, 1.159, 0.025, 0.029)
  }
  for (let j = 0; j < 8; j++) box('metal', shadow, 17.035, 0.477 + j * 0.057, 1.509, 0.776, 0.039, 0.048)
}

function lining({ plate, box, sheet }: Builder, id: number, x: number, width: number) {
  const { belt } = colours(id)
  sheet('enamel', belt, width, 0.288, 1, 6, (u, v) => [
    x + width * (u - 0.5),
    2.302 + 0.288 * v,
    1.421 + 0.026 * Math.sin(v * Math.PI),
    1.14 - 0.33 * v,
  ])
  box('enamel', belt, x, 0.343, 1.43, width, 0.105, 0.035)
  box('enamel', shadow, x, 0.935, 1.434, width, 0.102, 0.048)
  for (const y of [0.277, 0.406, 0.928, 1.02, 2.298, 2.6]) {
    const trim = y === 1.02 ? bronze : brass
    const height = y === 0.928 ? 0.033 : 0.021
    box('wood', 0x372318, x, y, 1.446, width, height + 0.015, 0.026)
    sheet('brass', trim, width, height, 1, 4, (u, v) => [
      x + width * (u - 0.5),
      y + (v - 0.5) * height,
      1.46 + 0.008 * Math.sin(v * Math.PI),
      0.41 + 0.57 * v,
    ])
  }
  plate('signs', 0xffffff, x, 2.45, 1.458, 5.1, 0.256, [4, 0, 1016, 96])
  box('enamel', shadow, x, 0.663, 1.458, 2.32, 0.284, 0.05)
  for (const y of [0.528, 0.798]) box('brass', brass, x, y, 1.485, 2.28, 0.015, 0.022)
  plate('signs', 0xffffff, x, 0.661, 1.492, 1.84, 0.227, [(id % 3) * 340 + 2, id < 3 ? 104 : 176, 336, 72])
  for (const side of [-1, 1]) {
    const span = width / 2 - 2.994
    const middle = x + side * (2.795 + span * 0.5)
    for (const y of [2.409, 2.49]) plate('brass', brass, middle, y, 1.457, span, 0.017)
    plate('brass', brass, x + side * 1.128, 0.663, 1.496, 0.022, 0.274)
    plate('brass', bronze, x + side * 1.002, 0.663, 1.497, 0.1, 0.03)
  }
}

function pier({ box, sheet }: Builder, left: number, paint: number, low: boolean) {
  box('enamel', paint, left, 1.665, 1.36, jamb, 1.202, 0.122)
  box('enamel', shadow, left, 1.685, 1.428, 0.096, 1.092, 0.018)
  box('brass', bronze, left, 1.68, 1.441, 0.029, 0.935, 0.019)
  if (low) return
  for (const y of [0.471, 0.651, 0.838, 1.19, 2.174, 2.56]) {
    const z = y > 2.4 ? 1.455 : y > 1 ? 1.453 : 1.423
    sheet('brass', y > 1 ? brass : bronze, 0.11, 0.02, 6, 1, (u, v) => [
      left + Math.cos(u * Math.PI * 2) * 0.018 * (1 - v),
      y + Math.sin(u * Math.PI * 2) * 0.018 * (1 - v),
      z + v * 0.012,
    ])
  }
}

function panel({ box, plate, sheet }: Builder, { x, width }: CoachWindow, paint: number) {
  box('enamel', shadow, x, 0.649, 1.429, width + 0.105, 0.359, 0.018)
  sheet('enamel', paint, width, 0.317, 1, 4, (u, v) => [
    x + (u - 0.5) * (width + 0.063),
    0.482 + v * 0.317,
    1.442 + 0.018 * Math.sin(v * Math.PI),
    1.08 - v * 0.61,
  ])
  for (const y of [0.488, 0.793]) plate('brass', bronze, x, y, 1.462, width + 0.04, 0.014)
  for (const side of [-1, 1]) {
    const edge = x + side * (width / 2 + 0.023)
    plate('brass', bronze, edge, 0.64, 1.462, 0.015, 0.314)
    sheet('brass', brass, 0.065, 0.084, 1, 1, (u, v) => [edge + (u - v) * 0.046, 0.64 + (u + v - 1) * 0.065, 1.467])
  }
}

function coachwork(b: Builder, id: number, low: boolean) {
  const start = saloonStart(id)
  const width = saloonEnd - start
  const x = start + width / 2
  const { paint } = colours(id)
  for (const side of [-1, 1]) b.box('enamel', paint, x, 0.624, side * 1.36, width, 0.88, 0.122)
  b.box('enamel', paint, x, 2.462, 0, width, 0.392, 2.842)
  b.box('enamel', paint, start + shoulder / 2, 1.665, 1.36, shoulder, 1.202, 0.122)
  b.box('enamel', paint, saloonEnd - vestibule / 2, 1.665, 1.36, vestibule, 1.202, 0.122)
  lining(b, id, x, width)
  cabin(b, start, saloonEnd)
  for (const slot of coachWindows(id)) {
    const span = slot.width + jamb
    pier(b, slot.x - span / 2, paint, low)
    sash(b, slot, paint, low)
    furnish(b, slot, id, low)
    if (!low && Math.abs(slot.x - x) > 1.16 + span * 0.45) panel(b, slot, paint)
  }
  vestibuleDoor(b)
}

export function createExpress(options: CoachOptions): THREE.Group {
  const { low } = options
  const group = new THREE.Group()
  group.name = 'Sunwake Limited'
  const materials = finishes(options)
  for (const [id, name] of coachNames.entries()) {
    const car = new THREE.Group()
    car.name = 'Express ' + name
    car.position.x = carLength * id
    group.add(car)
    const b = builder(car, materials)
    chassis(b, low)
    coachwork(b, id, low)
    canopy(b, low)
    if (id === 0) veranda(b, low)
    b.finish()
  }
  return group
}
