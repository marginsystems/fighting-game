// Dresses every mesh: picks the program for its material name and hands over pictures and numbers.
import * as THREE from 'three'
import { VERTEX, FRAGMENT, bind } from './glsl.js'
import { LAYERS, TILE } from './kit.js'

const CHAPTER = { skin: 'skin', eyes: 'eyes', hair: 'hair', cloth: 'solid', leather: 'solid', metal: 'solid', teeth: 'solid' }
// what a material looks like when its maker says nothing: colour, [occlusion, roughness, metal], fine tile, its depth, how much it colours, soft edge light
const PLAIN = {
  skin: { colour: 0xb98468 }, eyes: {}, teeth: { colour: 0xd9cdb8, orm: [1, .28, 0] }, hair: { colour: 0x1c1511, orm: [1, .4, 0] },
  cloth: { colour: 0x2a2b2e, orm: [1, .82, 0], fine: 'cloth_canvas', depth: .8, tint: .55, fuzz: [.050, .048, .046], fuzzR: .52 },
  leather: { colour: 0x2b1a12, orm: [1, .48, 0], fine: 'leather', depth: .7, tint: .35 }, metal: { colour: 0x8b8d90, orm: [1, .34, 1], fine: 'metal', depth: .4, tint: .12 },
}
const pick = (name) => (/knit|jersey|top|shirt|rib/.test(name) ? 'cloth_knit' : /wrap|band|cotton|plain|bind|bandage/.test(name) ? 'cloth_plain' : 'cloth_canvas')
const lin = (c) => new THREE.Color(c)

export function dress(mesh, body, kit, quality, look = {}) {
  const { kind, name } = mesh, plain = { ...PLAIN[kind], ...(look[name] || look[kind] || {}) }, u = {}, g = mesh.geometry, low = quality === 'low'
  const fit = (t) => { if (t) t.anisotropy = low ? 2 : 8; return t }
  const pic = [mesh.map, mesh.normalMap, mesh.orm, mesh.mask].map(fit), size = (pic[3]?.image || pic[1]?.image)?.width || 1024
  Object.assign(u, body.u, body.lamps.u, {
    tMap: { value: pic[0] || kit.white }, tNormal: { value: pic[1] || kit.up }, tOrm: { value: pic[2] || kit.white }, tMask: { value: pic[3] || kit.black }, uHas: { value: new THREE.Vector4(...pic.map((t) => (t ? 1 : 0))) },
    uMetre: { value: metresOf(g) }, uTexel: { value: new THREE.Vector2(1 / size, 1 / size) }, uBump: { value: plain.bump ?? 1 }, uColour: { value: mesh.src.color ? mesh.src.color.clone() : lin(0xffffff) }, uPlain: { value: mesh.src.map || !mesh.src.color || mesh.src.color.getHex() === 0xffffff ? lin(plain.colour ?? 0x808080) : mesh.src.color.clone() },
    tDetail: { value: kit.detail }, tScatter: { value: kit.scatter },
  })
  for (const e of body.extras) Object.assign(u, e.own?.(mesh))
  if (kind === 'skin') Object.assign(u, { uSkin: { value: new THREE.Vector4(plain.pores ?? .85, plain.veins ?? .0011, plain.red ?? 1, plain.spots ?? 1) }, uTone: { value: new THREE.Vector3(...(plain.tone || [1, .955, 1.13])) } })
  if (CHAPTER[kind] === 'solid') {
    const fine = plain.fine && kind === 'cloth' && !look[name]?.fine ? pick(name) : plain.fine, orm = [...(plain.orm || [1, .6, 0])]; if (mesh.src.roughness !== undefined && !mesh.orm && mesh.src.roughness < 1) orm[1] = mesh.src.roughness
    Object.assign(u, { uFine: { value: new THREE.Vector4(LAYERS.indexOf(fine), TILE[fine] || 1, fine ? plain.depth ?? .7 : 0, plain.tint ?? 0) }, uPlainOrm: { value: new THREE.Vector3(...orm) }, uFuzz: { value: new THREE.Vector3(...(plain.fuzz || [0, 0, 0])) }, uFuzzR: { value: plain.fuzzR ?? .5 }, uMouth: body.mouth })
  }
  if (kind === 'hair') Object.assign(u, { uHair: { value: new THREE.Vector3(plain.strands ?? 1, 0, 0) }, uTip: { value: new THREE.Vector3(...(plain.tip || [1.25, 1.1, .95])) } })
  if (kind === 'eyes') Object.assign(u, { uIris: { value: lin(plain.iris ?? 0x4a6272) }, uIris2: { value: lin(plain.iris2 ?? 0x7d6136) }, uPupil: body.pupil, uLid: body.lid })
  const m = new THREE.MeshPhysicalMaterial({ side: kind === 'hair' || kind === 'cloth' ? THREE.DoubleSide : THREE.FrontSide }); m.name = name; m.shadowSide = kind === 'skin' ? THREE.FrontSide : THREE.DoubleSide
  if (kind === 'hair') { m.alphaToCoverage = !low; m.forceSinglePass = true }
  m.defines = { STANDARD: '', [kind.toUpperCase()]: '' }; if (low) m.defines.LOW = ''
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = bind(VERTEX, body.chapters, kind); s.fragmentShader = bind(FRAGMENT[CHAPTER[kind]](), body.chapters, kind) }
  m.customProgramCacheKey = () => 'fighter ' + kind + body.key; m.userData.u = u
  return m
}

// how many metres one full picture width covers, on average
function metresOf(g) {
  const p = g.attributes.position.array, t = g.attributes.uv.array, ix = g.index.array; let a = 0, b = 0
  for (let i = 0; i < ix.length; i += 3) {
    const x = ix[i], y = ix[i + 1], z = ix[i + 2], ax = p[y * 3] - p[x * 3], ay = p[y * 3 + 1] - p[x * 3 + 1], az = p[y * 3 + 2] - p[x * 3 + 2], bx = p[z * 3] - p[x * 3], by = p[z * 3 + 1] - p[x * 3 + 1], bz = p[z * 3 + 2] - p[x * 3 + 2]
    a += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx); b += Math.abs((t[y * 2] - t[x * 2]) * (t[z * 2 + 1] - t[x * 2 + 1]) - (t[z * 2] - t[x * 2]) * (t[y * 2 + 1] - t[x * 2 + 1]))
  }
  return b > 1e-9 ? Math.sqrt(a / b) : 1
}
