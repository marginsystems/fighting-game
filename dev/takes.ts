import { isBone, isMesh } from '../src/geometry.ts'
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { studio, materials } from './studio.ts'
import type { Vec3 } from '../src/math.ts'

interface Actor {
  root: THREE.Group
  g: THREE.Group
  bones: Record<string, THREE.Bone>
  mixer: THREE.AnimationMixer
  s: number
}
interface Strip {
  n?: number
  span?: number
  low?: number
  keep?: boolean
  zoom?: number
}
type Row = [who: string, slot: string, from?: number, to?: number]
const { gl, scene } = studio(0x24272b, 0.8)
const key = new THREE.DirectionalLight(0xfff0e0, 3)
key.position.set(3, 4, 5)
scene.add(key)
const grid = new THREE.GridHelper(20, 40, 0x6a7078, 0x3a4048)
scene.add(grid)
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60),
  loader = new FBXLoader(),
  body: Record<string, Actor> = {},
  takes: Record<string, THREE.AnimationClip> = {},
  NAME: Record<string, string> = { K: 'Kachujin', C: 'Crypto' },
  TALL: Record<string, number> = { K: 1.7, C: 1.88 }

async function actor(who: string) {
  if (body[who]) return body[who]
  const g = await loader.loadAsync(`/raw/raw/bodies/${NAME[who]}.fbx`),
    box = new THREE.Box3().setFromObject(g),
    s = TALL[who] / (box.max.y - box.min.y),
    root = new THREE.Group(),
    bones: Record<string, THREE.Bone> = {}
  g.scale.multiplyScalar(s)
  root.add(g)
  root.rotation.y = Math.PI / 2
  root.visible = false
  scene.add(root)
  g.traverse((o) => {
    const own = o.name.replace(/^mixamorig\d*/, 'mixamorig')
    if (isBone(o) && !bones[own]) bones[own] = o
    if (isMesh(o)) {
      o.frustumCulled = false
      const list = materials(o).map(
        (m) =>
          new THREE.MeshStandardMaterial({
            map: m.map,
            normalMap: m.normalMap,
            color: m.map ? 0xffffff : m.color,
            roughness: 0.65,
            side: THREE.DoubleSide,
            alphaTest: 0.4,
          }),
      )
      o.material = list.length === 1 ? list[0] : list
    }
  })
  return (body[who] = { root, g, bones, mixer: new THREE.AnimationMixer(g), s })
}
async function take(who: string, slot: string) {
  const k = who + '_' + slot
  if (!takes[k]) {
    const g = await loader.loadAsync(`/raw/raw/clips/${k}.fbx`)
    takes[k] = g.animations.find((a) => a.tracks.length > 5) || g.animations[0]
  }
  return takes[k]
}
function pose(a: Actor, clip: THREE.AnimationClip, t: number) {
  a.mixer.stopAllAction()
  const act = a.mixer.clipAction(clip)
  act.play()
  act.time = Math.min(t, clip.duration - 1e-4)
  a.mixer.update(0)
  a.root.updateMatrixWorld(true)
}

const TIPS: Record<string, string> = {
    hR: 'mixamorigRightHandMiddle1',
    hL: 'mixamorigLeftHandMiddle1',
    fR: 'mixamorigRightToeBase',
    fL: 'mixamorigLeftToeBase',
    kR: 'mixamorigRightLeg',
    kL: 'mixamorigLeftLeg',
    eR: 'mixamorigRightForeArm',
    eL: 'mixamorigLeftForeArm',
    hd: 'mixamorigHead',
  },
  v = new THREE.Vector3()
const tips = async (who: string, slot: string) => {
  const a = await actor(who),
    c = await take(who, slot),
    n = Math.round(c.duration * 30),
    rows: Record<string, Vec3>[] = []
  let x0 = null
  for (let i = 0; i <= n; i++) {
    pose(a, c, i / 30)
    const r: Record<string, Vec3> = {}
    a.bones.mixamorigHips.getWorldPosition(v)
    if (x0 === null) x0 = v.x
    r.hip = [v.x - x0, v.y, v.z]
    for (const k in TIPS) {
      a.bones[TIPS[k]].getWorldPosition(v)
      r[k] = [v.x - x0, v.y, v.z]
    }
    rows.push(r)
  }
  return rows
}
const reach = async (who: string, slot: string) => {
  const rows = await tips(who, slot),
    out: Record<string, number | string> = {
      n: rows.length - 1,
      travel: +(rows[rows.length - 1].hip[0] - rows[0].hip[0]).toFixed(2),
      side: +(rows[rows.length - 1].hip[2] - rows[0].hip[2]).toFixed(2),
    }
  for (const k of ['hR', 'hL', 'fR', 'fL', 'kR', 'kL']) {
    let best = 0
    rows.forEach((r, i) => {
      if (r[k][0] - r.hip[0] > rows[best][k][0] - rows[best].hip[0]) best = i
    })
    const b = rows[best]
    out[k] = `${best}: ${(b[k][0] - b.hip[0]).toFixed(2)} y${b[k][1].toFixed(2)}`
  }
  return out
}
const strip = async (list: Row[], { n = 14, span = 2.3, low = -0.15, keep = true, zoom = 1 }: Strip = {}) => {
  gl.setPixelRatio(1)
  gl.setSize(innerWidth, innerHeight, false)
  gl.setScissorTest(false)
  gl.clear()
  document.querySelectorAll('b').forEach((b) => b.remove())
  const h = innerHeight / list.length,
    w = innerWidth / n,
    info = []
  for (let r = 0; r < list.length; r++) {
    const [who, slot, from = 0, to] = list[r]
    let a, c
    try {
      a = await actor(who)
      c = await take(who, slot)
    } catch (x) {
      info.push(slot + ' missing')
      continue
    }
    const N = Math.round(c.duration * 30),
      end = to ?? N
    for (const k in body) body[k].root.visible = body[k] === a
    pose(a, c, from / 30)
    a.bones.mixamorigHips.getWorldPosition(v)
    const x0 = v.x,
      z0 = v.z
    for (let i = 0; i < n; i++) {
      const f = from + ((end - from) * i) / Math.max(1, n - 1)
      pose(a, c, f / 30)
      a.bones.mixamorigHips.getWorldPosition(v)
      const cx = keep ? v.x : x0,
        tall = span / zoom,
        wide = (tall * w) / h
      Object.assign(cam, { left: -wide / 2, right: wide / 2, top: tall, bottom: 0 })
      cam.position.set(cx, low, z0 + 12)
      cam.rotation.set(0, 0, 0)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      gl.setViewport(i * w, innerHeight - (r + 1) * h, w - 1, h - 1)
      gl.setScissor(i * w, innerHeight - (r + 1) * h, w - 1, h - 1)
      gl.setScissorTest(true)
      gl.clear()
      gl.render(scene, cam)
      const b = document.createElement('b')
      b.textContent = i ? f.toFixed(0) : `${who} ${slot} ${N}f`
      b.style.left = i * w + 3 + 'px'
      b.style.top = r * h + 2 + 'px'
      document.body.append(b)
    }
    const q = await reach(who, slot)
    info.push(
      `${slot} n${q.n} go${q.travel}/${q.side} hR ${q.hR} hL ${q.hL} fR ${q.fR} fL ${q.fL} kR ${q.kR} kL ${q.kL}`,
    )
  }
  return info
}
Object.assign(window, { tips, reach, strip, ready: true })
