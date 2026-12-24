import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
const gl = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, .1, 50), tx = document.getElementById('t').getContext('2d')
scene.background = new THREE.Color(0x3a4048); scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.5)); const d = new THREE.DirectionalLight(0xffffff, 3); d.position.set(2, 4, 3); scene.add(d); const g = new THREE.GridHelper(4, 8, 0x888888, 0x555555); scene.add(g)
const P = '/tools/fighters/shared/packs/clips/', L = new GLTFLoader(), lib = {}
window.ready = Promise.all(['UAL1_Standard', 'UAL2_Standard'].map(async (n) => { lib[n] = await L.loadAsync(P + n + '.glb') }))
window.sheet = (n, names, phases = 5, cols = 6, rows = 8, yaw = 25) => {
  const G = lib[n], list = names || G.animations.map((a) => a.name), W = 1920, H = 1080, cw = W / cols, ch = H / rows, pw = cw / phases, mix = new THREE.AnimationMixer(G.scene); scene.add(G.scene); gl.setScissorTest(true); gl.setSize(W, H, false); tx.clearRect(0, 0, W, H); tx.font = '600 12px monospace'; tx.fillStyle = '#fff'
  cam.aspect = pw / ch; cam.position.set(Math.sin(yaw * Math.PI / 180) * 7.4, 1.5, Math.cos(yaw * Math.PI / 180) * 7.4); cam.lookAt(0, 1.05, 0); cam.updateProjectionMatrix()
  list.forEach((name, i) => { const a = G.animations.find((x) => x.name === name), act = mix.clipAction(a); mix.stopAllAction(); act.reset().play(); const c = i % cols, r = Math.floor(i / cols); for (let p = 0; p < phases; p++) { act.time = a.duration * Math.min(.999, p / (/Loop/.test(name) ? phases : phases - 1)); mix.update(0); G.scene.updateMatrixWorld(true); gl.setViewport(c * cw + p * pw, H - (r + 1) * ch, pw, ch); gl.setScissor(c * cw + p * pw, H - (r + 1) * ch, pw, ch); gl.render(scene, cam) } tx.fillText(name + ' ' + a.duration.toFixed(2), c * cw + 4, r * ch + 12) })
  mix.stopAllAction(); scene.remove(G.scene); gl.setScissorTest(false)
}
