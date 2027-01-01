import type { BoxGeometry, Group, MeshBasicMaterial, SphereGeometry } from 'three'
import type { Surfaces } from './light.ts'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

interface Rail {
  rail: Group
  sign: number
  angle: number
  speed: number
}
export function makeRails(group: Group, materials: Surfaces | Record<string, MeshBasicMaterial>): Rail[] {
  const rails: Rail[] = []
  for (const sign of [-1, 1]) {
    const rail = new THREE.Group()
    rail.name = sign < 0 ? 'barrier_l' : 'barrier_r'
    rail.position.x = sign * 5.24
    const wood: THREE.BufferGeometry[] = [],
      metal: THREE.BufferGeometry[] = []
    function add(g: BoxGeometry | SphereGeometry, tone: number[], parts = wood) {
      const c = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
      for (let i = 0; i < c.count; i++) c.setXYZ(i, tone[0], tone[1], tone[2])
      g.setAttribute('color', c)
      parts.push(g)
    }
    const red = [1.9, 0.5, 0.36],
      gold = [0.9, 0.68, 0.25]
    for (let i = -2; i <= 2; i++) {
      const z = i * 0.95
      add(new THREE.BoxGeometry(0.155, 1.06, 0.155).translate(0, 0.515, z), red)
      for (const y of [0.1, 0.93, 1.048]) add(new THREE.BoxGeometry(0.17, 0.057, 0.17).translate(0, y, z), gold, metal)
      add(new THREE.SphereGeometry(0.085, 12, 8).scale(1, 1.38, 1).translate(0, 1.14, z), gold, metal)
    }
    for (let i = -9; i <= 9; i++)
      if (i % 5) add(new THREE.BoxGeometry(0.047, 0.48, 0.052).translate(0, 0.483, i * 0.19), red)
    for (const y of [0.21, 0.69, 0.875]) add(new THREE.BoxGeometry(0.108, 0.086, 3.96).translate(0, y, 0), red)
    rail.add(
      new THREE.Mesh(mergeGeometries(wood), materials.wood),
      new THREE.Mesh(mergeGeometries(metal), materials.metal),
    )
    group.add(rail)
    rails.push({ rail, sign, angle: 0, speed: 0 })
  }
  return rails
}
