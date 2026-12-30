// The Lost Storm, f78a9a59c. Load the hero and her modular clothing in
// exactly the same bind space as src/render/{wearables,character-loader}.ts.
import {BufferAttribute, Color, SkinnedMesh} from 'three'
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js'
import {stormSilk,dawnPin} from './wardrobe/stormSilk.js'
import {mageLight} from './wardrobe/mageLight.js'

// data/base-layers.json, data/wearables.json and data/items.json.
// Stalker's Leggings supply the fitted shorts and closed-shoe fishnets.
// Only the pumps and their feet come from the separate uniform wardrobe.
const outfits = {
  default: {
    Mage_Halter: ['chest'],
    Mage_Sleeves: ['arms'],
    Mage_Gloves: ['hands']
  },
  fishnets: {
    Mage_Net_Shorts_Satin: ['legs', '#5d5068'],
    Mage_Fishnets: ['stockings']
  },
  uniforms: {
    Mage_Uniform_Bare_Legs: ['feet'],
    Mage_Uniform_Maid_Heels: ['feet', '#16151b'],
    Mage_Uniform_Maid_Heels_Bow: ['feet', '#426af0'],
    Mage_Uniform_Maid_Heels_Button: ['feet', '#f6b956']
  }
}
export const magePaths = ['dawn-mage', ...Object.keys(outfits)].map(f => 'mage/' + f + '.glb')
const skinTint = new Color('#edd0ba')

// Cloning an outfit's skeleton separately would let it lag behind the body.
// Translate its local joint table once and share the actual hero skeleton.
function fit(piece, anchor, index) {
  const geometry = piece.geometry.clone()
  const joints = geometry.getAttribute('skinIndex'), weights = geometry.getAttribute('skinWeight')
  const remap = piece.skeleton.bones.map(b => index.get(b.name))
  const values = new Uint16Array(joints.count * 4)
  for (let i=0; i<joints.count; ++i) {
    for (let j=0; j<4; ++j) {
      const src = joints.getComponent(i,j), to = remap[src]
      if (to === undefined && weights.getComponent(i,j)>0) {
        throw new Error(piece.name + ' needs missing Mage joint ' + piece.skeleton.bones[src]?.name)
      }
      values[4*i+j] = to ?? 0
    }
  }
  geometry.setAttribute('skinIndex', new BufferAttribute(values,4))
  const mesh = new SkinnedMesh(geometry,piece.material)
  mesh.name = piece.name
  mesh.position.copy(anchor.position)
  mesh.quaternion.copy(anchor.quaternion)
  mesh.scale.copy(anchor.scale)
  mesh.bind(anchor.skeleton, anchor.bindMatrix)
  anchor.parent.add(mesh)
  return mesh
}

// Preserve the starter's original copper hair, eyes and face textures.
// Mirror the native character loader's fitted skin tint and gilt trim rules.
function finish(mesh, tint, cloth) {
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  const mat = mesh.material = mesh.material.clone()
  const bare = mat.name === 'skin' || mat.name === 'netted_skin'
  if (bare) mat.color.multiply(skinTint)
  else if (tint && !mat.userData.fixedTrim) mat.color.multiply(new Color(tint))
  if (mat.transparent && mat.map && mat.opacity===1) {
    mat.transparent = false
    mat.depthWrite = true
    mat.alphaTest = .5
  }
  if (mat.alphaTest > 0) mat.alphaToCoverage = true
  if (mat.metalness < .5) {
    mat.metalness = 0
    mat.metalnessMap = null
    mat.roughness = Math.max(.86, mat.roughness)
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
    // The knit carries the base colour. Keep the original repeating
    // diamond mask as a detail layer, in the same UV space.
    const diamond = mat.map
    mat.map = cloth.hose.map
    diamond.anisotropy = 16
    // The source shadeFarNet softens the high-frequency lattice when distant.
    mat.onBeforeCompile = shader => {
      shader.uniforms.uDiamond = {value:diamond}
      shader.fragmentShader = 'uniform sampler2D uDiamond;\n'+shader.fragmentShader.replace('#include <map_fragment>', [
        '#include <map_fragment>', '#ifdef USE_MAP',
        'diffuseColor.rgb *= texture2D(uDiamond,vMapUv).rgb;',
        'vec2 netStep = fwidth(vMapUv);',
        'float lostNet = smoothstep(.10,.36,max(netStep.x,netStep.y));',
        'vec3 netGrey = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))*vec3(.9,.9,1.08);',
        'diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,netGrey,.42)*.54,lostNet);',
        '#endif'
      ].join('\n'))
    }
    mat.customProgramCacheKey = () => 'mage-net'
  }
  mageLight(mat)
  stormSilk(mesh,cloth)
  for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) {
    if (tex) tex.anisotropy = 16
  }
}

export async function loadMage(load) {
  const [base,...wardrobe] = await Promise.all(magePaths.map(path => load(path)))
  const scene = cloneSkinned(base.scene)
  const meshes = [], bones = new Map(), cloth = {}
  // The helmet lining is an alternate fringe. Keep only the open style.
  scene.getObjectByName('hair_hood')?.removeFromParent()
  scene.traverse(node => {
    if (node.isBone) bones.set(node.name, node)
    if (node.isSkinnedMesh) meshes.push(node)
  })
  const anchor = meshes.find(m => m.name.startsWith('body'))
  if (!anchor) throw new Error('Dawn Mage has no skinned body')
  const index = new Map(anchor.skeleton.bones.map((bone,i) => [bone.name,i]))
  for (const {scene: root} of wardrobe) {
    root.traverse(node => {
      if (node.isMesh && node.material.name) cloth[node.material.name] = node.material
    })
  }
  for (const node of meshes) {
    if (node.name === 'hair' || node.name === 'hair_crown') {
      const collar = node.morphTargetDictionary?.MageHairCollar
      if (collar === undefined) throw new Error('Missing collar morph on '+node.name)
      node.morphTargetInfluences.fill(0)
      node.morphTargetInfluences[collar] = 1
    }
    finish(node,null,cloth)
  }
  // Preserve authored primitive names and every material on multi-part garments.
  wardrobe.forEach(({scene: root},i) => {
    const selected = Object.values(outfits)[i]
    const pending = new Set(Object.keys(selected))
    root.traverse(node => {
      if (!node.isSkinnedMesh) return
      const key = Object.hasOwn(selected,node.name) ? node.name : node.parent?.name
      if (!Object.hasOwn(selected,key)) return
      pending.delete(key)
      const [region,tint] = selected[key]
      const mesh = fit(node,anchor,index)
      mesh.userData.region = region
      mesh.userData.garment = key
      finish(mesh,tint,cloth)
      meshes.push(mesh)
    })
    if (pending.size) throw new Error('Missing Mage pieces '+ [...pending].join(', '))
  })
  dawnPin(bones.get('DEF-spine006'))
  scene.updateMatrixWorld(true)
  return {scene,bones,meshes,skeleton:anchor.skeleton}
}
