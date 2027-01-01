import { isSkinnedMesh } from '../geometry.ts'
import type { DepthTexture, Object3D } from 'three'
import type { Group, Matrix4, PerspectiveCamera, Scene, ShaderMaterial, WebGLRenderTarget } from 'three'
import * as THREE from 'three'

const SKIN = {
  vertexShader: `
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
}`,
  fragmentShader: `
uniform highp sampler2D tDepth; uniform vec2 uNear; varying vec4 vNow, vOld;
void main() {
  float z = texture2D(tDepth, vNow.xy / vNow.w * .5 + .5).x; if (uNear.x * uNear.y / mix(uNear.y, uNear.x, z) < vNow.w - .05) discard;
  gl_FragColor = vec4((vNow.xy / vNow.w - vOld.xy / max(vOld.w, .01)) * .5, vNow.w, 1.);
}`,
}
const FULL = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const ROOM = `
precision highp float; in vec2 vUv; out vec4 o; uniform highp sampler2D tDepth; uniform mat4 uBack, uWasView; uniform vec2 uNear;
void main() { float z = texture(tDepth, vUv).x; vec4 p = uBack * vec4(vec3(vUv, z) * 2. - 1., 1.); vec4 q = uWasView * vec4(p.xyz / p.w, 1.); o = vec4(vUv - (q.xy / max(q.w, .01) * .5 + .5), uNear.x * uNear.y / mix(uNear.y, uNear.x, z), 0.); }`
const TILE = `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uPix; uniform int uN;
void main() { ivec2 a = ivec2(gl_FragCoord.xy) * uN, s = textureSize(tSrc, 0) - 1; vec2 m = vec2(0.); float l = -1.; for (int y = 0; y < uN; y += 2) for (int x = 0; x < uN; x += 2) { vec2 v = texelFetch(tSrc, min(a + ivec2(x, y), s), 0).xy; float d = dot(v * uPix, v * uPix); if (d > l) { l = d; m = v; } } o = vec4(m, 0., 1.); }`
const AROUND = `
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uPix;
void main() { ivec2 a = ivec2(gl_FragCoord.xy), s = textureSize(tSrc, 0) - 1; vec2 m = vec2(0.); float l = -1.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 v = texelFetch(tSrc, clamp(a + ivec2(x, y), ivec2(0), s), 0).xy; float d = dot(v * uPix, v * uPix); if (d > l) { l = d; m = v; } } o = vec4(m, 0., 1.); }`

interface Part {
  m: THREE.SkinnedMesh
  model: Matrix4
  old: THREE.DataTexture | null
  release(): void
}
interface Actor {
  group: Group
  list: Part[]
}
interface Thing {
  model: Matrix4
  drawn?: boolean
}
type Draw = (shader: ShaderMaterial, target: WebGLRenderTarget) => void
export interface MotionRenderer {
  autoClear: boolean
  setRenderTarget(target: WebGLRenderTarget): void
  clear(): void
  render(scene: Scene, cam: PerspectiveCamera): void
}
export class Motion {
  get tracked(): number {
    return this.things.size
  }
  declare private readonly gl: MotionRenderer
  private actors: Actor[] = []
  private readonly things = new Map<Object3D, Thing>()
  private readonly pix = new THREE.Vector2()
  private readonly near = new THREE.Vector2()
  private readonly inverse = new THREE.Matrix4()
  declare was: Matrix4
  declare vp: Matrix4
  declare fresh: boolean
  declare skin: ShaderMaterial
  declare room: ShaderMaterial
  declare tile: ShaderMaterial
  declare around: ShaderMaterial
  declare map: WebGLRenderTarget
  declare tiles: WebGLRenderTarget[]
  declare stand: Scene
  constructor(gl: MotionRenderer) {
    this.gl = gl
    this.was = new THREE.Matrix4()
    this.vp = new THREE.Matrix4()
    this.fresh = true
    this.skin = new THREE.ShaderMaterial({
      ...SKIN,
      side: THREE.DoubleSide,
      uniforms: { uWasView: { value: this.was }, uWasModel: { value: new THREE.Matrix4() }, tWas: { value: null } },
    })
    const mat = (f: string, u: Record<string, { value: unknown }>) =>
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: FULL,
        fragmentShader: f,
        uniforms: u,
        depthTest: false,
        depthWrite: false,
      })
    this.room = mat(ROOM, {
      tDepth: { value: null },
      uBack: { value: this.inverse },
      uWasView: { value: this.was },
      uNear: { value: this.near },
    })
    this.skin.uniforms.tDepth = this.room.uniforms.tDepth
    this.skin.uniforms.uNear = this.room.uniforms.uNear
    this.tile = mat(TILE, { tSrc: { value: null }, uPix: { value: this.pix }, uN: { value: 16 } })
    this.around = mat(AROUND, { tSrc: { value: null }, uPix: { value: this.pix } })
    const o: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
    }
    this.map = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: true })
    this.tiles = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }))
    this.skin.onBeforeRender = (_renderer, _scene, _cam, _geometry, m) => {
      if (m instanceof THREE.SkinnedMesh) return
      let a = this.things.get(m)
      if (!a || a.model.determinant() * m.matrixWorld.determinant() < 0)
        this.things.set(m, (a = { model: m.matrixWorld.clone() }))
      a.drawn = true
      this.skin.uniforms.uWasModel.value = a.model
      this.skin.uniformsNeedUpdate = true
    }
    this.stand = new THREE.Scene()
    this.stand.overrideMaterial = this.skin
    this.stand.matrixWorldAutoUpdate = false
  }
  size(w: number, h: number): void {
    const a = Math.ceil(w / 2),
      b = Math.ceil(h / 2)
    this.map.setSize(a, b)
    for (const t of this.tiles) t.setSize(Math.ceil(a / 16), Math.ceil(b / 16))
    this.pix.set(w, h)
  }
  add(group: Group): void {
    if (this.actors.some((a) => a.group === group)) return
    const list: Part[] = []
    group.traverse((m) => {
      if (!isSkinnedMesh(m) || m.userData.noBlur) return
      const previous = Object.getOwnPropertyDescriptor(m, 'onBeforeRender'),
        before = m.onBeforeRender.bind(m)
      const part: Part = {
        m,
        model: new THREE.Matrix4(),
        old: null,
        release() {
          if (m.onBeforeRender === capture) {
            if (previous) Object.defineProperty(m, 'onBeforeRender', previous)
            else Reflect.deleteProperty(m, 'onBeforeRender')
          }
          part.old?.dispose()
        },
      }
      const capture: Object3D['onBeforeRender'] = (...args) => {
        if (args[4] === this.skin) {
          this.skin.uniforms.uWasModel.value = part.model
          this.skin.uniforms.tWas.value = part.old
          this.skin.uniformsNeedUpdate = true
        } else before(...args)
      }
      m.onBeforeRender = capture
      list.push(part)
    })
    this.actors.push({ group, list })
  }
  drop(group: Group): void {
    const index = this.actors.findIndex((actor) => actor.group === group)
    if (index < 0) return
    const [actor] = this.actors.splice(index, 1)
    for (const part of actor.list) part.release()
  }
  cut(): void {
    this.fresh = true
  }
  draw(cam: PerspectiveCamera, depth: DepthTexture | null, full: Draw): void {
    const gl = this.gl,
      clear = gl.autoClear
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    if (this.fresh) {
      this.was.copy(this.vp)
      this.things.clear()
    }
    for (const { list } of this.actors)
      for (const a of list) {
        const s = a.m.skeleton
        if (!s.boneTexture) continue
        if (!a.old || a.old.image.width !== s.boneTexture.image.width) {
          a.old?.dispose()
          a.old = new THREE.DataTexture(
            s.boneTexture.image.data.slice(),
            s.boneTexture.image.width,
            s.boneTexture.image.height,
            THREE.RGBAFormat,
            THREE.FloatType,
          )
          a.old.needsUpdate = true
          a.model.copy(a.m.matrixWorld)
        }
        if (this.fresh || a.model.determinant() * a.m.matrixWorld.determinant() < 0) {
          a.old.image.data.set(s.boneMatrices)
          a.old.needsUpdate = true
          a.model.copy(a.m.matrixWorld)
        }
      }
    const u = this.room.uniforms
    u.tDepth.value = depth
    this.inverse.copy(this.vp).invert()
    this.near.set(cam.near, cam.far)
    const mask = cam.layers.mask
    gl.autoClear = false
    try {
      gl.setRenderTarget(this.map)
      gl.clear()
      full(this.room, this.map)
      for (const { group } of this.actors) if (group.visible) this.stand.children.push(group)
      gl.setRenderTarget(this.map)
      gl.render(this.stand, cam)
      this.tile.uniforms.tSrc.value = this.map.texture
      full(this.tile, this.tiles[0])
      this.around.uniforms.tSrc.value = this.tiles[0].texture
      full(this.around, this.tiles[1])
    } finally {
      this.stand.children.length = 0
      cam.layers.mask = mask
      gl.autoClear = clear
    }
    for (const { list } of this.actors)
      for (const a of list)
        if (a.old) {
          a.old.image.data.set(a.m.skeleton.boneMatrices)
          a.old.needsUpdate = true
          a.model.copy(a.m.matrixWorld)
        }
    for (const [m, a] of this.things)
      if (a.drawn) {
        a.drawn = false
        a.model.copy(m.matrixWorld)
      } else this.things.delete(m)
    this.was.copy(this.vp)
    this.fresh = false
  }
  dispose(): void {
    this.things.clear()
    this.map.dispose()
    for (const t of this.tiles) t.dispose()
    for (const m of [this.skin, this.room, this.tile, this.around]) m.dispose()
    for (const { list } of this.actors) for (const a of list) a.release()
    this.actors.length = 0
  }
}
