import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { canvasOf } from './page.ts'

export function studio(background: number, intensity: number): { gl: THREE.WebGLRenderer; scene: THREE.Scene } {
  const gl = new THREE.WebGLRenderer({ canvas: canvasOf(), antialias: true, preserveDrawingBuffer: true })
  gl.toneMapping = THREE.ACESFilmicToneMapping
  gl.autoClear = false
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(background)
  const room = new RoomEnvironment()
  const generator = new THREE.PMREMGenerator(gl)
  try {
    scene.environment = generator.fromScene(room, 0.04).texture
  } finally {
    generator.dispose()
    room.dispose()
  }
  scene.environmentIntensity = intensity
  return { gl, scene }
}

export function materials(mesh: THREE.Mesh): (THREE.MeshPhongMaterial | THREE.MeshLambertMaterial)[] {
  const list: unknown[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  return list.map((m) => {
    if (!(m instanceof THREE.MeshPhongMaterial || m instanceof THREE.MeshLambertMaterial))
      throw new Error('Unsupported FBX material on ' + mesh.name)
    if (m.map) m.map.colorSpace = THREE.SRGBColorSpace
    return m
  })
}
