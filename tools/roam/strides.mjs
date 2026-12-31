// Makes src/anim/roam/strides.js out of the Universal Animation Library by Quaternius (CC0 1.0): how somebody stands, walks, runs and dances when nobody fights.
// node tools/roam/strides.mjs <UAL1_Standard.glb>
// Every bone is kept as its turn away from the T pose, in the axes of a fighter (+x ahead, +y up, +z own right), so any skeleton that knows its own T pose can wear it.
import fs from 'node:fs'
import { add, cross, dot, len, qinv, qmul, qy, rot, sub, unit } from '../../src/math.js'

// clip, pictures a second, and the metres one round covers in the edition of the library with root motion
const CLIPS = { stand: ['Idle_Loop', 15], walk: ['Walk_Loop', 30, 1.3], run: ['Jog_Fwd_Loop', 30, 5], dance: ['Dance_Loop', 20] }
const BONES = { root: 'pelvis', waist: 'spine_01', spine: 'spine_02', chest: 'spine_03', neck: 'neck_01', head: 'Head', ...Object.fromEntries(['R', 'L'].flatMap((s) => { const e = '_' + s.toLowerCase(); return [['collar', 'clavicle'], ['arm', 'upperarm'], ['fore', 'lowerarm'], ['hand', 'hand'], ['thigh', 'thigh'], ['shin', 'calf'], ['foot', 'foot'], ['toe', 'ball']].map(([a, b]) => [a + s, b + e]) })) }
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].flatMap((i) => ['R', 'L'].map((s) => [`${f}${i}${s}`, `${f}_0${i}_${s.toLowerCase()}`])))

const file = fs.readFileSync(process.argv[2]), size = file.readUInt32LE(12), doc = JSON.parse(file.subarray(20, 20 + size)), bin = file.subarray(20 + size + 8)
const WIDE = { SCALAR: 1, VEC3: 3, VEC4: 4 }, read = (i) => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], n = WIDE[a.type], at = (v.byteOffset || 0) + (a.byteOffset || 0); if (a.componentType !== 5126) throw new Error('floats only'); const out = new Float32Array(a.count * n); for (let k = 0; k < out.length; k++) out[k] = bin.readFloatLE(at + k * 4); return { n, out, count: a.count } }
const up = doc.nodes.map(() => -1); doc.nodes.forEach((n, i) => n.children?.forEach((c) => { up[c] = i })); const node = (name) => { const i = doc.nodes.findIndex((n) => n.name === name); if (i < 0) throw new Error('no bone ' + name); return i }
const order = []; { const seen = new Set(), add = (i) => { if (seen.has(i)) return; if (up[i] >= 0) add(up[i]); seen.add(i); order.push(i) }; doc.nodes.forEach((_, i) => add(i)) }

function pose(clip, t) {
  const T = doc.nodes.map((n) => (n.translation || [0, 0, 0]).slice()), R = doc.nodes.map((n) => (n.rotation || [0, 0, 0, 1]).slice()), S = doc.nodes.map((n) => (n.scale || [1, 1, 1])[0])
  for (const c of clip.channels) {
    const s = clip.samplers[c.sampler], path = c.target.path; if (path === 'scale') continue; const k = (s.time ||= read(s.input)).out, v = s.value ||= read(s.output), n = v.n; let i = 0; while (i < k.length - 2 && k[i + 1] <= t) i++
    const u = k.length < 2 ? 0 : Math.max(0, Math.min(1, (t - k[i]) / (k[i + 1] - k[i]))), j = Math.min(k.length - 1, i + 1), a = [...v.out.subarray(i * n, i * n + n)], b = [...v.out.subarray(j * n, j * n + n)], sign = n === 4 && a.reduce((d, x, m) => d + x * b[m], 0) < 0 ? -1 : 1, x = a.map((y, m) => y * (1 - u) + b[m] * u * sign)
    if (n === 4) { const l = Math.hypot(...x); R[c.target.node] = x.map((y) => y / l) } else T[c.target.node] = x
  }
  const P = [], Q = [], K = []; for (const i of order) { const p = up[i]; if (p < 0) { P[i] = T[i]; Q[i] = R[i]; K[i] = S[i] } else { const d = rot(Q[p], T[i].map((x) => x * K[p])); P[i] = P[p].map((x, m) => x + d[m]); Q[i] = qmul(Q[p], R[i]); K[i] = K[p] * S[i] } } return { P, Q }
}
const clip = (name) => doc.animations.find((a) => a.name === name) || (() => { throw new Error('no clip ' + name) })(), long = (c) => Math.max(...c.samplers.map((s) => (s.time ||= read(s.input)).out.at(-1)))
const side = qy(Math.PI / 2), turn = (q) => qmul(qmul(side, q), qinv(side)), way = (p) => rot(side, p)          // it looks along +z, a fighter along +x
const T0 = pose(clip('A_TPose'), 0), hip0 = way(T0.P[node('pelvis')]), delta = (p, b) => turn(qmul(p.Q[b], qinv(T0.Q[b]))), ids = Object.values(BONES).map(node), leg = hip0[1]
{ const a = way(T0.P[node('hand_r')]), b = way(T0.P[node('upperarm_r')]), f = way(T0.P[node('ball_r')]), g = way(T0.P[node('foot_r')]); console.log('T pose: arm', a.map((x, i) => +(x - b[i]).toFixed(2)), 'foot', f.map((x, i) => +(x - g[i]).toFixed(2)), 'hips at', leg.toFixed(3)) }
// the height of the soles above the floor: ball and heel, against the T pose
const ball = ['_r', '_l'].map((s) => node('ball' + s)), heel = ['_r', '_l'].map((s) => node('foot' + s)), low = (p) => Math.min(...[0, 1].flatMap((i) => { const q = delta(p, heel[i]), a = way(p.P[heel[i]]), down = rot(q, [-.045, -way(T0.P[heel[i]])[1], 0]), b = way(p.P[ball[i]])[1] - way(T0.P[ball[i]])[1]; return [a[1] + down[1], b] }))
// The recording stands ready for a fight, one foot far behind the other. Nobody waits like that in a hall: both feet come closer together, and the legs find their way to them
const swing = (a, b) => { const x = unit(a), y = unit(b), c = cross(x, y), q = [...c, 1 + dot(x, y)], l = Math.hypot(...q); return q.map((v) => v / l) }
function closer(p) {
  const hips = p.P[node('pelvis')]; for (const b of ['pelvis', 'thigh_l', 'thigh_r']) p.P[node(b)] = add(p.P[node(b)], [0, .03, 0])          // and with them the hips a little higher
  for (const s of ['_l', '_r']) {
    const [T, C, F, B] = ['thigh', 'calf', 'foot', 'ball'].map((b) => node(b + s)), [t, c, f, b] = [T, C, F, B].map((i) => p.P[i]), l1 = len(sub(c, t)), l2 = len(sub(f, c)), to = [hips[0] + (f[0] - hips[0]) * .6, f[1], hips[2] + (f[2] - hips[2]) * .34], d = sub(to, t), far = Math.min(len(d), (l1 + l2) * .992), dir = unit(d)
    const k = (l1 * l1 - l2 * l2 + far * far) / (2 * far), bend = sub(sub(c, t), dir.map((x) => x * dot(sub(c, t), dir))), out = unit(add(bend, [0, 0, .02])), side = unit(sub(out, dir.map((x) => x * dot(out, dir)))), r = Math.sqrt(Math.max(0, l1 * l1 - k * k)), knee = add(t, add(dir.map((x) => x * k), side.map((x) => x * r))), foot = add(t, dir.map((x) => x * far))
    p.Q[T] = qmul(swing(sub(c, t), sub(knee, t)), p.Q[T]); p.Q[C] = qmul(swing(sub(f, c), sub(foot, knee)), p.Q[C]); p.P[C] = knee; p.P[F] = foot; p.P[B] = add(foot, sub(b, f))
  }
  return p
}
const out = {}
for (const [name, [from, fps, far = 0]] of Object.entries(CLIPS)) {
  const c = clip(from), time = long(c), n = Math.round(time * fps), at = (i) => { const p = pose(c, ((i % n) + n) % n / n * time); return name === 'stand' ? closer(p) : p }; let first = 0
  // a round begins where the right foot is furthest ahead, so that walk and run melt into each other step by step
  if (far) { const X = Array.from({ length: n }, (_, i) => { const p = at(i); return way(p.P[ball[0]])[0] - way(p.P[ids[0]])[0] }); first = X.indexOf(Math.max(...X)) }
  const q = new Int16Array(n * ids.length * 4), h = [], last = ids.map(() => null)
  for (let i = 0; i < n; i++) { const p = at(i + first), H = way(p.P[ids[0]]); h.push(...[H[0] - hip0[0], H[1], H[2] - hip0[2], low(p)].map((x) => +(x / leg).toFixed(4))); ids.forEach((b, k) => { let d = delta(p, b); if (last[k] && d.reduce((s, x, m) => s + x * last[k][m], 0) < 0) d = d.map((x) => -x); last[k] = d; d.forEach((x, m) => { q[(i * ids.length + k) * 4 + m] = Math.round(x * 32767) }) }) }
  out[name] = { n, time: +time.toFixed(4), way: +(far / leg).toFixed(4), hip: h, turns: Buffer.from(q.buffer).toString('base64') }; console.log(name, n, 'pictures', time.toFixed(2), 's', 'first', first, 'low', Math.min(...h.filter((_, i) => i % 4 === 3)).toFixed(3), Math.max(...h.filter((_, i) => i % 4 === 3)).toFixed(3))
}
// loose fingers: how they hang while somebody stands, seen from the hand
const calm = pose(clip('Idle_Loop'), 0), hand = Object.fromEntries(['R', 'L'].map((s) => [s, qinv(delta(calm, node('hand_' + s.toLowerCase())))])), fingers = Object.fromEntries(FINGERS.map(([a, b]) => [a, qmul(hand[a.at(-1)], delta(calm, node(b))).map((x) => +x.toFixed(4))]))
fs.writeFileSync(new URL('../../src/anim/roam/strides.js', import.meta.url), `// Made by tools/roam/strides.mjs from the Universal Animation Library by Quaternius (CC0 1.0). Do not change it by hand.\n// Turns away from the T pose, four numbers a bone, 32767 is 1. hip: ahead, height, to the right and how far the soles are above the floor, in heights of the hips. way: how far one round goes, in the same measure\nexport const BONES = ${JSON.stringify(Object.keys(BONES))}\nexport const FINGERS = ${JSON.stringify(fingers)}\nexport const STRIDES = ${JSON.stringify(out, null, 1)}\n`)
