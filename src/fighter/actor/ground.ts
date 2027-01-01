import type { Vec3 } from '../../math.ts'
import * as THREE from 'three'
import { jointOf } from '../../anim/mocap/joints.ts'
import { quiet } from '../shared/quiet.ts'
import { mad, mix3, sub } from '../../math.ts'

interface ShadowBody {
  group: THREE.Group
  P: Vec3[]
  actor: { index: Pick<Map<string, number>, 'get'> }
}

type Ball<T> = [from: T, to: T, along: number, radius: number]

const BALLS: Ball<string>[] = ['R', 'L']
  .flatMap((s): Ball<string>[] => [
    ['foot' + s, 'toe' + s, 0.1, 0.05],
    ['foot' + s, 'toe' + s, 0.6, 0.046],
    ['foot' + s, 'toe' + s, 1, 0.044],
    ['foot' + s, 'toe' + s, 1.4, 0.034],
    ['shin' + s, 'foot' + s, 0.5, 0.055],
    ['shin' + s, 'foot' + s, 0, 0.062],
    ['thigh' + s, 'shin' + s, 0.5, 0.085],
    ['fore' + s, 'hand' + s, 0, 0.045],
    ['fore' + s, 'hand' + s, 1.2, 0.045],
  ])
  .concat([
    ['root', 'root', 0, 0.15],
    ['root', 'chest', 0.55, 0.14],
    ['chest', 'chest', 0, 0.16],
    ['chest', 'neck', 0.8, 0.13],
    ['neck', 'head', 1.6, 0.11],
  ])

type GroundUniforms = {
  uBall: THREE.IUniform<THREE.Vector4[]>
  uDark: THREE.IUniform<number>
  uMid: THREE.IUniform<THREE.Vector2>
}

export class Ground {
  declare readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  declare readonly body: ShadowBody
  declare readonly root: number
  declare readonly list: Ball<number>[]
  declare readonly u: GroundUniforms
  constructor(body: ShadowBody) {
    this.body = body
    const at = (name: string) => body.actor.index.get(jointOf(name))
    const root = at('root')
    if (root === undefined) throw new Error('Missing root joint for ground shadow')
    this.root = root
    this.list = []
    for (const [a, b, k, r] of BALLS) {
      const from = at(a),
        to = at(b)
      if (from !== undefined && to !== undefined) this.list.push([from, to, k, r])
    }
    this.u = {
      uBall: { value: this.list.map(() => new THREE.Vector4()) },
      uDark: { value: 0.92 },
      uMid: { value: new THREE.Vector2() },
    }
    const m = new THREE.ShaderMaterial({
      name: 'ground',
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.ZeroFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: this.u,
      vertexShader:
        'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec4 uBall[${this.list.length}]; uniform float uDark; uniform vec2 uMid; varying vec3 at;
void main() { float open = 1.; for (int i = 0; i < ${this.list.length}; i++) { vec4 b = uBall[i]; float h = max(b.y, b.w); vec2 d = at.xz + uMid - b.xz; float q = dot(d, d) + h * h; open *= 1. - .96 * clamp(b.w * b.w * h / (q * sqrt(q)), 0., 1.); } vec2 e = abs(at.xz) / vec2(1.5, 1.); open = mix(1., open * open, 1. - smoothstep(.7, 1., max(e.x, e.y)));
  gl_FragColor = vec4(vec3(mix(1., open, uDark)), 1.); }`,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 2).rotateX(-Math.PI / 2), m)
    this.mesh.name = 'ground'
    this.mesh.frustumCulled = false
    this.mesh.layers.set(3)
    this.mesh.renderOrder = -1
    quiet(this.mesh)
    body.group.add(this.mesh)
  }
  update(): void {
    const { P, group } = this.body,
      floor: unknown = group.userData.floor,
      y = group.position.y - (typeof floor === 'number' ? floor : 0),
      mid = P[this.root]
    let low = 9
    this.list.forEach(([a, b, k, r], i) => {
      const p = a === b ? P[a] : k <= 1 ? mix3(P[a], P[b], k) : mad(P[a], sub(P[b], P[a]), k)
      this.u.uBall.value[i].set(p[0], p[1] + y, p[2], r)
      low = Math.min(low, p[1] + y - r)
    })
    this.u.uMid.value.set(mid[0], mid[2])
    this.mesh.position.set(mid[0], 0.004 - y, mid[2])
    this.mesh.visible = low < 0.9
  }
  dispose(): void {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
