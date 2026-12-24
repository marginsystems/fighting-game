// The work light behind the great wheel. It hangs on the walkway and shines through the turning spokes, so that slow rays sweep through the dust and touch the workers from behind.
// The shape of the wheel comes from the model itself, thrown on its own plane as the lamp sees it. Seen from the eye every ray of dust is that shape, drawn out in a straight line toward the lamp:
// so one fetch per layer that the graphics card averages along this line is enough. The layers stand between the rows of workers, who hide what is behind them.
import * as THREE from 'three'
import L from './layout.json'
import { U, AIR, FLOOD } from './shade.js'
import { noiseTexture } from './air_puff.js'

const f = (x) => Number(x).toFixed(4), SIZE = 512, WIDE = 2.45, SLOPE = .86           // WIDE: metres from the axis to the edge of the picture. SLOPE: how wide the lamp shines, per metre
const G = L.gears.list[0], A = L.flood.at, FAR = G.at[2] - A[2]                      // metres from the lamp to the plane of the wheel

// red: what comes through the wheel, green: the lamp alone. Every triangle is filled row by row in plain numbers
// The wheel turns, so seen from the wheel the lamp runs in a circle. The picture is made for a lamp on the axis: its shadows are 2 cm off at every angle. Made from the place of the lamp it would
// be right at one angle and up to 4 cm off at others. The half shadow of the lamp is 5 cm wide 1 m in front of the wheel
function shape(node) {
  const open = new Uint8Array(SIZE * SIZE).fill(1), inside = node.matrixWorld.clone().invert(), m = new THREE.Matrix4(), p = new THREE.Vector3()
  node.traverse((o) => {
    if (!o.isMesh) return; m.multiplyMatrices(inside, o.matrixWorld); const a = o.geometry.attributes.position, ix = o.geometry.index, xy = new Float32Array(a.count * 2)
    for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(m); const k = FAR / (FAR + p.z) / WIDE * .5; xy[i * 2] = (p.x * k + .5) * SIZE - .5; xy[i * 2 + 1] = (p.y * k + .5) * SIZE - .5 }
    for (let i = 0; i < ix.count; i += 3) {
      const t = [ix.getX(i) * 2, ix.getX(i + 1) * 2, ix.getX(i + 2) * 2], ys = t.map((k) => xy[k + 1])
      for (let y = Math.max(0, Math.ceil(Math.min(...ys))), end = Math.min(SIZE - 1, Math.max(...ys)); y <= end; y++) {
        let from = SIZE, to = -1; for (let k = 0; k < 3; k++) { const u = t[k], v = t[(k + 1) % 3], b = xy[u + 1], c = xy[v + 1]; if (b <= y === c <= y) continue; const x = xy[u] + (y - b) / (c - b) * (xy[v] - xy[u]); if (x < from) from = x; if (x > to) to = x }
        for (let x = Math.max(0, Math.ceil(from)); x <= to && x < SIZE; x++) open[y * SIZE + x] = 0
      }
    }
  })
  const out = new Uint8Array(SIZE * SIZE * 2); for (let i = 0; i < SIZE * SIZE; i++) { const r = Math.hypot(i % SIZE + .5 - SIZE / 2, Math.floor(i / SIZE) + .5 - SIZE / 2) / SIZE * 2 * WIDE, lamp = (1 - THREE.MathUtils.smoothstep(r, .9, 2.4)) * 255; out[i * 2] = lamp * open[i]; out[i * 2 + 1] = lamp }
  const t = new THREE.DataTexture(out, SIZE, SIZE, THREE.RGFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 16; t.needsUpdate = true; return t
}

const VERT = /* glsl */`
${FLOOD} attribute vec4 aLayer; varying vec3 vP; flat varying vec4 vLayer; flat varying float vNear;
void main() {                                                          // aLayer: where the card stands, where its dust begins and ends (metres in front of the wheel), number
  float s = aLayer.x, k = (${f(FAR)} + s) / ${f(FAR)}; vLayer = aLayer; vP = vec3(uFloodAt.xy + (uWheel.xy - uFloodAt.xy) * k + position.xy * ${f(SLOPE * FAR)} * k, uWheel.z + s);
  vNear = smoothstep(.5, 1.7, cameraPosition.z - vP.z); gl_Position = vNear <= 0. ? vec4(0., 0., 9., 1.) : projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
const FRAG = /* glsl */`
${AIR}${FLOOD} uniform sampler2D tNoise; uniform vec2 uDust; varying vec3 vP; flat varying vec4 vLayer; flat varying float vNear;
void main() {
  vec3 c = cameraPosition, d = normalize(vP - c); float a = ${f(FAR)}, b = c.z - uWheel.z, steep = max(-d.z, .3), light, s; vec3 p;
  if (vLayer.w < .5) {                                                 // between lamp and wheel: the glow around the lamp, seen through the openings
    vec3 q = uFloodAt - c; float t = dot(q, d), h = sqrt(max(dot(q, q) - t * t, 0.) + .012), x = t - distance(vP, c); light = max(atan(x / h) - ${f(Math.atan(1 / SLOPE))}, 0.) / h * uDust.y; p = c + d * (t - h);
  } else {
    s = .5 * (vLayer.y + min(vLayer.z, b - .3)); float s0 = vLayer.y, s1 = min(vLayer.z, b - .3); if (s1 <= s0) discard;
    vec2 X = c.xy + d.xy * (b / -d.z), E = uFloodAt.xy + (c.xy - uFloodAt.xy) * a / (a + b); float k = (a + b) / b, u0 = s0 / (a + s0) * k, u1 = s1 / (a + s1) * k; vec2 line = E - X;
    float soft = .045 + uFloodSize * s / (a + s); p = c + d * ((b - s) / -d.z); vec3 l = p - uFloodAt;
    vec2 dir = line / max(length(line), 1e-4); light = max(textureGrad(tWheel, onWheel(X + line * .5 * (u0 + u1)), turned(line * (u1 - u0)) * uWheel.w * .5, turned(vec2(-dir.y, dir.x)) * soft * uWheel.w * .5).r - .16, 0.) * 1.5 * (s1 - s0) / steep / dot(l, l) * uDust.x * mix(.22, 1., smoothstep(1.1, 2.3, p.y));          // people stand in it: thin up to their heads
  }
  float g = max(dot(normalize(p - uFloodAt), -d), 0.); g *= g; g *= g; g = .20 + 1.5 * g * g;          // dust throws most of the light onward
  float dust = texture2D(tNoise, p.xy * vec2(.16, .22) + vec2(uTime * .012 + vLayer.w * .37, -uTime * .006)).r * 1.1 + texture2D(tNoise, p.xy * vec2(.43, .55) + vec2(-uTime * .021, uTime * .013 + vLayer.w * .61)).g * .7;
  gl_FragColor = vec4(airAdd(uFloodCol * uCool * light * g * (.25 + .95 * dust * dust) * vNear, p), 0.);
}`

export function createFlood(nodes, { quality = 'high' } = {}) {
  const node = nodes.gear_a, group = new THREE.Group(); group.name = 'flood'; if (!node) return null
  node.updateWorldMatrix(true, true); const t = shape(node), low = quality === 'low'; U.tWheel.value = t; U.uWheel.value.set(G.at[0], G.at[1], G.at[2], 1 / WIDE)
  const layers = low ? [[-.36, 0, 0, 0], [1.6, .3, 2.5, 1], [3.6, 2.5, 4.2, 2]] : [[-.36, 0, 0, 0], [.9, .3, 1.3, 1], [2.0, 1.3, 2.6, 2], [3.1, 2.6, 3.4, 3], [4.05, 3.4, 5.0, 4]]
  const g = new THREE.InstancedBufferGeometry(), k = 1 / Math.cos(Math.PI / 8), p = []; for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2; p.push(Math.cos(a) * k, Math.sin(a) * k, 0) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]); g.setAttribute('aLayer', new THREE.InstancedBufferAttribute(new Float32Array(layers.flat()), 4)); g.instanceCount = layers.length
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, tNoise: { value: noiseTexture() }, uDust: { value: new THREE.Vector2(.0115, .0064) } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }))
  m.name = 'flood_dust'; m.frustumCulled = false; m.renderOrder = 29; group.add(m)
  const home = node.rotation.z, dust = m.material.uniforms.uDust.value, full = dust.clone(); let now = 1, want = 1
  return {
    group, mesh: m, texture: t,
    // how much dust hangs in the light, 0..1. From the ring it draws the rays, but a camera right at the wheel looks through all of it, and whoever is in there fades. at once: for a cut
    api: { dust(k = 1, atOnce = false) { want = k; if (atOnce) now = k } },
    update(real = 0) { const a = node.rotation.z - home; U.uWheelTurn.value.set(Math.cos(a), Math.sin(a)); now += (want - now) * (1 - Math.exp(-3 * real)); dust.set(full.x * now, full.y * (.5 + .5 * now)) },
    reset() { now = want = 1 }, dispose() { t.dispose(); g.dispose(); m.material.dispose() },
  }
}
