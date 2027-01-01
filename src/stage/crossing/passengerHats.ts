import {
  Color,
  DoubleSide,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Vector2,
  Float32BufferAttribute,
} from 'three'
import type { Group } from 'three'
import type { Traveller } from './seating.ts'
import type { PassengerRig } from './passengerRig.ts'

function felt() {
  const profile = [
    [0.004, -0.056],
    [0.113, -0.058],
    [0.183, -0.062],
    [0.196, -0.06],
    [0.196, -0.055],
    [0.115, -0.049],
    [0.113, -0.044],
    [0.112, -0.013],
    [0.11, -0.01],
    [0.103, 0.043],
    [0.087, 0.055],
    [0.054, 0.038],
    [0.002, 0.039],
  ]
  const mesh = new LatheGeometry(
    profile.map(([x, y]) => new Vector2(x, y)),
    24,
  )
  const shades = []
  const p = mesh.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const row = i % profile.length
    const edge = 0.013 * Math.cos(Math.atan2(p.getX(i), p.getZ(i)) * 2)
    p.setY(i, p.getY(i) - (row >= 1 && row <= 4 ? edge : 0))
    p.setX(i, p.getX(i) * 0.91)
    p.setZ(i, p.getZ(i) * 1.1)
    const value = row === 6 || row === 7 ? 0.094 : row === 8 ? 0.56 : 1
    shades.push(value, value, value)
  }
  mesh.computeVertexNormals()
  mesh.setAttribute('color', new Float32BufferAttribute(shades, 3))
  return mesh
}

export function hats(group: Group, people: Traveller[], crowns: number[], rig: PassengerRig, data: ArrayLike<number>) {
  const list = people.filter((p) => p.hat)
  const mesh = new InstancedMesh(
    felt(),
    new MeshStandardMaterial({ side: DoubleSide, roughness: 0.85, vertexColors: true }),
    list.length,
  )
  const transform = new Matrix4(),
    tilt = new Matrix4()
  const shades = [0xe3af6d, 0x653e25, 0x272a2e, 0x8e5e34, 0xdec295].map((v) => new Color(v))
  mesh.frustumCulled = false
  mesh.name = 'Felt hats'
  group.add(mesh)
  return (tail: number): void => {
    let count = 0
    for (const p of list) {
      if (Math.abs(p.x + tail) >= 24) continue
      tilt.makeRotationZ((p.timing - 0.5) * 0.23).setPosition(0, crowns[p.type], -0.008)
      transform
        .fromArray(data, (p.index * rig.count + rig.head) * 16)
        .transpose()
        .multiply(tilt)
      mesh.setMatrixAt(count, transform)
      mesh.setColorAt(count, shades[p.index % shades.length])
      count++
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
}
