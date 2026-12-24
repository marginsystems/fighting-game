// A bench for animation: any clip, any frame, from any side, in plain light. Nothing here goes into the game.
//   sheet('mako', 'C', { n: 12 })            the whole clip as a strip of frames
//   sheet('mako', 'C', { at: [0, 7, 15] })   exact frames; yaw: turn of the camera, from: 'left' plays it mirrored
//   board([['mako', 'C', 20], ...])          one frame of many clips
//   test('mako', [{ aR: [...] }, ...], o)   poses that are not written down yet, each on top of `from` (stance)
//   rows('mako', ['A', 'B', 'C'])            whole moves under each other: wind-up, contact (with its hit box), way back
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Animator } from '../src/anim/animator.js'
import { Clip } from '../src/anim/clip.js'
import * as MAKO from '../src/anim/mako.js'
import * as SABLE from '../src/anim/sable.js'
import { createMako } from '../src/fighter/mako/index.js'
import { createSable } from '../src/fighter/sable/index.js'
import { FIGHTERS } from '../src/sim/moves.js'

const canvas = document.getElementById('view'), gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.NeutralToneMapping; gl.autoClear = false
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a3d41); scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .45
const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(2.5, 5, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: .5, far: 14 }); sun.shadow.normalBias = .02; scene.add(sun, sun.target)
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: .9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
const grid = new THREE.GridHelper(12, 48, 0x222426, 0x4a4d51); grid.position.y = .001; scene.add(grid)
const cast = {}, LIB = { mako: MAKO, sable: SABLE }
window.ready = Promise.all([['mako', createMako], ['sable', createSable]].map(async ([who, make]) => { const body = await make({ renderer: gl, quality: 'high' }); body.group.visible = false; scene.add(body.group); cast[who] = { body, anim: new Animator(body.skeleton, LIB[who]) } })).then(() => true)

function pose(who, clip, t, { from = 'right', x = 0, y = 0 } = {}) { const c = cast[who]; c.anim.cut(); c.anim.play({ name: clip, t, key: clip, x, y, slide: true }); c.body.setPose(c.anim.rig, from === 'left' ? -1 : 1); c.body.update(1 / 60, 1 / 60); return c }
const cam = new THREE.PerspectiveCamera(20, 1, .1, 60)
const hitBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: 0xffb020, depthTest: false })); hitBox.renderOrder = 9; hitBox.visible = false; scene.add(hitBox)
function showBox(who, clip, t, side) { const m = FIGHTERS[who].moves[clip], h = m?.hits?.find((x) => t >= x.from - 1.01 && t <= x.to + .01); hitBox.visible = !!h; if (h) { const [a, b, c, d] = h.box; hitBox.position.set((a + c) / 2 * side, (b + d) / 2, 0); hitBox.scale.set(Math.max(.01, c - a), Math.max(.01, d - b), 1) } }
function draw(who, clip, t, box, o = {}) {
  const c = pose(who, clip, t, o); for (const k in cast) cast[k].body.group.visible = k === who
  const yaw = (o.yaw || 0) * Math.PI / 180, pitch = (o.pitch ?? 3) * Math.PI / 180, d = o.d ?? 7.6, at = o.on ? c.body.where(o.on) : [0, o.h ?? 1.02, 0]; cam.fov = o.fov ?? 20; cam.aspect = box[2] / box[3]; cam.position.set(at[0] + Math.sin(yaw) * Math.cos(pitch) * d, at[1] + Math.sin(pitch) * d, at[2] + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(...at); cam.updateProjectionMatrix()
  showBox(who, clip, t, o.from === 'left' ? -1 : 1); gl.setViewport(...box); gl.setScissor(...box); gl.setScissorTest(true); gl.clear(); gl.render(scene, cam)
}
function size() { gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(innerWidth, innerHeight, false); gl.setScissorTest(false); gl.setClearColor(0x26282b); gl.clear() }
const tag = (list) => { document.querySelectorAll('b').forEach((b) => b.remove()); for (const [x, y, s] of list) { const b = document.createElement('b'); b.textContent = s; b.style.cssText = `position:fixed;left:${x + 5}px;top:${y + 3}px;font:11px ui-monospace,monospace;color:#e8eaec`; document.body.append(b) } }

window.board = async (list, o = {}) => {
  await window.ready; size(); const cols = o.cols || Math.min(6, list.length), rows = Math.ceil(list.length / cols), w = Math.floor(innerWidth / cols), h = Math.floor(innerHeight / rows), tags = []
  list.forEach(([who, clip, t, more], i) => { const cx = i % cols, cy = Math.floor(i / cols); draw(who, clip, t, [cx * w, innerHeight - (cy + 1) * h, w - 2, h - 2], { ...o, ...more }); tags.push([cx * w, cy * h, `${who} ${clip} ${t}`]) }); tag(tags); return list.length
}
window.sheet = async (who, clip, o = {}) => { await window.ready; const end = cast[who].anim.clips[clip].end, n = o.n || 12; return board((o.at || Array.from({ length: n }, (_, i) => +(end * i / (n - 1)).toFixed(1))).map((t) => [who, clip, t]), o) }
window.test = async (who, defs, o = {}) => { await window.ready; const a = cast[who].anim, views = o.views || [0]; return board(defs.flatMap((d, i) => { a.clips['try' + i] = new Clip({ name: 'try' + i, keys: [[0, { from: 'stance', ...d }], [1, {}]] }, a.poses); return views.map((yaw) => [who, 'try' + i, 0, { yaw }]) }), o) }
window.rows = async (who, names, o = {}) => {
  await window.ready; const n = o.n || 8, list = names.flatMap((clip) => {
    const end = cast[who].anim.clips[clip].end, h = FIGHTERS[who].moves[clip]?.hits?.[0], even = Array.from({ length: n }, (_, i) => +(end * i / (cast[who].anim.clips[clip].loop ? n : n - 1)).toFixed(1))
    if (!h) return even.map((t) => [who, clip, t]); const a = h.from - 1, b = h.to, rest = end - b, k = n - 5
    return [a * .4, a * .75, a - 1.5, a, b, ...Array.from({ length: k }, (_, i) => b + rest * (i + 1) / (k + .2))].map((t) => [who, clip, +t.toFixed(1)])
  })
  return board(list, { cols: n, d: 8.6, ...o })
}
window.clips = (who) => Object.fromEntries(Object.entries(cast[who].anim.clips).map(([n, c]) => [n, c.end])); window.cast = cast
window.ready.then(() => sheet('mako', 'idle', { n: 3 }))
