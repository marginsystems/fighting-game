import * as THREE from 'three'
import type { MovingScenery, RailMaterials } from './deck-joinery.ts'
import type { Fabrication, Point } from './trestle-parts.ts'
import { fabrication, span } from './trestle-parts.ts'

const rail = -1.1
const iron = 0x332f30,
  oxide = 0x783b27,
  red = 0xb83d1f,
  zinc = 0xb9b7ab
const cedar = 0x996740,
  oak = 0x845035,
  yellow = 0xf2b23a

function deck({ steel, timber, beam, block, rod }: Fabrication, low: boolean) {
  for (const dir of [-1, 1]) {
    const z = dir * 0.749
    block(steel, zinc, 12, rail - 0.022, z, span, 0.044, 0.082)
    block(steel, iron, 12, rail - 0.088, z, span, 0.088, 0.031)
    block(steel, oxide, 12, rail - 0.146, z, span, 0.028, 0.162)
    for (let i = 0; i < 4; i++) {
      const x = i * 6 + 1.3
      block(steel, oxide, x, rail - 0.085, z + 0.036, 0.684, 0.079, 0.041)
      if (!low)
        for (const dx of [-0.25, -0.09, 0.09, 0.25]) {
          block(steel, zinc, x + dx, rail - 0.084, z + 0.065, 0.031, 0.031, 0.026)
        }
    }
    const girder = dir * 1.061
    block(steel, oxide, 12, -2.021, girder, span, 0.812, 0.141)
    for (const y of [-1.566, -2.459]) block(steel, red, 12, y, girder, span, 0.103, 0.335)
    for (let i = 0; i < 16; i++) {
      const x = 0.75 + i * 1.5
      block(steel, red, x, -2.025, girder, 0.078, 0.811, 0.291)
      if (!low && dir === 1) {
        for (const y of [-1.727, -2.025, -2.315]) block(steel, zinc, x, y, girder + 0.154, 0.039, 0.039, 0.027)
      }
    }
    for (const x of [4, 8]) {
      block(steel, iron, x, -2.569, girder, 0.575, 0.142, 0.51)
      const foot = x === 4 ? 1 : 11
      beam(steel, oxide, [x, -2.627, girder], [foot, -25, dir * 3.089], 0.43, 0.436)
    }
    beam(steel, red, [4, -2.671, girder], [8.563, -6.91, dir * 1.449], 0.183, 0.18)
    beam(steel, red, [8, -2.671, girder], [3.437, -6.91, dir * 1.449], 0.183, 0.18)
    block(steel, iron, 6, -6.909, dir * 1.449, 5.529, 0.243, 0.329)
  }
  for (let i = 0; i < 40; i++) {
    const x = i * 0.6 + 0.3
    const y = low ? -1.388 : -1.398
    beam(timber, i % 3 ? oak : cedar, [x, y, -1.374], [x, y, 1.374], low ? 0.256 : 0.236, 0.249)
    if (!low) for (const z of [-0.749, 0.749]) block(steel, iron, x, -1.269, z, 0.187, 0.022, 0.297)
  }
  for (let i = 0; i < 3; i++) block(timber, i === 1 ? oak : cedar, 12, -1.381, -1.496 - i * 0.206, span, 0.103, 0.184)
  for (let i = 0; i < 6; i++) {
    const x = i * 4
    block(steel, oxide, x, -1.535, -1.601, 0.16, 0.206, 1.14)
    beam(steel, iron, [x, -1.43, -2.037], [x, -2.34, -1.112], 0.097)
    block(steel, oxide, x, -1.021, -1.981, 0.068, 0.882, 0.074)
    block(steel, yellow, x, -0.627, -1.981, 0.076, 0.087, 0.079)
    for (let j = 0; j < 4; j++) {
      const height = (a: number) => -0.688 - 0.031 * a * (4 - a)
      beam(steel, iron, [x + j, height(j), -1.981], [x + j + 1, height(j + 1), -1.981], 0.026)
    }
  }
  for (const x of [4, 8]) {
    rod(steel, iron, [x, -2.557, -1.186], [x, -2.557, 1.186], 0.31)
  }
}

function lineside({ steel, timber, amber, beam, rod, block }: Fabrication, low: boolean) {
  const pole = 16,
    post = -2.079
  rod(timber, cedar, [pole, -1.634, post], [pole, 5.239, post], 0.183)
  for (const y of [-1.51, -1.169, -0.279, 4.384, 5.002]) {
    rod(steel, iron, [pole, y, post], [pole, y + 0.069, post], 0.215)
  }
  block(timber, oak, pole, 4.828, post, 0.149, 0.154, 1.011)
  for (const side of [-1, 1]) {
    const z = post + side * 0.378
    beam(steel, iron, [pole, 4.362, post], [pole, 4.773, z], 0.041)
    rod(steel, zinc, [pole, 4.894, z], [pole, 5.128, z], 0.05)
    for (const y of [4.959, 5.052]) rod(steel, 0x7eada1, [pole, y, z], [pole, y + 0.054, z], 0.136)
    const point = (t: number): Point => [pole + t * span, 5.013 - 1.948 * t * (1 - t), z]
    const steps = low ? 8 : 16
    for (let j = 0; j < steps; j++) beam(steel, iron, point(j / steps), point((j + 1) / steps), 0.017)
  }
  const x = 14
  block(steel, iron, x, -0.424, post, 0.123, 2.212, 0.129)
  block(steel, oxide, x, -0.673, post, 0.546, 0.742, 0.294)
  block(steel, iron, x, -0.651, -1.927, 0.46, 0.63, 0.042)
  block(steel, red, x, -0.278, post, 0.624, 0.074, 0.381)
  if (!low) {
    for (let j = 0; j < 4; j++) block(steel, zinc, x, -0.49 - j * 0.054, -1.892, 0.284, 0.017, 0.047)
    rod(steel, oxide, [x + 0.174, -0.326, post], [x + 0.174, 0.265, post], 0.048)
    block(steel, zinc, x + 0.174, 0.254, post, 0.093, 0.119, 0.082)
    block(steel, oxide, x + 0.08, 0.211, post, 0.242, 0.062, 0.062)
  }
  block(steel, yellow, x, 0.177, post, 0.131, 0.246, 0.138)
  rod(steel, iron, [x, 0.513, post], [x, 0.933, post], 0.316)
  rod(steel, red, [x, 0.901, post], [x, 0.975, post], 0.396)
  rod(steel, iron, [x, 0.96, post], [x, 1.059, post], 0.172)
  rod(steel, zinc, [x, 0.737, post + 0.065], [x, 0.737, post + 0.234], 0.252)
  if (!low) {
    rod(steel, iron, [x, 0.737, post + 0.229], [x, 0.737, post + 0.248], 0.221)
    rod(steel, zinc, [x, 0.944, post], [x, 0.98, post], 0.277)
    for (const side of [-1, 1]) {
      const dx = x + 0.132 * side
      rod(steel, zinc, [dx, 0.545, post + 0.112], [dx, 0.916, post + 0.112], 0.028)
      block(steel, iron, x + 0.224 * side, -0.652, post + 0.179, 0.044, 0.127, 0.035)
    }
  }
  rod(amber, new THREE.Color(2.76, 0.792, 0.087), [x, 0.737, post + 0.227], [x, 0.737, post + 0.256], 0.185)
  if (!low) rod(amber, new THREE.Color(3.5, 1.67, 0.31), [x, 0.737, post + 0.254], [x, 0.737, post + 0.261], 0.125)
}

export function createBridge({ metal, wood, low }: RailMaterials): MovingScenery {
  const group = new THREE.Group()
  group.name = 'Canyon trestle'
  group.position.z = -6.6
  const b = fabrication({ metal, wood, low })
  deck(b, low)
  lineside(b, low)
  b.assemble(group)
  return {
    group,
    update(distance: number) {
      group.position.x = -THREE.MathUtils.euclideanModulo(distance, span)
    },
  }
}
