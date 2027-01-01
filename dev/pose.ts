import * as THREE from 'three'
import type { Pose } from '../src/anim/pose.ts'
import type { Fighter } from '../src/fighter/create.ts'
import { RAD, type Vec3 } from '../src/math.ts'
import { studio } from './studio.ts'
import { report } from './page.ts'
import { Animator } from '../src/anim/animator.ts'
import { Clip } from '../src/anim/clip.ts'
import * as MAKO from '../src/anim/mako.ts'
import * as SABLE from '../src/anim/sable.ts'
import { createMako } from '../src/fighter/mako/index.ts'
import { createSable } from '../src/fighter/sable/index.ts'
import { FIGHTERS } from '../src/sim/moves.ts'

interface View {
  from?: string
  x?: number
  y?: number
  yaw?: number
  pitch?: number
  d?: number
  on?: string
  h?: number
  fov?: number
  cols?: number
  n?: number
  at?: number[]
  views?: number[]
}
type Frame = [who: string, clip: string, t: number, view?: View]
type Label = [x: number, y: number, text: string]
const { gl, scene } = studio(0x3a3d41, 0.45)
gl.shadowMap.enabled = true
gl.shadowMap.type = THREE.PCFSoftShadowMap
gl.toneMapping = THREE.NeutralToneMapping
const sun = new THREE.DirectionalLight(0xffffff, 2.6)
sun.position.set(2.5, 5, 4)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 14 })
sun.shadow.normalBias = 0.02
scene.add(sun, sun.target)
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.9 }),
)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)
const grid = new THREE.GridHelper(12, 48, 0x222426, 0x4a4d51)
grid.position.y = 0.001
scene.add(grid)
const cast: Record<string, { body: Fighter; anim: Animator }> = {},
  LIB = { mako: MAKO, sable: SABLE }
window.ready = Promise.all(
  (
    [
      ['mako', createMako],
      ['sable', createSable],
    ] as const
  ).map(async ([who, make]) => {
    const body = await make({ renderer: gl, quality: 'high' })
    body.group.visible = false
    scene.add(body.group)
    cast[who] = { body, anim: new Animator(body.skeleton, LIB[who]) }
  }),
).then(() => true)

function pose(who: string, clip: string, t: number, { from = 'right', x = 0, y = 0 }: View = {}) {
  const c = cast[who]
  c.anim.cut()
  c.anim.play({ name: clip, t, key: clip, x, y, slide: true })
  c.body.setPose(c.anim.rig, from === 'left' ? -1 : 1)
  c.body.update(1 / 60, 1 / 60)
  return c
}
const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 60)
const hitBox = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)),
  new THREE.LineBasicMaterial({ color: 0xffb020, depthTest: false }),
)
hitBox.renderOrder = 9
hitBox.visible = false
scene.add(hitBox)
function showBox(who: string, clip: string, t: number, side: number) {
  const m = FIGHTERS[who].moves[clip],
    h = m?.hits?.find((x) => t >= x.from - 1.01 && t <= x.to + 0.01)
  hitBox.visible = !!h
  if (h) {
    const [a, b, c, d] = h.box
    hitBox.position.set(((a + c) / 2) * side, (b + d) / 2, 0)
    hitBox.scale.set(Math.max(0.01, c - a), Math.max(0.01, d - b), 1)
  }
}
function draw(who: string, clip: string, t: number, box: [number, number, number, number], o: View = {}) {
  const c = pose(who, clip, t, o)
  for (const k in cast) cast[k].body.group.visible = k === who
  const yaw = (o.yaw || 0) * RAD,
    pitch = (o.pitch ?? 3) * RAD,
    d = o.d ?? 7.6,
    at: Vec3 = o.on ? c.body.where(o.on) : [0, o.h ?? 1.02, 0]
  cam.fov = o.fov ?? 20
  cam.aspect = box[2] / box[3]
  cam.position.set(
    at[0] + Math.sin(yaw) * Math.cos(pitch) * d,
    at[1] + Math.sin(pitch) * d,
    at[2] + Math.cos(yaw) * Math.cos(pitch) * d,
  )
  cam.lookAt(...at)
  cam.updateProjectionMatrix()
  showBox(who, clip, t, o.from === 'left' ? -1 : 1)
  gl.setViewport(...box)
  gl.setScissor(...box)
  gl.setScissorTest(true)
  gl.clear()
  gl.render(scene, cam)
}
function size() {
  gl.setPixelRatio(Math.min(devicePixelRatio, 2))
  gl.setSize(innerWidth, innerHeight, false)
  gl.setScissorTest(false)
  gl.setClearColor(0x26282b)
  gl.clear()
}
const tag = (list: Label[]) => {
  document.querySelectorAll('b').forEach((b) => b.remove())
  for (const [x, y, s] of list) {
    const b = document.createElement('b')
    b.textContent = s
    b.style.cssText = `position:fixed;left:${x + 5}px;top:${y + 3}px;font:11px ui-monospace,monospace;color:#e8eaec`
    document.body.append(b)
  }
}

const board = async (list: Frame[], o: View = {}) => {
  await window.ready
  size()
  const cols = o.cols || Math.min(6, list.length),
    rows = Math.ceil(list.length / cols),
    w = Math.floor(innerWidth / cols),
    h = Math.floor(innerHeight / rows),
    tags: Label[] = []
  list.forEach(([who, clip, t, more], i) => {
    const cx = i % cols,
      cy = Math.floor(i / cols)
    draw(who, clip, t, [cx * w, innerHeight - (cy + 1) * h, w - 2, h - 2], { ...o, ...more })
    tags.push([cx * w, cy * h, `${who} ${clip} ${t}`])
  })
  tag(tags)
  return list.length
}
const sheet = async (who: string, clip: string, o: View = {}) => {
  await window.ready
  const end = cast[who].anim.clips[clip].end,
    n = o.n || 12
  return board(
    (o.at || Array.from({ length: n }, (_, i) => +((end * i) / Math.max(1, n - 1)).toFixed(1))).map((t) => [
      who,
      clip,
      t,
    ]),
    o,
  )
}
const test = async (who: string, defs: Pose[], o: View = {}) => {
  await window.ready
  const a = cast[who].anim,
    views = o.views || [0]
  return board(
    defs.flatMap((d, i) => {
      a.clips['try' + i] = new Clip(
        {
          name: 'try' + i,
          keys: [
            [0, { from: 'stance', ...d }],
            [1, {}],
          ],
        },
        a.poses,
      )
      return views.map((yaw): Frame => [who, 'try' + i, 0, { yaw }])
    }),
    o,
  )
}
const rows = async (who: string, names: string[], o: View = {}) => {
  await window.ready
  const n = o.n || 8,
    list = names.flatMap((clip): Frame[] => {
      const end = cast[who].anim.clips[clip].end,
        h = FIGHTERS[who].moves[clip]?.hits?.[0],
        even = Array.from(
          { length: n },
          (_, i) => +((end * i) / (cast[who].anim.clips[clip].loop ? n : n - 1)).toFixed(1),
        )
      if (!h) return even.map((t) => [who, clip, t])
      const a = h.from - 1,
        b = h.to,
        rest = end - b,
        k = n - 5
      return [
        a * 0.4,
        a * 0.75,
        a - 1.5,
        a,
        b,
        ...Array.from({ length: k }, (_, i) => b + (rest * (i + 1)) / (k + 0.2)),
      ].map((t) => [who, clip, +t.toFixed(1)])
    })
  return board(list, { cols: n, d: 8.6, ...o })
}
const clips = (who: string) => Object.fromEntries(Object.entries(cast[who].anim.clips).map(([n, c]) => [n, c.end]))
Object.assign(window, { board, sheet, test, rows, clips, cast })
sheet('mako', 'idle', { n: 3 }).catch(report)
