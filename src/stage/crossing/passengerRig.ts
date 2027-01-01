import { Vector3 } from 'three'

import { section, skeleton, type MeshLayout } from './passengerLayout.ts'

function mesh(chunk: ReturnType<typeof section>, layout: MeshLayout) {
  const { buffer, start } = chunk
  const n = layout.points
  return {
    name: layout.name,
    vertices: new Float32Array(buffer, start + layout.place, 3 * n),
    uv: new Uint16Array(buffer, start + layout.uv, 2 * n),
    bones: new Uint8Array(buffer, start + layout.bones, 4 * n),
    weights: new Uint8Array(buffer, start + layout.weights, 4 * n),
    part: new Uint8Array(buffer, start + layout.part, n),
    index: new Uint16Array(buffer, start + layout.index, 3 * layout.triangles),
  }
}

export function passengerRig(file: ArrayBuffer, near: ArrayBuffer | null) {
  const base = section(file),
    detail = near ? section(near) : base
  const meta = base.data
  if (!skeleton(meta) || meta.types.length !== detail.data.types.length) throw Error('Invalid passenger skeleton')
  const count = meta.bones.length
  if (
    !count ||
    meta.up.length !== count ||
    meta.up.some((parent, j) => (j ? parent < 0 || parent >= j : parent !== -1))
  )
    throw Error('Invalid passenger hierarchy')
  const joints = meta.types.map((t) => t.joints.map((v) => new Vector3(...v)))
  const models = meta.types.map((t, i) => {
    const layout: MeshLayout = detail.data.types[i]
    if (t.name !== layout.name || t.joints.length !== count) throw Error('Passenger binding mismatch')
    return { ...mesh(detail, layout), size: t.size }
  })
  const clips = new Map(
    meta.moves.map((m) => [
      m.name,
      {
        ...m,
        rotations: new Int16Array(file, base.start + m.turn, (m.frames + 1) * count * 4),
        roots: m.place.map((offset) => new Float32Array(file, base.start + offset, (m.frames + 1) * 4)),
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

export type PassengerRig = ReturnType<typeof passengerRig>
export type Motion = ReturnType<PassengerRig['clip']>
export type Model = PassengerRig['models'][number]
