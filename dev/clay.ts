import { isSkinnedMesh } from '../src/geometry.ts'
import type { World } from '../src/view/world.ts'
import * as THREE from 'three'

const LOOK = {
  sable: { skin: 0xd9a88a, cloth: 0x2f6f96, top: 1.455, arm: 0.185 },
  mako: { skin: 0xc98f6a, cloth: 0x8a4a22, top: 1.17, arm: 9 },
}
export function clay(world: World, { stage = false } = {}): void {
  const { scene, cast } = world
  for (const h of cast)
    h.body.group.traverse((o) => {
      if (!isSkinnedMesh(o) || !(o.material instanceof THREE.Material) || /eye|hair/i.test(o.material.name)) return
      const L = LOOK[h.who === 'mako' ? 'mako' : 'sable'],
        p = o.geometry.attributes.position,
        c = new Float32Array(p.count * 3),
        skin = new THREE.Color(L.skin),
        cloth = new THREE.Color(L.cloth)
      for (let i = 0; i < p.count; i++)
        (p.getY(i) < L.top && (Math.abs(p.getZ(i)) < L.arm || p.getY(i) < 1.1) ? cloth : skin).toArray(c, i * 3)
      o.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3))
      o.material = new THREE.MeshStandardMaterial({ name: o.material.name, vertexColors: true, roughness: 0.75 })
    })
  if (stage) return
  world.stage.group.visible = false
  scene.background = new THREE.Color(0x55585c)
  scene.environment = null
  const grid = new THREE.GridHelper(12, 24, 0x222222, 0x3a3d40)
  grid.position.y = 0.002
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x7a7d80, roughness: 1 }),
  )
  floor.receiveShadow = true
  const key = new THREE.DirectionalLight(0xffffff, 2.2)
  key.position.set(-3, 7, 5)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 5, bottom: -3, near: 1, far: 24 })
  scene.add(grid, floor, key, new THREE.HemisphereLight(0xffffff, 0x8a8580, 1.7))
  for (const x of [-5.1, 5.1]) {
    const w = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 1.1, 6),
      new THREE.MeshStandardMaterial({ color: 0x8c3b2a, transparent: true, opacity: 0.35 }),
    )
    w.position.set(x, 0.55, 0)
    scene.add(w)
  }
}
