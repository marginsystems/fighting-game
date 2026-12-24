// Test page for Sable: film light, any clip and frame, fixed looks for sheets. Drag to turn, wheel to come closer. No sound.
//   node tools/shoot.mjs shots/x.jpg --url 'dev/sable.html?still' --js 'look("face3")' --js 'look("front")' --js 'pose("C", 14)'
import * as THREE from 'three'
import { createSable } from '../src/fighter/sable/index.js'
import { Animator } from '../src/anim/animator.js'
import * as SABLE from '../src/anim/sable.js'
import { Post } from '../src/view/post.js'

const ask = new URLSearchParams(location.search), canvas = document.getElementById('view'), RAD = Math.PI / 180
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.setPixelRatio(1)
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .05, 60), post = new Post(gl, { quality: ask.get('quality') || 'high' }); scene.background = new THREE.Color(.055, .056, .058)

// a dark hall with a glowing gate, a cold window and a low ceiling lamp, only seen as reflections
function hall() {
  const s = new THREE.Scene(), box = (x, y, z, w, h, d, c, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m) }
  box(0, 4, 0, 24, 12, 24, [.05, .055, .065], 1); box(0, -1.9, 0, 24, .1, 24, [.035, .03, .026], 1); box(-9, 3, 9, 3, 5, .3, [.55, .72, 1], 7); box(10, 1, -6, .3, 4, 5, [1, .48, .16], 9); box(-10, 2, -5, .3, 3, 6, [.5, .68, 1], 5); box(3, 9.2, 4, 5, .2, 1.4, [1, .92, .8], 10); box(9, 5, 8, 2, 3, .2, [1, .85, .66], 5)
  const p = new THREE.PMREMGenerator(gl), t = p.fromScene(s, .03).texture; p.dispose(); return t
}
scene.environment = hall(); scene.environmentIntensity = .8
const sun = (c, k, map = 0) => { const l = new THREE.DirectionalLight(c, k); if (map) { l.castShadow = true; l.shadow.mapSize.set(map, map); Object.assign(l.shadow.camera, { left: -1.3, right: 1.3, top: 1.4, bottom: -1.3, near: .5, far: 9 }); l.shadow.bias = -.0002; l.shadow.normalBias = .006; l.shadow.radius = 3 } scene.add(l, l.target); return l }
const key = sun(0xfff1e2, 5.2, 4096), rim = sun(0xcfe0f6, 3.0, 1024), back = sun(0xffb884, 2.0), sky = new THREE.HemisphereLight(0xb4bac2, 0x5c5046, .62); scene.add(sky)
const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2b2927, roughness: .6, metalness: .1 })); floor.receiveShadow = true; scene.add(floor)

const LOOKS = {   // turn round her (0 from the front, 90 from her right side), height of the camera, distance, field of view, what to look at, how high above it
  front: [0, 3, 6.2, 18, 'root', -.10], side: [90, 3, 6.2, 18, 'root', -.10], back: [180, 3, 6.2, 18, 'root', -.10], left: [-90, 3, 6.2, 18, 'root', -.10], three: [42, 4, 6.2, 18, 'root', -.10], threeL: [-42, 4, 6.2, 18, 'root', -.10],
  face: [14, 0, 1.25, 16, 'head', .015], face3: [48, 1, 1.25, 16, 'head', .015], faceL: [-48, 1, 1.25, 16, 'head', .015], profile: [90, 0, 1.25, 16, 'head', .015], eyes: [16, 0, .62, 14, 'head', .045], mouth: [24, 0, .55, 14, 'head', -.03], ear: [-88, 2, .7, 16, 'head', .02], scalp: [150, 18, 1.4, 18, 'head', 0],
  bust: [30, 2, 2.4, 17, 'neck', -.08], bustL: [-34, 2, 2.4, 17, 'neck', -.08], bustB: [170, 4, 2.6, 18, 'chest', .1], hands: [60, 2, 1.0, 20, 'handR', -.06], handL: [-20, 2, 1.0, 20, 'handL', -.06], arm: [80, 4, 1.7, 18, 'foreR', .05], hips: [40, 2, 2.2, 20, 'root', -.12], boots: [55, 12, 1.5, 20, 'footR', .06], bootsB: [200, 12, 1.5, 20, 'footR', .06],
  game: [90, 2.2, 7.4, 24, null, 1.0],
}
// hands on their own: fists, spread, a grip, held in front of the chest
const shape = (h, tw = 0) => ({ loop: true, keys: [[0, { from: 'stance', aL: [.62, 2, -16, 30], hL: [h, tw, 0, 0], aR: [.58, 10, 40, 40], hR: [h, tw, 0, 0] }], [40, {}]] }), LIB = { ...SABLE, CLIPS: { ...SABLE.CLIPS, fists: shape('fist', 20), spread: shape('spread', 60), grip: shape('grip', 20), claw: shape('claw', 40) } }
let her, anim, now = { yaw: 30, pitch: 3, d: 6.2, fov: 18, at: [0, .95, 0] }, time = 0, faceOf = 1
const at = (clip, t, blend = 0, df = 1, dt = 1 / 60, x = 0, y = 0) => { anim.play({ name: clip, t, key: clip, blend, df, dt, x, y }); her.setPose(anim.rig, faceOf, dt); her.update(dt, dt) }
function aim(v) {
  const y = v.yaw * RAD, p = v.pitch * RAD, a = v.at; cam.fov = v.fov; cam.position.set(a[0] + Math.cos(y) * Math.cos(p) * v.d, Math.max(.05, a[1] + Math.sin(p) * v.d), a[2] + Math.sin(y) * Math.cos(p) * v.d); cam.lookAt(...a); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld()
  // the lights hang around the camera: key high on its left, a cold edge from behind on the right, fire from low behind
  const put = (l, side, up, front, far = 4) => { const r = [Math.sin(y), -Math.cos(y)], f = [Math.cos(y), Math.sin(y)]; l.target.position.set(...her.where('chest')); l.position.set(l.target.position.x + (r[0] * side + f[0] * front) * far, l.target.position.y + up * far, l.target.position.z + (r[1] * side + f[1] * front) * far) }
  put(key, -.62, .80, .85); put(rim, .85, .62, -.80); put(back, -.9, .30, -.85)
}
function draw() { const w = innerWidth, h = innerHeight; if (gl.domElement.width !== w || gl.domElement.height !== h) { gl.setSize(w, h, false); post.size(w, h) } aim(now); post.u.uTime.value = time; post.motion?.cut(); post.lens = { focus: now.d, open: now.d < 2.6 ? 9 : 0 }; post.render(scene, cam, { real: 1 / 60 }) }
const view = (name) => { const [yaw, pitch, d, fov, bone, up] = LOOKS[name], c = bone ? her.where(bone) : [0, 0, 0]; now = { yaw, pitch, d, fov, at: [c[0], c[1] + up, c[2]] } }

window.look = (name = 'front', clip = 'idle', t = 0, face = 'neutral', amount = 1) => { her.reset(); anim.cut(); her.face(face, amount); for (let i = 0; i < 40; i++) at(clip, t); view(name); if (LOOKS[name][5] === -.10) now.at[1] = .92; draw(); return name }
// plays a clip up to a frame like the game does, so cloth and hair are in motion
window.pose = (clip, t, name = 'game', from = 0) => { her.reset(); anim.cut(); for (let i = 0; i < 20; i++) at(anim.clips[clip].loop ? clip : 'idle', 0); for (let f = from; f <= t; f++) at(clip, f, 4); view(name); if (name === 'game') { const c = her.where('root'); now.at = [c[0], Math.max(.98, c[1]), 0]; now.d = 5.4 } draw(); return clip + ' ' + t }
window.mirror = (on = true) => { faceOf = on ? -1 : 1; return faceOf }

window.ready = (async () => {
  her = await createSable({ renderer: gl, quality: ask.get('quality') || 'high', url: ask.get('file') || undefined }); scene.add(her.group); anim = new Animator(her.skeleton, LIB); Object.assign(window, { her, anim, scene, THREE, LOOKS, draw, now: () => now })
  look('three'); if (ask.has('still')) return true
  let drag = null, last = performance.now(); addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY] }); addEventListener('pointerup', () => { drag = null }); addEventListener('pointermove', (e) => { if (!drag) return; now.yaw += (e.clientX - drag[0]) * .3; now.pitch = Math.max(-10, Math.min(80, now.pitch + (e.clientY - drag[1]) * .2)); drag = [e.clientX, e.clientY] }); addEventListener('wheel', (e) => { now.d = Math.max(.5, Math.min(12, now.d * Math.exp(e.deltaY * .001))) })
  const names = Object.keys(anim.clips); let n = Math.max(0, names.indexOf(ask.get('clip') || 'idle')), clip = names[n], t = 0; addEventListener('keydown', (e) => { const by = { ArrowRight: 1, ArrowLeft: names.length - 1 }[e.key]; if (by) { n = (n + by) % names.length; clip = names[n]; t = 0 } })
  const loop = (ms) => { const dt = Math.min(.05, (ms - last) / 1000); last = ms; time += dt; t += dt * 60; const c = anim.clips[clip]; if (!c.loop && t > c.end + 20) t = 0; at(clip, t, 5, dt * 60, dt); draw(); requestAnimationFrame(loop) }; requestAnimationFrame(loop); return true
})()
