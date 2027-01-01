// @ts-nocheck
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const gl = new THREE.WebGLRenderer({
  canvas: document.getElementById('view'),
  antialias: true,
  preserveDrawingBuffer: true,
})
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFSoftShadowMap
gl.toneMapping = THREE.ACESFilmicToneMapping
gl.autoClear = false
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1c1e21)
scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.55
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
  who = {},
  loader = new FBXLoader()

window.load = async (n) => {
  if (who[n]) return who[n]
  const g = await loader.loadAsync(`/raw/raw/bodies/${n}.fbx`),
    info = []
  const box = new THREE.Box3().setFromObject(g),
    h = box.max.y - box.min.y,
    s = 1.8 / h
  g.scale.multiplyScalar(s)
  g.visible = false
  g.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
    const list = [].concat(o.material).map((m) => {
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
        m.map.colorSpace = THREE.SRGBColorSpace
        m.map.anisotropy = 8
      }
      info.push(
        `${o.name}/${m.name} ${m.map?.image?.width || 0}px n${m.normalMap?.image?.width || 0} s${m.specularMap?.image?.width || 0}`,
      )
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
        if (o.isBone) k++
      })
      return k
    })(),
  })
}
window.show = async (names, { yaw = [0], h = 0.95, d = 6.2, fov = 22, cols } = {}) => {
  const list = []
  for (const n of names) {
    await window.load(n)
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
window.ready = true
