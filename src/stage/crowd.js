// The workers who watch the fight: about eighty people from five bodies, posed on the processor, skinned on the graphics card.
// They stand in the rows of layout.json, look at the fight, get restless, cheer, gasp, chant and jump back from the barriers.
// Bodies, clothes and movements come from tools/stage/crowd.py (free Quaternius packs).
import * as THREE from 'three'
import L from './layout.json'
import { U, AIR, LIT, FLOOD } from './shade.js'
import { loadPicture, again } from './steel.js'

const BASE = import.meta.env?.BASE_URL || './', clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (x) => x * x * (3 - 2 * x)
const chance = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
// a colour as linear numbers, k: how much of its colour is left (washed out work clothes)
const hex = (h, k = 1) => { const c = new THREE.Color(h), l = c.r * .25 + c.g * .65 + c.b * .1; return [l + (c.r - l) * k, l + (c.g - l) * k, l + (c.b - l) * k] }
const SKIN = { big: ['#b98a70', '#a87860', '#74503a'], shirt: ['#a97e62', '#8d6449', '#b98d72'], old: ['#c0937a', '#b58268', '#a9775e'], woman: ['#b88a70', '#a3755a', '#7c5640'], thin: ['#6b4632', '#b98d72', '#7c563e', '#c29478'] }, HAIR = ['#3a2e27', '#4a3a2e', '#5d4a38', '#7d766e', '#97928a']
const JACKET = ['#4d5963', '#3c4655', '#624d3c', '#705844', '#565858', '#6b6f73', '#6d4c3c', '#76583e', '#42504a', '#5e574d', '#805840', '#45413e'], SHIRT = ['#8c8b86', '#7d6752', '#64727d', '#80695e', '#70755f', '#515864'], TROUSERS = ['#3a4049', '#46403a', '#4d4b48', '#343d4a', '#544a3d', '#3a3836', '#5a5246'], HELMET = ['#a8872f', '#b08a2a', '#9a5230', '#a19c90', '#8f8b82', '#43607c', '#7d3528', '#6a6e70', '#aba79c'], GLOVE = ['#8a6b4c', '#9c7e56', '#4a4440', '#74603f', '#a88f64'], SCARF = ['#7d3a2e', '#565c63', '#7a7062', '#4a5a50', '#8f7044'], VEST = ['#bd6a1c', '#b8621a', '#7f8a2c'], WOOL = ['#3e4243', '#4a453c', '#33393f'], GREY = ['#59626a', '#474f52', '#6a6b66', '#3d4753', '#545c52'], warm = (h) => parseInt(h.slice(1, 3), 16) - parseInt(h.slice(5), 16) > 30          // WOOL: dark and thick, for those who stand right at the pour. GREY: instead of a second brown jacket beside a brown one
const CALM = ['stand', 'fold', 'talk', 'stand', 'no', 'fold'], LEAN = ['rail', 'call', 'stand', 'rail', 'fold', 'call', 'talk', 'no'], LOUD = ['fist', 'shout', 'fist', 'box', 'clap', 'wave', 'both', 'shout'], JOIN = { cheer: ['jump', 'both', 'fist', 'both', 'clapup', 'jump', 'fist', 'both', 'clap'], chant: ['chant', 'chant', 'pair'], gasp: ['helm', 'gasp', 'ward', 'mouth', 'helm', 'ward', 'gasp'] }

const VERT = /* glsl */`
precision highp sampler2D;
uniform sampler2D uBones, uLook; uniform float uRows; in vec4 bones, weights; in float part, rim; in float who; in vec4 torch;
out vec2 vUv; out vec3 vAt, vX, vY, vZ; flat out vec4 vTint, vVest; flat out vec3 vKind; out float vHigh; flat out vec4 vTorch; flat out int vRow; flat out float vGain; out float vRim; flat out vec3 vSkin;
void main() {
  int w = int(who); vRim = rim; vSkin = texelFetch(uLook, ivec2(0, w), 0).rgb * .56; vec4 tint = texelFetch(uLook, ivec2(int(part), w), 0), more = texelFetch(uLook, ivec2(14, w), 0); vGain = texelFetch(uLook, ivec2(15, w), 0).x; vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  for (int i = 0; i < 4; i++) { float k = weights[i]; if (k > 0.) { int x = int(bones[i]) * 3; a += k * texelFetch(uBones, ivec2(x, w), 0); b += k * texelFetch(uBones, ivec2(x + 1, w), 0); c += k * texelFetch(uBones, ivec2(x + 2, w), 0); } }
  vec4 p = vec4(position, 1.); vec3 at = vec3(dot(a, p), dot(b, p), dot(c, p)); vX = vec3(a.x, b.x, c.x); vY = vec3(a.y, b.y, c.y); vZ = vec3(a.z, b.z, c.z);
  vAt = at; vUv = uv; vTint = tint; vVest = texelFetch(uLook, ivec2(13, w), 0); vKind = vec3(part, more.x, more.y); vHigh = at.y - more.z; vTorch = torch; vRow = int(min(more.w, uRows - 1.) + .5);
  gl_Position = tint.a < 0. ? vec4(0., 0., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.);
}`
const FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
uniform sampler2D tColour, tNormal, tMask, tLight; uniform float uSoft, uReach, uTeeth; uniform vec3 uTorchCol;
in vec2 vUv; in vec3 vAt, vX, vY, vZ; flat in vec4 vTint, vVest; flat in vec3 vKind; in float vHigh; flat in vec4 vTorch; flat in int vRow; flat in float vGain; in float vRim; flat in vec3 vSkin; out vec4 o;
${AIR}${LIT}${FLOOD}
// the light that was measured at the chest of this worker, from six sides, cold and hot
vec3 side(int i) { return pow(texelFetch(tLight, ivec2(i, vRow), 0).rgb, vec3(2.5)); }
vec3 arrive(vec3 n, float over) { vec3 s = n * n; int x = n.x < 0. ? 1 : 0, y = n.y < 0. ? 3 : 2, z = n.z < 0. ? 5 : 4; if (n.y > 0.) s.y *= over; return ((side(x) * s.x + side(y) * s.y + side(z) * s.z) * uCool + (side(x + 6) * s.x + side(y + 6) * s.y + side(z + 6) * s.z) * uHot) * uReach; }
void main() {
  vec4 col = texture(tColour, vUv, uSoft), mk = texture(tMask, vUv, uSoft); vec3 m = mk.rgb, q = texture(tNormal, vUv, uSoft).rgb * 2. - 1., v = normalize(cameraPosition - vAt);
  bool inner = gl_FrontFacing == (dot(cross(vX, vY), vZ) < 0.);          // the inside of a collar or a sleeve. Half the people are mirrored, their faces turn the other way round
  vec3 n = normalize(vX * q.x + vY * q.y + vZ * q.z); if (inner) n = -n; float nv = dot(n, v); if (nv < .03) n = normalize(n + v * (.03 - nv)); nv = clamp(dot(n, v), .03, 1.);
  int part = int(vKind.x + .5); if (part == 1 && vRim < .05 + .60 * clamp((col.g - .15) * 2.5, 0., 1.)) discard;          // a beard ends in hairs, not in a cut edge
  if (part == 2) col.rgb = mix(col.rgb, vec3(.38), .55);          // hands without the hard patches. The picture is plain grey here (mean .34 to .40 on the five bodies), the colour of glove or skin comes from the tint below
  float mouth = vKind.y, stripes = vKind.z, rough = part == 6 ? .34 + .32 * (1. - smoothstep(.28, .46, col.g)) : part == 0 || part == 10 ? .55 : part == 2 ? .8 : part == 5 ? .62 : part == 7 ? .5 : part == 12 ? .3 : .88, ao = m.r, top = m.g;
  vec3 tint = vTint.rgb, glow = vec3(0.); if (part == 3 && vVest.a > 0. && mk.a > .5) { tint = vVest.rgb; stripes = 1.; rough = .7; }
  vec3 c = col.rgb * mix(vec3(1.), tint * 2., col.a);
  if (part == 1) c = mix(vSkin, c + vec3(.012, .009, .006), .22 + .78 * smoothstep(.1, 1., vRim));          // and gets thin on the way there
  if (part == 0 && mouth > .1) {                                   // open mouth: dark red inside, a row of teeth under the upper lip
    float open = smoothstep(.30, .75, m.b) * smoothstep(.15, .6, mouth), under = texture(tMask, vUv + vec2(0., uTeeth), uSoft).b, teeth = smoothstep(.55, .95, m.b) * (1. - smoothstep(.15, .80, under));
    c = mix(c, mix(vec3(.060, .014, .011), vec3(.36, .32, .27), teeth), open * .92); }
  else if (part == 3) c = mix(c, vec3(.42, .43, .40) * (.5 + col.g), m.b * stripes);                       // dull reflecting stripes
  else if (part == 11) glow = vec3(.75, .86, 1.) * m.b * 5.; else if (part == 8) glow = uTorchCol * m.b * 7. * vTorch.w;
  float low = mix(.24, 1., smoothstep(.05, 1.15, vHigh)), a = max(rough * rough, .02), fuzz = pow(1. - nv, 3.) * (part == 6 || part == 7 || part == 12 ? .35 : 1.), over = mix(.2, 1., top), shade = ao * mix(.55, 1., top) * low; if (part == 0) shade = mix(shade, 1., .30);                          // the collar and the chest throw light back up into the face
  vec3 got = arrive(n, over), dif = mix(vec3(dot(got, vec3(.2126, .7152, .0722))), got, .76) * shade * 3.14159 * .52 * vGain, spe = vec3(0.), no = vec3(0.), sB = vec3(0.), sT = vec3(0.), pool = vec3(0.);
  // the lamps themselves only give highlights and the thin light round the edge: their light on the cloth is in the measured points
  lamp(uPourAt, uPourCol * uHot, .3, vAt, n, v, a, no, sB); lamp(uDoorAt, uDoorCol * uHot * uDoor, .5, vAt, n, v, a, no, sB); vec3 back = uPourAt - vAt; float far = dot(back, back) + .3, past = mix(.2, 1., smoothstep(.75, 1.45, vHigh)) * mix(.45, 1., ao);
  dif += uPourCol * uHot / far * fuzz * .5 * smoothstep(-.5, .6, dot(n, back) / sqrt(far)) * past; spe += sB * past;
  vec3 fire = uDoorAt - vAt; far = dot(fire, fire) + .6; glow += uDoorCol * uHot * uDoor / far * (.16 + c * 1.5) * smoothstep(.20, .92, 1. - nv) * smoothstep(-.85, .15, dot(n, fire) / sqrt(far)) * past;          // whoever stands before the open furnace gets a glowing edge, on dark cloth too: the fibres catch it, and the opening is so wide that its light reaches round
  for (int i = 0; i < 4; i++) { vec3 l = uLampAt[i] - vAt; float cone = smoothstep(.35, .75, l.y / length(l)); lamp(uLampAt[i], uLampCol * uCool * cone, .02, vAt, n, v, a, pool, sT); }
  dif += pool * shade * .30;                                       // a pool of light under each lamp, on caps and shoulders
  float nl = max(dot(n, uSkyDir), 0.); sT += uSkyCol * uCool * nl * 3.14159 * min(spec(n, v, uSkyDir, a), 30.); dif += uSkyCol * uCool * fuzz * .5 * smoothstep(-.3, .6, dot(n, uSkyDir)) * 3.14159 * top; spe += sT * over * low;
  vec3 fl = uFloodAt - vAt, sF = vec3(0.); far = dot(fl, fl) + .3; vec3 fc = uFloodCol * uCool * through(vAt) * past; lamp(uFloodAt, fc, .05, vAt, n, v, a, dif, sF); spe += sF; dif += fc / far * smoothstep(.12, .95, 1. - nv) * 2.6 * smoothstep(-.75, .15, dot(n, fl) / sqrt(far));          // from behind, through the turning wheel
  dif += flashes(vAt, n, v, a, spe); if (vTorch.w > 0.) lamp(vTorch.xyz, uTorchCol * vTorch.w * 1.1, .05, vAt, n, v, a, dif, spe);
  if (inner) { dif *= .22; spe *= .1; }
  vec3 f = vec3(.04) + .96 * pow(1. - nv, 5.) * (1. - rough) * .6; o = vec4(air(c * dif / 3.14159 + f * spe + glow, vAt), 1.);
}`
// halos of the flares and helmet lamps: a card that faces the eye, added on top
const HOLD = 1.75                                                                                      // seconds after the jump back until they walk to the barrier again
const faded = (c, k, least) => { const add = Math.max(0, least - k * (.2126 * c[0] + .7152 * c[1] + .0722 * c[2])); return c.map((v) => v * k + add) }                  // old dark cloth is grey with dust and washing, never black
const HALO = { v: /* glsl */`in vec4 at; in vec4 tone; out vec2 vUv; out vec3 vAt, vTone; void main() { vUv = uv * 2. - 1.; vAt = at.xyz; vTone = tone.rgb * tone.a; vec4 p = viewMatrix * vec4(at.xyz, 1.); p.xy += position.xy * at.w; p.z += .06; gl_Position = tone.a <= 0. ? vec4(0., 0., 2., 1.) : projectionMatrix * p; }`, f: /* glsl */`precision highp float; in vec2 vUv; in vec3 vAt, vTone; out vec4 o; ${AIR} void main() { float r = length(vUv), k = max(1. - r, 0.); o = vec4(airAdd(vTone * (k * k * k * .22 + 1.6 * exp(-r * r * 95.)), vAt), 0.); }` }
const FOOT = { v: /* glsl */`in vec4 at; out vec2 vUv; void main() { vUv = uv * 2. - 1.; gl_Position = projectionMatrix * viewMatrix * vec4(at.x + position.x * at.w, at.y + .012, at.z - position.y * at.w, 1.); }`, f: /* glsl */`precision highp float; in vec2 vUv; out vec4 o; void main() { float r = length(vUv * vec2(1., 1.25)); o = vec4(0., 0., 0., .72 * smoothstep(1., .15, r)); }` }

const glsl = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...o })

export async function createCrowd({ renderer, quality = 'high', simple = quality === 'low', layout = L, light, U: shared = U } = {}) {
  const get = (n) => again(() => fetch(`${BASE}stage/${n}`).then((r) => { if (!r.ok) throw new Error(`${n} ${r.status}`); return r.arrayBuffer() })), open = (f) => {
    const size = new Uint32Array(f, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(f, 4, size))), at = 4 + size
    if (H.types.some((t) => at + Math.max(t.index + t.triangles * 6, (t.rim || 0) + t.points) > f.byteLength)) throw new Error('the file is cut short'); return [H, (A, o, n) => new A(f, at + o, n)]
  }
  // the finer bodies: whatever is wrong with this file costs only them
  const closer = simple ? null : get('crowd_near.bin').then(open).catch((e) => { console.warn('stage: without the finer workers', e.message || e) })
  const loaded = await Promise.all([get('crowd.bin'), ...['color', 'normal', 'mask'].map((n) => loadPicture(`crowd_${n}.webp`, { srgb: n === 'color', wrap: false, aniso: 4 })), closer]).catch((e) => { console.warn('stage: no crowd', e.message || e) })
  if (!loaded) { const no = () => {}; return { group: new THREE.Group(), people: [], clips: [], mood: no, crowd: no, jolt: no, wall: no, slam: no, update: no, reset: no, dispose: no } }
  const [file, tColour, tNormal, tMask, near] = loaded, [H, read] = open(file), [fine, readFine] = near || []
  const B = H.bones.length, IX = Object.fromEntries(H.bones.map((n, i) => [n, i])), PART = Object.fromEntries(H.parts.map((n, i) => [n, i])), FPS = H.fps, WIDE = 16
  const low = quality === 'low', rand = chance(20261224), pick = (a) => a[Math.floor(rand() * a.length) % a.length], group = new THREE.Group(); group.name = 'crowd'

  // who stands where. face: square to the barrier in front of them, reach: how far its top bar is, bar: how high above their ground
  const people = []; let last = -1, first = 0
  for (const row of layout.crowd) {
    const kind = row.name.split(' ')[0], n = low ? Math.ceil(row.n * .62) : row.n, wall = kind === 'left' || kind === 'right', rail = !/2$/.test(row.name), face = kind === 'left' ? Math.PI / 2 : kind === 'right' ? -Math.PI / 2 : kind === 'gallery' ? Math.PI : 0, [reach, bar] = row.bar || (wall ? [.68, 1.10] : kind === 'front' ? [.765, 1.43] : kind === 'gallery' ? [.75, 1.05] : [.32, 1.05])
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : .5, p = row.from.map((v, k) => v + (row.to[k] - v) * u), step = Math.hypot(row.to[0] - row.from[0], row.to[2] - row.from[2]) / Math.max(1, n - 1); let type; do type = Math.floor(rand() * H.types.length); while (type === last || (H.types[type].name === 'woman' && rand() < .35)); last = type
      const off = (rand() - .5) * step * .42, deep = (rand() - .5) * (rail ? .10 : .26); if (wall) { p[2] += off; p[0] += deep } else { p[0] += off; p[2] += deep }
      people.push({ row: row.name, near: !!fine && wall && rail, side: kind === 'left' ? -1 : kind === 'right' ? 1 : 0, rail, type, x: p[0], y: p[1], z: p[2], yaw: Math.atan2(row.look[0] * .6 + p[0] * .12 - p[0], row.look[2] - p[2]) + (rand() - .5) * .34, face, reach, bar, lean: 0, keen: .62 + rand() * .2, r: rand(), r2: rand(), point: first + Math.round(u * (row.n - 1)), size: (H.types[type].size || 1) * (.965 + rand() * .07), flip: rand() < .5 ? -1 : 1, pace: .88 + rand() * .26, bent: [(rand() - .3) * .16, (rand() - .5) * .22, (rand() - .5) * .13], look: 0, tilt: 0, push: 0, pushed: 0, skull: [.95 + rand() * .10, .95 + rand() * .09, .96 + rand() * .08] })
    }
    first += row.n
  }
  const N = people.length, clips = H.types.map((t, k) => Object.fromEntries(H.moves.map((m) => [m.name, { name: m.name, frames: m.frames, time: m.time, once: m.once, rail: m.name === 'rail' || m.name === 'call', arm: m.arm?.[k] || 0, turn: read(Int16Array, m.turn, (m.frames + 1) * B * 4), place: read(Float32Array, m.place[k], (m.frames + 1) * 4) }])))
  const bone = new Float32Array(B * 3 * N * 4), tBones = new THREE.DataTexture(bone, B * 3, N, THREE.RGBAFormat, THREE.FloatType), look = new Float32Array(WIDE * N * 4), tLook = new THREE.DataTexture(look, WIDE, N, THREE.RGBAFormat, THREE.FloatType); for (const t of [tBones, tLook]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false }

  // what they wear. A negative last number hides a piece
  const wears = H.types.map((t) => { const p = read(Uint8Array, t.part, t.points), s = {}; H.parts.forEach((n, i) => { s[n] = p.includes(i) }); return s }); let flares = 0, lights = 0
  let brown = ''          // the row whose last man wears brown: the next one does not
  people.forEach((m, i) => {
    const k = H.types[m.type].name, has = wears[m.type], put = (part, c, on = true, v = 1) => look.set([c[0] * v, c[1] * v, c[2] * v, on ? 1 : -1], (i * WIDE + PART[part]) * 4), v = () => .8 + rand() * .4, seen = /front|walk|gallery/.test(m.row)
    m.flare = has.stick && rand() < .36 && flares < 8 && m.r2 > .25; if (m.flare) flares++; const shield = has.mask && !m.flare && rand() < .34; m.light = has.lamp && rand() < .5 && lights < 14 && seen; if (m.light) lights++
    const skin = hex(pick(SKIN[k] || SKIN.old)), bright = 1 + rand() * .22; put('head', skin, true, bright); put('skin', skin, true, bright * .9); put('hair', hex(k === 'old' ? pick(HAIR.slice(2)) : pick(HAIR.slice(0, 4))), k !== 'woman' && rand() < .62); if (rand() < .3) put('hand', skin, true, bright * .8); else put('hand', hex(pick(GLOVE), .7), true, v() * .85); let worn = pick(k === 'shirt' ? SHIRT : JACKET); if (warm(worn) && brown === m.row) worn = GREY[i % GREY.length]; brown = warm(worn) ? m.row : ''; const near = Math.hypot(m.x - layout.pour.lip[0], m.z - layout.pour.lip[2]) < 4.5; put('top', faded(hex(near ? WOOL[i % WOOL.length] : worn, .48), v() * .95, .085)); put('legs', faded(hex(pick(TROUSERS), .7), v(), .06)); put('boot', hex('#463b34'), true, v()); put('helmet', hex(pick(HELMET), .66), true, .75 + rand() * .3)
    put('mask', [1, 1, 1], shield); put('stick', hex('#8a2a1c'), m.flare); put('scarf', hex(pick(SCARF), .75), rand() < .42, v()); put('lamp', [1, 1, 1], m.light); put('goggles', [1, 1, 1], !shield && !m.light && rand() < .45); put('vest', hex(pick(VEST), .72), rand() < (k === 'shirt' ? .4 : .16), .75 + rand() * .3)
    // who stands in the dark gets a little more of it, who stands under a lamp a little less, so that all of them can be seen; the sides, close to the camera at both ends, as much as the front
    const px = light?.people?.image.data, o = Math.min(m.point, (light?.rows || 1) - 1) * 48, from = m.side ? [[m.side < 0 ? 0 : 1, 1.2], [4, .8], [2, .3]] : [[4, 1.2], [0, .35], [1, .35], [2, .3]]; let sum = 0, all = 0
    if (px) for (const [s, w] of from) { all += w; for (const c of [0, 6]) for (const [j, k] of [[0, .25], [1, .65], [2, .1]]) sum += w * k * (px[o + (s + c) * 4 + j] / 255) ** 2.5 * light.reach }
    look.set([px ? clamp(m.side ? (2.4 / (sum / all + .05)) ** .8 : (1.5 / (sum / all + .05)) ** .6, near ? .42 : .7, 4.5) : 1, 0, 0, 0], (i * WIDE + 15) * 4)
    look.set([0, rand() < .22 ? .55 + rand() * .45 : 0, m.y, m.point], (i * WIDE + 14) * 4)
  })
  let own = null; if (!light?.people) { own = new THREE.DataTexture(new Uint8Array(48).fill(118), 12, 1); own.needsUpdate = true; light = { people: own, rows: 1, reach: 1 } }
  const uniforms = { ...shared, tLight: { value: light.people }, uRows: { value: light.rows || 1 }, uReach: { value: light.reach || 1 }, uBones: { value: tBones }, uLook: { value: tLook }, tColour: { value: tColour }, tNormal: { value: tNormal }, tMask: { value: tMask }, uSoft: { value: .35 }, uTeeth: { value: .006 }, uTorchCol: { value: new THREE.Vector3(1, .30, .12) } }, cloths = [uniforms, { ...uniforms, uSoft: { value: 0 } }].map((u) => glsl({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.DoubleSide })), order = []

  // the border of the beards: 0 on it, 1 inside. The shader frays it along the hairs
  // a beard gets thin towards the ear, over its upper four centimetres
  const thin = (rim, place, part) => { let top = 0; part.forEach((p, i) => { if (p === 1) top = Math.max(top, place[i * 3 + 1]) }); part.forEach((p, i) => { if (p === 1) rim[i] *= Math.min(1, (top - place[i * 3 + 1]) / .042) }); return rim }
  const rims = (t) => {
    const p = read(Float32Array, t.place, t.points * 3), part = read(Uint8Array, t.part, t.points), ix = read(Uint16Array, t.index, t.triangles * 3), out = new Uint8Array(t.points).fill(255), key = (i) => [0, 1, 2].map((k) => Math.round(p[i * 3 + k] * 2000)).join(), sides = new Map(), rim = new Set()
    for (let i = 0; i < ix.length; i += 3) if (part[ix[i]] === PART.hair) for (let j = 0; j < 3; j++) { const e = [key(ix[i + j]), key(ix[i + (j + 1) % 3])].sort().join('|'); sides.set(e, (sides.get(e) || 0) + 1) }
    for (const [e, n] of sides) if (n === 1) for (const q of e.split('|')) rim.add(q)
    for (let i = 0; i < t.points; i++) if (part[i] === PART.hair && rim.has(key(i))) out[i] = 0
    return out
  }

  // one draw call for each body, and one more for its finer version: those who lean on the side barriers come closest to the camera
  const draw = (t, k, read, near) => {
    const mine = people.map((m, i) => i).filter((i) => people[i].type === k && people[i].near === near); if (!mine.length) return
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(read(Float32Array, t.place, t.points * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(read(Uint16Array, t.uv, t.points * 2), 2, true)); g.setAttribute('bones', new THREE.BufferAttribute(read(Uint8Array, t.bones, t.points * 4), 4)); g.setAttribute('weights', new THREE.BufferAttribute(read(Uint8Array, t.weights, t.points * 4), 4, true)); g.setAttribute('part', new THREE.BufferAttribute(read(Uint8Array, t.part, t.points), 1)); g.setAttribute('rim', new THREE.BufferAttribute(thin(near ? new Uint8Array(read(Uint8Array, t.rim, t.points)) : rims(t), read(Float32Array, t.place, t.points * 3), read(Uint8Array, t.part, t.points)), 1, true)); g.setIndex(new THREE.BufferAttribute(read(Uint16Array, t.index, t.triangles * 3), 1))
    const torch = new THREE.InstancedBufferAttribute(new Float32Array(mine.length * 4), 4).setUsage(THREE.DynamicDrawUsage), who = new THREE.InstancedBufferAttribute(new Float32Array(mine), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('who', who); g.setAttribute('torch', torch); g.instanceCount = mine.length; order.push({ mine, who, torch, g })
    const mesh = new THREE.Mesh(g, cloths[+near]); mesh.frustumCulled = false; mesh.name = `crowd ${t.name}${near ? ' near' : ''}`; group.add(mesh)
  }
  H.types.forEach((t, k) => { draw(t, k, read, false); if (fine) draw(fine.types[k], k, readFine, true) })
  const cards = (n, src, o, w) => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(w, w); g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index); const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', a); g.setAttribute('tone', b); g.instanceCount = n; const m = new THREE.Mesh(g, glsl({ vertexShader: src.v, fragmentShader: src.f, transparent: true, depthWrite: false, ...o })); m.frustumCulled = false; group.add(m); return { a, b, m } }
  const shadow = cards(N, FOOT, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 2), holders = people.map((m, i) => i).filter((i) => people[i].flare), lamps = people.map((m, i) => i).filter((i) => people[i].light), halo = cards(holders.length + lamps.length, HALO, { uniforms: { ...shared }, blending: THREE.AdditiveBlending }, 2); shadow.m.renderOrder = 3; halo.m.renderOrder = 6

  // ---- acting: everybody plays one move at a time; a new one starts from wherever the body is
  const right = new THREE.Vector3(), ahead = new THREE.Vector3(); let half = 1
  const quat = B * 4 + 4, state = { name: 'idle', amount: 0, left: 0, beat: 0, sang: 0 }; let time = 0, eye = 0      // sang: how many go on chanting after a short fright
  const start = (m, name, after = 0, fade = .32) => { m.next = { name, after, fade } }
  const jumps = (m) => (m.now === 'back' && m.t < 1.4) || m.next?.name === 'back'                      // nothing else takes the jump back from them, not even while it is still to come
  const go = (m, name, fade) => { const c = clips[m.type][name]; if (m.now) { m.from = m.from || new Float32Array(quat); m.from.set(m.pose); m.fade = 0; m.over = fade } m.now = name; m.clip = c; m.t = c.once ? 0 : JOIN.chant.includes(name) ? state.beat : m.r2 * c.time + time % c.time; m.step = 0
    if (m.from && name !== 'back') { const was = m.feet; m.fade = m.over; pose(m, people.indexOf(m)); m.fade = 0; const way = (m.feet - was) * m.size; if (Math.abs(way) > .06) { m.step = way; m.over = Math.max(fade, LEAN.includes(name) || CALM.includes(name) ? .9 : JOIN.gasp.includes(name) ? .45 : .6) } m.pose.set(m.from) } }
  const calm = (m) => (m.flare ? (rand() < .5 ? 'torch' : 'lantern') : pick(m.rail ? LEAN : CALM)), loud = (m) => (m.flare ? 'torch' : pick(LOUD))
  for (const m of people) { m.face = m.yaw + Math.atan2(Math.sin(m.face - m.yaw), Math.cos(m.face - m.yaw)); m.pose = new Float32Array(quat); m.seed = rand() * 100; go(m, rand() < .36 ? loud(m) : calm(m), 0); m.wait = .5 + rand() * 6 }

  const Q = new Float32Array(B * 4), P = new Float32Array(B * 3), rest = H.types.map((t) => t.joints), ups = H.up, tip = H.types.map((t, k) => { const n = t.points, p = read(Float32Array, t.place, n * 3), w = read(Uint8Array, t.part, n), J = rest[k], find = (part) => { const s = [0, 0, 0]; let c = 0; for (let i = 0; i < n; i++) if (w[i] === part) { s[0] += p[i * 3]; s[1] += p[i * 3 + 1]; s[2] += p[i * 3 + 2]; c++ } return s.map((v) => v / c) }, far = (part, from) => { let best = from, d = -1; for (let i = 0; i < n; i++) if (w[i] === part) { const q = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], e = Math.hypot(q[0] - from[0], q[1] - from[1], q[2] - from[2]); if (e > d) { d = e; best = q } } return best }; return { flare: far(PART.stick, J[IX.hand_r]), lamp: find(PART.lamp) } })
  const where = (i, b, v) => { const o = (i * B + b) * 12; return [bone[o] * v[0] + bone[o + 1] * v[1] + bone[o + 2] * v[2] + bone[o + 3], bone[o + 4] * v[0] + bone[o + 5] * v[1] + bone[o + 6] * v[2] + bone[o + 7], bone[o + 8] * v[0] + bone[o + 9] * v[1] + bone[o + 10] * v[2] + bone[o + 11]] }

  const steps = (p, way) => p > 0 && p < 1 && way ? [0, 1].map((k) => { const h = clamp(p * 2 - k, 0, 1); return [way * (ease(h) - ease(p)), Math.sin(h * Math.PI) * Math.min(1, Math.abs(way) / .25)] }) : null
  function pose(m, i) {
    const c = m.clip, d = c.turn, f = clamp((c.once ? Math.min(m.t, c.time) : m.t % c.time) * FPS, 0, c.frames - 1e-4), i0 = Math.floor(f), k = f - i0, a = i0 * B * 4, b = a + B * 4, out = m.pose, w = m.from && m.fade < m.over ? 1 - ease(m.fade / m.over) : 0
    for (let q = 0; q < B * 4; q += 4) {
      const g = 1 - k; let x = d[a + q] * g + d[b + q] * k, y = d[a + q + 1] * g + d[b + q + 1] * k, z = d[a + q + 2] * g + d[b + q + 2] * k, s = d[a + q + 3] * g + d[b + q + 3] * k
      if (w > 0) { const F = m.from, l = 1 / Math.sqrt(x * x + y * y + z * z + s * s), e = x * F[q] + y * F[q + 1] + z * F[q + 2] + s * F[q + 3] < 0 ? -w : w, h = (1 - w) * l; x = x * h + F[q] * e; y = y * h + F[q + 1] * e; z = z * h + F[q + 2] * e; s = s * h + F[q + 3] * e }
      const l = 1 / Math.sqrt(x * x + y * y + z * z + s * s); out[q] = x * l; out[q + 1] = y * l; out[q + 2] = z * l; out[q + 3] = s * l
    }
    for (let q = 0; q < 4; q++) { let v = c.place[i0 * 4 + q] * (1 - k) + c.place[i0 * 4 + 4 + q] * k; if (c.rail) v += q === 2 ? m.reach / m.size : q === 1 ? m.bar / m.size + .04 - c.arm : 0; out[B * 4 + q] = w > 0 ? v * (1 - w) + m.from[B * 4 + q] * w : v }
    // bones on top of each other, with the head turned to the fight
    const J = rest[m.type], q1 = time * .83 * m.pace + m.seed, q2 = time * .47 * m.pace + m.seed * 1.7, q3 = time * .31 + m.seed * 2.3, turn = (m.look + .16 * Math.sin(q2) * Math.sin(q3 * 1.9)) * m.flip, nod = m.tilt + .07 * Math.sin(q1 * .9) * Math.sin(q3), own = c.rail ? .35 : 1, leanX = m.bent[0] * .5 * own + .020 * Math.sin(q1) + .014 * Math.sin(q3 * 2.7), leanY = m.bent[1] * .5 * own + .040 * Math.sin(q2) + .02 * Math.sin(q1 * 1.3), leanZ = m.bent[2] * .5 * own + .030 * Math.sin(q3 * 2.1) + .016 * Math.sin(q2 * 2.2)
    // whoever changes place (from standing to leaning, or back to the barrier after the jump) does it in two steps: each foot stays where it stands while the other one swings
    const A = steps((m.pushed - HOLD) / 1.1, m.kick * .34), C = steps(m.fade / m.over, m.step), walk = A || C, legs = walk && [0, 1].map((k) => { const s = .38 * Math.max(A ? A[k][1] : 0, C ? C[k][1] : 0); return [-Math.asin(clamp(((A ? A[k][0] : 0) + (C ? C[k][0] : 0)) / (.84 * m.size), -.6, .6)) - s, 2 * s] })
    for (let n = 0; n < B; n++) {
      const o = n * 4, u = ups[n]; let x = out[o], y = out[o + 1], z = out[o + 2], s = out[o + 3]
      if (n === IX.spine_03 || n === IX.spine_01) { const ax = leanX, ay = n === IX.spine_03 ? turn * .12 + leanY : leanY * .5, az = leanZ, l = 1 / Math.sqrt(1 + ax * ax + ay * ay + az * az), qx = ax * l, qy = ay * l, qz = az * l, x2 = l * x + qx * s + qy * z - qz * y, y2 = l * y - qx * z + qy * s + qz * x, z2 = l * z + qx * y - qy * x + qz * s, s2 = l * s - qx * x - qy * y - qz * z; x = x2; y = y2; z = z2; s = s2 }
      if (walk) { const k = n === IX.thigh_l || n === IX.calf_l || n === IX.foot_l ? 0 : n === IX.thigh_r || n === IX.calf_r || n === IX.foot_r ? 1 : -1; if (k >= 0) { const [a1, a2] = legs[k], w = (n === IX.thigh_l || n === IX.thigh_r ? a1 : n === IX.calf_l || n === IX.calf_r ? a2 : -a1 - a2) / 2, ax = Math.sin(w), l = Math.cos(w), x2 = l * x + ax * s, y2 = l * y - ax * z, z2 = l * z + ax * y, s2 = l * s - ax * x; x = x2; y = y2; z = z2; s = s2 } }
      if (u < 0) { Q[0] = x; Q[1] = y; Q[2] = z; Q[3] = s; P[0] = out[B * 4]; P[1] = out[B * 4 + 1]; P[2] = out[B * 4 + 2] }
      else {
        const v = u * 4, a0 = Q[v], a1 = Q[v + 1], a2 = Q[v + 2], a3 = Q[v + 3]; Q[o] = a3 * x + a0 * s + a1 * z - a2 * y; Q[o + 1] = a3 * y - a0 * z + a1 * s + a2 * x; Q[o + 2] = a3 * z + a0 * y - a1 * x + a2 * s; Q[o + 3] = a3 * s - a0 * x - a1 * y - a2 * z
        if (n === IX.neck_01 || n === IX.Head) { const k1 = n === IX.Head ? m.keen : m.keen * .5, sy = Math.sin(turn / 2), cy = Math.cos(turn / 2), sx = Math.sin(nod / 2), cx = Math.cos(nod / 2), g0 = cy * sx, g1 = sy * cx, g2 = -sy * sx, g3 = cy * cx, e = Q[o] * g0 + Q[o + 1] * g1 + Q[o + 2] * g2 + Q[o + 3] * g3 < 0 ? -k1 : k1, h = 1 - k1, b0 = Q[o] * h + g0 * e, b1 = Q[o + 1] * h + g1 * e, b2 = Q[o + 2] * h + g2 * e, b3 = Q[o + 3] * h + g3 * e, l = 1 / Math.sqrt(b0 * b0 + b1 * b1 + b2 * b2 + b3 * b3); Q[o] = b0 * l; Q[o + 1] = b1 * l; Q[o + 2] = b2 * l; Q[o + 3] = b3 * l }
        const r0 = J[n][0] - J[u][0], r1 = J[n][1] - J[u][1], r2 = J[n][2] - J[u][2], t0 = 2 * (a1 * r2 - a2 * r1), t1 = 2 * (a2 * r0 - a0 * r2), t2 = 2 * (a0 * r1 - a1 * r0); P[n * 3] = P[u * 3] + r0 + a3 * t0 + a1 * t2 - a2 * t1; P[n * 3 + 1] = P[u * 3 + 1] + r1 + a3 * t1 + a2 * t0 - a0 * t2; P[n * 3 + 2] = P[u * 3 + 2] + r2 + a3 * t2 + a0 * t1 - a1 * t0
      }
    }
    m.feet = (P[IX.foot_l * 3 + 2] + P[IX.foot_r * 3 + 2]) / 2
    const yaw = m.yaw + (m.face - m.yaw) * m.lean, k0 = m.size, cy = Math.cos(yaw) * k0, sy = Math.sin(yaw) * k0, mx = m.flip, wx = m.x - Math.sin(m.face) * m.push * .34, wz = m.z - Math.cos(m.face) * m.push * .34, hop = Math.sin(clamp(m.pushed / .3, 0, 1) * Math.PI) * m.kick * .07
    for (let n = 0; n < B; n++) {
      const o = n * 4, x = Q[o], y = Q[o + 1], z = Q[o + 2], s = Q[o + 3], r = (i * B + n) * 12, j = J[n], big = n === IX.Head ? m.skull : null, ex = big ? big[0] : 1, ey = big ? big[1] : 1, ez = big ? big[2] : 1, m00 = (1 - 2 * (y * y + z * z)) * ex, m01 = 2 * (x * y - z * s) * ey, m02 = 2 * (x * z + y * s) * ez, m10 = 2 * (x * y + z * s) * ex, m11 = (1 - 2 * (x * x + z * z)) * ey, m12 = 2 * (y * z - x * s) * ez, m20 = 2 * (x * z - y * s) * ex, m21 = 2 * (y * z + x * s) * ey, m22 = (1 - 2 * (x * x + y * y)) * ez
      const p0 = P[n * 3] - m00 * j[0] - m01 * j[1] - m02 * j[2], p1 = P[n * 3 + 1] - m10 * j[0] - m11 * j[1] - m12 * j[2], p2 = P[n * 3 + 2] - m20 * j[0] - m21 * j[1] - m22 * j[2], cm = cy * mx, sm = sy * mx
      bone[r] = cm * m00 + sy * m20; bone[r + 1] = cm * m01 + sy * m21; bone[r + 2] = cm * m02 + sy * m22; bone[r + 3] = cm * p0 + sy * p2 + wx
      bone[r + 4] = k0 * m10; bone[r + 5] = k0 * m11; bone[r + 6] = k0 * m12; bone[r + 7] = k0 * p1 + m.y + hop
      bone[r + 8] = -sm * m00 + cy * m20; bone[r + 9] = -sm * m01 + cy * m21; bone[r + 10] = -sm * m02 + cy * m22; bone[r + 11] = -sm * p0 + cy * p2 + wz
    }
  }

  const crowd = {
    group, people, clips,
    // idle, cheer, gasp, chant. amount: how many join in and how strongly
    mood(name, amount = 1) {
      state.name = name; state.amount = amount; state.sang = 0; state.left = name === 'cheer' ? 2.2 + amount * 1.2 : name === 'gasp' ? 2.4 : Infinity
      for (const m of people) {
        if (jumps(m)) continue
        if (name === 'idle') { if (m.mob) { m.mob = false; start(m, calm(m), rand() * .9, .5) } continue }
        if (m.r > .12 + amount * (name === 'gasp' ? .95 : .9)) continue
        m.mob = true; m.wait = 6 + rand() * 8; const late = rand() ** 1.5 * (name === 'gasp' ? .32 : .4) + Math.min(.25, Math.hypot(m.x - eye, m.z) * .012)
        start(m, m.flare ? (name === 'gasp' ? 'flare' : 'torch') : name === 'cheer' ? (rand() < amount * .75 ? pick(JOIN.cheer) : pick(['fist', 'both', 'clap'])) : pick(JOIN[name] || CALM), late, name === 'gasp' ? .16 : .28)
      }
    },
    crowd(name, amount) { crowd.mood(name, amount) },
    // the barrier shakes: those behind it jump back
    jolt(side, power = 1) { for (const m of people) if (m.side === side && m.r < .35 + power) { m.mob = true; m.wait = 3 + rand() * 4; m.shove = rand() * .12 + (/2$/.test(m.row) ? .10 : 0); m.kick = (.5 + .6 * Math.min(power, 1)) * (/2$/.test(m.row) ? .6 : 1); start(m, 'back', m.shove, .10) } },
    wall(side = 1, power = 1) { const o = typeof side === 'object' ? side : { side, power }; crowd.jolt(o.side < 0 ? -1 : 1, Math.min(o.power ?? 1, 3) / 3) },
    // a body hits the floor: a short fright. A cheer that is bigger goes on, and a chant starts again when the fright is over
    slam({ power = 1 } = {}) { const a = .35 * Math.min(power, 1.6), sang = state.name === 'chant' ? state.amount : state.sang; if (state.left < Infinity && state.amount > a) return; crowd.mood('gasp', a); state.sang = sang },
    update(dt, real = dt, { x = 0, camera } = {}) {
      dt = Math.min(dt, .1); time += dt; state.beat += dt; eye += (x - eye) * (1 - Math.exp(-dt * 2.2))
      if (state.left < Infinity && (state.left -= dt) <= 0) { if (state.sang) crowd.mood('chant', state.sang); else { state.name = 'idle'; state.left = Infinity; for (const m of people) if (m.mob && (!m.clip.once || m.now === 'back') && !jumps(m)) { m.mob = false; start(m, rand() < .3 ? loud(m) : calm(m), rand() * 1.6, .5) } } }
      let h = 0
      people.forEach((m, i) => {
        if (m.next && (m.next.after -= dt) <= 0) { const n = m.next; m.next = null; if (n.name === 'back') m.pushed = 1e-4; go(m, n.name, n.fade) }
        m.t += dt * (JOIN.chant.includes(m.now) ? 1 : m.pace); m.fade += dt; if (m.pushed > 0) { m.pushed += dt; const u = m.pushed; m.push = m.kick * ease(clamp(u / .28, 0, 1)) * (1 - ease(clamp((u - HOLD) / 1.1, 0, 1))); if (u > HOLD + 1.15) m.pushed = m.push = 0 }
        if (m.clip.once && m.t > m.clip.time) { m.mob = false; go(m, state.name === 'chant' && m.r < state.amount ? 'chant' : rand() < .25 ? loud(m) : calm(m), .4) }
        else if (!m.mob && !m.next && (m.wait -= dt) <= 0) { const was = LOUD.includes(m.now) || m.now === 'torch'; const louder = !was && rand() < .55; m.wait = louder ? 2.6 + rand() * 3.4 : 3 + rand() * 6; start(m, louder ? loud(m) : calm(m), 0, .45) }
        // eyes on the fight: the head takes what the shoulders do not
        m.lean += ((m.clip.rail ? 1 : 0) - m.lean) * (1 - Math.exp(-dt * 5)); const yaw = m.yaw + (m.face - m.yaw) * m.lean; let want = Math.atan2(eye - m.x, -m.z) - yaw; want = clamp(Math.atan2(Math.sin(want), Math.cos(want)), -1.15, 1.15); const high = Math.atan2(m.y + 1.62 - 1.15, Math.hypot(eye - m.x, m.z)); m.look += (want - m.look) * (1 - Math.exp(-dt * (2.2 + m.r * 2.5))); m.tilt += (clamp(high, -.2, .45) - m.tilt) * (1 - Math.exp(-dt * 3)); pose(m, i)
        look[(i * WIDE + 14) * 4] = clamp(m.pose[B * 4 + 3], 0, 1); const a = where(i, IX.pelvis, rest[m.type][IX.pelvis]); shadow.a.setXYZW(i, a[0], m.y, a[2], .52 * m.size)
      })
      for (const i of holders) { const m = people[i], p = where(i, IX.hand_r, tip[m.type].flare), f = .82 + .12 * Math.sin(time * 31 + m.seed) + .10 * Math.sin(time * 47 + m.seed * 3) + .08 * Math.sin(time * 13.7 + m.seed * 7); m.tip = p; m.fire = f; halo.a.setXYZW(h, p[0], p[1], p[2], .52); halo.b.setXYZW(h++, 2.6, .92, .42, f) }
      for (const i of lamps) { const m = people[i], p = where(i, IX.Head, tip[m.type].lamp), o = (i * B + IX.Head) * 12; halo.a.setXYZW(h, p[0], p[1], p[2], .20); halo.b.setXYZW(h++, .75, .9, 1.1, clamp(bone[o + 10] * 1.3 - .1, .05, 1) * 1.1) }
      // only those who stand in the picture are drawn, or in its mirror on the floor. Up and down do not count
      if (camera) { right.set(1, 0, 0).applyQuaternion(camera.quaternion); ahead.set(0, 0, -1).applyQuaternion(camera.quaternion); half = Math.tan(camera.fov * Math.PI / 360) * camera.aspect }
      const inside = (m) => !camera || [m.y + .9, -m.y - .9].some((y) => { const c = camera.position, dx = m.x - c.x, dy = y - c.y, dz = m.z - c.z, deep = dx * ahead.x + dy * ahead.y + dz * ahead.z; return deep > -1.4 && Math.abs(dx * right.x + dy * right.y + dz * right.z) < Math.max(deep, 0) * half + 1.4 * Math.hypot(1, half) })
      for (const { mine, who, torch, g } of order) {
        let n = 0
        for (const i of mine) { const m = people[i]; if (!inside(m)) continue; const p = where(i, IX.spine_03, rest[m.type][IX.spine_03]); let best = 0, q = null; for (const j of holders) { const t = people[j].tip, d = (t[0] - p[0]) ** 2 + (t[1] - p[1]) ** 2 + (t[2] - p[2]) ** 2, s = people[j].fire / (d + .3); if (d < 9 && s > best) { best = s; q = people[j] } } if (q) torch.setXYZW(n, q.tip[0], q.tip[1], q.tip[2], q.fire); else torch.setXYZW(n, 0, -9, 0, 0); who.setX(n++, i) }
        g.instanceCount = n; who.needsUpdate = torch.needsUpdate = true
      }
      halo.a.needsUpdate = halo.b.needsUpdate = shadow.a.needsUpdate = true; tBones.needsUpdate = true; tLook.needsUpdate = true
    },
    reset() { state.name = 'idle'; state.left = Infinity; state.sang = 0; for (const m of people) { m.mob = false; m.next = null; m.from = null; m.push = m.pushed = 0; go(m, rand() < .36 ? loud(m) : calm(m), 0); m.wait = .5 + rand() * 6 } },
    dispose() { group.removeFromParent(); group.traverse((o) => { o.geometry?.dispose() }); for (const x of [...cloths, shadow.m.material, halo.m.material, tBones, tLook, tColour, tNormal, tMask, own]) x?.dispose?.() },
  }
  for (const m of people) m.kick = 0
  group.userData.crowd = crowd
  crowd.update(0, 0, {}); return crowd
}
