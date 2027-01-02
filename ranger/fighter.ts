import type { Color, Material, MeshStandardMaterial, Source, WebGLProgramParametersWithUniforms } from 'three'
import { Texture } from 'three'
import { isMesh, isSkinnedMesh } from '../src/geometry.ts'
import { disposeTexture } from '../src/fighter/shared/images.ts'
import type { Fighter } from '../src/sim/fighter.ts'
import type { Stage } from '../src/stage/index.ts'
import type { coat } from '../src/fighter/shared/craft.ts'
import type { MageMesh } from './mageWardrobe.ts'
import type { MageRig } from './mageRig.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { loadMage } from './mageWardrobe.ts'
import { mageRig } from './mageRig.ts'
import { createMageFace } from './wardrobe/mage-face.ts'
import { strikes, punchOf, raise } from './blow.ts'
import { shrink, sizeOf, smallPictures } from './small.ts'

type Lighting = Pick<Stage, 'field' | 'steel'>
type Uniforms = WebGLProgramParametersWithUniforms['uniforms']

interface DawnBody extends Pick<MageRig, 'group' | 'where' | 'put' | 'land' | 'meet' | 'reset'> {
  who: 'ranger'
  meshes: MageMesh[]
  shape: MageRig['pose']
  setPose: MageRig['finish']
  lane: MageRig['setLane']
  craft?: ReturnType<typeof coat>
  jolt(how: string | undefined, power: number, way: number, side: number): void
  mirror(on: boolean): void
  hurt(hit: { power: number }): void
  update(dt: number, real: number): void
  light(stage: Lighting): void
  dispose(): void
}
export type Dawn = MageRig['actor'] &
  Pick<MageRig, 'balls' | 'tape' | 'rest'> & {
    body: DawnBody
    strikes(f: Fighter): string[]
    ghost(): MageRig['ghost']
    raise: typeof raise
    through(f: Fighter, o: Fighter): boolean
  }

const probes = `
varying vec3 pointWorld;
uniform highp sampler3D tField;
uniform vec3 uFieldAt[2], uFieldStep[2], uFieldN[2];
uniform vec2 uWarm;
uniform vec4 uFlashAt[4];
uniform vec3 uFlashCol[4];
vec3 probeLight(vec3 n) {
  vec3 cell = (pointWorld - uFieldAt[0]) / uFieldStep[0];
  vec3 uvw = (clamp(cell, vec3(0.), uFieldN[0] - 1.) + .5) / uFieldN[0];
  vec3 blocks = (vec3(0., 2., 4.) + step(vec3(0.), -n) + uvw.z) / 12.;
  vec3 result = vec3(0.);
  for (int i = 0; i < 3; i++) {
    vec3 at = vec3(uvw.xy, blocks[i]);
    result += n[i] * n[i] * (texture(tField, at).rgb * uWarm.x
      + texture(tField, at + vec3(0., 0., .5)).rgb * uWarm.y);
  }
  for (int i = 0; i < 4; i++) {
    vec3 d = uFlashAt[i].xyz - pointWorld;
    float r = length(d), w = max(0., 1. - r / max(uFlashAt[i].w, .001));
    result += uFlashCol[i] * .054 * w * w / (.14 + r * r);
  }
  return result;
}`

const shown = ({ field, steel }: Lighting) => ({
  ...field.uniforms,
  uFlashAt: steel.shared.uFlashAt,
  uFlashCol: steel.shared.uFlashCol,
})
function addLight(lit: Lighting, worn: Set<Uniforms>, mat: MeshStandardMaterial) {
  const compile = mat.onBeforeCompile.bind(mat),
    key = mat.customProgramCacheKey()
  mat.envMapIntensity = 0.54
  mat.customProgramCacheKey = () => key + '-dawn-foundry'
  mat.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    Object.assign(shader.uniforms, shown(lit))
    worn.add(shader.uniforms)
    shader.vertexShader =
      'varying vec3 pointWorld;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n pointWorld=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    shader.fragmentShader =
      probes +
      '\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight += .64*diffuseColor.rgb*(1.-metalnessFactor)*probeLight(normalize(normal*mat3(viewMatrix)));\n#include <opaque_fragment>',
      )
  }
}

function maps(material: Material): Texture[] {
  const properties: unknown[] = Object.values(material)
  const out = properties.filter((value): value is Texture => value instanceof Texture)
  const extra: unknown = material.userData.extraTextures
  if (Array.isArray(extra)) for (const value of extra) if (value instanceof Texture) out.push(value)
  return out
}
async function lighten(meshes: MageMesh[]) {
  const all = new Map<Source, { most: number; textures: Set<Texture> }>()
  for (const mesh of meshes) {
    const m = mesh.material,
      most = sizeOf(mesh.name + ' ' + m.name, m.alphaTest > 0)
    for (const t of maps(m)) {
      const own = all.get(t.source) || { most: 0, textures: new Set<Texture>() }
      own.most = Math.max(own.most, most)
      own.textures.add(t)
      all.set(t.source, own)
    }
  }
  for (const [source, { most, textures }] of all) {
    const image: unknown = source.data
    if (!(image instanceof HTMLImageElement || (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap)))
      continue
    if (image.width <= most) continue
    source.data = await shrink(image, most)
    for (const t of textures) t.needsUpdate = true
  }
}

export async function createDawn(
  stage: Lighting | null | undefined,
  read: (path: string) => Promise<ArrayBuffer> | undefined,
  light = false,
): Promise<Dawn> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  if (light && typeof globalThis.createImageBitmap === 'function') loader.register(smallPictures)
  const mage = await loadMage(async (path) => {
    const bytes = await read(path)
    if (!bytes) throw Error('Missing Mage file ' + path)
    return loader.parseAsync(bytes, '')
  })
  const { scene, meshes } = mage
  if (light) await lighten(meshes)
  const rig = mageRig(mage),
    { group, actor, where, reset, jolt } = rig
  const face = createMageFace(scene)
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const cloth = new Map<MeshStandardMaterial, Color>(),
    materials = new Set<MeshStandardMaterial>(),
    lit = stage && { field: stage.field, steel: stage.steel },
    worn = new Set<Uniforms>()
  for (const mesh of meshes) {
    const m = mesh.material
    if (materials.has(m)) continue
    if (lit) addLight(lit, worn, m)
    materials.add(m)
    if (
      ['outfit', 'dawn_inlay', 'onyx_satin'].includes(m.name) ||
      (mesh.userData.garment === 'Mage_Halter' && m.name === 'skin')
    )
      cloth.set(m, m.color.clone())
  }
  let flinch = 0
  const body: DawnBody = {
    group,
    meshes,
    where,
    who: 'ranger',
    shape: rig.pose,
    put: rig.put,
    land: rig.land,
    meet: rig.meet,
    setPose: rig.finish,
    lane: rig.setLane,
    jolt(how, power, way, side) {
      jolt.hit(how, power, way, side)
    },
    mirror(on) {
      for (const [m, c] of cloth) {
        m.color.copy(c)
        if (on) m.color.setRGB(c.b * 1.35, c.g * 0.44, c.r * 0.61)
      }
    },
    reset() {
      reset()
      flinch = 0
    },
    hurt({ power }: { power: number }) {
      flinch = Math.max(flinch, 0.08 + power * 0.18)
    },
    update(_dt, real) {
      flinch = Math.max(0, flinch - real)
      face.step(real, !!reduced?.matches, flinch > 0 || actor.clip !== 'idle')
    },
    light({ field, steel }) {
      if (!lit || !field || field === lit.field) return
      Object.assign(lit, { field, steel })
      for (const u of worn) Object.assign(u, shown(lit))
    },
    dispose() {
      const resources = new Set<{ dispose(): void }>()
      group.traverse((node) => {
        if (!isMesh(node)) return
        resources.add(node.geometry)
        if (isSkinnedMesh(node)) resources.add(node.skeleton)
        for (const material of [node.material].flat()) {
          resources.add(material)
          for (const t of maps(material)) resources.add(t)
        }
      })
      const closed = new Set<ImageBitmap>()
      for (const r of resources) {
        if (r instanceof Texture) disposeTexture(r, closed)
        else r.dispose()
      }
      group.removeFromParent()
    },
  }
  return Object.assign(actor, {
    body,
    bone: where,
    balls: rig.balls,
    tape: rig.tape,
    rest: rig.rest,
    strikes: (f: Fighter) => strikes(f, f.def?.motion ? actor.anim.clips[f.def.motion] : undefined),
    ghost: () => rig.ghost,
    raise,
    through: (f: Fighter, o: Fighter) => !!punchOf(f) && o.state !== 'guard' && f.landed !== 'block',
  })
}
