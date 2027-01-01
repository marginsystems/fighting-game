import { Vector3 } from 'three'

import { passengerLayout } from './passengerLayout.ts'
import type { MeshFile, CrowdMesh, CrowdMove } from '../people.ts'

function mesh({ read }: MeshFile, layout: CrowdMesh) {
  const n = layout.points
  return {
    name: layout.name,
    vertices: read(Float32Array, layout.place, 3 * n),
    uv: read(Uint16Array, layout.uv, 2 * n),
    bones: read(Uint8Array, layout.bones, 4 * n),
    weights: read(Uint8Array, layout.weights, 4 * n),
    part: read(Uint8Array, layout.part, n),
    index: read(Uint16Array, layout.index, 3 * layout.triangles),
  }
}

export interface Motion extends CrowdMove {
  rotations: Int16Array
  roots: Float32Array[]
}
export interface Model extends ReturnType<typeof mesh> {
  size: number
}
export interface PassengerRig {
  joints: Vector3[][]
  models: Model[]
  count: number
  clip: (name: string) => Motion
  parent: number[]
  head: number
  spine: number
}
export function passengerRig(file: ArrayBuffer, near: ArrayBuffer | null): PassengerRig {
  const { meta, detail } = passengerLayout(file, near)
  const count = meta.bones.length
  const joints = meta.types.map((t) => t.joints.map((v) => new Vector3(...v)))
  const models = meta.types.map((t, i) => ({ ...mesh(detail, detail.types[i]), size: t.size }))
  const clips = new Map(
    meta.moves.map((m) => [
      m.name,
      {
        ...m,
        rotations: meta.read(Int16Array, m.turn, (m.frames + 1) * count * 4),
        roots: m.place.map((offset) => meta.read(Float32Array, offset, (m.frames + 1) * 4)),
      },
    ]),
  )
  function clip(name: string) {
    const motion = clips.get(name)
    if (!motion) throw Error('Missing passenger performance ' + name)
    return motion
  }
  return {
    joints,
    models,
    count,
    clip,
    parent: meta.up,
    head: meta.bones.indexOf('Head'),
    spine: meta.bones.indexOf('spine_02'),
  }
}
