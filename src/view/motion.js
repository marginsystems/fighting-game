// How far everything moved since the last picture, for the blur of fast limbs. Red and green: way on the screen, blue: distance.
import * as THREE from 'three'

const SKIN = { vertexShader: /* glsl */`
#include <common>
#include <skinning_pars_vertex>
uniform mat4 uWasView, uWasModel; uniform highp sampler2D tWas; varying vec4 vNow, vOld;
#ifdef USE_SKINNING
mat4 was(const in float i) { int s = textureSize(tWas, 0).x, j = int(i) * 4, x = j % s, y = j / s; return mat4(texelFetch(tWas, ivec2(x, y), 0), texelFetch(tWas, ivec2(x + 1, y), 0), texelFetch(tWas, ivec2(x + 2, y), 0), texelFetch(tWas, ivec2(x + 3, y), 0)); }
#endif
void main() {
  vec4 now = vec4(position, 1.), old = now;
  #ifdef USE_SKINNING
  vec4 b = bindMatrix * now; now = vec4(0.); old = vec4(0.);
  for (int k = 0; k < 4; k++) { float w = skinWeight[k]; if (w > 0.) { now += getBoneMatrix(skinIndex[k]) * b * w; old += was(skinIndex[k]) * b * w; } }
  now = bindMatrixInverse * now; old = bindMatrixInverse * old;
  #endif
  vNow = projectionMatrix * modelViewMatrix * now; vOld = uWasView * uWasModel * old; gl_Position = vNow;
}`, fragmentShader: /* glsl */`
uniform highp sampler2D tDepth; uniform vec2 uNear; varying vec4 vNow, vOld;
void main() {
  // what flies in front of a body does not get the movement of the body: a spark stays a spark
  float z = texture2D(tDepth, vNow.xy / vNow.w * .5 + .5).x; if (uNear.x * uNear.y / mix(uNear.y, uNear.x, z) < vNow.w - .05) discard;
  gl_FragColor = vec4((vNow.xy / vNow.w - vOld.xy / max(vOld.w, .01)) * .5, vNow.w, 1.);
}` }
const FULL = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const ROOM = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform highp sampler2D tDepth; uniform mat4 uBack, uWasView; uniform vec2 uNear;
void main() { float z = texture(tDepth, vUv).x; vec4 p = uBack * vec4(vec3(vUv, z) * 2. - 1., 1.); vec4 q = uWasView * vec4(p.xyz / p.w, 1.); o = vec4(vUv - (q.xy / max(q.w, .01) * .5 + .5), uNear.x * uNear.y / mix(uNear.y, uNear.x, z), 0.); }`
// the longest way in each tile, then in the tiles around it
const TILE = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uPix; uniform int uN;
void main() { ivec2 a = ivec2(gl_FragCoord.xy) * uN, s = textureSize(tSrc, 0) - 1; vec2 m = vec2(0.); float l = -1.; for (int y = 0; y < uN; y += 2) for (int x = 0; x < uN; x += 2) { vec2 v = texelFetch(tSrc, min(a + ivec2(x, y), s), 0).xy; float d = dot(v * uPix, v * uPix); if (d > l) { l = d; m = v; } } o = vec4(m, 0., 1.); }`
const AROUND = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uPix;
void main() { ivec2 a = ivec2(gl_FragCoord.xy), s = textureSize(tSrc, 0) - 1; vec2 m = vec2(0.); float l = -1.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 v = texelFetch(tSrc, clamp(a + ivec2(x, y), ivec2(0), s), 0).xy; float d = dot(v * uPix, v * uPix); if (d > l) { l = d; m = v; } } o = vec4(m, 0., 1.); }`

export class Motion {
  constructor(gl) {
    this.gl = gl; this.actors = []; this.was = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.fresh = true
    this.skin = new THREE.ShaderMaterial({ ...SKIN, side: THREE.DoubleSide, uniforms: { uWasView: { value: this.was }, uWasModel: { value: new THREE.Matrix4() }, tWas: { value: null } } })
    const mat = (f, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false })
    this.room = mat(ROOM, { tDepth: { value: null }, uBack: { value: new THREE.Matrix4() }, uWasView: { value: this.was }, uNear: { value: new THREE.Vector2() } })
    this.skin.uniforms.tDepth = this.room.uniforms.tDepth; this.skin.uniforms.uNear = this.room.uniforms.uNear
    this.tile = mat(TILE, { tSrc: { value: null }, uPix: { value: new THREE.Vector2() }, uN: { value: 16 } }); this.around = mat(AROUND, { tSrc: { value: null }, uPix: { value: new THREE.Vector2() } })
    const o = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }; this.map = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: true }); this.tiles = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }))
    // What hangs on a body and has no joints, such as the knife in a fist: three.js asks this for every mesh right before it is drawn, whenever that mesh came. Without it the last place of another mesh stood here.
    // Only what was in the last picture as well has a way behind it. Everything else starts where it is, so nobody has to say when a thing comes or goes
    this.things = new Map(); this.skin.onBeforeRender = (r, scene, cam, geometry, m) => {
      if (m.isSkinnedMesh) return; let a = this.things.get(m); if (!a || a.model.determinant() * m.matrixWorld.determinant() < 0) this.things.set(m, a = { model: m.matrixWorld.clone() })
      a.drawn = true; this.skin.uniforms.uWasModel.value = a.model; this.skin.uniformsNeedUpdate = true
    }
    this.stand = new THREE.Scene(); this.stand.overrideMaterial = this.skin; this.stand.matrixWorldAutoUpdate = false
  }
  size(w, h) { const a = Math.ceil(w / 2), b = Math.ceil(h / 2); this.map.setSize(a, b); for (const t of this.tiles) t.setSize(Math.ceil(a / 16), Math.ceil(b / 16)); this.tile.uniforms.uPix.value.set(w, h); this.around.uniforms.uPix.value.set(w, h) }
  // group: everything whose own movement should blur
  add(group) {
    if (this.actors.some((a) => a.group === group)) return
    const list = []; group.traverse((m) => { if (!m.isSkinnedMesh || m.userData.noBlur) return; const a = { m, model: new THREE.Matrix4(), old: null, bones: null }, before = m.onBeforeRender; list.push(a)
      m.onBeforeRender = (...x) => { if (x[4] === this.skin) { this.skin.uniforms.uWasModel.value = a.model; this.skin.uniforms.tWas.value = a.old; this.skin.uniformsNeedUpdate = true } else before.apply(m, x) } }); this.actors.push({ group, list })
  }
  // a body that is taken away again
  drop(group) { this.actors = this.actors.filter((a) => a.group !== group || a.list.forEach((x) => x.old?.dispose())) }
  // the next picture has nothing to do with the last one
  cut() { this.fresh = true }
  draw(cam, depth, full) {
    const gl = this.gl, clear = gl.autoClear; this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.fresh) { this.was.copy(this.vp); this.things.clear() }
    for (const { list } of this.actors) for (const a of list) {
      const s = a.m.skeleton; if (!s.boneTexture) continue
      if (!a.old || a.old.image.width !== s.boneTexture.image.width) { a.old?.dispose(); a.old = new THREE.DataTexture(s.boneTexture.image.data.slice(), s.boneTexture.image.width, s.boneTexture.image.height, THREE.RGBAFormat, THREE.FloatType); a.old.needsUpdate = true; a.model.copy(a.m.matrixWorld) }
      if (this.fresh || a.model.determinant() * a.m.matrixWorld.determinant() < 0) { a.old.image.data.set(s.boneMatrices); a.old.needsUpdate = true; a.model.copy(a.m.matrixWorld) }
    }
    const u = this.room.uniforms; u.tDepth.value = depth; u.uBack.value.copy(this.vp).invert(); u.uNear.value.set(cam.near, cam.far); gl.autoClear = false; gl.setRenderTarget(this.map); gl.clear(); full(this.room, this.map)
    const mask = cam.layers.mask; for (const { group } of this.actors) if (group.visible) { const up = group.parent; this.stand.children.push(group); group.parent = up }
    gl.setRenderTarget(this.map); gl.render(this.stand, cam); this.stand.children.length = 0; cam.layers.mask = mask
    this.tile.uniforms.tSrc.value = this.map.texture; full(this.tile, this.tiles[0]); this.around.uniforms.tSrc.value = this.tiles[0].texture; full(this.around, this.tiles[1]); gl.autoClear = clear
    for (const { list } of this.actors) for (const a of list) if (a.old) { a.old.image.data.set(a.m.skeleton.boneMatrices); a.old.needsUpdate = true; a.model.copy(a.m.matrixWorld) }
    for (const [m, a] of this.things) if (a.drawn) { a.drawn = false; a.model.copy(m.matrixWorld) } else this.things.delete(m)
    this.was.copy(this.vp); this.fresh = false
  }
  dispose() { this.things.clear(); this.map.dispose(); for (const t of this.tiles) t.dispose(); for (const m of [this.skin, this.room, this.tile, this.around]) m.dispose(); for (const { list } of this.actors) for (const a of list) a.old?.dispose() }
}
