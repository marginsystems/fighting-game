// Looks at the stage alone: await look('fight'), look('left'), look('floor'), film(30). ?free lets the mouse turn the picture, ?dolls puts two dark figures in
import * as THREE from 'three'
import { createStage } from '../src/stage/index.js'
import { Lamps } from '../src/fighter/shared/lamps.js'
import { Post } from '../src/view/post.js'
import { Director } from '../src/view/camera.js'

const ask = new URLSearchParams(location.search), canvas = document.getElementById('view'), gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.setPixelRatio(1)
const scene = new THREE.Scene(), post = new Post(gl, { quality: ask.get('quality') || 'high' }), director = new Director(), VIEWS = {
  fight: { a: -1.3, b: 1.3 }, left: { a: -4.4, b: -2.6 }, right: { a: 2.6, b: 4.4 }, wide: { a: -3.6, b: 3.6 }, high: { a: -1.2, b: 1.2, ya: 1.4 },
  floor: [[1.6, .32, 3.4], [-.6, .55, -4], 38], pour: [[1.4, 1.7, -4.4], [0, 2.1, -10.2], 34], ladle: [[2.6, 2.6, -5.2], [-.8, 3.6, -10.3], 40], gears: [[-3.4, 1.9, -5.0], [-4.0, 2.4, -8.9], 46], nip: [[-2.4, 2.3, -6.9], [-2.95, 2.5, -8.8], 36], hammer: [[1.9, 1.5, -4.3], [3.15, 1.6, -7.5], 46], furnace: [[5.65, 1.6, -7.0], [5.4, 1.35, -9.6], 58], crane: [[.7, 2.6, -.4], [1.75, 3.15, -3.1], 38],
  vent: [[2.6, .55, -.6], [3.1, .25, -3.7], 30],
  crowdl: [[-1.6, 1.3, -1.8], [-4.2, .9, -5.6], 34], crowdr: [[1.9, 1.3, -1.6], [5.0, .9, -5.4], 34], side: [[-3.8, 1.5, 2.6], [5.4, 1.0, -1.2], 40], back: [[0, 1.4, -3.6], [0, 1.6, 10], 50], top: [[-5, 7.2, 8.5], [.5, .8, -4], 48], roof: [[0, 1.2, 1.5], [0, 7.4, -10], 52] }
let time = 0, view = 'fight', stage, dolls = []
const size = () => { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); post.size(w, h); director.cam.aspect = w / h; director.cam.updateProjectionMatrix() }
const spots = () => { const v = VIEWS[view]; return Array.isArray(v) ? [{ x: -1.2, y: 0 }, { x: 1.2, y: 0 }] : [{ x: v.a, y: v.ya || 0 }, { x: v.b, y: 0 }] }
function draw(dt = 0, real = dt) {
  const v = VIEWS[view], s = spots(), c = director.cam; time += dt
  if (Array.isArray(v)) { c.fov = v[2]; c.position.set(...v[0]); c.up.set(0, 1, 0); c.lookAt(...v[1]); c.updateProjectionMatrix(); c.updateMatrixWorld() } else { if (!dt) director.reset(s[0], s[1]); director.update(dt, s[0], s[1]) }
  dolls.forEach((d, i) => { d.position.set(s[i].x, s[i].y, 0) }); stage.update(dt, real, { camera: c, fighters: s, flashes: window.sparks || [] }); post.u.uTime.value = time; post.render(scene, c, { ground: stage.ground, real: real || 1 / 60 })
}
function doll(h, face) {                                                 // a rough grey figure, only to see scale, shadows and rims
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x8a6f5e, roughness: .55 }), k = h / 1.8, put = (r, l, x, y, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r * k, l * k, 6, 16), m); o.position.set(x * k, y * k, z * k); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; g.add(o) }
  put(.085, .36, .16, .28, .14, 0, .12); put(.10, .34, .10, .72, .12, 0, -.18); put(.085, .36, -.22, .28, -.12, 0, -.15); put(.10, .34, -.12, .72, -.1, 0, .2); put(.17, .22, -.02, 1.02); put(.21, .24, 0, 1.30, 0, 0, -.1); put(.06, .26, .22, 1.28, .22, 0, 1.0); put(.05, .22, .40, 1.40, .18, 0, -2.6); put(.06, .26, .18, 1.26, -.22, 0, .9); put(.05, .22, .34, 1.42, -.16, 0, -2.5); put(.10, .06, .06, 1.66); g.scale.x = face; return g
}
// any place: await aim([x, y, z] of the eye, [x, y, z] it looks at, angle of the lens)
window.aim = (from, to, lens = 40) => { VIEWS.own = [from, to, lens]; return look('own') }
window.look = async (name, steps = 1) => { view = name; draw(0); for (let i = 0; i < steps; i++) draw(1 / 60); return view }
// the fight view a little to the side, time stands still: whatever changes between two of these pictures comes from the camera alone
window.pan = (x) => { VIEWS.pan = { a: x - 1.3, b: x + 1.3 }; view = 'pan'; draw(0); return x }
// time goes on without pictures, then one picture is drawn: await go(1.5)
window.go = (sec) => { for (let i = Math.round(sec * 60); i > 1; i--) { time += 1 / 60; stage.update(1 / 60, 1 / 60, { camera: director.cam, fighters: spots() }) } draw(1 / 60); return time }
// slow motion: sec seconds of real time at a part of the speed: await slow(1, .15)
window.slow = (sec, rate = .15) => { for (let i = Math.round(sec * 60); i > 1; i--) { time += rate / 60; stage.update(rate / 60, 1 / 60, { camera: director.cam, fighters: spots() }) } draw(rate / 60, 1 / 60); return time }
window.film = (n = 1) => { for (let i = 0; i < n; i++) draw(1 / 60) }
window.ready = (async () => {
  if (ask.has('fast')) post.optics.main.samples = post.optics.mirror.samples = 0
  const lamps = Lamps.of(gl, ask.get('quality') || 'high'); if (!lamps.map && !lamps.low) { lamps.make(); gl.setRenderTarget(lamps.map); gl.clear(); gl.setRenderTarget(null) }      // the floor reads the shadow pictures of the fighters. Dolls have none, so it gets an empty one
  stage = await createStage({ renderer: gl, quality: ask.get('quality') || 'high', reflection: post.reflection }); scene.add(stage.group); if (stage.env) scene.environment = stage.env
  if (ask.has('dolls')) { dolls = [doll(1.76, 1), doll(1.98, -1)]; scene.add(...dolls) }
  size(); addEventListener('resize', size); Object.assign(window, { stage, scene, gl, post, THREE, info: () => ({ calls: gl.info.render.calls, tris: gl.info.render.triangles }) }); draw(0)
  if (ask.has('run')) { let last = performance.now(); const loop = (t) => { draw(Math.min(.05, (t - last) / 1000)); last = t; requestAnimationFrame(loop) }; requestAnimationFrame(loop) }
  return true
})()
