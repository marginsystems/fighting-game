import {
  BufferAttribute,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  TextureLoader,
} from 'three'
import type { Texture } from 'three'
import { passengerRig } from './passengerRig.ts'
import type { Model, PassengerRig } from './passengerRig.ts'
import { passengerLight } from './passengerLight.ts'
import type { CabinLight } from './passengerLight.ts'
import { seating } from './seating.ts'
import type { Traveller } from './seating.ts'
import { passengerMotion } from './passengerMotion.ts'
import { hats } from './passengerHats.ts'

const base = import.meta.env?.BASE_URL || './'
const visible = new Set([0, 1, 2, 3, 4, 9, 10, 14])

interface PassengerFiles {
  rig: PassengerRig
  maps: Record<string, Texture>
}
export async function loadPassengers(low: boolean): Promise<PassengerFiles> {
  const root = base + 'stage/'
  const loader = new TextureLoader()
  const maps: Record<string, Texture> = {}
  async function portrait(key: string) {
    const t = await loader.loadAsync((low ? base + 'phone/' : root) + 'crowd_' + key + '.webp')
    t.flipY = false
    if (key === 'color') t.colorSpace = 'srgb'
    t.anisotropy = 4
    maps[key] = t
  }
  async function read(name: string) {
    const res = await fetch(root + name + '.bin')
    if (!res.ok) throw Error('Passenger asset unavailable ' + name)
    return res.arrayBuffer()
  }
  const [source, detail] = await Promise.all([
    read('crowd'),
    low ? null : read('crowd_near'),
    ...['color', 'normal', 'mask'].map(portrait),
  ])
  return { rig: passengerRig(source, detail), maps }
}

function body(model: Model, seats: Traveller[]) {
  const g = new InstancedBufferGeometry()
  const { vertices, uv, bones, weights, part, index } = model
  let crown = 0
  for (let j = 0; j < part.length; j++) if (part[j] === 0) crown = Math.max(crown, vertices[3 * j + 1])
  const faces = []
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2]
    if (visible.has(part[a]) && visible.has(part[b]) && visible.has(part[c])) faces.push(a, b, c)
  }
  g.setIndex(faces)
  g.setAttribute('position', new BufferAttribute(vertices, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2, true))
  g.setAttribute('bones', new BufferAttribute(bones, 4))
  g.setAttribute('weights', new BufferAttribute(weights, 4, true))
  g.setAttribute('part', new BufferAttribute(part, 1))
  const streams: { attribute: InstancedBufferAttribute; values: Float32Array }[] = []
  const attr = (key: string, width: number, get: (p: Traveller) => number[]) => {
    const values = new Float32Array(seats.flatMap(get))
    const attribute = new InstancedBufferAttribute(values.slice(), width)
    streams.push({ attribute, values })
    g.setAttribute(key, attribute)
  }
  attr('row', 1, (p) => [p.index])
  attr('crown', 1, () => [crown])
  attr('skin', 4, (p) => [...new Color(p.skin).toArray(), p.timing])
  attr('coat', 4, (p) => [...new Color(p.coat).toArray(), p.timing])
  attr('locks', 4, (p) => [...new Color(p.hair).toArray(), Number(p.hat)])
  let start = -1
  let stop = -1
  function windowAt(tail: number) {
    let a = 0
    while (a < seats.length && seats[a].x + tail <= -24) a++
    let b = a
    while (b < seats.length && seats[b].x + tail < 24) b++
    if (a === start && b === stop) return
    start = a
    stop = b
    g.instanceCount = b - a
    if (!g.instanceCount) return
    for (const { attribute, values } of streams) {
      attribute.array.set(values.subarray(a * attribute.itemSize, b * attribute.itemSize))
      attribute.needsUpdate = true
    }
  }
  return { g, crown, windowAt }
}

interface Passengers {
  update(dt: number, focus: number, height: number): void
  startle(x: number, power: number): void
  reset: () => void
  dispose(): void
}
export function passengers(train: Group, { maps, rig }: PassengerFiles, light: CabinLight): Passengers {
  const seats = seating(rig)
  const group = new Group()
  group.name = 'Sunwake passengers'
  train.add(group)
  const motion = passengerMotion(rig, seats)
  const material = passengerLight(motion.texture, maps, light)
  const batches: ((tail: number) => void)[] = []
  const crowns: number[] = []
  for (const [type, model] of rig.models.entries()) {
    const { g, crown, windowAt } = body(
      model,
      seats.filter((p) => p.type === type),
    )
    crowns.push(crown)
    const mesh = new Mesh(g, material)
    mesh.name = 'Travellers ' + model.name
    mesh.frustumCulled = false
    group.add(mesh)
    batches.push((tail) => {
      windowAt(tail)
      mesh.visible = g.instanceCount > 0
    })
  }
  const hatsAt = hats(group, seats, crowns, rig, motion.texture.image.data)
  return {
    update(dt: number, focus: number, height: number) {
      motion.update(dt, train.position.x, focus, height)
      group.visible = train.position.x < 19 && train.position.x > -126
      if (group.visible) {
        for (const updateBatch of batches) updateBatch(train.position.x)
        hatsAt(train.position.x)
      }
    },
    startle(x: number, power: number) {
      motion.startle(train.position.x, x, power)
    },
    reset: motion.reset,
    dispose() {
      motion.texture.dispose()
      for (const t of Object.values(maps)) t.dispose()
    },
  }
}
