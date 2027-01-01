import * as THREE from 'three'

export const slip = { value: new THREE.Vector2() }

const AHEAD = 10
const DEEP = 0.9
export const MOST = 0.05

const seen = new THREE.Vector3()
const was = new THREE.Vector3()

export class HeldMirror {
  private readonly eye = new THREE.Matrix4()
  private readonly lens = new THREE.Matrix4()
  private ground: object | null = null
  private used = true

  drawn(camera: THREE.Camera, ground: object): void {
    this.eye.copy(camera.matrixWorldInverse)
    this.lens.copy(camera.projectionMatrix)
    this.ground = ground
    this.used = false
    slip.value.set(0, 0)
  }

  forget(): void {
    this.ground = null
    slip.value.set(0, 0)
  }

  again(camera: THREE.Camera, ground: object): boolean {
    if (this.used || this.ground !== ground) return false
    camera.getWorldDirection(seen).multiplyScalar(AHEAD)
    was.setFromMatrixPosition(camera.matrixWorld)
    seen.add(was)
    seen.y = -DEEP
    was.copy(seen).applyMatrix4(this.eye)
    if (was.z > -1) return false
    was.applyMatrix4(this.lens)
    seen.project(camera)
    const x = (was.x - seen.x) / 2
    const y = (was.y - seen.y) / 2
    if (!(Math.abs(x) < MOST && Math.abs(y) < MOST)) return false
    this.used = true
    slip.value.set(x, y)
    return true
  }
}
