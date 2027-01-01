import * as THREE from 'three'
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js'

type Allowed = Readonly<Record<string, number>>

interface Limits {
  enough: number
  off: number
  allowed: Allowed
}

export const simplifierReady = (): Promise<void> => MeshoptSimplifier.ready

export function fewer(geometry: THREE.BufferGeometry, { enough, off, allowed }: Limits): boolean {
  const { index, attributes } = geometry
  const { position } = attributes
  if (!index || !position || !MeshoptSimplifier.supported) return false
  if (index.count <= enough * 3 || Object.keys(geometry.morphAttributes).length) return false
  const many = position.count
  const places = new Float32Array(many * 3)
  for (let i = 0; i < many; i++) places.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3)
  const extent = MeshoptSimplifier.getScale(places, 3)
  const kept = Object.entries(allowed).flatMap(([name, most]) => {
    const from = attributes[name]
    return from ? [{ from, size: Math.min(3, from.itemSize), weight: off / extent / most }] : []
  })
  const width = kept.reduce((sum, { size }) => sum + size, 0)
  const looks = new Float32Array(many * width)
  let at = 0
  for (const { from, size } of kept) {
    for (let i = 0; i < many; i++) for (let k = 0; k < size; k++) looks[i * width + at + k] = from.getComponent(i, k)
    at += size
  }
  MeshoptSimplifier.useExperimentalFeatures = true
  const [list] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(index.array),
    places,
    3,
    looks,
    width,
    kept.flatMap(({ size, weight }) => Array<number>(size).fill(weight)),
    null,
    enough * 3,
    off,
    ['ErrorAbsolute'],
  )
  if (!list.length || list.length >= index.count) return false
  geometry.setIndex(new THREE.BufferAttribute(many > 65535 ? list : Uint16Array.from(list), 1))
  return true
}
