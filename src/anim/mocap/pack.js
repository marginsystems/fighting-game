// Recorded takes as one small file: turns as 16 bit numbers, joints that stand still only once. pack() is used by dev/pack.html, unpack() by the game.
// The file: 4 letters TAKE, length of the head, the head as JSON { joints, takes: [{ name, n, still }] }, then for every take its hips (float) and turns.
const ONE = 32767, pad = (n, k) => (k - (n % k)) % k

export function pack(takes, joints, names) {
  const list = [], bits = []; let size = 0; const put = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); bits.push(b); size += b.length; const p = pad(size, 4); if (p) { bits.push(new Uint8Array(p)); size += p } }, B = joints.length
  for (const name of names) {
    const { n, q, p } = takes[name], still = []
    for (let b = 0; b < B; b++) { let far = 0; for (let i = 1; i < n && far < 4e-4; i++) for (let k = 0; k < 4; k++) far = Math.max(far, Math.abs(q[(i * B + b) * 4 + k] - q[b * 4 + k])); if (far < 4e-4) still.push(b) }
    const calm = new Set(still), out = []; for (let i = 0; i < n; i++) for (let b = 0; b < B; b++) if (!i || !calm.has(b)) for (let k = 0; k < 4; k++) out.push(Math.round(Math.max(-1, Math.min(1, q[(i * B + b) * 4 + k])) * ONE))
    list.push({ name, n, still }); put(new Float32Array(p)); put(new Int16Array(out))
  }
  const text = new TextEncoder().encode(JSON.stringify({ joints, takes: list })), head = text.length + pad(text.length, 4), all = new Uint8Array(8 + head + size).fill(32, 8, 8 + head); all.set(new TextEncoder().encode('TAKE')); new DataView(all.buffer).setUint32(4, head, true); all.set(text, 8)
  let at = 8 + head; for (const b of bits) { all.set(b, at); at += b.length } return all
}

// joints: the names of the body in its own order. A joint the file does not know keeps the turn it rests in
export function unpack(buffer, bones) {
  const v = new DataView(buffer), long = v.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, long))), from = head.joints, B = bones.length, to = from.map((n) => bones.findIndex((b) => b.name === n)), out = {}; let at = 8 + long
  if (to.some((i) => i < 0) || from.length !== B) throw new Error('these takes belong to another body')
  for (const { name, n, still } of head.takes) {
    const p = new Float32Array(buffer, at, n * 3).slice(); at += n * 12; const calm = new Set(still), F = from.length, many = (F + (n - 1) * (F - still.length)) * 4, s = new Int16Array(buffer, at, many), q = new Float32Array(n * B * 4); at += many * 2; at += pad(at, 4); let k = 0
    for (let i = 0; i < n; i++) for (let b = 0; b < F; b++) { const d = (i * B + to[b]) * 4; if (i && calm.has(b)) { q[d] = q[to[b] * 4]; q[d + 1] = q[to[b] * 4 + 1]; q[d + 2] = q[to[b] * 4 + 2]; q[d + 3] = q[to[b] * 4 + 3]; continue } const x = s[k++] / ONE, y = s[k++] / ONE, z = s[k++] / ONE, w = s[k++] / ONE, l = Math.hypot(x, y, z, w) || 1; q[d] = x / l; q[d + 1] = y / l; q[d + 2] = z / l; q[d + 3] = w / l }
    out[name] = { name, n, q, p }
  }
  return out
}
