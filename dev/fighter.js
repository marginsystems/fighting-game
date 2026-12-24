// Test page for the fighter code: film light, close cameras, any move on any frame.
//   dev/fighter.html?who=pack|packf|mako|sable&light=film|flat|back|probes&face=1|-1&quality=low
// pack and packf are the plain bodies in public/fighters/base, any other file: url=...
// For the picture tool: await shot('face'), await play('heavy', 14), await run(30) ... see the end of this file.
import * as THREE from 'three'
import { createFighter } from '../src/fighter/create.js'
import { Animator } from '../src/anim/animator.js'
import * as MAKO from '../src/anim/mako.js'
import * as SABLE from '../src/anim/sable.js'
import { skeleton as makoBones } from '../src/fighter/mako/skeleton.js'
import { skeleton as sableBones } from '../src/fighter/sable/skeleton.js'
import { createMako } from '../src/fighter/mako/index.js'
import { createSable } from '../src/fighter/sable/index.js'
import { Post } from '../src/view/post.js'

const ask = new URLSearchParams(location.search), who = ask.get('who') || 'pack', facing = +(ask.get('face') || 1), quality = ask.get('quality') || 'high', still = ask.has('still')
const canvas = document.getElementById('view'), gl = new THREE.WebGLRenderer({ canvas, antialias: false }); gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.setPixelRatio(1)
const scene = new THREE.Scene(), post = new Post(gl, { quality }), cam = new THREE.PerspectiveCamera(24, 16 / 9, .05, 60)

// ---- a corner of a dark hall
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2c2c2c, roughness: .6, metalness: 0 })); floor.receiveShadow = true
const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 20).translate(0, 8, -9), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; void main() { float d = length((v - vec2(.5, .22)) * vec2(3., 1.3)); gl_FragColor = vec4(mix(vec3(.052, .046, .040), vec3(.012, .012, .013), smoothstep(0., .55, d)), 1.); }' }))
scene.add(floor, wall)
let field = null
// a made up hall in the format of the kit's probes: orange heat from one side, cool light from above on the other
function hall() {
  const [w, h, d] = [16, 4, 6], a = new Uint8Array(w * h * d * 4), b = new Uint8Array(w * h * d * 4), tex = (x) => { const t = new THREE.Data3DTexture(x, w, h, d); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { value: t } }
  for (let i = 0; i < w * h * d; i++) { const x = (i % w) / (w - 1), v = new THREE.Vector3(1 - 2 * x, .4 + x, -.5).normalize(); a.set([v.x * 127 + 128, v.y * 127 + 128, v.z * 127 + 128, 150 - 60 * x], i * 4); b.set([255 - 90 * x, 150 + 40 * x, 90 + 130 * x, 22], i * 4) }
  return { uniforms: { streetDirection: tex(a), streetColor: tex(b), gridOrigin: { value: new THREE.Vector3(-6, .2, -2) }, gridSpacing: { value: new THREE.Vector3(.8, .8, .8) }, gridCounts: { value: new THREE.Vector3(w, h, d) } } }
}
const LIGHT = {
  film() { const key = lamp(0xfffaf4, 5.4, [2.4 * facing, 4.4, 4.4], true), back = lamp(0xffc79c, 1.6, [3.6 * facing, 2.2, -4.4]), cold = lamp(0xe4ecf6, 2.6, [-4.2 * facing, 3.6, -3.4]); return [key, back, cold, new THREE.HemisphereLight(0xc4c8ce, 0x6c6863, .75)] },
  probes() { const key = lamp(0xfffaf4, 4.6, [2.4 * facing, 4.4, 4.4], true); field = hall(); return [key, lamp(0xe4ecf6, 2.2, [-4.2 * facing, 3.6, -3.4])] },
  flat() { return [new THREE.HemisphereLight(0xffffff, 0x888888, 3)] },
  back() { return [lamp(0xfff6ea, 6, [2.6 * facing, 2.2, -3.6], true), new THREE.HemisphereLight(0x8a97a8, 0x4a3324, .25)] },
}
function lamp(c, k, at, shadow) { const l = new THREE.DirectionalLight(c, k); l.position.set(...at); if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .5, far: 14 }); l.shadow.bias = -.0005; l.shadow.normalBias = .02 } return l }
for (const l of LIGHT[ask.get('light') || 'film']()) { scene.add(l); if (l.target) scene.add(l.target) }

const VIEWS = {   // place relative to a bone, where the camera stands, field of view
  body: [null, [0, 1.02, 0], [2.6, 1.25, 5.2], 24], side: [null, [0, 1.02, 0], [0, 1.2, 6], 24], back: [null, [0, 1.02, 0], [-3.4, 1.4, 4.6], 24], front: [null, [0, 1.02, 0], [5.8, 1.2, .6], 24],
  face: ['head', [.02, .075, 0], [.92, .02, .55], 20], profile: ['head', [.02, .075, 0], [.12, .02, 1.05], 20], eyes: ['head', [.06, .09, 0], [.42, .02, .17], 18], mouth: ['head', [.06, .02, 0], [.45, -.02, .20], 18], ear: ['head', [-.01, .08, 0], [-.45, .05, .95], 18],
  chest: ['chest', [0, .20, 0], [1.35, .22, .85], 22], shoulder: ['armR', [0, .0, 0], [.62, .16, .80], 22], arm: ['foreR', [0, 0, 0], [.35, .08, 1.0], 24], hand: ['handR', [0, -.08, 0], [.30, .10, .55], 24], belly: ['waist', [0, .05, 0], [1.2, .1, .7], 24], legs: ['shinR', [0, 0, 0], [1.4, .3, 2.0], 24], feet: ['footR', [0, 0, 0], [1.0, .45, 1.2], 24],
}
// look=<json> tries another look, for who=pack and packf only: Mako and Sable bring theirs in their own files
function own() { try { return JSON.parse(ask.get('look') || '{}') } catch (e) { console.error('look= is not JSON:', e.message); return {} } }
let fighter, anim, now = { name: 'idle', t: 0, key: 'idle' }, x = 0, view = 'body', custom = null
window.ready = (async () => {
  const make = { mako: createMako, sable: createSable }[who]
  fighter = make ? await make({ renderer: gl, quality }) : await createFighter({ who, url: ask.get('url') || `fighters/base/${who === 'packf' ? 'sable' : 'mako'}.glb`, skeleton: who === 'packf' ? sableBones : makoBones, renderer: gl, quality, look: own() })
  scene.add(fighter.group); anim = new Animator(fighter.skeleton, /sable|packf/.test(who) ? SABLE : MAKO); fighter.watch?.([facing * 1.6, 1.6, .25]); if (field) fighter.light({ field }); size(); step(1 / 60); draw()
  Object.assign(window, { fighter, anim, scene, gl, post, cam, THREE }); if (!still) { let last = performance.now(); const loop = (t) => { step(Math.min(.05, (t - last) / 1000)); last = t; now.t += 0; draw(); requestAnimationFrame(loop) }; requestAnimationFrame(loop) }
  return true
})()
function size() { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); post.size(w, h); cam.aspect = w / h } addEventListener('resize', size)
function step(dt, real = dt) {
  if (now.live) now.t += dt * 60
  anim.play({ blend: 0, df: dt * 60, x: x * facing, y: now.y || 0, dt, ...now }); fighter.setPose(anim.rig, facing, dt); fighter.update(dt, real); post.u.uTime.value += real
}
function draw() {
  const [bone, at, from, fov] = custom || VIEWS[view], b = bone ? fighter.where(bone, [0, 0, 0]) : [x, 0, 0], q = [b[0] + at[0] * facing, b[1] + at[1], b[2] + at[2]]
  cam.fov = fov; cam.position.set(q[0] + from[0] * facing, bone ? q[1] + from[1] : from[1], q[2] + from[2]); cam.lookAt(...q); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
  post.motion?.cut(); post.render(scene, cam)
}
Object.assign(window, {
  shot(name, settle = 0) { if (Array.isArray(name)) custom = name; else { view = name; custom = null } for (let i = 0; i < settle; i++) step(1 / 60); draw() },
  pose(name, t = 0, settle = 1) { now = { name, t, key: name + t }; for (let i = 0; i < settle; i++) step(1 / 60); draw() },
  play(name, frames, from = 0) { now = { name, t: from, key: name, live: true }; for (let i = 0; i < frames; i++) step(1 / 60); draw(); now.live = false; return +now.t.toFixed(1) },
  run(frames, dt = 1 / 60, real = dt) { now.live = true; for (let i = 0; i < frames; i++) step(dt, real); now.live = false; draw() },
  peek(e) { fighter.peek(e); draw() },
  time(n = 20) { const t = performance.now(); for (let i = 0; i < n; i++) { step(1 / 60); draw() } gl.getContext().finish(); return ((performance.now() - t) / n).toFixed(1) + ' ms' },
})
// one wound by hand: wound('chest', [.12, .1, 0], 1, .02, 3) = bone, place, kind of stamp, size, drops of blood
window.wound = (bone, off, kind, R, drops = 0, amp = [1, 1, 1, 1], t = [0, .3, 1]) => { const w = fighter.wounds, p = fighter.where(bone, off), m = w.meet(p, -facing, 'solid'); w.stamp(kind, m.at, m.n, t, R, amp); if (drops) w.well(m.s, m.at, drops, 1); return m.at.map((x) => +x.toFixed(3)) }
// a blow on a bone: strike('head', 1, 'heavy')
window.strike = (bone = 'head', power = 1, kind = 'heavy', off = [0, .06, 0]) => { const p = fighter.where(bone, off); fighter.hurt({ at: p, dir: -facing, power, kind }) }
