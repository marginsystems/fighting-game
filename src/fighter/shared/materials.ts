import type { BufferGeometry, ColorRepresentation, MeshPhysicalMaterial, Texture } from 'three'
import type { Eye, Lids } from './face.ts'
import type { Kit } from './kit.ts'
import type { Uniforms } from './uniforms.ts'
import { indices, type BodyPart } from './load.ts'
import { lookOf, type Wardrobe, type Finish } from './wardrobe.ts'
import { isRecord, finite } from '../../data.ts'
import type { MocapBody } from '../mixamo.ts'
import type { Fighter } from '../create.ts'
import { ROCK, BARE, SHARE, isRock } from './craft.ts'
import * as THREE from 'three'
import { clamp } from '../../math.ts'
import { VERTEX, FRAGMENT, bind, naming } from './glsl.ts'
import { LAYERS, TILE } from './kit.ts'
import { lookAt, LIDS } from './hair.ts'

const CHAPTER = {
  skin: 'skin',
  eyes: 'eyes',
  hair: 'hair',
  cloth: 'solid',
  leather: 'solid',
  metal: 'solid',
  teeth: 'solid',
} as const
const PLAIN: Record<keyof typeof CHAPTER, Finish> = {
  skin: { colour: 0xb98468 },
  eyes: {},
  teeth: { colour: 0xd9cfba, orm: [1, 0.36, 0] },
  hair: { colour: 0x2b231d, orm: [1, 0.4, 0] },
  cloth: {
    colour: 0x2a2b2e,
    orm: [1, 0.82, 0],
    fine: 'cloth_canvas',
    depth: 0.8,
    tint: 0.55,
    fuzz: [0.05, 0.048, 0.046],
    fuzzR: 0.52,
  },
  leather: { colour: 0x2b1a12, orm: [1, 0.48, 0], fine: 'leather', depth: 0.7, tint: 0.35 },
  metal: { colour: 0x8b8d90, orm: [1, 0.34, 1], fine: 'metal', depth: 0.4, tint: 0.12 },
}
interface BaseUniforms extends Uniforms {
  uColour: THREE.IUniform<THREE.Color>
  uPlain: THREE.IUniform<THREE.Color>
}
function tile(name: string): name is keyof typeof TILE {
  return Object.hasOwn(TILE, name)
}
const pick = (name: string) =>
  /knit|jersey|top|shirt|rib/.test(name)
    ? 'cloth_knit'
    : /wrap|band|cotton|plain|bind|bandage/.test(name)
      ? 'cloth_plain'
      : 'cloth_canvas'
const lin = (c: ColorRepresentation) => new THREE.Color(c)

export const socketsOf = (eyes: Eye[] = []): THREE.Vector4[] =>
  [0, 1].map((i) => {
    const e = eyes[i]
    return e
      ? new THREE.Vector4(e.mid[0] + e.r * 0.8, e.mid[1], e.mid[2], 1 / (2 * (e.r * 1.65) ** 2))
      : new THREE.Vector4(0, -9, 0, 9)
  })

export const solid = (m: MeshPhysicalMaterial, mixed = false): MeshPhysicalMaterial =>
  Object.assign(m, {
    blending: mixed ? THREE.CustomBlending : THREE.NoBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    premultipliedAlpha: true,
  })

export const mixes = (m: Pick<MeshPhysicalMaterial, 'blending'>): boolean => m.blending === THREE.CustomBlending

export function dress(
  mesh: BodyPart,
  body: MocapBody | Fighter,
  kit: Kit,
  quality: string,
  look: Wardrobe = {},
): MeshPhysicalMaterial {
  const { kind, name } = mesh
  if (kind === 'under') throw new Error('Inside meshes use their own material')
  const byName = lookOf(look, name)
  const plain = { ...PLAIN[kind], ...(byName ?? lookOf(look, kind)) },
    g = mesh.geometry,
    low = quality === 'low'
  const anisotropy = Math.min(16, body.renderer?.capabilities?.getMaxAnisotropy?.() || 8)
  const fit = (t: Texture | null | undefined) => {
    if (t) t.anisotropy = low ? 2 : anisotropy
    return t
  }
  const pic = [mesh.map, mesh.normalMap, mesh.orm, mesh.mask].map(fit),
    image: unknown = pic[3]?.image || pic[1]?.image,
    size = (isRecord(image) && finite(image.width) && image.width) || 1024
  const u = Object.assign<Uniforms, typeof body.u, typeof body.lamps.u, BaseUniforms>({}, body.u, body.lamps.u, {
    tMap: { value: pic[0] || kit.white },
    tNormal: { value: pic[1] || kit.up },
    tOrm: { value: pic[2] || kit.white },
    tMask: { value: pic[3] || kit.black },
    uHas: { value: new THREE.Vector4(...pic.map((t) => (t ? 1 : 0))) },
    uMetre: { value: metresOf(g) },
    uTexel: { value: new THREE.Vector2(1 / size, 1 / size) },
    uBump: { value: plain.bump ?? 1 },
    uColour: { value: mesh.src.color ? mesh.src.color.clone() : lin(0xffffff) },
    uPlain: {
      value:
        mesh.src.map || !mesh.src.color || mesh.src.color.getHex() === 0xffffff
          ? lin(plain.colour ?? 0x808080)
          : mesh.src.color.clone(),
    },
    tDetail: { value: kit.detail },
    tScatter: { value: kit.scatter },
  })
  for (const e of body.extras) if ('own' in e && typeof e.own === 'function') Object.assign(u, e.own(mesh))
  if (kind === 'skin')
    Object.assign(u, {
      uSkin: { value: new THREE.Vector4(plain.pores ?? 0.85, plain.veins ?? 0.0011, plain.red ?? 1, plain.spots ?? 1) },
      uTone: { value: new THREE.Vector3(...(plain.tone || [1, 0.955, 1.13])) },
      uSock: { value: (body.sockets ||= socketsOf(body.eyes)) },
    })
  if (CHAPTER[kind] === 'solid') {
    const fine = plain.fine && kind === 'cloth' && !byName?.fine ? pick(name) : (plain.fine ?? ''),
      orm = [...(plain.orm || [1, 0.6, 0])]
    if (mesh.src.roughness !== undefined && !mesh.orm && mesh.src.roughness < 1) orm[1] = mesh.src.roughness
    Object.assign(u, {
      uFine: {
        value: new THREE.Vector4(
          LAYERS.indexOf(fine),
          tile(fine) ? TILE[fine] : 1,
          fine ? (plain.depth ?? 0.7) : 0,
          plain.tint ?? 0,
        ),
      },
      uPlainOrm: { value: new THREE.Vector3(...orm) },
      uFuzz: { value: new THREE.Vector3(...(plain.fuzz || [0, 0, 0])) },
      uFuzzR: { value: plain.fuzzR ?? 0.5 },
      uMouth: body.mouth,
    })
  }
  const pixel = new THREE.Vector2(0.0004, 1)
  if (kind === 'hair') {
    const seen = lookAt(mesh.map),
      own = byName?.colour ?? lookOf(look, 'hair')?.colour,
      colour =
        own !== undefined
          ? lin(own)
          : seen && !seen.grey
            ? new THREE.Color().setRGB(...seen.mean, THREE.SRGBColorSpace).multiply(u.uColour.value)
            : mesh.src.color && !mesh.src.map && mesh.src.color.getHex() !== 0xffffff
              ? mesh.src.color.clone()
              : lin(plain.colour ?? 0x2b231d)
    const brow = mesh.style === 'brow' || mesh.style === 'lash'
    if (mesh.cards && own === undefined) colour.multiplyScalar(brow ? 0.42 : 0.3)
    else if (brow) colour.multiplyScalar(0.62)
    u.uPlain.value = colour
    Object.assign(u, {
      uHair: {
        value: new THREE.Vector4(plain.strands ?? 1, plain.rough ?? 0.13, plain.grey ?? 0.012, plain.shades ?? 1),
      },
      uGrey: {
        value: new THREE.Vector2(seen && (seen.grey || own !== undefined) ? lum(seen.mean) : 0, brow ? 0.4 : 1),
      },
      uTip: { value: new THREE.Vector3(...(plain.tip || [1.3, 1.14, 1])) },
      uPix: { value: pixel },
    })
  }
  if (kind === 'eyes') {
    const lids = body.lids || [],
      line = (l: Lids | null | undefined, i: number): [number, number] => l?.edges[i] || [-0.62, 0.62],
      ball = body.eyes?.[0]
    Object.assign(u, {
      uIris: { value: lin(plain.iris ?? 0x4a6272) },
      uIris2: { value: lin(plain.iris2 ?? plain.iris ?? 0x6a6350) },
      uWhite: { value: lin(plain.white ?? 0xa39a91) },
      uPupil: body.pupil,
      uLid: body.lid,
      uHead: { value: body.index.get('Head') ?? 0 },
      uEye: {
        value: new THREE.Vector4(
          (ball?.r ?? 0.012) * 1000,
          lids[0]?.from ?? -0.9,
          lids[0]?.to ?? 1.1,
          plain.veins ?? 0.8,
        ),
      },
      uLids: {
        value: Array.from({ length: LIDS }, (_, i) => new THREE.Vector4(...line(lids[0], i), ...line(lids[1], i))),
      },
    })
  }
  if (kind === 'teeth') {
    g.computeBoundingBox()
    const b = g.boundingBox
    if (!b) throw new Error('Missing jaw bounds')
    u.uTooth = { value: new THREE.Vector2(b.max.x, (b.max.y + b.min.y) / 2) }
  } else if (CHAPTER[kind] === 'solid') u.uTooth = { value: new THREE.Vector2(0, 0) }
  const m = new THREE.MeshPhysicalMaterial({
    side: kind === 'hair' || kind === 'cloth' || kind === 'eyes' ? THREE.DoubleSide : THREE.FrontSide,
  })
  m.name = name
  m.shadowSide = kind === 'skin' ? THREE.FrontSide : THREE.DoubleSide
  if (kind === 'hair') {
    m.alphaToCoverage = !low && !mesh.grown
    m.forceSinglePass = true
  }
  if (kind !== 'hair') solid(m)
  if (mesh.grown) {
    m.transparent = true
    m.polygonOffset = true
    m.polygonOffsetFactor = -1
    m.polygonOffsetUnits = -2
    m.onBeforeRender = thin(mesh.style, mesh.grown, body, pixel)
  }
  m.defines = { STANDARD: '', [kind.toUpperCase()]: '' }
  if (low) m.defines.LOW = ''
  if (body.lamps?.blind) m.defines.BLIND = ''
  if (mesh.grown) m.defines.GROWN = ''
  if ('uBall' in body.u && body.u.uBall && (kind === 'skin' || kind === 'eyes' || kind === 'hair')) m.defines.BALLS = ''
  if (plain.calm && CHAPTER[kind] === 'solid') m.defines.CALM = plain.calm.toFixed(4)
  m.onBeforeCompile = (s) => {
    if (isRock(s)) {
      Object.assign(s.uniforms, BARE, u, {
        uShare: { value: new THREE.Vector4(...(('shares' in body && body.shares && SHARE[kind]) || [0, 0, 0, 0])) },
        uOpen: { value: 'openness' in body ? body.openness(kind) : 0 },
      })
      s.vertexShader = bind(VERTEX, ROCK, 'rock')
      s.fragmentShader = bind(FRAGMENT.rock(), ROCK, 'rock')
      return
    }
    Object.assign(s.uniforms, u)
    s.vertexShader = bind(VERTEX, body.chapters, kind)
    s.fragmentShader = bind(FRAGMENT[CHAPTER[kind]](), body.chapters, kind)
  }
  const own = naming(
    'fighter ' + kind + ' ',
    body,
    () => bind(VERTEX, body.chapters, kind) + bind(FRAGMENT[CHAPTER[kind]](), body.chapters, kind),
  )
  m.customProgramCacheKey = function () {
    return isRock(this) ? 'fighter stone' : own()
  }
  m.userData.u = u
  return m
}

const lum = (c: [number, number, number]) => {
  const k = new THREE.Color().setRGB(...c, THREE.SRGBColorSpace)
  return k.r * 0.2126 + k.g * 0.7152 + k.b * 0.0722
}
type Draw = MeshPhysicalMaterial['onBeforeRender']
function hasWhole(draw: Draw): draw is Draw & { whole: Draw } {
  return 'whole' in draw && typeof draw.whole === 'function'
}
export function whole({ onBeforeRender: draw }: { onBeforeRender: Draw }): Draw | undefined {
  return hasWhole(draw) ? draw.whole : undefined
}

const size = new THREE.Vector2(),
  eye = new THREE.Vector3()
function thin(
  style: BodyPart['style'],
  grown: NonNullable<BodyPart['grown']>,
  body: MocapBody | Fighter,
  pixel: THREE.Vector2,
) {
  const brow = style === 'brow' || style === 'lash'
  const draw =
    (whole: boolean): MeshPhysicalMaterial['onBeforeRender'] =>
    (r, _scene, cam, g) => {
      const t = r.getRenderTarget(),
        high = t ? t.height : r.getDrawingBufferSize(size).y,
        at = body.where('head', [0, 0.1, 0]),
        d = Math.max(0.05, eye.setFromMatrixPosition(cam.matrixWorld).distanceTo(size3.fromArray(at))),
        pix = 2 / (cam.projectionMatrix.elements[5] * high),
        { coat, per, count } = grown,
        share = whole ? 1 : clamp(0.00045 / (pix * d), 0.08, 1)
      pixel.set(pix, share ** -0.9 * (brow ? 1 + 1.8 * clamp((pix * d - 0.0002) / 0.0004) : 1))
      if (!whole) g.setDrawRange(0, coat + Math.ceil(count * share) * per)
    }
  return Object.assign(draw(false), { whole: draw(true) })
}
const size3 = new THREE.Vector3()

function metresOf(g: BufferGeometry) {
  const p = g.attributes.position.array,
    t = g.attributes.uv.array,
    ix = indices(g)
  let a = 0,
    b = 0
  for (let i = 0; i < ix.length; i += 3) {
    const x = ix[i],
      y = ix[i + 1],
      z = ix[i + 2],
      ax = p[y * 3] - p[x * 3],
      ay = p[y * 3 + 1] - p[x * 3 + 1],
      az = p[y * 3 + 2] - p[x * 3 + 2],
      bx = p[z * 3] - p[x * 3],
      by = p[z * 3 + 1] - p[x * 3 + 1],
      bz = p[z * 3 + 2] - p[x * 3 + 2]
    a += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)
    b += Math.abs(
      (t[y * 2] - t[x * 2]) * (t[z * 2 + 1] - t[x * 2 + 1]) - (t[z * 2] - t[x * 2]) * (t[y * 2 + 1] - t[x * 2 + 1]),
    )
  }
  return b > 1e-9 ? Math.sqrt(a / b) : 1
}
