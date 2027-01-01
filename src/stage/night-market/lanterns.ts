import type { Uniforms } from '../options.ts'
import type { CatmullRomCurve3, CylinderGeometry, LineCurve3, TubeGeometry } from 'three'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const lanterns: { x: number; y: number; z: number; r: number; colour: number[]; drop: number }[] = []
const cords: (LineCurve3 | CatmullRomCurve3)[] = []
function hang(x: number, y: number, z: number, r: number, tone: number, drop = 0.4) {
  const colour = [
    [1, 0.079, 0.018],
    [1, 0.325, 0.052],
    [1, 0.58, 0.21],
    [1, 0.15, 0.025],
  ][tone]
  lanterns.push({ x, y, z, r, colour, drop })
}
for (const [i, x] of [-6.83, -5.24, -4.03, -2.84, -1.1, 2.69, 3.38, 4.96, 5.92, 7.03].entries()) {
  const r = [0.21, 0.15, 0.18, 0.21, 0.16, 0.194, 0.147, 0.181, 0.16, 0.23][i]
  const drop = r * 1.67,
    y = 2.43 - r * 1.5
  hang(x, y, -2.33, r, [0, 1, 2, 0, 1, 0, 2, 3, 1, 0][i], drop)
  cords.push(new THREE.LineCurve3(new THREE.Vector3(x, y + drop, -2.33), new THREE.Vector3(x, 2.46, -2.73)))
}
function aboveLane(x: number, y: number, r: number, tone: number) {
  const anchor = 5.21 - 1.67 * (1 - (x / 7.5) ** 2)
  hang(x, y, 1.63, r, tone, anchor - y)
}
aboveLane(-1.46, 3.07, 0.237, 2)
aboveLane(1.47, 3.09, 0.233, 1)
function strand(x0: number, x1: number, y: number, z: number, sag: number, count: number, dz: number, r: number) {
  const point = (u: number) => [x0 + (x1 - x0) * u, y - 4 * sag * u * (1 - u), z + dz * u]
  cords.push(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...point(i / 8)))))
  for (let i = 1; i < count; i++) {
    const [x, y0, z0] = point(i / count)
    const size = r * (i % 3 === 0 ? 1.16 : 1)
    hang(x, y0 - size * 1.92, z0, size, [1, 0, 0, 2, 3, 0, 2][i % 7], size * 1.92)
  }
}
strand(-7.5, 7.5, 4.93, -1.56, 1.63, 14, -0.5, 0.142)
strand(-7.5, 7.5, 5.21, 1.63, 1.67, 6, 0, 0.18)
strand(-2.35, 3.9, 4.75, -5.3, 0.51, 6, -1.28, 0.14)
strand(-1.38, 3.24, 3.84, -8.9, 0.44, 6, 0, 0.133)
strand(-1.3, 3.3, 3.78, -12.6, 0.74, 8, 0.1, 0.145)
strand(-1.22, 3.22, 3.36, -16.7, 0.32, 7, 0.1, 0.152)
for (const x of [-0.48, 2.03]) {
  const side = x < 0 ? -1 : 1
  for (let i = 0; i < 7; i++) {
    const z = -4.08 - i * 2.45,
      y = 1.99 + 0.18 * Math.sin(i * 2.1 + x),
      top = 2.65
    hang(x, y, z, 0.145, i % 3, top - y)
    cords.push(new THREE.LineCurve3(new THREE.Vector3(x, top, z), new THREE.Vector3(x + 1.63 * side, top + 0.16, z)))
  }
}
for (const side of [-1, 1]) {
  cords.push(
    new THREE.LineCurve3(new THREE.Vector3(side * 6.38, 3.11, -2.95), new THREE.Vector3(side * 6.38, 3.11, 5.6)),
  )
  for (let i = 0; i < 6; i++) hang(side * 6.38, 2.55, -1.2 + i * 1.21, 0.224, i % 3, 0.56)
}

function painted(g: CylinderGeometry | TubeGeometry, rgb: number[]) {
  const a = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
  for (let i = 0; i < a.count; i++) a.setXYZ(i, rgb[0], rgb[1], rgb[2])
  g.setAttribute('color', a)
  return g
}

interface LanternOptions {
  group: THREE.Group
  materials: Record<string, THREE.Material>
  uniforms: Uniforms & { clock: { value: number }; sources: { value: THREE.Vector3[] } }
  simple: boolean
}
interface Lanterns {
  update: (dt: number) => void
  mesh: THREE.InstancedMesh<THREE.LatheGeometry, THREE.ShaderMaterial>
  tap(i: number, direction: number): void
  shake(x: number, power: number): void
  reset(): void
}
export function hangLanterns({ group, materials, uniforms, simple }: LanternOptions): Lanterns {
  const { sin, cos } = Math
  const fittings: (CylinderGeometry | TubeGeometry)[] = [],
    brass = [1.3, 1.05, 0.56],
    black = [0.18, 0.092, 0.048],
    silk = [1.3, 0.075, 0.019]
  for (const side of [-1, 1]) {
    for (const [radius, y, h, colour] of [
      [0.49, 1.116, 0.16, black],
      [0.51, 1.22, 0.046, brass],
      [0.39, 1.3, 0.12, black],
      [0.36, 1.37, 0.05, brass],
    ] as const) {
      fittings.push(painted(new THREE.CylinderGeometry(radius, radius, h, 12).translate(0, side * y, 0), colour))
    }
  }
  for (const [r, b, h, y, c] of [
    [0.034, 0.034, 0.47, -1.56, black],
    [0.1, 0.1, 0.14, -1.73, brass],
    [0.064, 0.117, 0.6, -2.09, silk],
    [0.08, 0.08, 0.036, -1.9, brass],
  ] as const) {
    fittings.push(painted(new THREE.CylinderGeometry(r, b, h, 8).translate(0, y, 0), c))
  }
  const wire = cords.map((c) =>
    painted(new THREE.TubeGeometry(c, c instanceof THREE.LineCurve3 ? 1 : 24, 0.009, 5, false), black),
  )
  const strings = new THREE.InstancedMesh(
    painted(new THREE.CylinderGeometry(0.006, 0.006, 1, 5).translate(0, 0.5, 0), black),
    materials.metal,
    lanterns.length,
  )
  strings.name = 'Pendant cords'
  const cables = new THREE.Mesh(mergeGeometries(wire), materials.metal)
  cables.name = 'Strings across the lane'
  group.add(cables)
  const paper = new THREE.ShaderMaterial({
    name: 'Painted silk',
    uniforms,
    vertexShader: `
      attribute float crest;
      varying float design;
      varying vec2 tile;
      varying vec3 dye, at, n;
      void main(){
        tile=uv;
        design=crest;
        dye=instanceColor;
        n=normalize(mat3(instanceMatrix)*normal);
        at=(instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader: `
      uniform float lamps, gain, blue;
      uniform sampler2D silk;
      varying float design;
      varying vec2 tile;
      varying vec3 dye, at, n;
      void main(){
        vec3 view=normalize(cameraPosition-at);
        float v=tile.y, edge=max(0.,dot(view,normalize(n)));
        vec2 q=vec2(tile.x*5.,v*2.6);
        float paper=texture2D(silk,tile*vec2(2.,1.)).r;
        float slat=sin(v*3.141593*18.);
        float rib=smoothstep(0.,.34+fwidth(slat),abs(slat));
        float seam=abs(fract(tile.x*12.)-.5);
        float flare=pow(max(0.,sin(v*3.14159)),.85)*(.34+.66*edge);
        float binding=min(v,1.-v);
        vec2 p=vec2(fract(q.x)-.5,q.y-1.3);
        float a=atan(p.y,p.x), radius=length(p);
        float petal=cos(5.*a);
        float flower=abs(radius-.18-.07*petal);
        float sun=abs(radius-.215+.022*cos(a*12.));
        float wave=abs(abs(p.y+.079*sin(9.*p.x))-.067);
        float motif=design<.5?flower:(design<1.5?min(sun,abs(radius-.105)):wave);
        float stroke=min(abs(radius-.36),max(motif,radius-.306));
        float aa=fwidth(radius);
        float ink=(1.-smoothstep(.012,.021+aa,stroke))*(1.-smoothstep(.04,.18,aa));
        ink=max(ink,1.-smoothstep(.006,.012+fwidth(v),abs(binding-.13)));
        vec3 colour=mix(dye*vec3(.8,.28,.27),dye*vec3(1.,1.15,1.7),flare*flare);
        vec3 lit=colour*(.34+3.19*flare)*(.59+.72*paper)*(.69+.31*rib)*(.86+.14*smoothstep(.0,.035,seam));
        float edgeBand=1.-smoothstep(.009,.015+fwidth(v),abs(binding-.16));
        lit=mix(lit,vec3(1.18,.48,.081)*(.42+.53*edge),edgeBand);
        lit*=1.-ink*.68;
        float farSide=smoothstep(5.,27.,distance(cameraPosition,at));
        float sky=.035+.26*max(0.,dot(normalize(n),normalize(vec3(-5.,7.,4.))));
        vec3 unlit=sky*dye*blue*(.21+.39*paper)*(.68+.32*rib)*(1.-.51*ink)*vec3(.62,.84,1.);
        vec3 haze=blue*vec3(.022,.088,.167)*farSide;
        gl_FragColor=vec4(gain*(haze+(unlit+lamps*lit)*(1.-.83*farSide)),1.);
      }`,
  })
  const curve = Array.from({ length: 17 }, (_, j) => {
    const t = (j - 8) / 8
    return new THREE.Vector2(Math.sqrt(1 - 0.84 * t * t), 1.15 * t)
  })
  const shades = new THREE.InstancedMesh(new THREE.LatheGeometry(curve, simple ? 12 : 26), paper, lanterns.length)
  shades.geometry.setAttribute(
    'crest',
    new THREE.InstancedBufferAttribute(
      Float32Array.from(lanterns, (_, i) => (i + Math.floor(i / 5)) % 3),
      1,
    ),
  )
  const caps = new THREE.InstancedMesh(mergeGeometries(fittings), materials.metal, lanterns.length)
  shades.name = 'Silk lanterns'
  caps.name = 'Finials and tassels'
  for (const mesh of [shades, caps, strings]) {
    mesh.frustumCulled = false
    mesh.userData.strewn = true
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(mesh)
  }
  const pivot = new THREE.Object3D(),
    axis = new THREE.Vector3()
  const swings = lanterns.map(() => ({ a: 0, v: 0 }))
  lanterns.forEach(({ colour }, i) => shades.setColorAt(i, new THREE.Color(...colour)))
  function update(dt: number) {
    const time = uniforms.clock.value
    const n = Math.max(1, Math.ceil(dt / 0.018)),
      h = dt / n
    lanterns.forEach(({ x, y, z, r, drop }, i) => {
      const s = swings[i]
      for (let k = 0; k < n; k++) {
        s.v -= h * ((9.81 / drop) * s.a + 1.37 * s.v)
        s.a += h * s.v
      }
      const a = 0.043 * sin(time * 1.71 + x * 0.85 + z) + 0.028 * cos(time * 0.93 + i * 2) + s.a
      const b = 0.047 * cos(time * 1.54 + i)
      pivot.rotation.set(b, 0.1 * sin(time * 0.6 + i) + x, a, 'ZXY')
      axis.set(0, 1, 0).applyQuaternion(pivot.quaternion)
      pivot.position.set(x, y + drop, z).addScaledVector(axis, -drop)
      pivot.scale.set(1, drop, 1)
      pivot.updateMatrix()
      strings.setMatrixAt(i, pivot.matrix)
      pivot.scale.setScalar(r)
      pivot.updateMatrix()
      shades.setMatrixAt(i, pivot.matrix)
      caps.setMatrixAt(i, pivot.matrix)
      if (i < 12) uniforms.sources.value[i].copy(pivot.position)
    })
    shades.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = strings.instanceMatrix.needsUpdate = true
  }
  update(0)
  return {
    update,
    mesh: shades,
    tap(i: number, direction: number) {
      swings[i].v = THREE.MathUtils.clamp(swings[i].v + direction * 2.45, -2.65, 2.65)
    },
    shake(x: number, power: number) {
      swings.forEach((s, i) => {
        const d = lanterns[i].x - x
        s.v += (Math.sign(d || 1) * power * 1.36) / (1 + Math.abs(d) * 0.62 + Math.abs(lanterns[i].z) * 0.15)
      })
    },
    reset() {
      for (const s of swings) s.a = s.v = 0
    },
  }
}
