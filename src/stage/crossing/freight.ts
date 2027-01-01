import * as T from 'three'
import { loadCargo, type CargoWall } from './deck-cargo.ts'
import { grain, iron, joinery, ochre, oxide, pitch, shade, zinc } from './deck-joinery.ts'
import type { Joinery, RailMaterials } from './deck-joinery.ts'

function layOak({ box, deck, steel, rod, rand }: Joinery, low: boolean) {
  const w = 0.23
  for (let j = 0; j < 16; j++) {
    const z = (j - 7.5) * w,
      end = -4 + rand() * 8
    for (const [l, r] of [
      [-8, end],
      [end, 8],
    ]) {
      box((l + r) / 2, -0.064, z, r - l - 0.005, 0.128, w - 0.004, shade(grain, 0.64 + 0.53 * rand()), deck)
      if (!low)
        for (const x of [l + 0.052, r - 0.052])
          for (const d of [-0.054, 0.054])
            rod(new T.Vector3(x, -0.006, z + d), new T.Vector3(x, 0.003, z + d), 0.013, iron, steel, 6)
    }
  }
  box(0, -0.21, 0, 16, 0.18, 3.67, pitch)
}

function underframe({ box, pin }: Joinery) {
  for (const side of [-1, 1]) {
    box(0, -0.146, side * 1.86, 16, 0.29, 0.079, oxide)
    box(0, -0.032, side * 1.83, 16, 0.058, 0.18, iron)
    box(0, -0.294, side * 1.84, 16, 0.053, 0.136, iron)
    for (let j = -6; j <= 6; j++) {
      const x = 1.16 * j
      box(x, -0.15, side * 1.902, 0.195, 0.27, 0.04, iron)
      for (const y of [-0.08, -0.214]) pin(x, y, side * 1.926)
      box(x + 0.58, -0.147, side * 1.901, 0.36, 0.075, 0.009, j % 2 ? ochre : oxide)
    }
  }
}

function straps({ box, rod, steel }: Joinery, low: boolean) {
  for (const x of [-4.48, -1.25, 2.35, 4.52]) {
    box(x, -0.011, 0, 0.122, 0.032, 3.57, iron)
    for (let j = -4; j <= 4; j++) {
      const at = (y: number) => new T.Vector3(x, y, j * 0.4)
      if (!low) rod(at(0.003), at(0.007), 0.03, pitch, steel, 12)
      rod(at(0.005), at(0.009), 0.019, zinc, steel, 6)
    }
  }
}

function safetyChain({ box, pin, add, rod, steel }: Joinery, low: boolean) {
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.56,
      y = i % 2 ? 0.39 : 0.32
    box(x, 0.15, -1.79, 0.084, y + 0.35, 0.09, oxide)
    box(x, y + 0.006, -1.79, 0.093, 0.062, 0.099, ochre)
    if (!low) {
      box(x, 0.027, -1.79, 0.147, 0.054, 0.155, iron)
      box(x, 0.074, -1.79, 0.115, 0.04, 0.121, oxide)
      box(x, y - 0.028, -1.79, 0.098, 0.017, 0.103, iron)
      box(x, y + 0.04, -1.79, 0.098, 0.015, 0.103, zinc)
      pin(x, 0.074, -1.728, 0.014)
    }
    pin(x, y - 0.054, -1.743)
    if (i === 3) break
    const point = (t: number) =>
      new T.Vector3(x + t * 1.56, y - 0.068 + (i % 2 ? -0.07 : 0.07) * t - 0.145 * Math.sin(Math.PI * t), -1.79)
    if (low) for (let k = 0; k < 8; k++) rod(point(k / 8), point((k + 1) / 8), 0.012, iron)
    else
      for (let k = 0; k < 32; k++) {
        const p = point(k / 32),
          q = point((k + 1) / 32),
          a = p.lerp(q, 0.5)
        const link = new T.TorusGeometry(0.017, 0.0045, 4, 9).scale(2.05, 1, 1)
        add(
          steel,
          link
            .rotateX(k % 2 ? 1.2 : -0.32)
            .rotateZ(Math.atan2(q.y - a.y, q.x - a.x))
            .translate(a.x, a.y, a.z),
          k % 2 ? iron : zinc,
        )
      }
  }
}

interface Freight {
  group: T.Group
  walls: CargoWall[]
  deck: T.MeshStandardMaterial
}
export function createFreight(materials: RailMaterials): Freight {
  const group = new T.Group()
  group.name = 'Cinder Line • flat wagon'
  const build = joinery(materials)
  layOak(build, materials.low)
  underframe(build)
  straps(build, materials.low)
  safetyChain(build, materials.low)
  build.flush(group)
  const walls = loadCargo(group, build)
  return { group, walls, deck: build.deck }
}
