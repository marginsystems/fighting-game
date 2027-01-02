import type { Textures } from '../options.ts'
import { readBake, type Bake } from '../bake.ts'
import * as THREE from 'three'
import { again, pictureBank, type PictureBank } from '../pictures.ts'

export function scan(raw: ArrayBuffer): THREE.BufferGeometry {
  const n = new DataView(raw).getUint32(0, true)
  if (n > (raw.byteLength - 4) / 16 || raw.byteLength % 2) throw new RangeError('Invalid scan length')
  const g = new THREE.BufferGeometry(),
    packed = new Int16Array(raw, 4, n * 8)
  let offset = 0
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ] as const) {
    const a = new Float32Array(n * size)
    for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) a[i * size + j] = packed[i * 8 + offset + j] / 16384
    g.setAttribute(name, new THREE.BufferAttribute(a, size))
    offset += size
  }
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, 4 + n * 16), 1))
  return g
}

interface GroveFiles {
  textures: Textures
  rock: THREE.BufferGeometry
  boulder: THREE.BufferGeometry
  grass: THREE.BufferGeometry
  fern: THREE.BufferGeometry
  meadow: THREE.BufferGeometry[]
  raw: ArrayBuffer
  bake: Bake
}
const SHRINE_ALPHA = new Set(['fern', 'grass', 'meadow', 'sprig'])
const SHRINE_SRGB = new Set(['bark', 'stone', 'cliff', 'masonry', 'ground', 'fern', 'grass', 'meadow', 'sprig'])
const SHRINE_CLAMP = new Set(['skyLight', 'bounce', 'sprig', 'grass', 'fern', 'meadow'])

export async function loadGrove(
  renderer: THREE.WebGLRenderer,
  simple: boolean,
  bank?: PictureBank,
): Promise<GroveFiles> {
  const base = (import.meta.env?.BASE_URL || './') + 'shrine/'
  const read = (file: string) =>
    again(async () => {
      const res = await fetch(base + file)
      if (!res.ok) throw Error('Shrine: ' + file + ' ' + res.status)
      return res.arrayBuffer()
    })
  const own = bank ?? pictureBank(renderer, simple),
    textures: Textures = {}
  const aniso = Math.min(16, renderer.capabilities.getMaxAnisotropy())
  const maps = [
    'bark',
    'stone',
    'cliff',
    'masonry',
    'ground',
    'fern',
    'grass',
    'meadow',
    'sprig',
    'canopy',
    'morning',
    'skyLight',
    'bounce',
  ]
  async function picture(name: string) {
    const shared = ['morning', 'canopy'].includes(name)
    const file = name.replace('NR', '-nr') + (simple && !shared ? '-s' : '') + '.webp'
    const t = (textures[name] = await own.load(base + file, {
      srgb: SHRINE_SRGB.has(name),
      wrap: !SHRINE_CLAMP.has(name),
      aniso,
      four: SHRINE_ALPHA.has(name),
      flip: true,
    }))
    t.name = file
  }
  maps.push('groundNR', 'barkNR', 'stoneNR', 'cliffNR', 'masonryNR')
  if (!simple) maps.push('fernNR', 'grassNR', 'meadowNR')
  const herbs = ['celandine', 'vinca', 'nettle', 'dock']
  const [rock, boulder, grass, fern, raw, meta, meadow] = await Promise.all([
    read('rock.bin').then(scan),
    read(simple ? 'cliff-s.bin' : 'cliff.bin').then(scan),
    read('grass.bin').then(scan),
    read('fern.bin').then(scan),
    read('field.bin'),
    read('bake.json'),
    Promise.all(herbs.map((n) => read(n + '.bin').then(scan))),
    ...maps.map(picture),
  ])
  return {
    textures,
    rock,
    boulder,
    grass,
    fern,
    meadow,
    raw,
    bake: readBake(JSON.parse(new TextDecoder().decode(meta))),
  }
}
