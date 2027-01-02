import * as THREE from 'three'
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js'

type Allowed = Readonly<Record<string, number>>

interface Limits {
  enough: number
  off: number
  allowed: Allowed
  bend?: boolean
  sewn?: boolean
}

export const simplifierReady = (): Promise<void> => MeshoptSimplifier.ready

const BEND = 10

function bends(attributes: THREE.BufferGeometry['attributes'], off: number) {
  const { skinIndex, skinWeight } = attributes
  if (!skinIndex || !skinWeight) return []
  const way = (joint: number, k: number) => Math.sin(joint * (12.9 + k * 41.3) + k * 2.1)
  const along = new THREE.BufferAttribute(new Float32Array(skinIndex.count * 3), 3)
  for (let i = 0; i < skinIndex.count; i++)
    for (let k = 0; k < 3; k++) {
      let sum = 0
      for (let j = 0; j < 4; j++) sum += skinWeight.getComponent(i, j) * way(skinIndex.getComponent(i, j), k)
      along.setComponent(i, k, sum)
    }
  return [{ from: along, size: 3, most: off * BEND }]
}

export function shorter(
  { index, attributes }: THREE.BufferGeometry,
  { enough, off, allowed, bend = false, sewn = false }: Limits,
  long: ArrayLike<number> | undefined = index?.array,
): Uint32Array | null {
  const { position } = attributes
  if (!long || !position || !MeshoptSimplifier.supported || long.length <= enough * 3) return null
  const many = position.count
  const places = new Float32Array(many * 3)
  for (let i = 0; i < many; i++) places.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3)
  const extent = MeshoptSimplifier.getScale(places, 3)
  const kept = Object.entries(allowed).flatMap(([name, most]) => {
    const from = attributes[name]
    return from ? [{ from, size: Math.min(3, from.itemSize), most }] : []
  })
  if (bend) kept.push(...bends(attributes, off))
  const width = kept.reduce((sum, { size }) => sum + size, 0)
  const looks = new Float32Array(many * width)
  let at = 0
  for (const { from, size } of kept) {
    for (let i = 0; i < many; i++) for (let k = 0; k < size; k++) looks[i * width + at + k] = from.getComponent(i, k)
    at += size
  }
  MeshoptSimplifier.useExperimentalFeatures = true
  const [list] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(long),
    places,
    3,
    looks,
    width,
    kept.flatMap(({ size, most }) => Array<number>(size).fill(off / extent / most)),
    null,
    enough * 3,
    off,
    sewn ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute'],
  )
  return list.length && list.length < long.length ? list : null
}

export const listOf = ({ attributes }: THREE.BufferGeometry, list: Uint32Array): THREE.BufferAttribute =>
  new THREE.BufferAttribute(attributes.position.count > 65535 ? list : Uint16Array.from(list), 1)

export function fewer(geometry: THREE.BufferGeometry, limits: Limits): boolean {
  const list = Object.keys(geometry.morphAttributes).length ? null : shorter(geometry, limits)
  if (list) geometry.setIndex(listOf(geometry, list))
  return !!list
}
