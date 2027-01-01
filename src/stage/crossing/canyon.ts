import type { MovingScenery } from './deck-joinery.ts'
import type { Environment } from '../options.ts'
import * as T from 'three'
import { sandstone } from './canyon-sand.ts'
import type { Boulder } from './canyon-talus.ts'
import { windArch } from './canyon-arch.ts'
import { bluffs, column, type Bluff } from './canyon-bluffs.ts'
import { chimneys, monuments, passLength, ravines, skyline, talus } from './canyon-ridges.ts'

interface CanyonOptions extends Partial<Environment> {
  rock: T.MeshStandardMaterialParameters
  low: boolean
  rocks?: Boulder[]
  sunlight?: { value: number }
}
type Belt = { row: T.Group; period: number; ratio: number }

function repeat(row: T.Group, geometry: T.BufferGeometry, material: T.Material, period: number) {
  for (let i = -1; i <= 1; i++) {
    const mesh = new T.Mesh(geometry, material)
    mesh.name = row.name
    mesh.position.x = i * period
    row.add(mesh)
  }
}

export function createCanyon(options: CanyonOptions): MovingScenery {
  const group = new T.Group()
  const layers: Belt[] = []
  group.name = 'Painted gorge'
  const material = sandstone(
    options.rock,
    options.blue ?? { value: 1 },
    options.gain ?? { value: 1 },
    options.sunlight ?? { value: 1 },
  )
  let seed = 75957
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  function belt(name: string, period: number, ratio: number, shapes: Bluff[]) {
    const row = new T.Group()
    row.name = name
    shapes.sort((a, b) => a[0] - b[0])
    const columns = shapes.map((s) => column(random, options.low, s))
    for (let i = 0; i < columns.length; i += 7) {
      const part = columns.slice(i, i + 7)
      const lo = part[0].shape[0] - 70,
        hi = part[part.length - 1].shape[0] + 30
      const around = columns.filter((c) => c.shape[0] > lo && c.shape[0] < hi)
      repeat(row, bluffs(part, options.rocks, around), material, period)
    }
    group.add(row)
    layers.push({ row, period, ratio })
    return { row, casters: columns.filter((c) => Math.abs(c.shape[0]) < 60).map((c) => c.caster) }
  }

  belt('Blue rim', 612, 0.14, skyline(random))
  belt('Painted towers', 566, 0.31, monuments(random))
  belt('Ravines', 510, 0.49, ravines(random))
  const archPeriod = passLength * 0.64
  const supports = chimneys(random)
  for (const shape of supports) shape[0] -= 4.8
  const { row: near, casters } = belt('Chimneys', archPeriod, 0.64, supports)
  const arch = windArch(random, options.low, casters, -4.8, -48)
  for (let i = -1; i <= 1; i++) {
    const rock = new T.Mesh(arch, material)
    rock.name = 'Wind arch'
    rock.position.x = i * archPeriod
    near.add(rock)
  }
  belt('Broken ledges', passLength * 0.87, 0.87, talus())

  function update(distance: number) {
    for (const { row, period, ratio } of layers) {
      const offset = (distance - 101) * ratio
      row.position.x = Math.round(offset / period) * period - offset
    }
  }
  update(0)
  return { group, update }
}
