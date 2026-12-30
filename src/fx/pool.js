// A fixed number of things in one draw call. Each is a few rows of four numbers on the graphics card; a new one takes the place of the oldest.
import * as THREE from 'three'

// a strip of `parts` pieces: x runs 0..1 along it, y is -1 or 1 across
export function strip(parts) {
  const at = [], index = []; for (let i = 0; i <= parts; i++) { at.push(i / parts, -1, i / parts, 1); if (i < parts) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3) }
  const g = new THREE.BufferGeometry(); g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(index); return g
}
export function quad() { const g = new THREE.BufferGeometry(); g.setAttribute('at', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g }

// a quad of n x n pieces that can bend
export function grid(n) {
  const at = [], index = [], w = n + 1; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { at.push(i / n * 2 - 1, j / n * 2 - 1); if (i < n && j < n) { const k = j * w + i; index.push(k, k + 1, k + w + 1, k, k + w + 1, k + w) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(index); return g
}

// additive and covering things can share one draw call: colour is multiplied by its cover already
export const layer = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, ...o })

// The same things once more, but only how far away they are. The lens melts the hall, and the grade greys it: without this, whatever flies in front of the hall is taken for a part of it, and a clear drop becomes a blurred star. Only their firm middle counts, and it comes after everything else, so it hides nothing
export function firm(mesh) {
  const { vertexShader, fragmentShader, uniforms } = mesh.material, m = layer({ vertexShader, fragmentShader, uniforms, defines: { ...mesh.material.defines, FAR: 1 }, colorWrite: false, depthWrite: true, blending: THREE.NoBlending }), d = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, m, 0) : new THREE.Mesh(mesh.geometry, m); if (mesh.isInstancedMesh) d.instanceMatrix = mesh.instanceMatrix
  d.frustumCulled = false; d.matrixAutoUpdate = false; d.renderOrder = 70; d.layers.set(3); d.name = mesh.name + ' depth'; d.visible = false; return d
}

export class Pool {
  constructor({ count, rows, base, material, order = 0, name = '' }) {
    this.count = count; this.stride = rows * 4; this.data = new Float32Array(count * this.stride); this.at = 0; this.from = 0; this.until = -1; this.lo = count; this.hi = -1; this.range = { start: 0, count: 0 }
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, this.stride, 1).setUsage(THREE.DynamicDrawUsage)
    const g = this.geometry = new THREE.InstancedBufferGeometry(); g.setIndex(base.index); for (const [n, a] of Object.entries(base.attributes)) g.setAttribute(n, a)
    for (let r = 0; r < rows; r++) g.setAttribute('i' + 'ABCDEFG'[r], new THREE.InterleavedBufferAttribute(this.buffer, 4, r * 4))
    g.instanceCount = count; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.name = name; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false
  }
  // the place in `data` where the next one is written. ends: the moment after which nobody sees it
  take(ends) { const i = this.at; this.at = i + 1 < this.count ? i + 1 : this.from; this.mark(i); if (ends > this.until) this.until = ends; return i * this.stride }
  // lays what was thrown from place `from` on out anew around q.x, q.z: what went to the side now goes along q.ux, q.uz, what went into the depth along q.vx, q.vz. tail: where the speed of a second end is written
  swing(q, from, tail = 0, to = this.at, first = this.from, end = this.count) {
    const d = this.data; for (let j = from; j !== to; j = j + 1 < end ? j + 1 : first) {
      const i = j * this.stride, a = d[i] - q.x, b = d[i + 2] - q.z; d[i] = q.x + a * q.ux + b * q.vx; d[i + 2] = q.z + a * q.uz + b * q.vz
      for (let k = i + 4; k; k = tail && k === i + 4 ? i + tail : 0) { const u = d[k], v = d[k + 2]; d[k] = u * q.ux + v * q.vx; d[k + 2] = u * q.uz + v * q.vz }
    }
  }
  mark(i) { if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i }
  flush(now) {
    this.mesh.visible = now <= this.until; if (this.hi < 0) return
    let a = this.lo * this.stride, b = (this.hi + 1) * this.stride; const open = this.buffer.updateRanges, q = open[0]; if (q) { a = Math.min(a, q.start); b = Math.max(b, q.start + q.count) }          // the last picture was not drawn: its numbers still wait
    this.range.start = a; this.range.count = b - a; open.length = 0; open.push(this.range); this.buffer.needsUpdate = true; this.lo = this.count; this.hi = -1
  }
  clear() { this.data.fill(0); this.at = this.from; this.until = -1; this.lo = 0; this.hi = this.count - 1; this.mesh.visible = false }
  dispose() { this.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
