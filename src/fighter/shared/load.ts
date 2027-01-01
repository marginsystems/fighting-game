// @ts-nocheck
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { fitPack, jointName } from '../pack.ts'

export const KINDS = ['skin', 'eyes', 'teeth', 'hair', 'cloth', 'leather', 'metal']
export const kindOf = (name) => {
  const n = name.toLowerCase()
  if (/brow|lash/.test(n)) return 'hair'
  return (
    KINDS.find((k) => n.startsWith(k === 'eyes' ? 'eye' : k)) ||
    (/superhero|body|face/.test(n)
      ? 'skin'
      : /hair|brow|beard|lash/.test(n)
        ? 'hair'
        : /eye/.test(n)
          ? 'eyes'
          : 'cloth')
  )
}

export async function loadBody(url, skeleton) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url),
    { parser } = gltf,
    json = parser.json,
    links = parser.associations,
    scene = gltf.scene
  const nameOf = (o) => {
      const a = links.get(o)
      return (a && a.nodes !== undefined && json.nodes[a.nodes].name) || o.name || ''
    },
    v = new THREE.Vector3()
  const joints = [],
    known = new Map(),
    turn = new THREE.Quaternion(),
    one = new THREE.Vector3(),
    swings = /^sim_(.+)_(\d+)_(\d+)$/
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    const name = nameOf(o)
    if (!o.isBone && !swings.test(name)) return
    let u = o.parent
    while (u && !known.has(u)) u = u.parent
    o.matrixWorld.decompose(v, turn, one)
    known.set(o, joints.length)
    joints.push({ name, parent: u ? known.get(u) : -1, p: v.toArray(), q: turn.toArray() })
  })
  const fit = fitPack(skeleton, joints),
    { index } = fit,
    own = new Map(skeleton.bones.map((b) => [jointName(b.name), b.name])),
    bones = fit.rest.map((r) => {
      const m = swings.exec(r.name)
      return { name: r.name, up: r.up, p: r.p, q: r.q, ours: null, sim: m && { piece: m[1], row: +m[2], col: +m[3] } }
    })
  for (let i = 0; i < bones.length; i++) {
    let u = i
    while (u >= 0 && !own.has(bones[u].name)) u = bones[u].up
    bones[i].ours = u >= 0 ? own.get(bones[u].name) : 'root'
  }
  scene.rotation.y = Math.PI / 2
  scene.scale.setScalar(skeleton.size)
  scene.position.y = skeleton.sole
  scene.updateMatrixWorld(true)
  const number = (o) => {
    while (o && !known.has(o)) o = o.parent
    return o ? known.get(o) : index.get('pelvis')
  }

  const found = []
  scene.traverse((o) => {
    if (o.isMesh) found.push(o)
  })
  const meshes = []
  for (const o of found) {
    const g = o.geometry,
      n = g.attributes.position.count,
      out = new THREE.BufferGeometry(),
      src = Array.isArray(o.material) ? o.material[0] : o.material
    let to = [o.matrixWorld.clone()],
      mapTo = null
    if (o.isSkinnedMesh) {
      mapTo = o.skeleton.bones.map(number)
      const all = o.skeleton.bones.map((b, i) =>
        new THREE.Matrix4().multiplyMatrices(b.matrixWorld, o.skeleton.boneInverses[i]).multiply(o.bindMatrix),
      )
      to = all.every((m) => m.elements.every((x, k) => Math.abs(x - all[0].elements[k]) < 2e-3)) ? [all[0]] : all
    }
    const P = g.attributes.position,
      N = g.attributes.normal,
      U = g.attributes.uv,
      J = g.attributes.skinIndex,
      W = g.attributes.skinWeight,
      p = new Float32Array(n * 3),
      nn = new Float32Array(n * 3),
      si = new Uint16Array(n * 4),
      sw = new Float32Array(n * 4),
      uv = new Float32Array(n * 2)
    const solo = mapTo ? 0 : number(o),
      m = new THREE.Matrix4(),
      dir = new THREE.Matrix3(),
      a = new THREE.Vector3()
    const matrixAt = (i) => {
      if (to.length === 1) return to[0]
      const e = m.elements
      e.fill(0)
      for (let k = 0; k < 4; k++) {
        const w = W.getComponent(i, k)
        if (w) {
          const s = to[J.getComponent(i, k)].elements
          for (let j = 0; j < 16; j++) e[j] += s[j] * w
        }
      }
      return m
    }
    if (to.length === 1) dir.setFromMatrix4(to[0])
    for (let i = 0; i < n; i++) {
      const M = matrixAt(i)
      if (to.length > 1) dir.setFromMatrix4(M)
      a.fromBufferAttribute(P, i)
        .applyMatrix4(M)
        .toArray(p, i * 3)
      if (N)
        a.fromBufferAttribute(N, i)
          .applyMatrix3(dir)
          .normalize()
          .toArray(nn, i * 3)
      if (U) {
        uv[i * 2] = U.getX(i)
        uv[i * 2 + 1] = U.getY(i)
      }
      if (mapTo) {
        let s = 0
        for (let k = 0; k < 4; k++) {
          const w = W.getComponent(i, k)
          si[i * 4 + k] = mapTo[J.getComponent(i, k)] ?? 0
          sw[i * 4 + k] = w
          s += w
        }
        if (s > 0) for (let k = 0; k < 4; k++) sw[i * 4 + k] /= s
        else sw[i * 4] = 1
      } else {
        si[i * 4] = solo
        sw[i * 4] = 1
      }
    }
    out.setAttribute('position', new THREE.BufferAttribute(p, 3))
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4))
    out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
    if (g.attributes.color) out.setAttribute('color', g.attributes.color)
    if (g.attributes.tangent) out.setAttribute('along', g.attributes.tangent)
    out.setIndex(
      g.index ||
        new THREE.BufferAttribute(
          Uint32Array.from({ length: n }, (_, i) => i),
          1,
        ),
    )
    if (N) out.setAttribute('normal', new THREE.BufferAttribute(nn, 3))
    const twin = weld(p)
    if (!N) out.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(p, out.index.array, twin), 3))
    const M = g.morphAttributes.position
    let shapes = null
    if (M?.length) {
      shapes = Object.entries(o.morphTargetDictionary || {})
        .sort((x, y) => x[1] - y[1])
        .map((x) => x[0])
      const base = smoothNormals(p, out.index.array, twin)
      out.morphTargetsRelative = true
      out.morphAttributes.position = []
      out.morphAttributes.normal = []
      M.forEach((s, k) => {
        const d = new Float32Array(n * 3),
          t = new Float32Array(n * 3)
        dir.setFromMatrix4(to[0])
        for (let i = 0; i < n; i++) {
          a.fromBufferAttribute(s, i)
          if (!g.morphTargetsRelative) {
            a.x -= P.getX(i)
            a.y -= P.getY(i)
            a.z -= P.getZ(i)
          }
          a.applyMatrix3(dir).toArray(d, i * 3)
          for (let c = 0; c < 3; c++) t[i * 3 + c] = p[i * 3 + c] + d[i * 3 + c]
        }
        const e = smoothNormals(t, out.index.array, twin)
        for (let i = 0; i < e.length; i++) e[i] -= base[i]
        out.morphAttributes.position.push(new THREE.BufferAttribute(d, 3))
        out.morphAttributes.normal.push(new THREE.BufferAttribute(e, 3))
        void k
      })
    }
    let mask = null
    if (src.userData?.mask !== undefined && Number.isInteger(src.userData.mask))
      mask = await parser.getDependency('texture', src.userData.mask)
    else if (src.emissiveMap && src.emissive.getHex() === 0) mask = src.emissiveMap
    const name = src.name || nameOf(o)
    meshes.push({
      name,
      kind: kindOf(name),
      geometry: out,
      twin,
      shapes,
      dict: shapes && Object.fromEntries(shapes.map((s, i) => [s, i])),
      src,
      map: src.map,
      normalMap: src.normalMap,
      orm: src.roughnessMap || src.metalnessMap,
      ao: src.aoMap,
      mask: mask && plain(mask),
      extras: { ...src.userData, ...o.userData },
    })
  }
  return { meshes, bones, index, fit, gltf }
}

function plain(t) {
  const c = t.clone()
  c.colorSpace = THREE.NoColorSpace
  c.needsUpdate = true
  return c
}

export function numbering(most: number) {
  let size = 16
  while (size < most * 2) size *= 2
  const table = new Int32Array(size),
    known = new Int32Array(most * 3)
  let count = 0
  return {
    get count() {
      return count
    },
    of(x: number, y: number, z: number) {
      x |= 0
      y |= 0
      z |= 0
      let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
      h ^= h >>> 13
      for (let i = h & (size - 1); ; i = (i + 1) & (size - 1)) {
        const j = table[i]
        if (!j) {
          known[count * 3] = x
          known[count * 3 + 1] = y
          known[count * 3 + 2] = z
          table[i] = ++count
          return count - 1
        }
        const k = (j - 1) * 3
        if (known[k] === x && known[k + 1] === y && known[k + 2] === z) return j - 1
      }
    },
  }
}
export function weld(p, step = 5e-5) {
  const n = p.length / 3,
    id = new Uint32Array(n),
    all = numbering(n)
  for (let i = 0; i < n; i++)
    id[i] = all.of(Math.round(p[i * 3] / step), Math.round(p[i * 3 + 1] / step), Math.round(p[i * 3 + 2] / step))
  return { id, count: all.count }
}
export function smoothNormals(p, ix, { id, count }) {
  const s = new Float32Array(count * 3),
    out = new Float32Array(p.length)
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3,
      b = ix[t + 1] * 3,
      c = ix[t + 2] * 3,
      x1 = p[b] - p[a],
      y1 = p[b + 1] - p[a + 1],
      z1 = p[b + 2] - p[a + 2],
      x2 = p[c] - p[a],
      y2 = p[c + 1] - p[a + 1],
      z2 = p[c + 2] - p[a + 2]
    const x = y1 * z2 - z1 * y2,
      y = z1 * x2 - x1 * z2,
      z = x1 * y2 - y1 * x2
    for (let k = 0; k < 3; k++) {
      const j = id[ix[t + k]] * 3
      s[j] += x
      s[j + 1] += y
      s[j + 2] += z
    }
  }
  for (let i = 0; i < id.length; i++) {
    const j = id[i] * 3,
      l = Math.hypot(s[j], s[j + 1], s[j + 2]) || 1
    out[i * 3] = s[j] / l
    out[i * 3 + 1] = s[j + 1] / l
    out[i * 3 + 2] = s[j + 2] / l
  }
  return out
}
