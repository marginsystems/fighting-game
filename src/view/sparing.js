// Sends the card only what has changed. three.js compares single numbers with what it sent last, but never the lists of a shader (lamps, flashes, wounds, shadow matrices):
// they went out again for every material of every pass, about a third of all the work the processor had with a picture. The picture is the same to the bit, because a program keeps what it was given.
const WIDE = { 0x1406: 1, 0x8b50: 2, 0x8b51: 3, 0x8b52: 4, 0x8b5c: 16 }          // how many numbers one entry has: float, vec2, vec3, vec4, mat4
const SEND = { 1: (gl, at, d) => gl.uniform1fv(at, d), 2: (gl, at, d) => gl.uniform2fv(at, d), 3: (gl, at, d) => gl.uniform3fv(at, d), 4: (gl, at, d) => gl.uniform4fv(at, d), 16: (gl, at, d) => gl.uniformMatrix4fv(at, false, d) }

// u: the list as three.js knows it ({ addr, size, type }), v: flat numbers, or vectors, colours or matrices. Gives back whether it was sent
export function sendList(gl, u, v, wide) {
  const flat = typeof v[0] === 'number', n = flat ? Math.min(u.size * wide, v.length) : u.size * wide; let d = u.kept, fresh = false
  if (!d || d.length !== n) { d = u.kept = new Float32Array(n); fresh = true }
  // each number is written first and then compared, so that both sides are rounded the same way
  const put = (i, x) => { const was = d[i]; d[i] = x; if (d[i] !== was) fresh = true }
  if (flat) for (let i = 0; i < n; i++) put(i, v[i])
  else for (let k = 0, i = 0; i < n; k++, i += wide) {
    const e = v[k]
    if (wide === 16) { const m = e.elements; for (let j = 0; j < 16; j++) put(i + j, m[j]) } else if (e.isColor) { put(i, e.r); put(i + 1, e.g); put(i + 2, e.b) } else { put(i, e.x); put(i + 1, e.y); if (wide > 2) put(i + 2, e.z); if (wide > 3) put(i + 3, e.w) }
  }
  if (fresh) SEND[wide](gl, u.addr, d); return fresh
}

// three.js does not hand out the class that does this, but every program that was built knows it. Returns false as long as there is none
export function sparing(renderer) {
  const program = renderer.info.programs?.find((p) => p.isReady()); if (!program) return false; const kind = program.getUniforms().constructor; if (typeof kind.upload !== 'function' || kind.spares) return true
  kind.spares = true
  kind.upload = (gl, list, values, textures) => {
    for (let i = 0, n = list.length; i < n; i++) {
      const u = list[i], v = values[u.id]; if (v.needsUpdate === false) continue; const wide = u.size === undefined ? 0 : WIDE[u.type]
      if (wide && v.value?.length) sendList(gl, u, v.value, wide); else u.setValue(gl, v.value, textures)
    }
  }
  return true
}
