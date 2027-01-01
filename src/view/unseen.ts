// @ts-nocheck
import * as THREE from 'three'

const ROOM = 0.22,
  balls = new WeakMap(),
  view = new THREE.Frustum(),
  at = new THREE.Matrix4()

export function ballsOf(g) {
  let b = balls.get(g)
  if (b) return b
  const at = g.attributes,
    p = at.position.array,
    J = at.skinIndex.array,
    W = at.skinWeight.array,
    n = at.position.count,
    box = [],
    out = []
  for (let i = 0; i < n; i++) {
    const x = p[i * 3],
      y = p[i * 3 + 1],
      z = p[i * 3 + 2]
    for (let k = i * 4; k < i * 4 + 4; k++)
      if (W[k] > 0) {
        const o = (box[J[k]] ||= new Float64Array([x, y, z, x, y, z, 0]))
        if (x < o[0]) o[0] = x
        else if (x > o[3]) o[3] = x
        if (y < o[1]) o[1] = y
        else if (y > o[4]) o[4] = y
        if (z < o[2]) o[2] = z
        else if (z > o[5]) o[5] = z
      }
  }
  for (const o of box) if (o) for (let k = 0; k < 3; k++) o[k] = (o[k] + o[k + 3]) / 2
  for (let i = 0; i < n; i++) {
    const x = p[i * 3],
      y = p[i * 3 + 1],
      z = p[i * 3 + 2]
    for (let k = i * 4; k < i * 4 + 4; k++)
      if (W[k] > 0) {
        const o = box[J[k]],
          a = x - o[0],
          c = y - o[1],
          e = z - o[2],
          d = a * a + c * c + e * e
        if (d > o[6]) o[6] = d
      }
  }
  box.forEach((o, i) => {
    if (o) out.push(i, o[0], o[1], o[2], Math.sqrt(o[6]))
  })
  b = Float32Array.from(out)
  balls.set(g, b)
  return b
}

export function outside(list, pose, world, planes) {
  const n = pose.length / 16,
    m = world.elements
  for (const {
    normal: { x: a, y: b, z: c },
    constant,
  } of planes) {
    const u = a * m[0] + b * m[1] + c * m[2],
      v = a * m[4] + b * m[5] + c * m[6],
      w = a * m[8] + b * m[9] + c * m[10],
      e = a * m[12] + b * m[13] + c * m[14] + constant,
      s = Math.hypot(u, v, w)
    let out = true
    for (let i = 0; out && i < list.length; i += 5) {
      const q = list[i] * 4,
        t = q + n * 4,
        x = list[i + 1],
        y = list[i + 2],
        z = list[i + 3],
        X = pose[q],
        Y = pose[q + 1],
        Z = pose[q + 2],
        W = pose[q + 3],
        cx = Y * z - Z * y + W * x,
        cy = Z * x - X * z + W * y,
        cz = X * y - Y * x + W * z
      out =
        u * (x + 2 * (Y * cz - Z * cy) + pose[t]) +
          v * (y + 2 * (Z * cx - X * cz) + pose[t + 1]) +
          w * (z + 2 * (X * cy - Y * cx) + pose[t + 2]) +
          e <
        -(list[i + 4] + ROOM) * s
    }
    if (out) return true
  }
  return false
}

const met = new WeakMap(),
  stamp = (m) => m.id * 65536 + m.version
let here = false
const shades = new Set()
export function forget(gl) {
  for (const m of shades) {
    const u = gl.properties.get(m).uniforms || {}
    for (const k of ['map', 'alphaMap', 'displacementMap']) if (u[k]) u[k].value = null
  }
  shades.clear()
}
export function witness(gl) {
  const real = gl.renderBufferDirect
  if (!real) return
  gl.renderBufferDirect = (cam, scene, geometry, material, object, group) => {
    real.call(gl, cam, scene, geometry, material, object, group)
    if (here && object) met.set(object, stamp(material))
    if (material.isMeshDepthMaterial && object?.customDepthMaterial !== material) shades.add(material)
  }
}

const gone = []
export function unseen(scene, cam, draw) {
  view.setFromProjectionMatrix(at.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  const sides = view.planes.slice(0, 4)
  let made = 0
  for (const body of scene.children || []) {
    let world = null
    if (body.visible)
      for (const m of body.children) {
        const u = m.isSkinnedMesh && m.visible && !m.castShadow && m.layers.test(cam.layers) && m.material.userData?.u,
          pose = u?.uPose?.value?.image?.data
        if (
          !(pose instanceof Float32Array) ||
          met.get(m) !== stamp(m.material) ||
          u.uBreak?.value.x > 0 ||
          u.uCutOn?.value > 0
        )
          continue
        if (!balls.has(m.geometry) && made++) continue
        if (!world) {
          body.updateWorldMatrix(true, false)
          world = body.matrixWorld
        }
        if (outside(ballsOf(m.geometry), pose, world, sides)) {
          gone.push(m, m.layers.mask)
          m.layers.mask = 0
        }
      }
  }
  here = true
  try {
    draw()
  } finally {
    here = false
    for (let i = 0; i < gone.length; i += 2) gone[i].layers.mask = gone[i + 1]
    gone.length = 0
  }
}
