// The arena. A bare floor with a key light until the real one lands.
import * as THREE from 'three'
export async function createStage() {
  const group = new THREE.Group(), floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a4643, roughness: .7 })), back = new THREE.Mesh(new THREE.PlaneGeometry(60, 24).translate(0, 8, -9), new THREE.MeshStandardMaterial({ color: 0x35302c, roughness: 1 }))
  floor.receiveShadow = true; const key = new THREE.DirectionalLight(0xffe2c4, 3.2), rim = new THREE.DirectionalLight(0xffa866, 2.4), sky = new THREE.HemisphereLight(0xb9c0c8, 0x3a2f28, 1)
  key.position.set(-4, 7, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 5, bottom: -3, near: 1, far: 24 }); rim.position.set(5, 4, -7); group.add(floor, back, key, rim, sky)
  return { group, env: null, update() {}, slam() {}, wall() { return 0 }, gust() {}, mood() {}, reset() {}, dispose() { group.removeFromParent() } }
}
