import type { ColorRepresentation, Object3D, Skeleton } from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { isBone } from '../src/geometry.ts'
import { disposeTexture } from '../src/fighter/shared/images.ts'
import {
  type Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  Material,
  Mesh,
  MeshStandardMaterial,
  SkinnedMesh,
  Texture,
} from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { stormSilk, dawnPin } from './wardrobe/stormSilk.ts'
import { mageLight } from './wardrobe/mageLight.ts'

export type MageMesh = SkinnedMesh<BufferGeometry, MeshStandardMaterial>
export type Fabrics = Partial<Record<string, MeshStandardMaterial>>
export interface Mage {
  scene: Object3D
  meshes: MageMesh[]
  bones: Map<string, Bone>
  skeleton: Skeleton
}

function isMageMesh(node: Object3D): node is MageMesh {
  if (!(node instanceof SkinnedMesh)) return false
  if (!(node.material instanceof MeshStandardMaterial)) throw Error('Expected one Mage material on ' + node.name)
  return true
}

const outfits: Record<string, Record<string, [region: string, tint?: ColorRepresentation]>> = {
  default: {
    Mage_Halter: ['chest'],
    Mage_Sleeves: ['arms'],
    Mage_Gloves: ['hands'],
  },
  fishnets: {
    Mage_Net_Shorts_Satin: ['legs', '#5d5068'],
    Mage_Fishnets: ['stockings'],
  },
  uniforms: {
    Mage_Uniform_Bare_Legs: ['feet'],
    Mage_Uniform_Maid_Heels: ['feet', '#16151b'],
    Mage_Uniform_Maid_Heels_Bow: ['feet', '#426af0'],
    Mage_Uniform_Maid_Heels_Button: ['feet', '#f6b956'],
  },
}
const magePaths = ['dawn-mage', ...Object.keys(outfits)].map((f) => 'mage/' + f + '.glb')
const skinTint = new Color('#edd0ba')

function fit(piece: MageMesh, anchor: MageMesh, index: Map<string, number>): MageMesh {
  const geometry = piece.geometry.clone()
  const joints = geometry.getAttribute('skinIndex'),
    weights = geometry.getAttribute('skinWeight')
  const remap = piece.skeleton.bones.map((b) => index.get(b.name))
  const values = new Uint16Array(joints.count * 4)
  for (let i = 0; i < joints.count; ++i) {
    for (let j = 0; j < 4; ++j) {
      const src = joints.getComponent(i, j),
        to = remap[src]
      if (to === undefined && weights.getComponent(i, j) > 0) {
        throw new Error(piece.name + ' needs missing Mage joint ' + piece.skeleton.bones[src]?.name)
      }
      values[4 * i + j] = to ?? 0
    }
  }
  geometry.setAttribute('skinIndex', new BufferAttribute(values, 4))
  const mesh = new SkinnedMesh(geometry, piece.material)
  mesh.name = piece.name
  mesh.position.copy(anchor.position)
  mesh.quaternion.copy(anchor.quaternion)
  mesh.scale.copy(anchor.scale)
  mesh.bind(anchor.skeleton, anchor.bindMatrix)
  if (!anchor.parent) throw Error('Detached Mage body')
  anchor.parent.add(mesh)
  return mesh
}

function finish(mesh: MageMesh, tint: ColorRepresentation | undefined, cloth: Fabrics) {
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  const mat = (mesh.material = mesh.material.clone())
  const bare = mat.name === 'skin' || mat.name === 'netted_skin'
  if (bare) mat.color.multiply(skinTint)
  else if (tint && !mat.userData.fixedTrim) mat.color.multiply(new Color(tint))
  if (mat.transparent && mat.map && mat.opacity === 1) {
    mat.transparent = false
    mat.depthWrite = true
    mat.alphaTest = 0.5
  }
  if (mat.alphaTest > 0) mat.alphaToCoverage = true
  if (mat.metalness < 0.5) {
    mat.metalness = 0
    mat.metalnessMap = null
    mat.roughness = Math.max(0.86, mat.roughness)
  }
  if (mat.name === 'onyx_satin' && cloth.satin) {
    mat.map ??= cloth.satin.map
    mat.normalMap ??= cloth.satin.normalMap
    mat.roughnessMap ??= cloth.satin.roughnessMap
    mat.normalScale.copy(cloth.satin.normalScale)
  }
  if (mat.name === 'netted_skin' && cloth.hose) {
    mat.normalMap ??= cloth.hose.normalMap
    mat.roughnessMap ??= cloth.hose.roughnessMap
    mat.normalScale.copy(cloth.hose.normalScale)
    const diamond = mat.map
    mat.map = cloth.hose.map
    if (!diamond) throw Error('Missing Mage stocking pattern')
    diamond.anisotropy = 16
    mat.userData.extraTextures = [diamond]
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDiamond = { value: diamond }
      shader.fragmentShader =
        'uniform sampler2D uDiamond;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          [
            '#include <map_fragment>',
            '#ifdef USE_MAP',
            'diffuseColor.rgb *= texture2D(uDiamond,vMapUv).rgb;',
            'vec2 netStep = fwidth(vMapUv);',
            'float lostNet = smoothstep(.10,.36,max(netStep.x,netStep.y));',
            'vec3 netGrey = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))*vec3(.9,.9,1.08);',
            'diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,netGrey,.42)*.54,lostNet);',
            '#endif',
          ].join('\n'),
        )
    }
    mat.customProgramCacheKey = () => 'mage-net'
  }
  mageLight(mat)
  stormSilk(mesh, cloth)
  for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) {
    if (tex) tex.anisotropy = 16
  }
}

function materialTextures(material: Material): Texture[] {
  const out = Object.values(material).filter((value): value is Texture => value instanceof Texture)
  const extra: unknown = material.userData.extraTextures
  if (Array.isArray(extra)) for (const value of extra) if (value instanceof Texture) out.push(value)
  return out
}

function disposeUnused(roots: (Object3D | undefined)[], kept: MageMesh[]): void {
  const used = new Set<BufferGeometry | Material | Texture>()
  const usedImages = new Set<unknown>()
  for (const mesh of kept) {
    used.add(mesh.geometry)
    used.add(mesh.material)
    for (const tex of materialTextures(mesh.material)) {
      used.add(tex)
      usedImages.add(tex.image)
    }
  }
  const stale = new Set<{ dispose(): void }>()
  for (const root of roots) {
    root?.traverse((node) => {
      if (!(node instanceof Mesh)) return
      if (node.geometry instanceof BufferGeometry && !used.has(node.geometry)) stale.add(node.geometry)
      for (const material of [node.material].flat()) {
        if (!(material instanceof Material)) continue
        if (!used.has(material)) stale.add(material)
        for (const tex of materialTextures(material)) if (!used.has(tex)) stale.add(tex)
      }
    })
  }
  const closed = new Set<ImageBitmap>()
  for (const resource of stale) {
    if (resource instanceof Texture) {
      if (usedImages.has(resource.image)) resource.dispose()
      else disposeTexture(resource, closed)
    } else resource.dispose()
  }
}

export async function loadMage(load: (path: string) => Promise<Pick<GLTF, 'scene'>>): Promise<Mage> {
  const [base, ...wardrobe] = await Promise.all(magePaths.map((path) => load(path)))
  const scene = cloneSkinned(base.scene)
  const meshes: MageMesh[] = [],
    bones = new Map<string, Bone>(),
    cloth: Fabrics = {}
  const hood = scene.getObjectByName('hair_hood')
  hood?.removeFromParent()
  scene.traverse((node) => {
    if (isBone(node)) bones.set(node.name, node)
    if (isMageMesh(node)) meshes.push(node)
  })
  const anchor = meshes.find((m) => m.name.startsWith('body'))
  if (!anchor) throw new Error('Dawn Mage has no skinned body')
  const index = new Map(anchor.skeleton.bones.map((bone, i) => [bone.name, i]))
  for (const { scene: root } of wardrobe) {
    root.traverse((node) => {
      if (node instanceof Mesh && node.material instanceof MeshStandardMaterial && node.material.name)
        cloth[node.material.name] = node.material
    })
  }
  for (const node of meshes) {
    if (node.name === 'hair' || node.name === 'hair_crown') {
      const collar = node.morphTargetDictionary?.MageHairCollar
      if (collar === undefined || !node.morphTargetInfluences) throw new Error('Missing collar morph on ' + node.name)
      node.morphTargetInfluences.fill(0)
      node.morphTargetInfluences[collar] = 1
    }
    finish(node, undefined, cloth)
  }
  wardrobe.forEach(({ scene: root }, i) => {
    const selected = Object.values(outfits)[i]
    const pending = new Set(Object.keys(selected))
    root.traverse((node) => {
      if (!isMageMesh(node)) return
      const key = Object.hasOwn(selected, node.name) ? node.name : node.parent?.name
      if (!key || !Object.hasOwn(selected, key)) return
      pending.delete(key)
      const [region, tint] = selected[key]
      const mesh = fit(node, anchor, index)
      mesh.userData.region = region
      mesh.userData.garment = key
      finish(mesh, tint, cloth)
      meshes.push(mesh)
    })
    if (pending.size) throw new Error('Missing Mage pieces ' + [...pending].join(', '))
  })
  disposeUnused([hood, ...wardrobe.map(({ scene: root }) => root)], meshes)
  dawnPin(bones.get('DEF-spine006'))
  scene.updateMatrixWorld(true)
  return { scene, bones, meshes, skeleton: anchor.skeleton }
}
