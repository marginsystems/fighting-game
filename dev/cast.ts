import { isMesh, isBone } from '../src/geometry.ts'
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { studio, materials } from './studio.ts'
import { isRecord, finite } from '../src/data.ts'

interface Sheet {
  yaw?: number[]
  h?: number
  d?: number
  fov?: number
  cols?: number
}
interface Model {
  g: THREE.Group
  info: string[]
  bones: number
}

function width(texture: THREE.Texture | null): number {
  const image: unknown = texture?.image
  return isRecord(image) && finite(image.width) ? image.width : 0
}
const { gl, scene } = studio(0x1c1e21, 0.55)
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFSoftShadowMap
const key = new THREE.DirectionalLight(0xfff0e0, 3.2)
key.position.set(2.5, 4, 3.5)
key.castShadow = true
key.shadow.mapSize.set(2048, 2048)
key.shadow.normalBias = 0.02
scene.add(key)
const rim = new THREE.DirectionalLight(0x9fc4ff, 4)
rim.position.set(-3, 3, -3)
scene.add(rim)
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshStandardMaterial({ color: 0x34363a, roughness: 0.9 }),
)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)
const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 60),
  who: Record<string, Model> = {},
  loader = new FBXLoader()

const load = async (n: string) => {
  if (who[n]) return who[n]
  const g = await loader.loadAsync(`/raw/raw/bodies/${n}.fbx`),
    info: string[] = []
  const box = new THREE.Box3().setFromObject(g),
    h = box.max.y - box.min.y,
    s = 1.8 / h
  g.scale.multiplyScalar(s)
  g.visible = false
  g.traverse((o) => {
    if (!isMesh(o)) return
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
    const list = materials(o).map((m) => {
      const p = new THREE.MeshStandardMaterial({
        name: m.name,
        map: m.map,
        normalMap: m.normalMap,
        color: m.map ? 0xffffff : m.color,
        roughness: 0.62,
        metalness: 0,
        transparent: m.transparent && !!m.alphaMap,
        alphaTest: m.map ? 0.4 : 0,
        side: THREE.DoubleSide,
      })
      if (m.map) {
        m.map.anisotropy = 8
      }
      info.push(`${o.name}/${m.name} ${width(m.map)}px n${width(m.normalMap)} s${width(m.specularMap)}`)
      return p
    })
    o.material = Array.isArray(o.material) ? list : list[0]
    info.push('tris ' + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3)
  })
  scene.add(g)
  return (who[n] = {
    g,
    info,
    bones: (() => {
      let k = 0
      g.traverse((o) => {
        if (isBone(o)) k++
      })
      return k
    })(),
  })
}
const show = async (names: string[], { yaw = [0], h = 0.95, d = 6.2, fov = 22, cols }: Sheet = {}) => {
  const list: [string, number][] = []
  for (const n of names) {
    await load(n)
    for (const y of yaw) list.push([n, y])
  }
  gl.setPixelRatio(Math.min(devicePixelRatio, 2))
  gl.setSize(innerWidth, innerHeight, false)
  gl.setScissorTest(false)
  gl.clear()
  document.querySelectorAll('b').forEach((b) => b.remove())
  const c = cols || list.length,
    r = Math.ceil(list.length / c),
    w = innerWidth / c,
    q = innerHeight / r
  list.forEach(([n, y], i) => {
    for (const k in who) who[k].g.visible = k === n
    const a = (y * Math.PI) / 180,
      x0 = (i % c) * w,
      y0 = Math.floor(i / c) * q
    cam.fov = fov
    cam.aspect = w / q
    cam.position.set(Math.sin(a) * d, h + (0.12 * d) / 6, Math.cos(a) * d)
    cam.lookAt(0, h, 0)
    cam.updateProjectionMatrix()
    key.position.set(Math.sin(a + 0.7) * 4, 4, Math.cos(a + 0.7) * 4)
    rim.position.set(Math.sin(a + 3.6) * 4, 3, Math.cos(a + 3.6) * 4)
    gl.setViewport(x0, innerHeight - y0 - q, w - 2, q - 2)
    gl.setScissor(x0, innerHeight - y0 - q, w - 2, q - 2)
    gl.setScissorTest(true)
    gl.clear()
    gl.render(scene, cam)
    const b = document.createElement('b')
    b.textContent = n
    b.style.left = x0 + 6 + 'px'
    b.style.top = y0 + 4 + 'px'
    document.body.append(b)
  })
  return names.map((n) => [n, who[n].bones, who[n].info.join('; ')])
}
Object.assign(window, { load, show, ready: true })
