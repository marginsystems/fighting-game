import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {loadMage} from './mageWardrobe.js'
import {mageRig} from './mageRig.js'
import {createMageFace} from './wardrobe/mage-face.ts'
import {strikes, punchOf, raise} from './blow.js'
import {shrink, sizeOf, smallPictures} from './small.js'

const probes = /* glsl */`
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
    // The point lights already provide directional highlights. Only add
    // soft local scatter here, so the skin and fabric retain their detail.
    result += uFlashCol[i] * .054 * w * w / (.14 + r * r);
  }
  return result;
}`

const shown=({field,steel})=>({...field.uniforms,uFlashAt:steel.shared.uFlashAt,uFlashCol:steel.shared.uFlashCol})
// lit: the light of the arena she stands in, { field, steel }. worn: the numbers of every shader that reads it, so another arena can be put in (light() below)
function addLight(lit,worn,mat){
  const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.envMapIntensity=.54
  mat.customProgramCacheKey=()=>key+'-dawn-foundry'
  mat.onBeforeCompile=(shader,renderer)=>{
    compile.call(mat,shader,renderer)
    Object.assign(shader.uniforms,shown(lit))
    worn.add(shader.uniforms)
    shader.vertexShader='varying vec3 pointWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n pointWorld=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader=probes+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += .64*diffuseColor.rgb*(1.-metalnessFactor)*probeLight(normalize(normal*mat3(viewMatrix)));\n#include <opaque_fragment>')
  }
}

// What small.js could not know before unpacking, or could not do in an old browser
async function lighten(meshes) {
  // A picture that several parts share gets the size of the one that needs most
  const all = new Map()
  for (const mesh of meshes) {
    const m = mesh.material, most = sizeOf(mesh.name + ' ' + m.name, m.alphaTest > 0)
    for (const t of Object.values(m)) {
      if (!t?.isTexture || !t.source?.data?.width) continue
      const own = all.get(t.source) || {most: 0, textures: new Set()}
      own.most = Math.max(own.most, most); own.textures.add(t); all.set(t.source, own)
    }
  }
  for (const [source, {most, textures}] of all) {
    if (source.data.width <= most) continue
    source.data = await shrink(source.data, most)
    for (const t of textures) t.needsUpdate = true
  }
}

// Byte buffers are cached by cast.js. Each seat owns a fresh skeleton,
// textures, expression channels and secondary motion, even in mirror matches.
export async function createDawn(stage, read, light = false) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  if (light && globalThis.createImageBitmap) loader.register(smallPictures)
  const mage = await loadMage(async path => loader.parseAsync(await read(path), ''))
  const {scene, meshes} = mage
  if (light) await lighten(meshes)
  const rig = mageRig(mage), {group, actor, where, reset, jolt} = rig
  const face = createMageFace(scene)
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const cloth = new Map(), materials = new Set(), lit = stage && {field: stage.field, steel: stage.steel}, worn = new Set()
  for (const mesh of meshes) {
    const m = mesh.material
    if (materials.has(m)) continue
    if (stage) addLight(lit, worn, m)
    materials.add(m)
    if (['outfit','dawn_inlay','onyx_satin'].includes(m.name) ||
        (mesh.userData.garment === 'Mage_Halter' && m.name === 'skin')) cloth.set(m, m.color.clone())
  }
  let flinch = 0
  actor.body = {
    group, meshes, where, who: 'ranger',
    // one picture: solve the pose, stand at a place, let the blow end on the other body, then hair, cloth and shadow
    shape: rig.pose, put: rig.put, land: rig.land, meet: rig.meet, setPose: rig.finish, lane: rig.setLane,
    jolt(how, power, way, side) { jolt.hit(how, power, way, side) },
    mirror(on) {
      for (const [m, c] of cloth) {
        m.color.copy(c)
        if (on) m.color.setRGB(c.b * 1.35, c.g * .44, c.r * .61)
      }
    },
    reset() { reset(); flinch = 0 },
    hurt({power}) { flinch = Math.max(flinch, .08 + power * .18) },
    update(dt, real) {
      flinch = Math.max(0, flinch - real)
      face.step(real, !!reduced?.matches, flinch > 0 || actor.clip !== 'idle')
    },
    // the arena around her has changed
    light({field, steel}) {
      if (!lit || !field || field === lit.field) return
      Object.assign(lit, {field, steel})
      for (const u of worn) Object.assign(u, shown(lit))
    },
    dispose() {
      const resources = new Set()
      group.traverse(node => {
        if (!node.isMesh) return
        resources.add(node.geometry)
        if (node.skeleton) resources.add(node.skeleton)
        resources.add(node.material)
        for (const t of Object.values(node.material)) if (t?.isTexture) resources.add(t)
      })
      for (const r of resources) r.dispose()
      group.removeFromParent()
    }
  }
  actor.bone = where
  actor.balls = rig.balls
  actor.tape = rig.tape
  actor.strikes = f => strikes(f, actor.anim.clips[f.def?.motion])
  // her body at the moment of contact, with the fist already as high as the place it is meant for
  actor.ghost = () => rig.ghost
  actor.raise = raise
  // a clean blow goes to the body behind the arms, a blocked one ends on them
  actor.through = (f, o) => !!punchOf(f) && o.state !== 'guard' && f.landed !== 'block'
  return actor
}
