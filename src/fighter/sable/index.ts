import type { ModelOptions, Fighter } from '../create.ts'
import { isMesh } from '../../geometry.ts'
import type { Chapter } from '../shared/glsl.ts'
import { indices, weld, type BodyPart } from '../shared/load.ts'
import { shrink } from '../shared/images.ts'
import { uniforms } from '../shared/uniforms.ts'
import * as THREE from 'three'
import { skeleton } from './skeleton.ts'
import { createFighter } from '../create.ts'
import { refine } from '../shared/refine.ts'
import { dress, whole } from '../shared/materials.ts'
import { caster } from '../shared/lamps.ts'
import { clamp, chance, add, sub, mad, dot, cross, unit, len } from '../../math.ts'

const HAIR = { colour: 0x1d1714, strands: 7, rough: 0.15, shades: 0.8 }
const TONE = [1, 0.935, 1.07]
const LOOK = {
  hair: HAIR,
  hair_braid: { ...HAIR, strands: 14, rough: 0.2 },
  eyes: { iris: 0x6b4622, iris2: 0x8a5a2a },
  hair_shaved: {
    density: 120,
    coat: 0,
    width: 0.000075,
    length: 0.0042,
    soft: 0.0045,
    shades: 0.5,
    grey: 0,
    lift: 0.45,
  },
  hair_brow: { colour: 0x32241d, coat: 0.3, density: 210, width: 0.00003, length: 0.007, lift: 0.2 },
  hair_lash: { width: 0.000027, count: 116, length: 0.0076 },
  skin_head: { pores: 0.12, tone: TONE },
  skin_body: { pores: 0.25, tone: TONE },
  cloth_top: { fuzz: [0.018, 0.021, 0.024] },
  cloth_leggings: { fuzz: [0.018, 0.021, 0.024] },
  leather_gloves: { calm: 0.035 },
  skin_nails: { pores: 0, veins: 0, spots: 0, tone: TONE },
  leather_soles: { fine: 'metal', depth: 0.3, tint: 0.15 },
  sim: { braid: { shape: 7, drag: 3.2 } },
}

const ROOM: Record<string, [number, number, number]> = {
  skin_head: [4096, 4096, 2048],
  skin_body: [2048, 4096, 1024],
  skin_nails: [512, 512, 256],
  eyes: [32, 32, 32],
  teeth: [1024, 1024, 512],
  hair_cards: [2048, 1024, 1024],
  hair_braid: [1024, 1024, 512],
  hair_cap: [1024, 512, 512],
  metal_ring: [256, 256, 256],
  cloth_top: [2048, 2048, 512],
  cloth_leggings: [3072, 3072, 1024],
  cloth_wraps: [1024, 2048, 512],
  leather_gloves: [2048, 2048, 1024],
  leather_boots: [2048, 2048, 1024],
  leather_soles: [2048, 2048, 1024],
  leather_guards: [2048, 2048, 1024],
  leather_strap: [1024, 1024, 512],
  metal_guards: [1024, 1024, 1024],
  metal_blades: [512, 512, 512],
}

function round(fighter: Fighter) {
  for (const part of fighter.parts) {
    if (!LONG.test(part.name)) continue
    const old = part.geometry,
      bend = part.name === 'hair_braid' && strands(old)
    refine(part, { turn: 0.5, least: 0.001, most: 4, rounds: 1 })
    if (bend) bend(part.geometry)
    fighter.flesh.mark(part)
    for (const m of [...fighter.meshes, ...fighter.shade.children, ...(fighter.look.parts || [])])
      if (isMesh(m) && m.geometry === old) m.geometry = part.geometry
  }
}

const LONG = /^hair_(cards|braid|cap)$/
function ways({ geometry, twin: { id, count } }: BodyPart) {
  const p = geometry.attributes.position.array,
    uv = geometry.attributes.uv.array,
    ix = indices(geometry),
    n = p.length / 3,
    sum = new Float32Array(count * 3),
    out = new Float32Array(n * 4)
  for (let t = 0; t < ix.length; t += 3) {
    const [i, j, k] = ix.subarray(t, t + 3),
      e = [0, 1, 2].map((c) => p[j * 3 + c] - p[i * 3 + c]),
      f = [0, 1, 2].map((c) => p[k * 3 + c] - p[i * 3 + c]),
      du = uv[j * 2] - uv[i * 2],
      eu = uv[k * 2] - uv[i * 2],
      turned = Math.sign(du * (uv[k * 2 + 1] - uv[i * 2 + 1]) - eu * (uv[j * 2 + 1] - uv[i * 2 + 1]))
    const way = unit([0, 1, 2].map((c) => (f[c] * du - e[c] * eu) * turned)),
      area = len(cross(e, f))
    if (turned) for (const v of [i, j, k]) for (let c = 0; c < 3; c++) sum[id[v] * 3 + c] += way[c] * area
  }
  for (let v = 0; v < n; v++) out.set(unit([0, 1, 2].map((c) => sum[id[v] * 3 + c])), v * 4)
  geometry.setAttribute('along', new THREE.BufferAttribute(out, 4))
}
const COMBED = {
  vtop: 'attribute vec4 along; varying vec3 vWay;',
  vertex:
    'vWay = vec3(0.); for (int i = 0; i < 4; i++) vWay += turn(texelFetch(uPose, ivec2(int(skinIndex[i] + .5), 0), 0), along.xyz) * skinWeight[i]; vWay = (modelViewMatrix * vec4(vWay, 0.)).xyz;',
  top: 'varying vec3 vWay;',
  hurt: `{ vec3 v_ = vWay - S.N0 * dot(vWay, S.N0); v_ /= max(length(v_), 1e-4); vec3 u_ = cross(S.N0, v_); if (dot(u_, gu) < 0.) u_ = -u_;
  if (uHas.y > .5) { vec2 s_ = slopeOf(texture2D(tNormal, vMap).xy) * uBump; S.N = S.Nw = normalize(S.N0 + u_ * s_.x - v_ * s_.y); }
  S.T = v_ - S.N * dot(v_, S.N); S.T /= max(length(S.T), 1e-4); }`,
}

function strands(geometry: THREE.BufferGeometry) {
  const p = geometry.attributes.position.array,
    uv = geometry.attributes.uv.array,
    ix = indices(geometry),
    n = p.length / 3,
    slope = [0, 1].map(() => new Float32Array(n * 4)),
    all = new Float32Array(n),
    [a, b, c, d, x, y] = Array.from({ length: 6 }, () => new THREE.Vector3())
  for (let t = 0; t < ix.length; t += 3) {
    const [i, j, k] = ix.subarray(t, t + 3)
    a.fromArray(p, i * 3)
    b.fromArray(p, j * 3).sub(a)
    c.fromArray(p, k * 3).sub(a)
    const area = d.crossVectors(b, c).length()
    if (!area || area < 0.02 * b.length() * c.length()) continue
    x.crossVectors(c, d).divideScalar(area)
    y.crossVectors(d, b).divideScalar(area)
    for (const v of [i, j, k]) {
      all[v] += area
      for (let e = 0; e < 2; e++) {
        const g = slope[e],
          s = uv[j * 2 + e] - uv[i * 2 + e],
          r = uv[k * 2 + e] - uv[i * 2 + e]
        g[v * 4] += x.x * s + y.x * r
        g[v * 4 + 1] += x.y * s + y.y * r
        g[v * 4 + 2] += x.z * s + y.z * r
      }
    }
  }
  for (const g of slope)
    for (let v = 0; v < n; v++) {
      for (let e = 0; e < 3; e++) g[v * 4 + e] /= all[v] || 1
      g[v * 4 + 3] = g[v * 4] * p[v * 3] + g[v * 4 + 1] * p[v * 3 + 1] + g[v * 4 + 2] * p[v * 3 + 2]
    }
  geometry.setAttribute('straight', geometry.attributes.position.clone())
  slope.forEach((g, e) => geometry.setAttribute('slope' + e, new THREE.BufferAttribute(g, 4)))
  return (split: THREE.BufferGeometry) => {
    const { straight, slope0, slope1, uv: to } = split.attributes,
      q = straight.array
    for (const [e, { array: g }] of [slope0, slope1].entries())
      for (let v = n; v < to.count; v++)
        to.array[v * 2 + e] +=
          (g[v * 4] * q[v * 3] + g[v * 4 + 1] * q[v * 3 + 1] + g[v * 4 + 2] * q[v * 3 + 2] - g[v * 4 + 3]) / 2
    for (const name of ['straight', 'slope0', 'slope1']) split.deleteAttribute(name)
  }
}

const FAR: Record<string, number> = { hair_brow: 0.25, hair_lash: 0.4 }
type Draw = THREE.MeshPhysicalMaterial['onBeforeRender']
function finer(material: THREE.MeshPhysicalMaterial, keep: number) {
  const own = material.onBeforeRender.bind(material),
    all = whole(material)
  if (!all) return
  const u: unknown = material.userData.u
  const width = uniforms(u) ? u.uPix?.value : undefined
  if (!(width instanceof THREE.Vector2)) return
  const soft =
    (set: Draw): Draw =>
    (...x) => {
      all(...x)
      const wide = width.y
      set(...x)
      width.y *= (1 + (wide - 1) * keep) / wide
    }
  material.onBeforeRender = Object.assign(soft(own), { whole: soft(all) })
}

const STEPS = 7
function loose(fighter: Fighter, quality: string) {
  const braid = fighter.parts.find((p) => p.name === 'hair_braid'),
    like = fighter.meshes.find((m) => m.name === 'hair_braid')
  if (!braid || !like) return
  const {
      position: { array: P },
      normal: { array: N },
      skinIndex: { array: J },
      skinWeight: { array: W },
      flesh: { array: F },
      muscle: { array: M },
      along: { array: A },
    } = braid.geometry.attributes,
    ix = indices(braid.geometry),
    rand = chance(77),
    count = quality === 'low' ? 150 : 1000
  const at = (a: THREE.TypedArray, i: number) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]],
    sum = [0]
  for (let t = 0; t < ix.length; t += 3)
    sum.push(sum[sum.length - 1] + len(cross(sub(at(P, ix[t + 1]), at(P, ix[t])), sub(at(P, ix[t + 2]), at(P, ix[t])))))
  const n = count * STEPS * 2,
    a = {
      position: [new Float32Array(n * 3), 3],
      normal: [new Int8Array(n * 4), 4, true],
      uv: [new Uint16Array(n * 2), 2, true],
      along: [new Int8Array(n * 4), 4, true],
      hair: [new Uint16Array(n * 4), 4, true],
      skinIndex: [new Uint16Array(n * 4), 4],
      skinWeight: [new Float32Array(n * 4), 4],
      flesh: [new Float32Array(n * 4), 4],
      muscle: [new Float32Array(n * 4), 4],
    } as const,
    index: number[] = []
  for (let h = 0, v = 0; h < count;) {
    const x = rand() * sum[sum.length - 1]
    let lo = 0,
      hi = sum.length - 1
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (sum[m] > x) hi = m
      else lo = m
    }
    const [i, j, k] = ix.subarray(lo * 3, lo * 3 + 3),
      r = Math.sqrt(rand()),
      s = rand(),
      w = [1 - r, r * (1 - s), r * s],
      mix = (q: THREE.TypedArray, size = 3) =>
        [0, 1, 2].map((c) => q[i * size + c] * w[0] + q[j * size + c] * w[1] + q[k * size + c] * w[2]),
      root = [i, j, k][w.indexOf(Math.max(...w))]
    const out = unit(mix(N))
    let way = mix(A, 4)
    way = unit(mad(way, out, -dot(way, out)))
    const side = cross(out, way)
    const wild = rand() ** 3,
      short = rand() < 0.45,
      long = short ? 0.006 + 0.01 * rand() : 0.012 + 0.022 * rand() + 0.034 * wild,
      off = short ? 0.15 + 0.65 * rand() : 0.06 + 0.8 * wild + 0.2 * rand(),
      bend = rand.range(-22, 22) * (0.4 + wild),
      curl = rand.range(-34, 10) * (0.3 + wild),
      id = rand(),
      wide = 0.00005 + 0.000028 * rand(),
      step = long / (STEPS - 1)
    let p = mad(mix(P), out, -0.0006),
      d = unit(mad(mad(way, out, off), side, rand.range(-0.35, 0.35) * (0.4 + wild + off)))
    for (let q = 0; q < STEPS; q++) {
      const t = q / (STEPS - 1),
        w_ = wide * Math.min(1, 0.6 + t * 3) * (1 - 0.8 * t ** 3)
      for (const edge of [-1, 1]) {
        a.position[0].set(p, v * 3)
        a.uv[0].set([id * 65535, t * 65535], v * 2)
        a.hair[0].set([(w_ / 0.0005) * 65535, 65535, id * 65535, Math.min(1, long / 0.02) * 65535], v * 4)
        a.normal[0].set([out[0] * 127, out[1] * 127, out[2] * 127], v * 4)
        a.along[0].set([d[0] * 127, d[1] * 127, d[2] * 127, edge * 127], v * 4)
        for (const [to, from] of [
          [a.skinIndex, J],
          [a.skinWeight, W],
          [a.flesh, F],
          [a.muscle, M],
        ] as const)
          for (let c = 0; c < 4; c++) to[0][v * 4 + c] = from[root * 4 + c]
        v++
      }
      if (q) index.push(v - 4, v - 3, v - 2, v - 3, v - 1, v - 2)
      p = mad(p, d, step)
      d = unit(add(mad(mad(d, side, bend * step), out, curl * step), [0, -9 * step, 0]))
    }
    h++
  }
  const g = new THREE.BufferGeometry()
  for (const [name, [data, size, normalized]] of Object.entries(a))
    g.setAttribute(name, new THREE.BufferAttribute(data, size, normalized))
  g.setIndex(index)
  const part: BodyPart = {
      name: 'hair_loose',
      kind: 'hair',
      style: 'loose',
      geometry: g,
      src: { map: null, color: new THREE.Color(0xffffff) },
      twin: weld(a.position[0]),
      extras: {},
      shapes: null,
      dict: null,
      grown: { coat: 0, per: (STEPS - 1) * 6, count },
    },
    material = dress(part, fighter, fighter.kit, quality, LOOK)
  const all = whole(material)
  if (!all) throw new Error('Missing loose-hair material')
  const draw: Draw = (...x) => all(...x)
  material.onBeforeRender = Object.assign(draw, { whole: all })
  material.depthWrite = false
  const m = new THREE.SkinnedMesh(g, material)
  m.name = part.name
  m.bindMode = 'detached'
  m.bind(fighter.plainBones, new THREE.Matrix4())
  m.receiveShadow = true
  m.frustumCulled = false
  m.renderOrder = 2
  m.userData.casts = false
  const u: unknown = material.userData.u
  if (!uniforms(u)) throw new Error('Missing loose-hair uniforms')
  m.customDepthMaterial = caster(u, part.kind, true, fighter.chapters)
  m.onBeforeRender = () => {
    if (material.envMap !== like.material.envMap) {
      material.envMap = like.material.envMap
      material.envMapIntensity = like.material.envMapIntensity
      material.needsUpdate = true
    }
  }
  fighter.parts.push(part)
  fighter.meshes.push(m)
  fighter.group.add(m)
}

const ROPE = { root: 1.4, bend: 0.73, rub: 8, top: 13 }
function heavy({ sim }: Fighter) {
  const step = sim.step.bind(sim),
    braid = sim.pieces.find((p) => p.name === 'braid'),
    way = [0, 0, 0]
  if (!braid) return
  const keep = (x: Float64Array, i: number, a: number, most: number) => {
    let l = 0,
      m = 0,
      d = 0
    for (let c = 0; c < 3; c++) {
      const w = x[i + c] - x[a + c]
      l += way[c] * way[c]
      m += w * w
      d += way[c] * w
    }
    l = Math.sqrt(l) || 1e-6
    m = Math.sqrt(m) || 1e-6
    d /= l * m
    const cos = Math.cos(most)
    if (d >= cos) return
    const s = Math.sin(most) / Math.sqrt(Math.max(1e-6, 1 - d * d))
    for (let c = 0; c < 3; c++) x[i + c] = x[a + c] + ((m * way[c]) / l) * (cos - d * s) + (x[i + c] - x[a + c]) * s
  }
  sim.step = function (p, h: number, u) {
    step(p, h, u)
    if (p !== braid) return
    const { x, v, o, to, order, above, down, row } = p,
      carry = 1 - Math.exp(-ROPE.rub * h)
    for (let round = 0; round < 6; round++) {
      for (const k of order) if (row[k] > 1) this.tie(p, above[above[k]], k, down[above[k]] + down[k], 0.95)
      for (const k of order)
        if (row[k]) {
          const i = k * 3,
            a = above[k] * 3,
            b = row[k] > 1 ? above[above[k]] * 3 : 0
          for (let c = 0; c < 3; c++) way[c] = row[k] > 1 ? x[a + c] - x[b + c] : to[i + c] - to[a + c]
          keep(x, i, a, row[k] > 1 ? ROPE.bend : ROPE.root)
        }
      for (const k of order) if (row[k]) this.tie(p, above[k], k, down[k], 0.98)
      this.collide(p)
    }
    for (const k of order) {
      const i = k * 3,
        a = above[k] * 3
      for (let c = 0; c < 3; c++) {
        v[i + c] = (x[i + c] - o[i + c]) / h
        if (row[k]) v[i + c] += (v[a + c] - v[i + c]) * carry
      }
      const fast = Math.hypot(v[i], v[i + 1], v[i + 2]) / ROPE.top
      if (row[k] && fast > 1) for (let c = 0; c < 3; c++) v[i + c] /= fast
    }
  }
}

const TURNED = {
  top: `#if !defined(LOW) && !defined(CASTER)
vec3 above(int i, vec3 at, vec3 n, float nl) {
  float soft = i == 0 ? .040 : i == 1 ? .030 : .018, dot_ = soft * uOwnK[i].x / uOwnK[i].z; vec2 around = (soft * .088 + dot_ * 1.08) * vec2(1., uOwnP[i].z) + dot_ * .72;
  mat4 M = transpose(uOwn[i]); vec3 right = normalize(M[0].xyz - M[3].xyz * .5), up = normalize(M[1].xyz - M[3].xyz * .5);
  return ownShadow(i, at + n * max(0., .0004 + length(vec2(dot(n, right), dot(n, up)) * around) - (.0012 + .004 * (1. - nl))), n, nl);
}
#define ownShadow above
#endif`,
  hurt: 'float turned = smoothstep(.10, .52, 1. - saturate(dot(S.N0, S.V))) * smoothstep(.34, .54, S.rough); S.cav *= mix(1., .45, turned); S.rough = mix(S.rough, max(S.rough, .90), turned);',
}
const MIRRORED = {
  top: `float windowFar(vec3 r, vec3 d, vec2 k, float soft) {
  d = normalize(d); vec3 x = normalize(cross(vec3(0., 1., 0.), d)), y = cross(d, x); vec2 q = vec2(dot(r, x), dot(r, y)) / k, wide = sqrt(1. + pow(fwidth(q) * .55, vec2(2.))); q = abs(q / wide); q *= q * q;
  return step(0., dot(r, d)) * (1. - smoothstep(1. - soft, 1. + soft, q.x + q.y)) / (wide.x * wide.y);
}
#define softBox windowFar`,
  hurt: 'float far_ = length(fwidth(b)), lampFar = sqrt(.0009 + far_ * far_ * .6) - .030; tear = max(tear, saturate(lampFar / .12)); S.cav *= mix(1., .69, saturate(lampFar / .04));',
}
function own(fighter: Fighter) {
  const lines = new Map<THREE.Material, Chapter>(),
    { cutter } = fighter,
    paint = cutter.paint.bind(cutter)
  for (const [i, { name, kind }] of fighter.parts.entries()) {
    const line =
      kind === 'eyes' ? MIRRORED : LONG.test(name) ? COMBED : kind === 'skin' && name !== 'skin_nails' ? TURNED : null
    if (!line) continue
    const { material } = fighter.meshes[i],
      build = material.onBeforeCompile.bind(material),
      key = material.customProgramCacheKey.bind(material)
    lines.set(material, line)
    material.onBeforeCompile = (...x) => {
      const all = fighter.chapters
      fighter.chapters = [...all, line]
      try {
        build(...x)
      } finally {
        fighter.chapters = all
      }
    }
    material.customProgramCacheKey = () => key() + ' sable'
  }
  cutter.paint = (kind, old, chapters, cap) => {
    const line = !cap && lines.get(old),
      made = paint(kind, old, line ? [...chapters.slice(0, -1), line, chapters[chapters.length - 1]] : chapters, cap),
      key = made.mat.customProgramCacheKey.bind(made.mat)
    if (line) made.mat.customProgramCacheKey = () => key() + ' sable'
    return made
  }
}

export async function createSable({
  renderer,
  quality = 'high',
  url = 'fighters/sable/sable.glb',
}: ModelOptions): Promise<Fighter> {
  const fighter = await createFighter({ who: 'sable', url, skeleton, renderer, quality, look: LOOK })
  await shrink(fighter.parts, ({ name, kind }, channel) => {
    const full = (ROOM[name] || ROOM.hair_cap)[channel]
    if (!full) return
    return quality === 'low' ? Math.min(full / 2, kind === 'skin' ? 2048 : 1024) : full
  })
  for (const part of fighter.parts) if (LONG.test(part.name)) ways(part)
  if (quality !== 'low') round(fighter)
  loose(fighter, quality)
  own(fighter)
  heavy(fighter)
  for (const m of fighter.meshes)
    if (m.name === 'teeth') {
      const u: unknown = m.material.userData.u
      const tooth = uniforms(u) ? u.uTooth?.value : undefined
      if (tooth instanceof THREE.Vector2) tooth.set(0.085, 0)
    }
  for (const m of fighter.meshes) if (m.name === 'hair_brow') m.material.depthWrite = false
  for (const m of fighter.meshes)
    if (Object.hasOwn(FAR, m.name)) finer(m.material, quality === 'low' ? 0.5 : FAR[m.name])
  const aim = fighter.aim.bind(fighter)
  fighter.aim = function () {
    const [side, up] = aim()
    return [clamp(side, -0.3, 0.3), Math.min(up, 0.16)]
  }
  return fighter
}
