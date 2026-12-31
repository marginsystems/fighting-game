// Dresses every mesh: picks the program for its material name and hands over pictures and numbers.
import { ROCK, BARE, SHARE, isRock } from './craft.js'
import * as THREE from 'three'
import { clamp } from '../../math.js'
import { VERTEX, FRAGMENT, bind, naming } from './glsl.js'
import { LAYERS, TILE } from './kit.js'
import { lookAt, LIDS } from './hair.js'

const CHAPTER = { skin: 'skin', eyes: 'eyes', hair: 'hair', cloth: 'solid', leather: 'solid', metal: 'solid', teeth: 'solid' }
// what a material looks like when its maker says nothing: colour, [occlusion, roughness, metal], fine tile, its depth, how much it colours, soft edge light
const PLAIN = {
  skin: { colour: 0xb98468 }, eyes: {}, teeth: { colour: 0xd9cfba, orm: [1, .36, 0] }, hair: { colour: 0x2b231d, orm: [1, .4, 0] },
  cloth: { colour: 0x2a2b2e, orm: [1, .82, 0], fine: 'cloth_canvas', depth: .8, tint: .55, fuzz: [.050, .048, .046], fuzzR: .52 },
  leather: { colour: 0x2b1a12, orm: [1, .48, 0], fine: 'leather', depth: .7, tint: .35 }, metal: { colour: 0x8b8d90, orm: [1, .34, 1], fine: 'metal', depth: .4, tint: .12 },
}
const pick = (name) => (/knit|jersey|top|shirt|rib/.test(name) ? 'cloth_knit' : /wrap|band|cotton|plain|bind|bandage/.test(name) ? 'cloth_plain' : 'cloth_canvas')
const lin = (c) => new THREE.Color(c)

// where the eyes lie in the resting face and how far around them the eye light reaches, for bodies with two, one or no eyes. eyes: [{ mid, r }]
export const socketsOf = (eyes = []) => [0, 1].map((i) => { const e = eyes[i]; return e ? new THREE.Vector4(e.mid[0] + e.r * .8, e.mid[1], e.mid[2], 1 / (2 * (e.r * 1.65) ** 2)) : new THREE.Vector4(0, -9, 0, 9) })

// three.js writes into the text of a program whether something shines through and how its colour is multiplied. A body says there what its thin film in the x-ray says (xray.js), so both are one program,
// and the driver builds these large shaders once. It is still drawn without mixing: with it every picture would take up to four milliseconds longer
export const solid = (m) => Object.assign(m, { blending: THREE.NoBlending, premultipliedAlpha: true })

export function dress(mesh, body, kit, quality, look = {}) {
  const { kind, name } = mesh, plain = { ...PLAIN[kind], ...(look[name] || look[kind] || {}) }, u = {}, g = mesh.geometry, low = quality === 'low'
  const anisotropy = Math.min(16, body.renderer?.capabilities?.getMaxAnisotropy?.() || 8)
  const fit = (t) => { if (t) t.anisotropy = low ? 2 : anisotropy; return t }
  const pic = [mesh.map, mesh.normalMap, mesh.orm, mesh.mask].map(fit), size = (pic[3]?.image || pic[1]?.image)?.width || 1024
  Object.assign(u, body.u, body.lamps.u, {
    tMap: { value: pic[0] || kit.white }, tNormal: { value: pic[1] || kit.up }, tOrm: { value: pic[2] || kit.white }, tMask: { value: pic[3] || kit.black }, uHas: { value: new THREE.Vector4(...pic.map((t) => (t ? 1 : 0))) },
    uMetre: { value: metresOf(g) }, uTexel: { value: new THREE.Vector2(1 / size, 1 / size) }, uBump: { value: plain.bump ?? 1 }, uColour: { value: mesh.src.color ? mesh.src.color.clone() : lin(0xffffff) }, uPlain: { value: mesh.src.map || !mesh.src.color || mesh.src.color.getHex() === 0xffffff ? lin(plain.colour ?? 0x808080) : mesh.src.color.clone() },
    tDetail: { value: kit.detail }, tScatter: { value: kit.scatter },
  })
  for (const e of body.extras) Object.assign(u, e.own?.(mesh))
  if (kind === 'skin') Object.assign(u, { uSkin: { value: new THREE.Vector4(plain.pores ?? .85, plain.veins ?? .0011, plain.red ?? 1, plain.spots ?? 1) }, uTone: { value: new THREE.Vector3(...(plain.tone || [1, .955, 1.13])) }, uSock: { value: (body.sockets ||= socketsOf(body.eyes)) } })
  if (CHAPTER[kind] === 'solid') {
    const fine = plain.fine && kind === 'cloth' && !look[name]?.fine ? pick(name) : plain.fine, orm = [...(plain.orm || [1, .6, 0])]; if (mesh.src.roughness !== undefined && !mesh.orm && mesh.src.roughness < 1) orm[1] = mesh.src.roughness
    Object.assign(u, { uFine: { value: new THREE.Vector4(LAYERS.indexOf(fine), TILE[fine] || 1, fine ? plain.depth ?? .7 : 0, plain.tint ?? 0) }, uPlainOrm: { value: new THREE.Vector3(...orm) }, uFuzz: { value: new THREE.Vector3(...(plain.fuzz || [0, 0, 0])) }, uFuzzR: { value: plain.fuzzR ?? .5 }, uMouth: body.mouth })
  }
  // hair: a grey picture only gives light and dark, the colour is ours. rough = how wide the highlights are, grey = share of grey hairs, shades = how much single hairs differ
  if (kind === 'hair') {
    const seen = lookAt(mesh.map), own = look[name]?.colour ?? look.hair?.colour, colour = own !== undefined ? lin(own) : seen && !seen.grey ? new THREE.Color().setRGB(...seen.mean, THREE.SRGBColorSpace).multiply(u.uColour.value) : mesh.src.color && !mesh.src.map && mesh.src.color.getHex() !== 0xffffff ? mesh.src.color.clone() : lin(plain.colour)
    const brow = mesh.style === 'brow' || mesh.style === 'lash'; if (mesh.cards && own === undefined) colour.multiplyScalar(brow ? .42 : .30); else if (brow) colour.multiplyScalar(.62)   // brows and lashes are darker and duller than the hair above; pictures of cards show single hairs in full light, a head of hair is much darker
    u.uPlain.value = colour; Object.assign(u, { uHair: { value: new THREE.Vector4(plain.strands ?? 1, plain.rough ?? .13, plain.grey ?? .012, plain.shades ?? 1) }, uGrey: { value: new THREE.Vector2(seen && (seen.grey || own !== undefined) ? lum(seen.mean) : 0, brow ? .40 : 1) }, uTip: { value: new THREE.Vector3(...(plain.tip || [1.30, 1.14, 1])) }, uPix: { value: new THREE.Vector2(.0004, 1) } })
  }
  if (kind === 'eyes') {
    const lids = body.lids || [], line = (l, i) => l?.edges[i] || [-.62, .62], ball = body.eyes?.[0]
    Object.assign(u, { uIris: { value: lin(plain.iris ?? 0x4a6272) }, uIris2: { value: lin(plain.iris2 ?? plain.iris ?? 0x6a6350) }, uWhite: { value: lin(plain.white ?? 0xa39a91) }, uPupil: body.pupil, uLid: body.lid, uHead: { value: body.index.get('Head') ?? 0 }, uEye: { value: new THREE.Vector4((ball?.r ?? .012) * 1000, lids[0]?.from ?? -.9, lids[0]?.to ?? 1.1, plain.veins ?? .8) }, uLids: { value: Array.from({ length: LIDS }, (_, i) => new THREE.Vector4(...line(lids[0], i), ...line(lids[1], i))) } })
  }
  if (kind === 'teeth') { g.computeBoundingBox(); const b = g.boundingBox; u.uTooth = { value: new THREE.Vector2(b.max.x, (b.max.y + b.min.y) / 2) } } else if (CHAPTER[kind] === 'solid') u.uTooth = { value: new THREE.Vector2(0, 0) }
  const m = new THREE.MeshPhysicalMaterial({ side: kind === 'hair' || kind === 'cloth' || kind === 'eyes' ? THREE.DoubleSide : THREE.FrontSide }); m.name = name; m.shadowSide = kind === 'skin' ? THREE.FrontSide : THREE.DoubleSide
  if (kind === 'hair') { m.alphaToCoverage = !low && !mesh.grown; m.forceSinglePass = true }
  if (kind !== 'hair') solid(m)
  if (mesh.grown) { m.transparent = true; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; m.onBeforeRender = thin(mesh, body, u) }        // three.js calls this hook of the material for every mesh right before it is drawn, after the one of the mesh
  m.defines = { STANDARD: '', [kind.toUpperCase()]: '' }; if (low) m.defines.LOW = ''; if (body.lamps?.blind) m.defines.BLIND = ''; if (mesh.grown) m.defines.GROWN = ''; if (body.u.uBall && (kind === 'skin' || kind === 'eyes' || kind === 'hair')) m.defines.BALLS = ''
  if (plain.calm && CHAPTER[kind] === 'solid') m.defines.CALM = plain.calm.toFixed(4)        // how bright grey may get in the picture of this part
  // s: what three.js has written down for the program it builds. s.defines are those of the surface that asks, which can also be the one of a double (view/skills.js)
  m.onBeforeCompile = (s) => { if (isRock(s)) { Object.assign(s.uniforms, BARE, u, { uShare: { value: new THREE.Vector4(...((body.shares && SHARE[kind]) || [0, 0, 0, 0])) }, uOpen: { value: body.openness?.(kind) ?? 0 } }); s.vertexShader = bind(VERTEX, ROCK, 'rock'); s.fragmentShader = bind(FRAGMENT.rock(), ROCK, 'rock'); return } Object.assign(s.uniforms, u); s.vertexShader = bind(VERTEX, body.chapters, kind); s.fragmentShader = bind(FRAGMENT[CHAPTER[kind]](), body.chapters, kind) }
  const own = naming('fighter ' + kind + ' ', body, () => bind(VERTEX, body.chapters, kind) + bind(FRAGMENT[CHAPTER[kind]](), body.chapters, kind)); m.customProgramCacheKey = function () { return isRock(this) ? 'fighter stone' : own() }; m.userData.u = u
  return m
}

const lum = (c) => { const k = new THREE.Color().setRGB(...c, THREE.SRGBColorSpace); return k.r * .2126 + k.g * .7152 + k.b * .0722 }
// grown hair: tells the program how big a pixel is, and far away draws fewer but wider hairs. The change is slow and spread over all of them, nothing pops
const size = new THREE.Vector2(), eye = new THREE.Vector3()
function thin(mesh, body, u) {
  const brow = mesh.style === 'brow' || mesh.style === 'lash'
  const draw = (whole) => (r, scene, cam, g) => {
    const t = r.getRenderTarget(), high = t ? t.height : r.getDrawingBufferSize(size).y, at = body.where('head', [0, .1, 0]), d = Math.max(.05, eye.setFromMatrixPosition(cam.matrixWorld).distanceTo(size3.set(...at))), pix = 2 / (cam.projectionMatrix.elements[5] * high), { coat, per, count } = mesh.grown, share = whole ? 1 : clamp(.00045 / (pix * d), .08, 1)
    u.uPix.value.set(pix, share ** -.9 * (brow ? 1 + 1.8 * clamp((pix * d - .0002) / .0004) : 1))   // brows are thin: from afar the bright skin between the hairs would wash them out
    if (!whole) g.setDrawRange(0, coat + Math.ceil(count * share) * per)
  }
  return Object.assign(draw(false), { whole: draw(true) })   // whole: every hair, for the pieces of a cut body, which choose their own hairs
}
const size3 = new THREE.Vector3()

// how many metres one full picture width covers, on average
function metresOf(g) {
  const p = g.attributes.position.array, t = g.attributes.uv.array, ix = g.index.array; let a = 0, b = 0
  for (let i = 0; i < ix.length; i += 3) {
    const x = ix[i], y = ix[i + 1], z = ix[i + 2], ax = p[y * 3] - p[x * 3], ay = p[y * 3 + 1] - p[x * 3 + 1], az = p[y * 3 + 2] - p[x * 3 + 2], bx = p[z * 3] - p[x * 3], by = p[z * 3 + 1] - p[x * 3 + 1], bz = p[z * 3 + 2] - p[x * 3 + 2]
    a += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx); b += Math.abs((t[y * 2] - t[x * 2]) * (t[z * 2 + 1] - t[x * 2 + 1]) - (t[z * 2] - t[x * 2]) * (t[y * 2 + 1] - t[x * 2 + 1]))
  }
  return b > 1e-9 ? Math.sqrt(a / b) : 1
}
