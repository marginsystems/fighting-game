// Test page of the crowd: the fight camera, a dark stand-in for the room, two dummies for the fighters, the same last step as the game.
import * as THREE from 'three'
import { Post } from '../src/view/post.js'
import { Director } from '../src/view/camera.js'
import { U, AIR, LIT } from '../src/stage/shade.js'
import L from '../src/stage/layout.json'
import { createCrowd } from '../src/stage/crowd.js'
import { createStage } from '../src/stage/index.js'

// ?stage puts the crowd into the real stage
const real = location.search.includes('stage'); let stage
const canvas = document.getElementById('c'), gl = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true }); gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setPixelRatio(1)
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap
const scene = new THREE.Scene(), post = new Post(gl, { samples: 4 }), dir = new Director(); let crowd, cam = dir.cam, x = 0
const stand = (colour, rough, metal = 0) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, c: { value: new THREE.Color(colour) }, r: { value: rough }, me: { value: metal } }, side: THREE.DoubleSide, vertexShader: 'out vec3 vAt, vN; void main() { vec4 p = modelMatrix * vec4(position, 1.); vAt = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `precision highp float; in vec3 vAt, vN; out vec4 o; uniform vec3 c; uniform float r, me; ${AIR}${LIT} void main() { vec3 v = normalize(cameraPosition - vAt), n = normalize(vN); if (dot(n, v) < 0.) n = -n; o = vec4(air(lit(vAt, n, v, c, r, me, .8), vAt), 1.); }` })
const box = (w, h, d, x, y, z, m) => { if (real) return null; const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); scene.add(b); return b }, floor = stand('#3b3a39', .5, .4), dark = stand('#2a2725', .85), steel = stand('#4a4644', .5, .6)
box(10.4, .1, 8.2, 0, -.05, -.5, floor); box(40, .1, 40, 0, -.5, -6, floor); box(32, 9, .3, 0, 4, -18.5, dark); box(27, .12, 1.5, 0, 2.39, -12.6, steel); box(27, .05, .05, 0, 3.5, -11.95, steel); box(27, .05, .05, 0, 3.0, -11.95, steel)
for (const s of [-1, 1]) { box(.08, .09, 6.4, s * 5.45, 1.02, -1.1, steel); box(.08, .06, 6.4, s * 5.45, .5, -1.1, steel); box(7, .08, .08, s * 5.3, .62, -4.85, steel); box(7, .06, .06, s * 5.3, .15, -4.85, steel); for (let i = 0; i < 5; i++) box(.06, 1.1, .06, s * (2.1 + i * 1.6), .1, -4.85, steel) }
const hot = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 2.7, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 7.6, 2.8) })); hot.position.set(.12, 1.96, -10.2); if (!real) scene.add(hot)
const men = [-1, 1].map((s) => { const g = new THREE.Group(), m = stand('#8a6a58', .5); const c = new THREE.Mesh(new THREE.CapsuleGeometry(.24, 1.25, 6, 16), m); c.position.y = .92; g.add(c); g.position.set(s * .75, 0, 0); scene.add(g); return g })

function size() { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); post.size(w, h); cam.aspect = w / h; cam.updateProjectionMatrix() }
function draw() { if (stage) stage.update(0, 0, { camera: cam, fighters: men.map((g) => g.position), flashes: [] }); gl.setClearColor(0x020202, 1); post.render(scene, cam) }
const aim = (from, to, fov) => { cam.fov = fov; cam.position.set(...from); cam.up.set(0, 1, 0); cam.lookAt(...to); cam.updateProjectionMatrix(); cam.updateMatrixWorld() }
window.VIEWS = { fight: () => fight(0), left: () => fight(-3.2), right: () => fight(3.2), wide: () => fight(0, 5.2), close: () => aim([-3.6, .95, -2.9], [-3.7, .72, -5.45], 34), crowdl: () => aim([-1.6, 1.3, -1.8], [-4.2, .9, -5.6], 34), closeR: () => aim([4.2, .95, -2.9], [4.4, .72, -5.45], 34), side: () => aim([-3.2, 1.35, -.6], [-6.15, 1.0, -1.4], 40), walk: () => aim([0, 2.6, -5], [-3, 3.2, -12.2], 28), one: (n = 0, d = 2.6, up = 1) => { const m = crowd.people[n]; aim([m.x + Math.sin(m.yaw) * d, m.y + up, m.z + Math.cos(m.yaw) * d], [m.x, m.y + .98, m.z], 46) } }
function fight(mid, gap = 1.5) { x = mid; men.forEach((g, i) => g.position.setX(mid + (i ? 1 : -1) * gap / 2)); dir.reset({ x: mid - gap / 2, y: 0 }, { x: mid + gap / 2, y: 0 }); dir.update(1 / 60, { x: mid - gap / 2, y: 0 }, { x: mid + gap / 2, y: 0 }) }
// run(seconds) lets time pass, look(name) sets a view and draws, film(name, seconds) both
window.run = (s) => { for (let t = 0; t < s; t += 1 / 30) { U.uTime.value += 1 / 30; crowd.update(1 / 30, 1 / 30, { x }) } }
window.look = (name = 'fight', ...a) => { men.forEach((g) => { g.visible = ['fight', 'left', 'right', 'wide'].includes(name) }); VIEWS[name](...a); draw() }
window.film = (name, s = .5, ...a) => { run(s); look(name, ...a) }
// studio(move, second): the five bodies in one row, all in the same move, on a plain light
window.studio = (move, t = 0, view = 0) => { const p = crowd.people, list = [0, 1, 2, 3, 4].map((k) => p.findIndex((m) => m.type === k)); if (!window.home) window.home = p.map((m) => ({ ...m })); p.forEach((m) => { m.y = -50 }); list.forEach((i, k) => { const m = p[i]; Object.assign(m, { x: (k - 2) * 1.05, y: 0, z: 0, yaw: view, flip: 1, size: 1, clip: crowd.clips[m.type][move], now: move, t, from: null, next: null, wait: 99, mob: true, look: 0, tilt: 0, pace: 0 }) }); const k = U.uAmbUp.value.clone(), d = U.uAmbDown.value.clone(); U.uAmbUp.value.set(.16, .17, .19); U.uAmbDown.value.set(.08, .07, .06); U.uFlashAt.value[0].set(3.2, 3.6, 5.5, 40); U.uFlashCol.value[0].set(150, 142, 130); crowd.update(0, 0, { x: 0 }); men.forEach((g) => { g.visible = false }); aim([0, 1.15, 9], [0, 1.02, 0], 16.5); draw(); U.uFlashAt.value[0].set(0, -50, 0, 1); U.uAmbUp.value.copy(k); U.uAmbDown.value.copy(d) }
window.back = () => { crowd.people.forEach((m, i) => { const { pose, ...o } = window.home[i]; Object.assign(m, o) }); window.home = null }
window.U = U; window.ready = (real ? createStage({ renderer: gl, quality: 'high' }).then((s) => { stage = window.stage = s; scene.add(s.group); if (s.env) scene.environment = s.env; let c; s.group.traverse((o) => { c = c || o.userData.crowd }); return c }) : createCrowd({ renderer: gl, quality: new URLSearchParams(location.search).get('q') || 'high' })).then((c) => { crowd = window.crowd = c; if (!real) scene.add(c.group); size(); addEventListener('resize', size); run(2); look('fight'); if (!location.search.includes('still')) { let was = performance.now(); const tick = (now) => { run(Math.min(.1, (now - was) / 1000)); was = now; draw(); requestAnimationFrame(tick) }; requestAnimationFrame(tick) } return { people: c.people.length, calls: gl.info.render.calls, triangles: gl.info.render.triangles } })
