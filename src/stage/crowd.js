// The workers who watch the fight: about eighty people from five bodies, posed on the processor, skinned on the graphics card.
// They stand in the rows of layout.json, look at the fight, get restless, cheer, gasp, chant and jump back from the barriers.
// Bodies, clothes and movements come from tools/stage/crowd.py (free Quaternius packs).
import * as THREE from 'three'
import L from './layout.json'
import { U, AIR, LIT, FLOOD } from './shade.js'
import { REFLECT, envDefines } from './steel.js'
import { loadPicture, again } from './pictures.js'
import { frontFirst, inRows, turn } from './order.js'
import { place, dress, clear, chance, MORE, GAIN, TWO, WIDE, gain } from './workers.js'

const BASE = import.meta.env?.BASE_URL || './', clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (x) => x * x * (3 - 2 * x)
const STRIDE = .275          // the share of one round of steps after which both feet are side by side (and again half a round later)
const CALM = ['stand', 'fold', 'talk', 'stand', 'no', 'fold'], WATCH = ['stand', 'fold', 'stand', 'no'], SIGNAL = ['stand', 'wave', 'fold', 'wave'], LEAN = ['rail', 'call', 'stand', 'rail', 'fold', 'call', 'talk', 'no'], LOUD = ['fist', 'shout', 'fist', 'box', 'clap', 'wave', 'both', 'shout'], JOIN = { cheer: ['jump', 'both', 'fist', 'both', 'clapup', 'jump', 'fist', 'both', 'clap'], chant: ['chant', 'chant', 'pair'], gasp: ['helm', 'gasp', 'ward', 'mouth', 'helm', 'ward', 'gasp'] }

const VERT = /* glsl */`
precision highp sampler2D;
uniform sampler2D uBones, uLook; uniform float uRows; in vec4 bones, weights; in float part, rim; in float who; in vec4 torch;
out vec2 vUv; out vec3 vAt, vX, vY, vZ; flat out vec4 vTint, vVest; flat out vec3 vKind; out float vHigh; flat out vec4 vTorch; flat out int vRow; out float vRim; flat out vec4 vSkin, vTwo;
void main() {
  int w = int(who); vRim = rim; vSkin = vec4(texelFetch(uLook, ivec2(0, w), 0).rgb * .56, texelFetch(uLook, ivec2(${GAIN}, w), 0).x); vTwo = texelFetch(uLook, ivec2(${TWO}, w), 0); vec4 tint = texelFetch(uLook, ivec2(int(part), w), 0), more = texelFetch(uLook, ivec2(${MORE}, w), 0); vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  for (int i = 0; i < 4; i++) { float k = weights[i]; if (k > 0.) { int x = int(bones[i]) * 3; a += k * texelFetch(uBones, ivec2(x, w), 0); b += k * texelFetch(uBones, ivec2(x + 1, w), 0); c += k * texelFetch(uBones, ivec2(x + 2, w), 0); } }
  vec4 p = vec4(position, 1.); vec3 at = vec3(dot(a, p), dot(b, p), dot(c, p)); vX = vec3(a.x, b.x, c.x); vY = vec3(a.y, b.y, c.y); vZ = vec3(a.z, b.z, c.z);
  vAt = at; vUv = uv; vTint = tint; vVest = texelFetch(uLook, ivec2(13, w), 0); vKind = vec3(part, more.x, more.y); vHigh = at.y - more.z; vTorch = torch; vRow = int(min(more.w, uRows - 1.) + .5);
  gl_Position = tint.a < 0. ? vec4(0., 0., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.);
}`
const FRAG = /* glsl */`
precision highp float;
precision highp sampler2D;
uniform sampler2D tColour, tNormal, tMask, tLight; uniform float uSoft, uReach, uTeeth; uniform vec3 uTorchCol;
in vec2 vUv; in vec3 vAt, vX, vY, vZ; flat in vec4 vTint, vVest; flat in vec3 vKind; in float vHigh; flat in vec4 vTorch; flat in int vRow; in float vRim; flat in vec4 vSkin, vTwo; out vec4 o;
${AIR}${LIT}${FLOOD}${REFLECT}
// the light that was measured at the chest of this worker, from six sides, cold and hot
vec3 side(int i) { return pow(texelFetch(tLight, ivec2(i, vRow), 0).rgb, vec3(2.5)); }
vec3 arrive(vec3 n, float over) { vec3 s = n * n; int x = n.x < 0. ? 1 : 0, y = n.y < 0. ? 3 : 2, z = n.z < 0. ? 5 : 4; if (n.y > 0.) s.y *= over; return ((side(x) * s.x + side(y) * s.y + side(z) * s.z) * uCool + (side(x + 6) * s.x + side(y + 6) * s.y + side(z + 6) * s.z) * uHot) * uReach; }
// folded cloth: the slope of a surface that runs on without a break and is bent sharply along lines. soft: how wide a bend is, counted in folds. xy: the slope, z: 1 in a bend
vec3 toss(vec2 q) { vec3 a = fract(q.xyx * vec3(.1031, .1030, .0973)); a += dot(a, a.yxz + 33.33); return fract((a.xxy + a.yzz) * a.zyx); }
vec3 bends(vec2 u, float soft) {
  vec2 i = floor(u), f = u - i, w = f * f * f * (f * (f * 6. - 15.) + 10.), s = 30. * f * f * (f * (f - 2.) + 1.), a = toss(i).xy * 2. - 1., b = toss(i + vec2(1., 0.)).xy * 2. - 1., c = toss(i + vec2(0., 1.)).xy * 2. - 1., d = toss(i + 1.).xy * 2. - 1.;
  float o = dot(a, f), p = dot(b, f - vec2(1., 0.)) - o, q = dot(c, f - vec2(0., 1.)) - o, k = dot(d, f - 1.) - o - p - q, h = o + w.x * p + w.y * q + w.x * w.y * k, r = sqrt(h * h + soft * soft);
  return vec3((a + w.x * (b - a) + w.y * (c - a) + w.x * w.y * (a - b - c + d) + s * (w.yx * k + vec2(p, q))) * h / r, soft / r);
}
void main() {
  vec4 col = texture(tColour, vUv, uSoft), mk = texture(tMask, vUv, uSoft); vec3 m = mk.rgb, q = texture(tNormal, vUv, uSoft).rgb * 2. - 1., v = normalize(cameraPosition - vAt); float close = smoothstep(.0065, .0015, length(fwidth(vAt)));          // 1: near enough to see the cloth itself
  bool inner = gl_FrontFacing == (dot(cross(vX, vY), vZ) < 0.);          // the inside of a collar or a sleeve. Half the people are mirrored, their faces turn the other way round
  vec3 n = normalize(vX * q.x + vY * q.y + vZ * q.z); if (inner) n = -n; float nv = dot(n, v); if (nv < .03) n = normalize(n + v * (.03 - nv)); nv = clamp(dot(n, v), .03, 1.);
  int part = int(vKind.x + .5); bool gone = part == 1 && vRim < .05 + .60 * clamp((col.g - .15) * 2.5, 0., 1.);          // a beard ends in hairs, not in a cut edge
  if (part == 2 || part == 9) col.rgb = mix(col.rgb, vec3(.38), .55);          // hands and scarves without the hard patches. The picture is plain grey here (mean .35 to .42 on the five bodies), the colour of glove, skin or cloth comes from the tint below
  float mouth = vKind.y, stripes = vKind.z, rough = part == 6 ? .34 + .32 * (1. - smoothstep(.28, .46, col.g)) : part == 0 || part == 10 ? .55 : part == 2 ? .8 : part == 5 ? .62 : part == 7 ? .5 : part == 12 ? .3 : .88, ao = m.r, top = m.g;
  vec3 tint = vTint.rgb, glow = vec3(0.); float dyed = col.a; if (part == 3) { tint = mix(vTwo.rgb, tint, dyed); dyed = 1.; }          // a jacket is dyed everywhere: its alpha says which of the two colours
  float line = max(fwidth(mk.a), .04), worn = part == 3 && vVest.a > 0. ? smoothstep(.5 - line, .5 + line, mk.a) : 0.;          // a safety vest over the jacket: mk.a is the distance to its border. Bands: up to .46 only a vest has them, from .54 the jacket too
  if (part == 3) { m.b = mix(clamp((m.b - .54) / .46, 0., 1.) * stripes, min(m.b / .46, 1.), worn); if (vVest.a > 0.) { ao *= 1. - .45 * smoothstep(.0, .5, mk.a) * (1. - worn); tint = mix(tint, vVest.rgb * (1. - .5 * smoothstep(.92, .78, mk.a)), worn); rough = mix(rough, .7, worn); } }
  vec3 c = col.rgb * mix(vec3(1.), tint * 2., dyed), shine = vec3(0.);
  bool gold = (part == 7 || part == 15) && m.b > .5, suit = !gold && vTwo.a > .5 && (part == 3 || part == 4 || part == 15); float px = length(fwidth(vUv)), away = smoothstep(12.5, 17.5, distance(cameraPosition, vAt));
  vec2 gx = dFdx(vUv), gy = dFdy(vUv); vec3 ax = dFdx(vAt), ay = dFdy(vAt), along, across; { vec2 ux = gx * mat2(.8, -.6, .6, .8), uy = gy * mat2(.8, -.6, .6, .8); float way = ux.x * uy.y - ux.y * uy.x < 0. ? -1. : 1.; along = way * (ax * uy.y - ay * ux.y); across = way * (ay * ux.x - ax * uy.x); along /= length(along) + 1e-9; across /= length(across) + 1e-9; }          // which way the cloth runs on the body: the two directions of its picture
  // the shape of the body without its folds, for all light that comes round from behind: on folds it would break into bright scraps. Where the far picture mixes two sides of the body it is no direction any more
  vec3 wide = textureLod(tNormal, vUv, max(log2(px * float(textureSize(tNormal, 0).x)), 0.) + 2.5).rgb * 2. - 1.; float sure = .85 * smoothstep(.45, .80, length(wide)); wide = vX * wide.x + vY * wide.y + vZ * wide.z; wide = mix(n, wide / max(length(wide), .001) * (inner ? -1. : 1.), sure); wide /= max(length(wide), .001); float round_ = 1. - clamp(dot(wide, v), .03, 1.);
  if (gold) { shine = vec3(.90, .55, .17); rough = .16; c *= .10; }          // the gold on a heat visor
  else if (suit) {                                                 // aluminium cloth. Folds of 16, 6 and 2 cm run over it, so the hall stands in it in bent streaks. A part of its shine is broad (wide): that comes from the creases too small to see. From far away they run together, and the cloth is brighter and more even: as a clear mirror of a dim hall it looked like glass before the brick wall
    shine = vec3(.54, .55, .56) * (.8 + .4 * col.g); rough = .22; c = vec3(mix(.03, .05, away)) * (.4 + 1.2 * col.g);
    vec2 u = vUv * mat2(.8, -.6, .6, .8); float lie = part == 15 ? .95 : .45 + .75 * smoothstep(-.7, .7, sin(u.x * 41. + 2. * sin(u.y * 29.)) + .6 * sin(u.y * 53.)), k = smoothstep(.45, .12, px * 130.);          // here it lies smooth, there it is crumpled
    vec3 one = bends(u * 19., max(.05, px * 19.)), two = bends(u * 47. + one.xy * .22, max(.06, px * 47.)), few = k > 0. ? bends(u * 130. + two.xy * .3, max(.08, px * 130.)) * k : vec3(0.); vec2 bend = (one.xy * .95 + two.xy * .62 + few.xy * .28) * lie;
    n = normalize(n - along * bend.x - across * bend.y); if (dot(n, v) < .03) n = normalize(n + v * (.03 - dot(n, v))); shine *= 1. - .30 * max(one.z, two.z * .8) * lie;
  }
  vec3 ex = dFdx(n), ey = dFdy(n); if (suit) rough = pow(min(rough * rough * rough * rough + min(.5 * (dot(ex, ex) + dot(ey, ey)), .3), 1.), .25);          // creases smaller than a pixel shine broadly, they do not flicker
  if (part == 1) c = mix(vSkin.rgb, c + vec3(.012, .009, .006), .22 + .78 * smoothstep(.1, 1., vRim));          // and gets thin on the way there
  if (part == 0 && mouth > .1) {                                   // open mouth: dark red inside, a row of teeth under the upper lip
    float open = smoothstep(.30, .75, m.b) * smoothstep(.15, .6, mouth), under = textureGrad(tMask, vUv + vec2(0., uTeeth), gx * exp2(uSoft), gy * exp2(uSoft)).b, teeth = smoothstep(.55, .95, m.b) * (1. - smoothstep(.15, .80, under));
    c = mix(c, mix(vec3(.050, .012, .010), vec3(.17, .145, .115), teeth), open * .92); }
  else if (part == 3) c = mix(c, vec3(.42, .43, .40) * (.5 + col.g), m.b);                       // dull reflecting stripes
  else if (part == 11) glow = vec3(.75, .86, 1.) * m.b * 2.2; else if (part == 8) glow = uTorchCol * m.b * 7. * vTorch.w;
  float low = mix(.24, 1., smoothstep(.05, 1.15, vHigh)), a = max(rough * rough, .02), fuzz = pow(round_, 3.) * (part == 6 || part == 7 || part == 12 || shine.r > 0. ? .35 : 1.), over = mix(.2, 1., top), shade = ao * mix(.55, 1., top) * low; if (part == 0) shade = mix(shade, 1., .30);                          // the collar and the chest throw light back up into the face
  vec3 got = arrive(n, over), dif = mix(vec3(dot(got, vec3(.2126, .7152, .0722))), got, .76) * shade * 3.14159 * .52 * vSkin.a, spe = vec3(0.), no = vec3(0.), sB = vec3(0.), sT = vec3(0.), pool = vec3(0.);
  // the lamps themselves only give highlights and the thin light round the edge: their light on the cloth is in the measured points
  lamp(uPourAt, uPourCol * uHot, .3, vAt, n, v, a, no, sB); lamp(uDoorAt, uDoorCol * uHot * uDoor, .5, vAt, n, v, a, no, sB); vec3 back = uPourAt - vAt; float far = dot(back, back) + .3, past = mix(.2, 1., smoothstep(.75, 1.45, vHigh)) * mix(.45, 1., ao) * (part == 9 || part == 14 ? .3 : 1.);          // a scarf or a collar lies in the shadow of head and shoulders
  dif += uPourCol * uHot / far * fuzz * .5 * smoothstep(-.5, .6, dot(n, back) / sqrt(far)) * past; spe += sB * past;
  vec3 fire = uDoorAt - vAt; far = dot(fire, fire) + .6; glow += uDoorCol * uHot * uDoor / far * (.16 + c * 1.5) * smoothstep(.20, .92, round_) * smoothstep(-.85, .15, dot(n, fire) / sqrt(far)) * past;          // whoever stands before the open furnace gets a glowing edge, on dark cloth too: the fibres catch it, and the opening is so wide that its light reaches round
  for (int i = 0; i < 4; i++) { vec3 l = uLampAt[i] - vAt; float cone = smoothstep(.35, .75, l.y / length(l)); lamp(uLampAt[i], uLampCol * uCool * cone, .02, vAt, n, v, a, pool, sT); }
  dif += pool * shade * .30;                                       // a pool of light under each lamp, on caps and shoulders
  float nl = max(dot(n, uSkyDir), 0.); sT += uSkyCol * uCool * nl * 3.14159 * min(spec(n, v, uSkyDir, a), 30.); dif += uSkyCol * uCool * fuzz * .5 * smoothstep(-.3, .6, dot(n, uSkyDir)) * 3.14159 * top; spe += sT * over * low;
  vec3 fl = uFloodAt - vAt, sF = vec3(0.); far = dot(fl, fl) + .3; vec3 fc = uFloodCol * uCool * through(vAt) * past; lamp(uFloodAt, fc, .05, vAt, n, v, a, dif, sF); spe += sF; dif += fc / far * smoothstep(.12, .95, round_) * 2.6 * smoothstep(-.75, .15, dot(n, fl) / sqrt(far));          // from behind, through the turning wheel
  if (vAt.z > 4.) { vec3 e = vec3(0.), m2 = vec3(0.); pits(vAt, n, v, reflect(-v, n), rough, .35, e, m2); dif += e * past; for (int i = 0; i < 4; i++) { vec3 l = uPitAt[i].xyz - vAt; far = dot(l, l) + .6; glow += uPitCol[i] * uHot * step(vAt.y, 2.2) / far * (.10 + c * 1.2) * smoothstep(.20, .92, round_) * smoothstep(-.85, .15, dot(n, l) / sqrt(far)) * past; } }
  dif += flashes(vAt, n, v, a, spe); if (vTorch.w > 0.) lamp(vTorch.xyz, uTorchCol * vTorch.w * 1.1, .05, vAt, n, v, a, dif, spe);
  if (inner) { dif *= .22; spe *= .1; }
  vec3 f = vec3(.04) + .96 * pow(1. - nv, 5.) * (1. - rough) * .6; if (shine.r > 0.) { f = shine * .30; glow += shine * (suit ? mix(1.05, 1.3, away) * mix(around(vAt, reflect(-v, n), rough), around(vAt, reflect(-v, wide), .85), mix(.33, .62, away)) : around(vAt, reflect(-v, n), rough)) * mix(1., shade, .75) * (inner ? .2 : 1.); }          // metal mirrors the hall, with its lamps and fires already in the picture. A suit throws back 57 % of the light near by, and 70 % from far away, where it has fewer bright streaks: so it is as bright there as before
  o = vec4(air(c * dif / 3.14159 + f * spe + glow, vAt), 1.); if (gone) discard;
}`
// halos of the flares and helmet lamps: a card that faces the eye, a hand's breadth nearer to it than the light, added on top
const HOLD = 1.75                                                                                      // seconds after the jump back until they walk to the barrier again
const HALO = { v: /* glsl */`in vec4 at; in vec4 tone; out vec2 vUv; out vec3 vAt, vTone; void main() { vUv = uv * 2. - 1.; vAt = at.xyz; vTone = tone.rgb * tone.a; vec4 p = viewMatrix * vec4(at.xyz, 1.); p.xyz *= 1. - .06 / length(p.xyz); p.xy += position.xy * at.w; gl_Position = tone.a <= 0. ? vec4(0., 0., 2., 1.) : projectionMatrix * p; }`, f: /* glsl */`precision highp float; in vec2 vUv; in vec3 vAt, vTone; out vec4 o; ${AIR} void main() { float r = length(vUv), k = max(1. - r, 0.); o = vec4(airAdd(vTone * (k * k * k * .08 + .20 * exp(-r * r * 40.)), vAt), 0.); }` }
const FOOT = { v: /* glsl */`in vec4 at; out vec2 vUv; void main() { vUv = uv * 2. - 1.; gl_Position = projectionMatrix * viewMatrix * vec4(at.x + position.x * at.w, at.y + .012, at.z - position.y * at.w, 1.); }`, f: /* glsl */`precision highp float; in vec2 vUv; out vec4 o; void main() { float r = length(vUv * vec2(1., 1.25)); o = vec4(0., 0., 0., .72 * smoothstep(1., .15, r)); }` }

const glsl = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...o })

export async function createCrowd({ renderer, quality = 'high', simple = quality === 'low', sort = true, layout = L, light, env, U: shared = U } = {}) {
  const get = (n) => again(() => fetch(`${BASE}stage/${n}`).then((r) => { if (!r.ok) throw new Error(`${n} ${r.status}`); return r.arrayBuffer() })), open = (f) => {
    const size = new Uint32Array(f, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(f, 4, size))), at = 4 + size
    if (H.types.some((t) => at + Math.max(t.index + t.triangles * 6, (t.rim || 0) + t.points) > f.byteLength)) throw new Error('the file is cut short'); return [H, (A, o, n) => new A(f, at + o, n)]
  }
  // the finer bodies: whatever is wrong with this file costs only them
  const closer = simple ? null : get('crowd_near.bin').then(open).catch((e) => { console.warn('stage: without the finer workers', e.message || e) })
  const loaded = await Promise.all([get('crowd.bin'), ...['color', 'normal', 'mask'].map((n) => loadPicture(`crowd_${n}.webp`, { srgb: n === 'color', wrap: false, aniso: 4, four: n !== 'normal' })), closer]).catch((e) => { console.warn('stage: no crowd', e.message || e) })
  if (!loaded) { const no = () => {}; return { group: new THREE.Group(), people: [], clips: [], mood: no, crowd: no, jolt: no, wall: no, slam: no, update: no, reset: no, dispose: no } }
  const [file, tColour, tNormal, tMask, near] = loaded, [H, read] = open(file), [fine, readFine] = near || []
  const B = H.bones.length, IX = Object.fromEntries(H.bones.map((n, i) => [n, i])), PART = Object.fromEntries(H.parts.map((n, i) => [n, i])), FPS = H.fps
  const low = quality === 'low', rand = chance(20261224), pick = (a) => a[Math.floor(rand() * a.length) % a.length], group = new THREE.Group(); group.name = 'crowd'
  const people = place(layout, H.types, rand, { low, fine: !!fine })

  const N = people.length, clips = H.types.map((t, k) => Object.fromEntries(H.moves.map((m) => [m.name, { name: m.name, frames: m.frames, time: m.time, once: m.once, rail: m.name === 'rail' || m.name === 'call', arm: m.arm?.[k] || 0, way: m.way?.[k] || 0, turn: read(Int16Array, m.turn, (m.frames + 1) * B * 4), place: read(Float32Array, m.place[k], (m.frames + 1) * 4) }])))
  const bone = new Float32Array(B * 3 * N * 4), tBones = new THREE.DataTexture(bone, B * 3, N, THREE.RGBAFormat, THREE.FloatType), look = dress(people, { types: H.types, parts: H.parts, wears: H.types.map((t) => { const p = read(Uint8Array, t.part, t.points); return Object.fromEntries(H.parts.map((n, i) => [n, p.includes(i)])) }), layout, rand, light }), tLook = new THREE.DataTexture(look, WIDE, N, THREE.RGBAFormat, THREE.FloatType); for (const t of [tBones, tLook]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false }

  let own = null; if (!light?.people) { own = new THREE.DataTexture(new Uint8Array(48).fill(118), 12, 1); own.needsUpdate = true; light = { people: own, rows: 1, reach: 1 } }
  // whoever walks has a row of his own in the picture of the light, mixed in every frame from the two measured points of the way that he is between
  const walkers = people.flatMap((m, i) => (m.path ? [i] : [])), base = light.rows || 1, rows = base + walkers.length, px = new Uint8Array(rows * 48), tLight = new THREE.DataTexture(px, 12, rows); px.set(light.people.image.data); tLight.needsUpdate = true
  const lit = (i, j) => { const m = people[i], u = clamp((m.here - m.path[0]) / (m.path[1] - m.path[0]), 0, 1) * (m.lit - 1), k = Math.min(Math.floor(u), m.lit - 2), f = u - k, [a, b] = [k, k + 1].map((p) => Math.min(m.point + p, base - 1)), o = (base + j) * 48; for (let c = 0; c < 48; c++) px[o + c] = px[a * 48 + c] * (1 - f) + px[b * 48 + c] * f; look[(i * WIDE + GAIN) * 4] = gain(light, a, 0, true) * (1 - f) + gain(light, b, 0, true) * f; look[(i * WIDE + MORE) * 4 + 3] = base + j; tLight.needsUpdate = true }
  const uniforms = { ...shared, tLight: { value: tLight }, uRows: { value: rows }, uReach: { value: light.reach || 1 }, uBones: { value: tBones }, uLook: { value: tLook }, tColour: { value: tColour }, tNormal: { value: tNormal }, tMask: { value: tMask }, uSoft: { value: .35 }, uTeeth: { value: .0036 }, envMap: { value: env }, uEnv: { value: env ? 1 : 0 }, uTorchCol: { value: new THREE.Vector3(1, .30, .12) } }, cloths = [uniforms, { ...uniforms, uSoft: { value: 0 } }].map((u) => glsl({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.DoubleSide, defines: envDefines(env || {}) })), order = []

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

  // one draw call for each body in each row (order.js), and one more for its finer version: those who lean on the side barriers come closest to the camera
  const draw = (t, k, read, near) => {
    const all = people.map((m, i) => i).filter((i) => people[i].type === k && people[i].near === near); if (!all.length) return
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(read(Float32Array, t.place, t.points * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(read(Uint16Array, t.uv, t.points * 2), 2, true)); g.setAttribute('bones', new THREE.BufferAttribute(read(Uint8Array, t.bones, t.points * 4), 4)); g.setAttribute('weights', new THREE.BufferAttribute(read(Uint8Array, t.weights, t.points * 4), 4, true)); g.setAttribute('part', new THREE.BufferAttribute(read(Uint8Array, t.part, t.points), 1)); g.setAttribute('rim', new THREE.BufferAttribute(thin(near ? new Uint8Array(read(Uint8Array, t.rim, t.points)) : rims(t), read(Float32Array, t.place, t.points * 3), read(Uint8Array, t.part, t.points)), 1, true)); g.setIndex(new THREE.BufferAttribute(read(Uint16Array, t.index, t.triangles * 3), 1))
    if (sort) frontFirst(g)
    for (const { mine, z } of sort && !near ? inRows(all, (i) => people[i].z) : [{ mine: all, z: -1 }]) {          // the finer ones lean on the side barriers
      const own = new THREE.InstancedBufferGeometry(), torch = new THREE.InstancedBufferAttribute(new Float32Array(mine.length * 4), 4).setUsage(THREE.DynamicDrawUsage), who = new THREE.InstancedBufferAttribute(new Float32Array(mine), 1).setUsage(THREE.DynamicDrawUsage); for (const name in g.attributes) own.setAttribute(name, g.attributes[name]); own.setIndex(g.index); own.setAttribute('who', who); own.setAttribute('torch', torch); own.instanceCount = mine.length; order.push({ mine, who, torch, g: own })
      const mesh = new THREE.Mesh(own, cloths[+near]); mesh.frustumCulled = false; mesh.name = `crowd ${t.name}${near ? ' near' : ''}`; if (sort) turn(mesh, z); group.add(mesh)
    }
  }
  H.types.forEach((t, k) => { draw(t, k, read, false); if (fine) draw(fine.types[k], k, readFine, true) })
  const cards = (n, src, o, w) => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(w, w); g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index); const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', a); g.setAttribute('tone', b); g.instanceCount = n; const m = new THREE.Mesh(g, glsl({ vertexShader: src.v, fragmentShader: src.f, transparent: true, depthWrite: false, ...o })); m.frustumCulled = false; group.add(m); return { a, b, m } }
  const shadow = cards(N, FOOT, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 2), holders = people.map((m, i) => i).filter((i) => people[i].flare && !people[i].gone), lamps = people.map((m, i) => i).filter((i) => people[i].light && !people[i].gone), halo = cards(holders.length + lamps.length, HALO, { uniforms: { ...shared }, blending: THREE.AdditiveBlending, premultipliedAlpha: true }, 2); shadow.m.renderOrder = 3; halo.m.renderOrder = 6

  // ---- acting: everybody plays one move at a time; a new one starts from wherever the body is
  const right = new THREE.Vector3(), ahead = new THREE.Vector3(); let half = 1
  const quat = B * 4 + 4, state = { name: 'idle', amount: 0, left: 0, beat: 0, sang: 0 }; let time = 0, eye = 0      // sang: how many go on chanting after a short fright
  const start = (m, name, after = 0, fade = .32) => { m.next = { name, after, fade } }
  const jumps = (m) => (m.now === 'back' && m.t < 1.4) || m.next?.name === 'back'                      // nothing else takes the jump back from them, not even while it is still to come
  const go = (m, name, fade) => { name = clear(m, name); const c = clips[m.type][name]; if (m.now) { m.from = m.from || new Float32Array(quat); m.from.set(m.pose); m.fade = 0; m.over = fade } m.now = name; m.clip = c; m.t = c.once ? 0 : name === 'walk' ? c.time * STRIDE : JOIN.chant.includes(name) ? state.beat : m.r2 * c.time + time % c.time; m.step = 0
    if (m.from && name !== 'back') { const was = m.feet; m.fade = m.over; pose(m, people.indexOf(m)); m.fade = 0; const way = (m.feet - was) * m.size; if (m.path) { m.x -= Math.sin(m.yaw) * way; m.from[B * 4 + 2] += way / m.size } else if (Math.abs(way) > .06) { m.step = way; m.over = Math.max(fade, LEAN.includes(name) || CALM.includes(name) ? .9 : JOIN.gasp.includes(name) ? .45 : .6) } m.pose.set(m.from) } }
  const calm = (m) => (m.path ? pick(m.suit ? SIGNAL : WATCH) : m.flare ? (rand() < .5 ? 'torch' : 'lantern') : pick(m.rail ? LEAN : CALM)), loud = (m) => (m.flare ? 'torch' : pick(LOUD))
  for (const m of people) { m.face = m.yaw + Math.atan2(Math.sin(m.face - m.yaw), Math.cos(m.face - m.yaw)); m.pose = new Float32Array(quat); m.here = m.x; m.seed = rand() * 100; go(m, m.path ? 'walk' : rand() < .36 ? loud(m) : calm(m), 0); m.wait = .5 + rand() * 6 }

  const Q = new Float32Array(B * 4), P = new Float32Array(B * 3), rest = H.types.map((t) => t.joints), ups = H.up, tip = H.types.map((t, k) => { const n = t.points, p = read(Float32Array, t.place, n * 3), w = read(Uint8Array, t.part, n), J = rest[k], find = (part) => { const s = [0, 0, 0]; let c = 0; for (let i = 0; i < n; i++) if (w[i] === part) { s[0] += p[i * 3]; s[1] += p[i * 3 + 1]; s[2] += p[i * 3 + 2]; c++ } return s.map((v) => v / c) }, far = (part, from) => { let best = from, d = -1; for (let i = 0; i < n; i++) if (w[i] === part) { const q = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], e = Math.hypot(q[0] - from[0], q[1] - from[1], q[2] - from[2]); if (e > d) { d = e; best = q } } return best }, mid = find(PART.stick), end = far(PART.stick, J[IX.hand_r]), long = end.map((v, c) => v - mid[c]), axis = long.map((v) => (Math.abs(v) < .03 ? 0 : v)); return { flare: mid.map((v, c) => v + axis[c] * .82), lamp: find(PART.lamp) } })          // the last five centimetres of the stick burn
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
    const A = steps((m.pushed - HOLD) / 1.1, m.kick * .34), C = steps(m.fade / m.over, m.step), T = m.turn, walk = A || C || T, legs = walk && [0, 1].map((k) => { const s = .38 * Math.max(A ? A[k][1] : 0, C ? C[k][1] : 0, T ? T.lift * Math.sin(clamp(T.k * 2 - k, 0, 1) * Math.PI) : 0); return [-Math.asin(clamp(((A ? A[k][0] : 0) + (C ? C[k][0] : 0)) / (.84 * m.size), -.6, .6)) - s, 2 * s] })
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
    const yaw = m.yaw + (m.face - m.yaw) * m.lean, k0 = m.size, cy = Math.cos(yaw) * k0, sy = Math.sin(yaw) * k0, mx = m.flip, wx = m.x - Math.sin(m.face) * m.push * .34, wz = m.z - Math.cos(m.face) * m.push * .34, hop = Math.sin(clamp(m.pushed / .3, 0, 1) * Math.PI) * m.kick * .07; m.here = wx + (m.path ? sy * out[B * 4 + 2] : 0)          // here: where he really is while the steps carry him away from his place
    for (let n = 0; n < B; n++) {
      const o = n * 4, x = Q[o], y = Q[o + 1], z = Q[o + 2], s = Q[o + 3], r = (i * B + n) * 12, j = J[n], big = n === IX.Head ? m.skull : null, ex = big ? big[0] : 1, ey = big ? big[1] : 1, ez = big ? big[2] : 1, m00 = (1 - 2 * (y * y + z * z)) * ex, m01 = 2 * (x * y - z * s) * ey, m02 = 2 * (x * z + y * s) * ez, m10 = 2 * (x * y + z * s) * ex, m11 = (1 - 2 * (x * x + z * z)) * ey, m12 = 2 * (y * z - x * s) * ez, m20 = 2 * (x * z - y * s) * ex, m21 = 2 * (y * z + x * s) * ey, m22 = (1 - 2 * (x * x + y * y)) * ez
      const p0 = P[n * 3] - m00 * j[0] - m01 * j[1] - m02 * j[2], p1 = P[n * 3 + 1] - m10 * j[0] - m11 * j[1] - m12 * j[2], p2 = P[n * 3 + 2] - m20 * j[0] - m21 * j[1] - m22 * j[2], cm = cy * mx, sm = sy * mx
      bone[r] = cm * m00 + sy * m20; bone[r + 1] = cm * m01 + sy * m21; bone[r + 2] = cm * m02 + sy * m22; bone[r + 3] = cm * p0 + sy * p2 + wx
      bone[r + 4] = k0 * m10; bone[r + 5] = k0 * m11; bone[r + 6] = k0 * m12; bone[r + 7] = k0 * p1 + m.y + hop
      bone[r + 8] = -sm * m00 + cy * m20; bone[r + 9] = -sm * m01 + cy * m21; bone[r + 10] = -sm * m02 + cy * m22; bone[r + 11] = -sm * p0 + cy * p2 + wz
    }
  }

  // whoever is on his way walks, stops in a gap between those at the rail, turns to the fight, watches, turns away and walks on. At the end of the way he goes back. A cheer or a fright stops him and turns him round
  const left = (m) => (m.dir > 0 ? m.path[1] - m.here : m.here - m.path[0]), front = (m) => Math.atan2(eye - m.here, -m.z) * .6, face = (m, to) => { m.turn = { k: 0, from: m.yaw, to, lift: Math.min(1, Math.abs(to - m.yaw)) * .6 } }
  const hidden = (m) => people.some((p) => p.rail && Math.abs(p.x - m.here) < .45 && p.z > m.z && p.z - m.z < 1.2 && Math.abs(p.y - m.y) < .5)
  const march = (m, dt) => {
    if (m.mob && m.now !== 'walk' && (m.off || (!m.turn && Math.abs(m.yaw - front(m)) > .6))) { m.off = false; face(m, front(m)) }
    if (m.turn) { const T = m.turn; T.k += dt / (m.mob ? .7 : 1.1); m.yaw = m.face = T.from + (T.to - T.from) * ease(Math.min(T.k, 1)); if (T.k < 1) return; m.turn = null; if (m.off) { m.off = false; go(m, 'walk', .35); m.wait = 5 + rand() * 9 } return }
    if (m.now === 'walk') {
      const c = m.clip; while (m.t >= c.time) { m.t -= c.time; m.x += Math.sin(m.yaw) * c.way * m.size }
      m.wait -= dt; if (Math.abs(m.t / c.time % .5 - STRIDE) > .04 || (left(m) > c.way * m.size * .54 && (m.wait > 0 || hidden(m)))) return
      go(m, calm(m), .5); m.wait = 3 + rand() * 6; face(m, front(m)); return
    }
    if (m.mob || m.next || (m.wait -= dt) > 0) return; if (rand() < .4) { m.wait = 3 + rand() * 4; return start(m, calm(m), 0, .45) }
    if (left(m) < 1.3 || rand() < .2) m.dir = -m.dir; m.off = true; face(m, m.dir * Math.PI / 2)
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
      if (camera) { right.set(1, 0, 0).applyQuaternion(camera.quaternion); ahead.set(0, 0, -1).applyQuaternion(camera.quaternion); half = Math.tan(camera.fov * Math.PI / 360) * camera.aspect }
      // in the picture, or in its mirror on the floor: up and down do not count
      const inside = (m) => !camera || [m.y + .9, -m.y - .9].some((y) => { const c = camera.position, dx = m.here - c.x, dy = y - c.y, dz = m.z - c.z, deep = dx * ahead.x + dy * ahead.y + dz * ahead.z; return deep > -1.4 && Math.abs(dx * right.x + dy * right.y + dz * right.z) < Math.max(deep, 0) * half + 1.4 * Math.hypot(1, half) })
      let h = 0
      people.forEach((m, i) => {
        if (m.next && (m.next.after -= dt) <= 0) { const n = m.next; m.next = null; if (n.name === 'back') m.pushed = 1e-4; go(m, n.name, n.fade) }
        m.t += dt * (JOIN.chant.includes(m.now) ? 1 : m.pace); m.fade += dt; if (m.pushed > 0) { m.pushed += dt; const u = m.pushed; m.push = m.kick * ease(clamp(u / .28, 0, 1)) * (1 - ease(clamp((u - HOLD) / 1.1, 0, 1))); if (u > HOLD + 1.15) m.pushed = m.push = 0 }
        if (m.clip.once && m.t > m.clip.time) { m.mob = false; go(m, state.name === 'chant' && m.r < state.amount ? 'chant' : rand() < .25 ? loud(m) : calm(m), .4) }
        else if (m.path) { if (dt) march(m, dt) }
        else if (!m.mob && !m.next && (m.wait -= dt) <= 0) { const was = LOUD.includes(m.now) || m.now === 'torch'; const louder = !was && rand() < .55; m.wait = louder ? 2.6 + rand() * 3.4 : 3 + rand() * 6; start(m, louder ? loud(m) : calm(m), 0, .45) }
        // eyes on the fight: the head takes what the shoulders do not
        m.lean += ((m.clip.rail ? 1 : 0) - m.lean) * (1 - Math.exp(-dt * 5)); const yaw = m.yaw + (m.face - m.yaw) * m.lean, x0 = m.path ? m.here : m.x; let want = Math.atan2(eye - x0, -m.z) - yaw; want = clamp(Math.atan2(Math.sin(want), Math.cos(want)), -1.15, 1.15); const high = Math.atan2(m.y + 1.62 - 1.15, Math.hypot(eye - x0, m.z)); m.look += (want - m.look) * (1 - Math.exp(-dt * (2.2 + m.r * 2.5))); m.tilt += (clamp(high, -.2, .45) - m.tilt) * (1 - Math.exp(-dt * 3)); if (m.z < 4 || inside(m)) pose(m, i)          // those behind the fight only move while a camera looks at them
        look[(i * WIDE + MORE) * 4] = clamp(m.pose[B * 4 + 3], 0, 1); const a = where(i, IX.pelvis, rest[m.type][IX.pelvis]); shadow.a.setXYZW(i, a[0], m.y, a[2], m.gone ? 0 : .52 * m.size)
      })
      walkers.forEach(lit)
      for (const i of holders) { const m = people[i], p = where(i, IX.hand_r, tip[m.type].flare), f = .82 + .12 * Math.sin(time * 31 + m.seed) + .10 * Math.sin(time * 47 + m.seed * 3) + .08 * Math.sin(time * 13.7 + m.seed * 7); m.tip = p; m.fire = f; halo.a.setXYZW(h, p[0], p[1], p[2], .52); halo.b.setXYZW(h++, 2.4, .50, .19, f) }
      for (const i of lamps) { const m = people[i], p = where(i, IX.Head, tip[m.type].lamp), o = (i * B + IX.Head) * 12; halo.a.setXYZW(h, p[0], p[1], p[2], .20); halo.b.setXYZW(h++, 1.5, 1.8, 2.2, clamp(bone[o + 10] * 1.3 - .1, .05, 1) * 1.1) }
      // only those who stand in the picture are drawn
      for (const { mine, who, torch, g } of order) {
        let n = 0
        for (const i of mine) { const m = people[i]; if (m.gone || !inside(m)) continue; const p = where(i, IX.spine_03, rest[m.type][IX.spine_03]); let best = 0, q = null; for (const j of holders) { const t = people[j].tip, d = (t[0] - p[0]) ** 2 + (t[1] - p[1]) ** 2 + (t[2] - p[2]) ** 2, s = people[j].fire / (d + .3); if (d < 9 && s > best) { best = s; q = people[j] } } if (q) torch.setXYZW(n, q.tip[0], q.tip[1], q.tip[2], q.fire); else torch.setXYZW(n, 0, -9, 0, 0); who.setX(n++, i) }
        g.instanceCount = n; who.needsUpdate = torch.needsUpdate = true
      }
      halo.a.needsUpdate = halo.b.needsUpdate = shadow.a.needsUpdate = true; tBones.needsUpdate = true; tLook.needsUpdate = true
    },
    reset() { state.name = 'idle'; state.left = Infinity; state.sang = 0; for (const m of people) { m.mob = false; m.next = null; m.from = null; m.push = m.pushed = 0; m.turn = null; m.off = false; if (m.path) m.yaw = m.face = m.dir * Math.PI / 2; go(m, m.path ? 'walk' : rand() < .36 ? loud(m) : calm(m), 0); m.wait = .5 + rand() * 6 } },
    dispose() { group.removeFromParent(); group.traverse((o) => { o.geometry?.dispose() }); for (const x of [...cloths, shadow.m.material, halo.m.material, tBones, tLook, tColour, tNormal, tMask, own, tLight]) x?.dispose?.() },
  }
  for (const m of people) m.kick = 0
  group.userData.crowd = crowd
  crowd.update(0, 0, {}); return crowd
}
