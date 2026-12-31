// Where a body comes near the floor it takes the light away: soft shade from balls along its limbs, dark where a foot stands or a back lies, gone when it leaves the ground.
// One flat piece on the floor that darkens what is already drawn there.
import * as THREE from 'three'
import { jointOf } from '../../anim/mocap/joints.js'
import { quiet } from '../shared/quiet.js'
import { mad, mix3, sub } from '../../math.js'

// from joint, to joint, how far on the way (over 1: beyond it), radius in metres
const BALLS = ['R', 'L'].flatMap((s) => [['foot' + s, 'toe' + s, .10, .050], ['foot' + s, 'toe' + s, .60, .046], ['foot' + s, 'toe' + s, 1, .044], ['foot' + s, 'toe' + s, 1.4, .034], ['shin' + s, 'foot' + s, .5, .055], ['shin' + s, 'foot' + s, 0, .062], ['thigh' + s, 'shin' + s, .5, .085], ['fore' + s, 'hand' + s, 0, .045], ['fore' + s, 'hand' + s, 1.2, .045]])
  .concat([['root', 'root', 0, .15], ['root', 'chest', .55, .14], ['chest', 'chest', 0, .16], ['chest', 'neck', .8, .13], ['neck', 'head', 1.6, .11]])

export class Ground {
  constructor(body) {
    this.body = body; const at = (n) => body.actor.index.get(jointOf(n)); this.root = at('root'); this.list = BALLS.map(([a, b, k, r]) => [at(a), at(b), k, r]).filter(([a, b]) => a !== undefined && b !== undefined); this.u = { uBall: { value: this.list.map(() => new THREE.Vector4()) }, uDark: { value: .92 } }
    const m = new THREE.ShaderMaterial({
      name: 'ground', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: this.u,
      vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // a ball of radius r at height h hides r * r * h / distance^3 of the sky from a place on the floor
      fragmentShader: `uniform vec4 uBall[${this.list.length}]; uniform float uDark; uniform vec2 uMid; varying vec3 at;
void main() { float open = 1.; for (int i = 0; i < ${this.list.length}; i++) { vec4 b = uBall[i]; float h = max(b.y, b.w); vec2 d = at.xz + uMid - b.xz; float q = dot(d, d) + h * h; open *= 1. - .96 * clamp(b.w * b.w * h / (q * sqrt(q)), 0., 1.); } vec2 e = abs(at.xz) / vec2(1.5, 1.); open = mix(1., open * open, 1. - smoothstep(.7, 1., max(e.x, e.y)));          // squared: the light that comes back from the body is missing too, and a foot stands heavier
  gl_FragColor = vec4(vec3(mix(1., open, uDark)), 1.); }`,
    }); this.u.uMid = { value: new THREE.Vector2() }
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 2).rotateX(-Math.PI / 2), m); this.mesh.name = 'ground'; this.mesh.frustumCulled = false; this.mesh.layers.set(3); this.mesh.renderOrder = -1; quiet(this.mesh); body.group.add(this.mesh)
  }
  update() {
    const { P, group } = this.body, y = group.position.y - (group.userData.floor || 0), mid = P[this.root]; let low = 9
    this.list.forEach(([a, b, k, r], i) => { const p = a === b ? P[a] : k <= 1 ? mix3(P[a], P[b], k) : mad(P[a], sub(P[b], P[a]), k); this.u.uBall.value[i].set(p[0], p[1] + y, p[2], r); low = Math.min(low, p[1] + y - r) })
    this.u.uMid.value.set(mid[0], mid[2]); this.mesh.position.set(mid[0], .004 - y, mid[2]); this.mesh.visible = low < .9
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
