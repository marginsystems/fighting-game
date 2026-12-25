// Sable, the fast kicker. Her body, face, clothes and pictures come out of tools/fighters/sable, the shared loader moves and draws her.
import * as THREE from 'three'
import { skeleton } from './skeleton.js'
import { createFighter } from '../create.js'
import { refine } from '../shared/refine.js'
import { dress } from '../shared/materials.js'
import { caster } from '../shared/lamps.js'
import { chance, add, sub, mad, dot, cross, unit, len } from '../../math.js'

const HAIR = { colour: 0x1d1714, strands: 7, rough: .15, shades: .8 }              // near black. strands: with 1 a strand of the shared picture would be a millimetre wide on her, and her hair would shine in broad strokes of paint
const TONE = [1, .935, 1.07]                                                       // a little warmer than the common tone, which makes light skin pink. One value for head, body and nails, or a seam would show at the neck
const LOOK = {
  hair: HAIR, hair_braid: { ...HAIR, strands: 14, rough: .20 }, eyes: { iris: 0x6b4622, iris2: 0x8a5a2a },       // the strands of the braid cross, so its shine is broader. Brown eyes
  hair_shaved: { density: 120, coat: 0, width: .000075, length: .0042, soft: .0045, shades: .5, grey: 0, lift: .45 },       // cut with clippers: single dark hairs, no soft undercoat, the stubble in her skin picture gives the tone
  hair_brow: { colour: 0x32241d, coat: .30, density: 210, width: .000030, length: .0070, lift: .2 },         // a little lighter than the hair on her head
  hair_lash: { width: .000027, count: 116, length: .0076 },                      // fine lashes without paint
  skin_head: { pores: .12, tone: TONE }, skin_body: { pores: .25, tone: TONE },                         // her own pictures carry pores already: much more of the shared relief on top turns skin into hammered metal under a lamp from the side
  cloth_top: { fuzz: [.018, .021, .024] }, cloth_leggings: { fuzz: [.018, .021, .024] },       // smooth sports cloth has little fluff: with more of it black turns grey under the lamps
  leather_gloves: { calm: .035 }, skin_nails: { pores: 0, veins: 0, spots: 0, tone: TONE },    // a nail is smooth
  leather_soles: { fine: 'metal', depth: .3, tint: .15 },                       // rubber: fine scratches instead of the grain of leather
  sim: { braid: { shape: 7, drag: 3.2 } },                                      // a heavy rope of hair: it hangs and swings, it does not keep the shape it was built in
}

// Every picture lies unpacked on the graphics card, four bytes a dot and a third more for its smaller copies: 839 MB as large as they are in the file. Small parts and soft pictures get less room there, that leaves 727, and 176 in low quality.
// Longest side of colour, relief and roughness. Low quality, for phones, gets half of that, and only skin more than 1024. The mask is never touched: the drawing code measures the raised veins in dots of its size. The loader draws the eyes by itself and never looks at their pictures
const ROOM = {
  skin_head: [4096, 4096, 2048], skin_body: [2048, 4096, 1024], skin_nails: [512, 512, 256], eyes: [32, 32, 32], teeth: [1024, 1024, 512],
  hair_cards: [2048, 1024, 1024], hair_braid: [1024, 1024, 512], hair_cap: [1024, 512, 512], metal_ring: [256, 256, 256],
  cloth_top: [2048, 2048, 512], cloth_leggings: [3072, 3072, 1024], cloth_wraps: [1024, 2048, 512], leather_gloves: [2048, 2048, 1024], leather_boots: [2048, 2048, 1024], leather_soles: [2048, 2048, 1024], leather_guards: [2048, 2048, 1024],
  leather_strap: [1024, 1024, 512], metal_guards: [1024, 1024, 1024], metal_blades: [512, 512, 512],
}
async function shrink(parts, low) {
  const done = new Set(), work = []
  for (const { name, kind, map, normalMap, orm } of parts) for (const [i, t] of [map, normalMap, orm].entries()) {
    if (!t?.image?.width || done.has(t)) continue; done.add(t)
    const full = (ROOM[name] || ROOM.hair_cap)[i], most = low ? Math.min(full / 2, kind === 'skin' ? 2048 : 1024) : full, { image } = t, k = most / image.width; if (k >= 1) continue
    work.push(createImageBitmap(image, { resizeWidth: most, resizeHeight: Math.round(image.height * k), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then((small) => { t.dispose(); t.image = small; t.needsUpdate = true; image.close?.() }))
  }
  await Promise.all(work)
}

// The game rounds skin, clothes and leather when it loads them. Long hair needs it too, or the lobes of the braid have corners at their outline
function round(fighter) {
  for (const part of fighter.parts) {
    if (!LONG.test(part.name)) continue
    const old = part.geometry, bend = part.name === 'hair_braid' && strands(old); refine(part, { turn: .5, least: .001, most: 4, rounds: 1 }); if (bend) bend(part.geometry); fighter.flesh.mark(part)          // the new points need numbers of real muscles, not the middle of two numbers
    for (const m of [...fighter.meshes, ...fighter.shade.children, ...(fighter.look.parts || [])]) if (m.geometry === old) m.geometry = part.geometry          // drawn, in the shadow pictures and in the look into the body
  }
}

// Which way the strands of long hair run at every point: where the picture runs upward. The game works it out once per triangle, and where it jumps from one triangle to the next the shine jumps.
// ways() gives every point its own, and the lines in COMBED read it smoothly in between. In low quality too, there the triangles are largest
const LONG = /^hair_(cards|braid|cap)$/
function ways({ geometry, twin: { id, count } }) {          // id: points that lie on each other have one number, and one way
  const p = geometry.attributes.position.array, uv = geometry.attributes.uv.array, ix = geometry.index.array, n = p.length / 3, sum = new Float32Array(count * 3), out = new Float32Array(n * 4)
  for (let t = 0; t < ix.length; t += 3) {
    const [i, j, k] = ix.subarray(t, t + 3), e = [0, 1, 2].map((c) => p[j * 3 + c] - p[i * 3 + c]), f = [0, 1, 2].map((c) => p[k * 3 + c] - p[i * 3 + c]), du = uv[j * 2] - uv[i * 2], eu = uv[k * 2] - uv[i * 2], turned = Math.sign(du * (uv[k * 2 + 1] - uv[i * 2 + 1]) - eu * (uv[j * 2 + 1] - uv[i * 2 + 1]))
    const way = unit([0, 1, 2].map((c) => (f[c] * du - e[c] * eu) * turned)), area = len(cross(e, f)); if (turned) for (const v of [i, j, k]) for (let c = 0; c < 3; c++) sum[id[v] * 3 + c] += way[c] * area
  }
  for (let v = 0; v < n; v++) out.set(unit([0, 1, 2].map((c) => sum[id[v] * 3 + c])), v * 4)
  geometry.setAttribute('along', new THREE.BufferAttribute(out, 4))
}
const COMBED = {
  vtop: 'attribute vec4 along; varying vec3 vWay;',
  vertex: 'vWay = vec3(0.); for (int i = 0; i < 4; i++) vWay += turn(texelFetch(uPose, ivec2(int(skinIndex[i] + .5), 0), 0), along.xyz) * skinWeight[i]; vWay = (modelViewMatrix * vec4(vWay, 0.)).xyz;',
  top: 'varying vec3 vWay;',
  hurt: `{ vec3 v_ = vWay - S.N0 * dot(vWay, S.N0); v_ /= max(length(v_), 1e-4); vec3 u_ = cross(S.N0, v_); if (dot(u_, gu) < 0.) u_ = -u_;
  if (uHas.y > .5) { vec2 s_ = slopeOf(texture2D(tNormal, vMap).xy) * uBump; S.N = S.Nw = normalize(S.N0 + u_ * s_.x - v_ * s_.y); }
  S.T = v_ - S.N * dot(v_, S.N); S.T /= max(length(S.T), 1e-4); }`,
}

// The lines that are drawn on the braid have to bend smoothly as well. New points get picture coordinates halfway between their two ends, on a straight line, and then smaller triangles change nothing: the lines keep their kinks.
// So every point keeps the slope of its coordinates (g) while the triangles are split. Between two ends a curve with those slopes lies (g0 - g1) . (p1 - p0) / 8 beside the middle, and that is half of: mean g . mean p - mean (g . p)
function strands(geometry) {
  const p = geometry.attributes.position.array, uv = geometry.attributes.uv.array, ix = geometry.index.array, n = p.length / 3, slope = [0, 1].map(() => new Float32Array(n * 4)), all = new Float32Array(n), [a, b, c, d, x, y] = Array.from({ length: 6 }, () => new THREE.Vector3())
  for (let t = 0; t < ix.length; t += 3) {
    const [i, j, k] = ix.subarray(t, t + 3); a.fromArray(p, i * 3); b.fromArray(p, j * 3).sub(a); c.fromArray(p, k * 3).sub(a); const area = d.crossVectors(b, c).length(); if (area < .02 * b.length() * c.length()) continue
    x.crossVectors(c, d).divideScalar(area); y.crossVectors(d, b).divideScalar(area)                         // times the size of the triangle: large ones count more
    for (const v of [i, j, k]) { all[v] += area; for (let e = 0; e < 2; e++) { const g = slope[e], s = uv[j * 2 + e] - uv[i * 2 + e], r = uv[k * 2 + e] - uv[i * 2 + e]; g[v * 4] += x.x * s + y.x * r; g[v * 4 + 1] += x.y * s + y.y * r; g[v * 4 + 2] += x.z * s + y.z * r } }
  }
  for (const g of slope) for (let v = 0; v < n; v++) { for (let e = 0; e < 3; e++) g[v * 4 + e] /= all[v] || 1; g[v * 4 + 3] = g[v * 4] * p[v * 3] + g[v * 4 + 1] * p[v * 3 + 1] + g[v * 4 + 2] * p[v * 3 + 2] }
  geometry.setAttribute('straight', geometry.attributes.position.clone()); slope.forEach((g, e) => geometry.setAttribute('slope' + e, new THREE.BufferAttribute(g, 4)))
  return (split) => {
    const { straight, slope0, slope1, uv: to } = split.attributes, q = straight.array
    for (const [e, { array: g }] of [slope0, slope1].entries()) for (let v = n; v < to.count; v++) to.array[v * 2 + e] += (g[v * 4] * q[v * 3] + g[v * 4 + 1] * q[v * 3 + 1] + g[v * 4 + 2] * q[v * 3 + 2] - g[v * 4 + 3]) / 2
    for (const name of ['straight', 'slope0', 'slope1']) split.deleteAttribute(name)
  }
}

// From afar the game draws brows and lashes up to 2.8 times as wide, so that they do not drown in light skin. Hers are dark, and turned into scribbles and eyeliner: only so much of it stays
const FAR = { hair_brow: .25, hair_lash: .4 }
function finer(material, keep) {
  const width = material.userData.u.uPix.value, own = material.onBeforeRender
  // own.whole sets nothing but the widening. own also makes every hair wider because fewer are drawn from afar: that part stays
  const soft = (set) => (...x) => { own.whole(...x); const wide = width.y; set(...x); width.y *= (1 + (wide - 1) * keep) / wide }
  material.onBeforeRender = Object.assign(soft(own), { whole: soft(own.whole) })          // whole: every hair, for a cut body
}

// Fine hairs that have come loose from the braid. The game's own program for single hairs draws them: ribbons that face the camera, never thinner than a pixel, and what is too much fades. From the distance of a fight nothing is left of them, so nothing shimmers
const STEPS = 7
function loose(fighter, quality) {
  const braid = fighter.parts.find((p) => p.name === 'hair_braid'), like = fighter.meshes.find((m) => m.name === 'hair_braid'); if (!braid) return          // no braid in the file, no loose hairs
  const { position: { array: P }, normal: { array: N }, skinIndex: { array: J }, skinWeight: { array: W }, flesh: { array: F }, muscle: { array: M }, along: { array: A } } = braid.geometry.attributes, ix = braid.geometry.index.array, rand = chance(77), count = quality === 'low' ? 150 : 1000
  const at = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]], sum = [0]; for (let t = 0; t < ix.length; t += 3) sum.push(sum.at(-1) + len(cross(sub(at(P, ix[t + 1]), at(P, ix[t])), sub(at(P, ix[t + 2]), at(P, ix[t])))))
  const n = count * STEPS * 2, a = { position: [new Float32Array(n * 3), 3], normal: [new Int8Array(n * 4), 4, true], uv: [new Uint16Array(n * 2), 2, true], along: [new Int8Array(n * 4), 4, true], hair: [new Uint16Array(n * 4), 4, true], skinIndex: [new Uint16Array(n * 4), 4], skinWeight: [new Float32Array(n * 4), 4], flesh: [new Float32Array(n * 4), 4], muscle: [new Float32Array(n * 4), 4] }, index = []
  for (let h = 0, v = 0; h < count;) {
    // somewhere on the braid, large triangles more often
    const x = rand() * sum.at(-1); let lo = 0, hi = sum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sum[m] > x) hi = m; else lo = m }
    const [i, j, k] = ix.subarray(lo * 3, lo * 3 + 3), r = Math.sqrt(rand()), s = rand(), w = [1 - r, r * (1 - s), r * s], mix = (q, size = 3) => [0, 1, 2].map((c) => q[i * size + c] * w[0] + q[j * size + c] * w[1] + q[k * size + c] * w[2]), root = [i, j, k][w.indexOf(Math.max(...w))]
    const out = unit(mix(N)); let way = mix(A, 4); way = unit(mad(way, out, -dot(way, out))); const side = cross(out, way)          // out of the braid, along its strands, and across them
    // half of them short and broken off, half lie close, a few are long and stand off. Each bends its own way and a little downward
    const wild = rand() ** 3, short = rand() < .45, long = short ? .006 + .010 * rand() : .012 + .022 * rand() + .034 * wild, off = short ? .15 + .65 * rand() : .06 + .80 * wild + .20 * rand(), bend = rand.range(-22, 22) * (.4 + wild), curl = rand.range(-34, 10) * (.3 + wild), id = rand(), wide = .000050 + .000028 * rand(), step = long / (STEPS - 1)
    let p = mad(mix(P), out, -.0006), d = unit(mad(mad(way, out, off), side, rand.range(-.35, .35) * (.4 + wild + off)))
    for (let q = 0; q < STEPS; q++) {
      const t = q / (STEPS - 1), w_ = wide * Math.min(1, .6 + t * 3) * (1 - .8 * t ** 3)
      for (const edge of [-1, 1]) {
        a.position[0].set(p, v * 3); a.uv[0].set([id * 65535, t * 65535], v * 2); a.hair[0].set([w_ / .0005 * 65535, 65535, id * 65535, Math.min(1, long / .02) * 65535], v * 4); a.normal[0].set([out[0] * 127, out[1] * 127, out[2] * 127], v * 4); a.along[0].set([d[0] * 127, d[1] * 127, d[2] * 127, edge * 127], v * 4)
        for (const [to, from] of [[a.skinIndex, J], [a.skinWeight, W], [a.flesh, F], [a.muscle, M]]) for (let c = 0; c < 4; c++) to[0][v * 4 + c] = from[root * 4 + c]
        v++
      }
      if (q) index.push(v - 4, v - 3, v - 2, v - 3, v - 1, v - 2)
      p = mad(p, d, step); d = unit(add(mad(mad(d, side, bend * step), out, curl * step), [0, -9 * step, 0]))
    }
    h++
  }
  const g = new THREE.BufferGeometry(); for (const name in a) g.setAttribute(name, new THREE.BufferAttribute(...a[name])); g.setIndex(index)
  const part = { name: 'hair_loose', kind: 'hair', style: 'loose', geometry: g, src: { color: new THREE.Color(0xffffff) }, grown: { coat: 0, per: (STEPS - 1) * 6, count } }, material = dress(part, fighter, fighter.kit, quality, LOOK)
  // Always every hair and never wider, as for a cut body: from afar they fade. And no mark in the depth: the film keeps one depth for each pixel, a line this fine gets it only here and there, and the blur of the lens would turn the hair into dashes
  const { whole } = material.onBeforeRender; material.onBeforeRender = Object.assign((...x) => whole(...x), { whole }); material.depthWrite = false
  const m = new THREE.SkinnedMesh(g, material); m.name = part.name; m.bindMode = 'detached'; m.bind(fighter.plainBones, new THREE.Matrix4()); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 2; m.userData.casts = false; m.customDepthMaterial = caster(material.userData.u, part.kind, true, fighter.chapters)
  m.onBeforeRender = () => { if (material.envMap !== like.material.envMap) { material.envMap = like.material.envMap; material.envMapIntensity = like.material.envMapIntensity; material.needsUpdate = true } }
  fighter.parts.push(part); fighter.meshes.push(m); fighter.group.add(m)          // both lists in the same order: cuts, fire and the look into the body go through them
}

// Her braid is as thick as a wrist, but whatever swings in the game folds like a thread: it stood up from the back of her head like a snake, bent by up to 180 degrees at one joint, where its lobes came apart, and its end flew at 32 metres per second.
// So after every step of the game the braid is set right. The first link turns away from the way it was built by no more than root, every other one away from the link above it by no more than bend (radians). hair.py leaves out the faces that nobody sees within these two turns: whoever makes them wider has to build the hair again.
// Hair rubs on hair (rub, 1/s), and nothing gets faster than top (m/s)
const ROPE = { root: 1.4, bend: .73, rub: 8, top: 13 }
function heavy({ sim }) {
  const { step } = sim, braid = sim.pieces.find((p) => p.name === 'braid'), way = [0, 0, 0]; if (!braid) return
  // the point at i hangs on the one at a. It is turned back until it is no further than most away from the way
  const keep = (x, i, a, most) => {
    let l = 0, m = 0, d = 0; for (let c = 0; c < 3; c++) { const w = x[i + c] - x[a + c]; l += way[c] * way[c]; m += w * w; d += way[c] * w }
    l = Math.sqrt(l) || 1e-6; m = Math.sqrt(m) || 1e-6; d /= l * m; const cos = Math.cos(most); if (d >= cos) return
    const s = Math.sin(most) / Math.sqrt(Math.max(1e-6, 1 - d * d)); for (let c = 0; c < 3; c++) x[i + c] = x[a + c] + m * way[c] / l * (cos - d * s) + (x[i + c] - x[a + c]) * s
  }
  sim.step = function (p, h, u) {
    step.call(this, p, h, u); if (p !== braid) return
    const { x, v, o, to, order, above, down, row } = p, carry = 1 - Math.exp(-ROPE.rub * h)
    for (let round = 0; round < 6; round++) {
      for (const k of order) if (row[k] > 1) this.tie(p, above[above[k]], k, down[above[k]] + down[k], .95)          // both ends give way
      for (const k of order) if (row[k]) { const i = k * 3, a = above[k] * 3, b = row[k] > 1 ? above[above[k]] * 3 : 0; for (let c = 0; c < 3; c++) way[c] = row[k] > 1 ? x[a + c] - x[b + c] : to[i + c] - to[a + c]; keep(x, i, a, row[k] > 1 ? ROPE.bend : ROPE.root) }
      for (const k of order) if (row[k]) this.tie(p, above[k], k, down[k], .98)
      this.collide(p)
    }
    // the speed that is left: each point is carried along by the one above it
    for (const k of order) {
      const i = k * 3, a = above[k] * 3; for (let c = 0; c < 3; c++) { v[i + c] = (x[i + c] - o[i + c]) / h; if (row[k]) v[i + c] += (v[a + c] - v[i + c]) * carry }
      const fast = Math.hypot(v[i], v[i + 1], v[i + 2]) / ROPE.top; if (row[k] && fast > 1) for (let c = 0; c < 3; c++) v[i + c] /= fast
    }
  }
}

// Real skin mirrors only a part of what a smooth film of oil would. Seen from the side a film mirrors most of all, and with three warm lamps behind her the side of her nose and her temple looked like gold leaf.
// So where skin turns away from the camera its shine gets weaker and wider. What is smoother than dry skin keeps all of it: blood, water
// And the shadow that she throws on herself is asked a little above her skin, or the skin would shade itself. How high depends on how far around the shadow code looks: 5 mm in a fight, 9 when the two stand six metres apart, and nearly three times as far up and down in the light of the molten steel, which is taller than wide.
// The shared height does not know that and is 2 to 5 mm too low where a lamp comes in at a slant. Every row of triangles got a dark line there, and the side of her neck looked like a washboard
const TURNED = {
  top: `#if !defined(LOW) && !defined(CASTER)
vec3 above(int i, vec3 at, vec3 n, float nl) {
  // around: how far the shadow code looks to the side and up, seen from the lamp (soft: SOFT in lamps.js, its softest edge, one dot, and the stream of steel is taller than wide). The filter of the card adds three quarters of a dot
  float soft = i == 0 ? .040 : i == 1 ? .030 : .018, dot_ = soft * uOwnK[i].x / uOwnK[i].z; vec2 around = (soft * .088 + dot_ * 1.08) * vec2(1., uOwnP[i].z) + dot_ * .72;
  mat4 M = transpose(uOwn[i]); vec3 right = normalize(M[0].xyz - M[3].xyz * .5), up = normalize(M[1].xyz - M[3].xyz * .5);
  return ownShadow(i, at + n * max(0., .0004 + length(vec2(dot(n, right), dot(n, up)) * around) - (.0012 + .004 * (1. - nl))), n, nl);
}
#define ownShadow above
#endif`,
  hurt: 'float turned = smoothstep(.10, .52, 1. - saturate(dot(S.N0, S.V))) * smoothstep(.34, .54, S.rough); S.cav *= mix(1., .45, turned); S.rough = mix(S.rough, max(S.rough, .90), turned);',
}
// From a few steps away a lamp and a window mirrored in an eye are smaller than a dot of the picture. The shared window is brighter around itself than in its middle then, and the lamps come and go with every small turn: the eye glitters.
// Here both are never smaller than a dot, and as much dimmer as they are wider. From close up they stay as they were
const MIRRORED = {
  top: `float windowFar(vec3 r, vec3 d, vec2 k, float soft) {
  d = normalize(d); vec3 x = normalize(cross(vec3(0., 1., 0.), d)), y = cross(d, x); vec2 q = vec2(dot(r, x), dot(r, y)) / k, wide = sqrt(1. + pow(fwidth(q) * .55, vec2(2.))); q = abs(q / wide); q *= q * q;
  return step(0., dot(r, d)) * (1. - smoothstep(1. - soft, 1. + soft, q.x + q.y)) / (wide.x * wide.y);
}
#define softBox windowFar`,
  hurt: 'float far_ = length(fwidth(b)), lampFar = sqrt(.0009 + far_ * far_ * .6) - .030; tear = max(tear, saturate(lampFar / .12)); S.cav *= mix(1., .69, saturate(lampFar / .04));',
}
function own(fighter) {
  const lines = new Map(), { cutter } = fighter, { paint } = cutter
  // Her skin and eyes get programs of their own, or the other fighter would get this too. The lines go last, after wounds and burns: they look at these numbers. They are in the list only while a program is written
  for (const [i, { name, kind }] of fighter.parts.entries()) {
    const line = kind === 'eyes' ? MIRRORED : LONG.test(name) ? COMBED : kind === 'skin' && name !== 'skin_nails' ? TURNED : null; if (!line) continue
    const { material } = fighter.meshes[i], build = material.onBeforeCompile, key = material.customProgramCacheKey; lines.set(material, line)
    material.onBeforeCompile = (...x) => { const all = fighter.chapters; fighter.chapters = [...all, line]; try { build(...x) } finally { fighter.chapters = all } }
    material.customProgramCacheKey = () => key() + ' sable'
  }
  // a body that is cut in two is drawn with other programs, made at the first cut. Its pieces get the same lines, the cut faces do not
  cutter.paint = (kind, old, chapters, cap) => {
    const line = !cap && lines.get(old), made = paint.call(cutter, kind, old, line ? [...chapters.slice(0, -1), line, chapters.at(-1)] : chapters, cap), key = made.mat.customProgramCacheKey
    if (line) made.mat.customProgramCacheKey = () => key() + ' sable'
    return made
  }
}

export async function createSable({ renderer, quality, url = 'fighters/sable/sable.glb' } = {}) {
  const fighter = await createFighter({ who: 'sable', url, skeleton, renderer, quality, look: LOOK })
  await shrink(fighter.parts, quality === 'low')
  for (const part of fighter.parts) if (LONG.test(part.name)) ways(part)
  if (quality !== 'low') round(fighter)
  loose(fighter, quality)
  own(fighter)
  heavy(fighter)
  // Teeth get darker toward the throat. The loader takes the size of the part for the place where that begins, but the size counts the wide open mouth too, and her front teeth passed for back teeth. So it is told, in metres in front of the middle of her head. The second number is the height of a line of glass along the edge of the teeth. That is in her picture already: 0 puts it out of sight
  for (const m of fighter.meshes) if (m.name === 'teeth') m.material.userData.u.uTooth.value.set(.085, 0)
  // The hairs of a brow are finer than a pixel and therefore nearly clear, but each one hid all the hairs under it that were drawn later: from a few steps away the brow broke up into grains. Without a mark in the depth they add up
  for (const m of fighter.meshes) if (m.name === 'hair_brow') m.material.depthWrite = false
  for (const m of fighter.meshes) if (m.name in FAR && m.material.onBeforeRender.whole) finer(m.material, quality === 'low' ? .5 : FAR[m.name])          // low quality grows fewer hairs, there a quarter of it is too pale
  // Eyes turned all the way to the side show nothing but white: past seventeen degrees the head has to do the rest. She looks at a taller man from under her brows
  const aim = fighter.aim; fighter.aim = function () { const [side, up] = aim.call(this); return [Math.max(-.30, Math.min(.30, side)), Math.min(up, .16)] }
  return fighter
}
