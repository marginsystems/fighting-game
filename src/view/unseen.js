// Parts of a body that lie outside of a picture are not sent to the card for it. three.js does that for things that stand still; the bodies are bent on the card, so nobody here knew where their corners land.
// In the picture that the wet floor mirrors this is most of a body: in a usual view of the fight only feet and shins lie in it, and heads, hair, chests and arms were still moved, corner by corner, for nothing.
// A corner lies between the places where its joints would put it alone (MOVE in fighter/shared/glsl.js). So each joint gets a ball around all corners that listen to it, once for each part.
// When all balls of a part lie beyond one side of the picture, the part does as well. When in doubt it is drawn: ROOM is for muscles, flesh that lags, waves of a blow, the face and hair in the wind
import * as THREE from 'three'

const ROOM = .22, balls = new WeakMap(), view = new THREE.Frustum(), at = new THREE.Matrix4()

// a list of joint, middle of its ball (x, y, z, in the resting body) and radius
export function ballsOf(g) {
  let b = balls.get(g); if (b) return b; const at = g.attributes, p = at.position.array, J = at.skinIndex.array, W = at.skinWeight.array, n = at.position.count, box = [], out = []
  for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; for (let k = i * 4; k < i * 4 + 4; k++) if (W[k] > 0) { const o = box[J[k]] ||= new Float64Array([x, y, z, x, y, z, 0]); if (x < o[0]) o[0] = x; else if (x > o[3]) o[3] = x; if (y < o[1]) o[1] = y; else if (y > o[4]) o[4] = y; if (z < o[2]) o[2] = z; else if (z > o[5]) o[5] = z } }
  for (const o of box) if (o) for (let k = 0; k < 3; k++) o[k] = (o[k] + o[k + 3]) / 2
  for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; for (let k = i * 4; k < i * 4 + 4; k++) if (W[k] > 0) { const o = box[J[k]], a = x - o[0], c = y - o[1], e = z - o[2], d = a * a + c * c + e * e; if (d > o[6]) o[6] = d } }
  box.forEach((o, i) => { if (o) out.push(i, o[0], o[1], o[2], Math.sqrt(o[6])) }); b = Float32Array.from(out); balls.set(g, b); return b
}

// pose: four rows of as many turns, moves and so on as there are joints (fighter/create.js). world: where the body stands. True when nothing of the part can lie in the picture
export function outside(list, pose, world, planes) {
  const n = pose.length / 16, m = world.elements
  for (const { normal: { x: a, y: b, z: c }, constant } of planes) {
    // the side of the picture as the body sees it
    const u = a * m[0] + b * m[1] + c * m[2], v = a * m[4] + b * m[5] + c * m[6], w = a * m[8] + b * m[9] + c * m[10], e = a * m[12] + b * m[13] + c * m[14] + constant, s = Math.hypot(u, v, w); let out = true
    for (let i = 0; out && i < list.length; i += 5) {
      const q = list[i] * 4, t = q + n * 4, x = list[i + 1], y = list[i + 2], z = list[i + 3], X = pose[q], Y = pose[q + 1], Z = pose[q + 2], W = pose[q + 3], cx = Y * z - Z * y + W * x, cy = Z * x - X * z + W * y, cz = X * y - Y * x + W * z
      out = u * (x + 2 * (Y * cz - Z * cy) + pose[t]) + v * (y + 2 * (Z * cx - X * cz) + pose[t + 1]) + w * (z + 2 * (X * cy - Y * cx) + pose[t + 2]) + e < -(list[i + 4] + ROOM) * s
    }
    if (out) return true
  }
  return false
}

// A card makes its own code for a program when something is drawn with it for the first time in a kind of picture (ahead.js): if a head came into the mirror for the first time when its owner falls, the fight would stand still for it.
// So a part is left out only after it has been drawn there once, as it is now. witness() sits next to the card: what is only prepared or put off does not get so far
const met = new WeakMap(), stamp = (m) => m.id * 65536 + m.version; let here = false
// three.js draws all shadows with one material of its own and hands it the picture of each thing in turn. A thing without one leaves the last picture where it is, and it is sent to the card along with it.
// When an arena is gone, that would be one of its pictures: back on the card for nothing, and nobody would ever take it away again. So the shadows forget it
const shades = new Set()
export function forget(gl) { for (const m of shades) { const u = gl.properties.get(m).uniforms || {}; for (const k of ['map', 'alphaMap', 'displacementMap']) if (u[k]) u[k].value = null } shades.clear() }
export function witness(gl) {
  const real = gl.renderBufferDirect; if (!real) return
  gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => { real.call(gl, cam, scene, geometry, material, object, group); if (here && object) met.set(object, stamp(material)); if (material.isMeshDepthMaterial && object?.customDepthMaterial !== material) shades.add(material) }
}

// draws a picture of the scene without the parts that lie outside of it. A body that falls apart is drawn whole: its pieces fly by themselves.
// In the Light version three.js draws the shadows of the bodies in the same go, so what casts one stays there
const gone = []
export function unseen(scene, cam, draw) {
  view.setFromProjectionMatrix(at.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const sides = view.planes.slice(0, 4); let made = 0
  for (const body of scene.children || []) {
    let world = null; if (body.visible) for (const m of body.children) {
      const u = m.isSkinnedMesh && m.visible && !m.castShadow && m.layers.test(cam.layers) && m.material.userData?.u, pose = u?.uPose?.value?.image?.data; if (!(pose instanceof Float32Array) || met.get(m) !== stamp(m.material) || u.uBreak?.value.x > 0 || u.uCutOn?.value > 0) continue
      if (!balls.has(m.geometry) && made++) continue          // the balls of a large part take a few ms: one part for each picture
      if (!world) { body.updateWorldMatrix(true, false); world = body.matrixWorld } if (outside(ballsOf(m.geometry), pose, world, sides)) { gone.push(m, m.layers.mask); m.layers.mask = 0 }
    }
  }
  here = true; try { draw() } finally { here = false; for (let i = 0; i < gone.length; i += 2) gone[i].layers.mask = gone[i + 1]; gone.length = 0 }
}
