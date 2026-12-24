// Makes the small file of a recorded fighter from the full private one: body, joints and pictures, without the takes.
//   node tools/anim/body.mjs <full.glb> <small.glb> [pictures to leave out: shine gloss glow]
// Needs cwebp. Both files stay outside of this repository, see docs/MOCAP.md. It never writes over a file that is there.
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [, , from, to, ...without] = process.argv; if (!from || !to) throw new Error('node tools/anim/body.mjs <full.glb> <small.glb> [leave out]'); if (existsSync(to)) throw new Error(`${to} is there already`)
const file = readFileSync(from), long = file.readUInt32LE(12), J = JSON.parse(file.subarray(20, 20 + long)), BIN = file.subarray(28 + long)
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, GET = { 5120: 'readInt8', 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const read = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], w = WIDE[a.type], s = SIZE[a.componentType], step = v.byteStride || w * s, at = (v.byteOffset || 0) + (a.byteOffset || 0), out = []; for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) out.push(BIN[GET[a.componentType]](at + k * step + c * s)); return out }

const bits = [], out = { asset: { version: '2.0', generator: 'tools/anim/body.mjs' }, extensionsUsed: ['EXT_texture_webp', 'KHR_mesh_quantization', 'KHR_materials_specular'], extensionsRequired: ['EXT_texture_webp', 'KHR_mesh_quantization'], scene: J.scene, scenes: J.scenes, nodes: J.nodes, accessors: [], bufferViews: [], images: [], textures: [], samplers: J.samplers }; let size = 0
const view = (b, more = {}) => { const pad = (4 - (size % 4)) % 4; if (pad) { bits.push(Buffer.alloc(pad)); size += pad } out.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length, ...more }); bits.push(b); size += b.length; return out.bufferViews.length - 1 }
const put = (data, type, kind, more = {}, target = 34962) => { const b = Buffer.from(data.buffer), w = WIDE[type]; out.accessors.push({ bufferView: view(b, target ? { target, ...(more.stride ? { byteStride: more.stride } : {}) } : {}), componentType: kind, count: more.count ?? data.length / w, type, ...(more.normalized ? { normalized: true } : {}), ...(more.min ? { min: more.min, max: more.max } : {}) }); return out.accessors.length - 1 }

// ---- the body: places stay exact, everything else gets as many bits as it needs
out.meshes = J.meshes.map((m) => ({ name: m.name, primitives: m.primitives.map((p) => {
  const A = p.attributes, P = read(A.POSITION), N = read(A.NORMAL), U = read(A.TEXCOORD_0), B = read(A.JOINTS_0), W = read(A.WEIGHTS_0), n = P.length / 3, at = {}
  const min = [0, 1, 2].map((c) => Math.min(...P.filter((_, i) => i % 3 === c))), max = [0, 1, 2].map((c) => Math.max(...P.filter((_, i) => i % 3 === c))); at.POSITION = put(new Float32Array(P), 'VEC3', 5126, { min: min.map(Math.fround), max: max.map(Math.fround) })
  const nr = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) nr[i * 4 + c] = Math.round(N[i * 3 + c] * 127); at.NORMAL = put(nr, 'VEC3', 5120, { normalized: true, stride: 4, count: n })
  if (Math.min(...U) >= 0 && Math.max(...U) <= 1) at.TEXCOORD_0 = put(new Uint16Array(U.map((x) => Math.round(x * 65535))), 'VEC2', 5123, { normalized: true }); else at.TEXCOORD_0 = put(new Float32Array(U), 'VEC2', 5126)
  at.JOINTS_0 = put(new Uint8Array(B), 'VEC4', 5121)
  const w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const s = W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2] + W[i * 4 + 3] || 1, q = [0, 1, 2, 3].map((c) => Math.round(W[i * 4 + c] / s * 255)); q[q.indexOf(Math.max(...q))] += 255 - q.reduce((a, b) => a + b); w.set(q, i * 4) } at.WEIGHTS_0 = put(w, 'VEC4', 5121, { normalized: true })
  const ix = read(p.indices); return { attributes: at, indices: put(n < 65536 ? new Uint16Array(ix) : new Uint32Array(ix), 'SCALAR', n < 65536 ? 5123 : 5125, {}, 34963), material: p.material }
}) }))
out.skins = J.skins.map((s) => ({ ...s, inverseBindMatrices: put(new Float32Array(read(s.inverseBindMatrices)), 'MAT4', 5126, {}, 0) }))

// ---- the pictures: width and how they are packed. Of two colour pictures the one with holes is enough, it is the same everywhere else
const PACK = { colour: [2048, '-q 90 -alpha_q 95 -m 6 -sharp_yuv'], normal: [2048, '-near_lossless 40 -m 6'], shine: [1024, '-q 84 -m 6 -sharp_yuv'], gloss: [1024, '-q 84 -m 6 -sharp_yuv'], glow: [1024, '-q 92 -m 6 -sharp_yuv'] }
const slots = (m) => ({ colour: m.pbrMetallicRoughness?.baseColorTexture, normal: m.normalTexture, shine: m.extensions?.KHR_materials_specular?.specularTexture, gloss: m.pbrMetallicRoughness?.metallicRoughnessTexture, glow: m.emissiveTexture }), own = {}, folder = mkdtempSync(join(tmpdir(), 'body-'))
for (const m of J.materials) for (const [role, t] of Object.entries(slots(m))) if (t && !without.includes(role)) own[role] = J.textures[t.index].source
const seat = {}; for (const [role, i] of Object.entries(own)) {
  const im = J.images[i], v = J.bufferViews[im.bufferView], raw = join(folder, role + '.in'), done = join(folder, role + '.webp'), [wide, how] = PACK[role]; writeFileSync(raw, BIN.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength))
  execFileSync('cwebp', ['-quiet', ...how.split(' '), '-resize', String(wide), String(wide), raw, '-o', done]); const b = readFileSync(done); console.log(role, im.name, `${Math.round(v.byteLength / 1e3)} -> ${Math.round(b.length / 1e3)} kB`)
  out.images.push({ name: role, mimeType: 'image/webp', bufferView: view(b) }); out.textures.push({ sampler: 0, extensions: { EXT_texture_webp: { source: out.images.length - 1 } } }); seat[role] = { index: out.textures.length - 1 }
}
out.materials = J.materials.map((m) => { const s = slots(m), has = (r) => (s[r] && seat[r] ? seat[r] : undefined), p = m.pbrMetallicRoughness || {}; return JSON.parse(JSON.stringify({ ...m, normalTexture: has('normal'), emissiveTexture: has('glow'), extensions: has('shine') ? { KHR_materials_specular: { specularTexture: seat.shine } } : undefined, pbrMetallicRoughness: { ...p, baseColorTexture: has('colour'), metallicRoughnessTexture: has('gloss') } })) })

out.buffers = [{ byteLength: size }]; const text = Buffer.from(JSON.stringify(out)), t = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]), b = Buffer.concat([...bits, Buffer.alloc((4 - (size % 4)) % 4)]), head = Buffer.alloc(20), mid = Buffer.alloc(8)
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + t.length + b.length, 8); head.writeUInt32LE(t.length, 12); head.write('JSON', 16); mid.writeUInt32LE(b.length, 0); mid.write('BIN\0', 4)
writeFileSync(to, Buffer.concat([head, t, mid, b]), { flag: 'wx' }); console.log(to, `${((28 + t.length + b.length) / 1e6).toFixed(2)} MB`)
