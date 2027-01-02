import type { Joints } from '../shared/joints.ts'
import type { Flesh } from '../shared/flesh.ts'
import type { Xray } from '../shared/xray.ts'
import type { Chapter } from '../shared/glsl.ts'
import type { SurfaceEffect } from '../shared/effects.ts'
import type { BufferGeometry } from 'three'
import { BufferAttribute, ShaderMaterial } from 'three'
import { CUTS } from '../shared/cuts.ts'
import { BONE, FLESH } from '../shared/xray_glsl.ts'
import { machineOf } from './grok-bones.ts'
import { unfold } from './grok-ring.ts'

const PICKS = ['x_HeadTop_End', 'x_LeftToe_End', 'x_RightToe_End']

const swap = (text: string, pairs: [string, string][]): string => pairs.reduce((t, [a, b]) => t.split(a).join(b), text)

const FRAME = swap(BONE.fragment, [
  ['vec3(.72, .605, .455), vec3(.50, .350, .205)', 'vec3(.95, .93, .90), vec3(.70, .66, .60)'],
  ['vec3(.70, .64, .54)', 'vec3(.30, .30, .31)'],
  ['vec3(.235, .034, .018)', 'vec3(.16, .15, .14)'],
  ['vec3(.80, .75, .64)', 'vec3(.75, .58, .30)'],
  ['vec3(.20, .030, .016), vec3(.40, .13, .07)', 'vec3(.10, .09, .08), vec3(.30, .22, .12)'],
  ['vec3(.74, .58, .40) : vec3(.80, .66, .48)', 'vec3(.85, .70, .45) : vec3(.85, .82, .78)'],
  ['(mix(.09, .30, max(tooth, soft)) + blood * .16)', '(.55 + blood * .1)'],
  ['vec3(.27, .085, .050)', 'vec3(.40, .34, .28)'],
  ['vec3(.50, .16, .10)', 'vec3(.45, .32, .18)'],
  ['holes = vTint.g', 'holes = 0., lamp = smoothstep(.5, .9, vTint.g)'],
  ['* (.62 - .34 * ao)', '* .14'],
  ['gl_FragColor = vec4(max(c, 0.), 1.);', 'gl_FragColor = vec4(max(c, 0.) + vec3(2.6, 1.55, .55) * lamp, 1.);'],
])
const WIRING = swap(FLESH.fragment, [
  ['vec3(.105, .012, .010), vec3(.365, .062, .040)', 'vec3(.05, .05, .052), vec3(.20, .19, .18)'],
  ['vec3(.47, .265, .190)', 'vec3(.85, .55, .20)'],
  ['c * vec3(.46, .34, .32)', 'c * .16 + vec3(.004, .005, .008)'],
  ['shine * (.07 + .34 * thread);', 'shine * (.07 + .34 * thread) + vec3(1., .6, .2) * sinew * .12;'],
])
const DRY: Chapter = { ...CUTS, end: (kind) => CUTS.end(kind).replace('float k = uSoak.w *', 'float k = 0. *') }

interface Machine {
  joints: Joints
  flesh: Pick<Flesh, 'muscles'>
  inside: Pick<Xray, 'build' | 'parts' | 'broken' | 'chips'>
  extras: SurfaceEffect[]
  chapters: Chapter[]
  under: { geometry: BufferGeometry }
}

function rewire(inside: Machine['inside']): void {
  const build = inside.build.bind(inside)
  inside.build = async (src, bite, rest) => {
    await build(machineOf(src), bite, rest)
    for (const m of [inside.broken, inside.chips, ...inside.parts.map((p) => p.material)]) {
      if (!(m instanceof ShaderMaterial)) continue
      if (m.fragmentShader === BONE.fragment) m.fragmentShader = FRAME
      else if (m.fragmentShader === FLESH.fragment) m.fragmentShader = WIRING
      m.needsUpdate = true
    }
  }
}

export function steady(who: string, { joints, flesh, inside, extras, chapters, under }: Machine): void {
  if (who !== 'grok') return
  for (const m of flesh.muscles) m.amp = 0
  rewire(inside)
  for (const e of extras) if (e.glsl === CUTS) e.glsl = DRY
  chapters.forEach((c, i) => {
    if (c === CUTS) chapters[i] = DRY
  })
  const picks = PICKS.map((name) => joints.bones.findIndex((b) => b.name === name)),
    held = new Map(joints.of)
  joints.of.clear()
  joints.share = ({ geometry }) => {
    if (geometry !== under.geometry) {
      const at = geometry.attributes.position.array.slice()
      unfold(who, at, geometry.attributes.uv.array)
      geometry.setAttribute('position', new BufferAttribute(at, 3))
    }
    const si = geometry.attributes.skinIndex.array,
      sw = geometry.attributes.skinWeight.array
    for (let v = 0; v < si.length; v += 4) {
      const pick = sw[v + 3] ? -1 : picks.indexOf(si[v + 3])
      if (pick < 0) continue
      si[v + 3] = 0
      for (let j = v; j < v + 3; j++) {
        const one = held.get(si[j])
        if (one && sw[j] > 0) si[j] = one.to[pick]
      }
    }
  }
}
