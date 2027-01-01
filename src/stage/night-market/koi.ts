import type { Uniforms, Textures } from '../options.ts'
import type { Builder } from './street.ts'
import type { PlaneGeometry, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI } = Math
const tau = PI * 2
const ink = [0.009, 0.016, 0.021],
  vermilion = [0.88, 0.047, 0.011],
  gold = [1, 0.47, 0.088]
const rust = [0.193, 0.019, 0.008],
  pearl = [0.89, 0.568, 0.281],
  indigo = [0.018, 0.077, 0.096]
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const crossbar = 1.09,
  yaw = 0.26

export const basket = [0.66, 2.44, -3.64]
export const wicks = [-0.585, -0.124, 0.316].map((x) => [basket[0] + x * cos(yaw), basket[1], basket[2] - x * sin(yaw)])

export function supports({ turn }: Builder): void {
  for (const x of [-2.07, 2.29]) {
    const px = basket[0] + x * cos(yaw),
      pz = basket[2] - x * sin(yaw)
    const base = x < 0 ? 2.28 : 2.38
    const h = basket[1] + crossbar - base
    turn(
      'wood',
      [1.65, 0.5, 0.36],
      px,
      base,
      pz,
      [
        [0.043, 0],
        [0.04, h + 0.096],
        [0.004, h + 0.124],
      ],
      12,
    )
    for (const y of [0.22, h - 0.081]) {
      turn(
        'metal',
        [1, 0.89, 0.56],
        px,
        base + y,
        pz,
        [
          [0.052, 0],
          [0.052, 0.13],
        ],
        12,
      )
    }
  }
}

function frame(simple: boolean) {
  const parts: (PlaneGeometry | TubeGeometry | SphereGeometry)[] = []
  function piece(
    g: PlaneGeometry | TubeGeometry | SphereGeometry,
    dye: number[] | ((u: number, v: number) => number[]),
    kind = 0,
  ) {
    const { position, uv } = g.attributes
    const rgb = new THREE.Float32BufferAttribute(new Float32Array(3 * position.count), 3)
    const part = new THREE.Float32BufferAttribute(new Float32Array(position.count), 1)
    for (let i = 0; i < position.count; i++) {
      const c = typeof dye === 'function' ? dye(uv.getX(i), uv.getY(i)) : dye
      rgb.setXYZ(i, c[0], c[1], c[2])
      part.setX(i, kind)
    }
    g.setAttribute('color', rgb)
    g.setAttribute('part', part)
    parts.push(g)
  }
  function skin(
    cols: number,
    rows: number,
    point: (u: number, v: number) => Vector3,
    dye: (u: number, v: number) => number[],
    kind: number,
  ) {
    const g = new THREE.PlaneGeometry(1, 1, cols, rows)
    const { position, uv } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const p = point(uv.getX(i), uv.getY(i))
      position.setXYZ(i, p.x, p.y, p.z)
    }
    g.computeVertexNormals()
    piece(g, dye, kind)
  }
  function tube(path: Vector3[], r: number, c: number[], emits = false) {
    const line = path.length === 2
    const curve = line ? new THREE.LineCurve3(...path) : new THREE.CatmullRomCurve3(path)
    const segments = line ? 1 : simple ? path.length : Math.ceil(1.5 * path.length)
    const g = new THREE.TubeGeometry(curve, segments, r, simple ? 4 : 6)
    piece(g, c, emits ? 3 : 0)
  }
  function bead(p: Vector3, rx: number, ry: number, rz: number, c: number[], glow = false) {
    piece(
      new THREE.SphereGeometry(1, simple ? 10 : 18, simple ? 7 : 11).scale(rx, ry, rz).translate(p.x, p.y, p.z),
      c,
      glow ? 3 : 0,
    )
  }
  function flank(u: number, v: number, extra = 0) {
    const a = tau * v,
      bulge = sin(PI * Math.pow(u, 0.67))
    const r = 0.114 - 0.044 * u + 0.245 * bulge + extra + 0.0035 * sin(18 * PI * u) ** 2
    return V(
      -1.066 + 1.641 * u,
      -0.092 + 0.14 * u + 0.061 * sin(tau * u) + r * sin(a),
      -0.068 * sin(PI * u) + r * 0.785 * cos(a),
    )
  }
  const blend = (a: number[], b: number[], k: number) => a.map((c: number, i) => c + (b[i] - c) * k)
  const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b)
  const dye = (u: number, v: number) => {
    const h = sin(v * tau)
    const d = sin(16 * u + 2.2 * h) + 0.39 * cos(24 * u - 2 * h) + 0.22 * sin(34 * u + 4 * h)
    const body = smooth(0.3, 0.34, u)
    let c = blend(vermilion, rust, smooth(0.19, 1.47, d) * body)
    c = blend(c, pearl, (1 - smooth(-0.9, -0.45, d)) * body * 0.92)
    c = blend(c, pearl, 1 - smooth(-0.75, -0.53, h - 0.066 * sin(21 * u)))
    c = blend(c, indigo, smooth(0.674, 0.936, h + 0.095 * sin(18 * u)))
    const band = Math.max(
      1 - smooth(0.027, 0.049, u),
      smooth(0.916, 0.952, u),
      1 - smooth(0.006, 0.024, Math.abs(u - 0.294)),
    )
    return blend(c, gold, band)
  }
  skin(simple ? 54 : 108, simple ? 36 : 80, flank, dye, 1)
  function hoop(u: number, r: number, c: number[], sweep = 0) {
    const n = simple ? 16 : 32
    tube(
      Array.from({ length: n + 1 }, (_, i) => flank(u + sweep * cos((tau * i) / n) ** 2, i / n, 0.003)),
      r,
      c,
      c === gold,
    )
  }
  for (const u of [0, 0.036, 0.279, 0.305, 0.927, 0.968, 1])
    hoop(u, u === 0 ? 0.012 : 0.006, u === 0.036 || u === 0.305 || u === 0.968 ? gold : rust)
  hoop(0.205, 0.008, ink, 0.052)
  hoop(0.222, 0.006, gold, 0.052)
  bead(V(-1.058, -0.092, 0), 0.009, 0.112, 0.09, rust)
  function fan(at: (u: number, v: number) => Vector3, count: number, colours: number[][]) {
    skin(
      simple ? 8 : 16,
      count * (simple ? 2 : 5),
      at,
      (u: number, v: number) => {
        const stripe = sin(v * PI * count) ** 2
        const dye = u > 0.877 ? colours[2] : colours[u < 0.23 ? 0 : 1]
        return dye.map((k: number) => k * (0.62 + 0.38 * stripe))
      },
      2,
    )
    for (let i = 0; i <= count; i++) {
      if (simple && i % 2 && i !== count) continue
      tube(
        Array.from({ length: 6 }, (_, j) => at(j / 5, i / count)),
        i === 0 || i === count ? 0.006 : 0.003,
        i === 0 || i === count ? gold : rust,
        true,
      )
    }
  }
  for (const side of [-1, 1]) {
    fan(
      (u: number, v: number) => {
        const notch = 0.041 * sin(6 * PI * v) ** 2
        return V(
          0.545 + u * (0.419 + 0.29 * v + 0.076 * sin(PI * v) - notch),
          0.048 + side * (0.059 * v + u * (0.044 + v * (side > 0 ? 0.389 : 0.268)) - 0.044 * sin(PI * u)),
          -0.021 + 0.114 * sin(u * PI * 1.46) * (0.7 + v) + 0.024 * u * cos(v * tau * 6),
        )
      },
      6,
      [gold, vermilion, pearl],
    )
    const eye = flank(0.138, side > 0 ? 0.026 : 0.474)
    for (const [offset, r, d, c, emit] of [
      [0.006, 0.099, 0.025, ink, false],
      [0.021, 0.087, 0.023, gold, true],
      [0.039, 0.064, 0.017, indigo, false],
      [0.049, 0.045, 0.021, ink, false],
      [0.063, 0.014, 0.009, pearl, true],
    ] as const) {
      const glint = r < 0.02
      bead(
        eye.clone().add(V(glint ? -0.033 : r < 0.05 ? -0.011 : 0, glint ? 0.019 : 0, side * offset)),
        r,
        r,
        d,
        c,
        emit,
      )
    }
    tube(
      [
        V(-1.065, -0.122, 0.089 * side),
        V(-1.117, -0.228, 0.131 * side),
        V(-1.021, -0.36, 0.173 * side),
        V(-0.841, -0.409, 0.2 * side),
        V(-0.725, -0.374, 0.177 * side),
      ],
      0.007,
      gold,
      true,
    )
    fan(
      (u: number, v: number) =>
        V(
          -0.623 + 0.146 * v + u * (0.19 + 0.163 * v),
          -0.139 + 0.062 * v - u * (0.239 - 0.142 * v) - 0.066 * sin(u * PI),
          side * (0.158 + u * (0.187 + 0.096 * v) + 0.017 * u * sin(tau * 5 * v)) - 0.048,
        ),
      5,
      [gold, vermilion, gold],
    )
  }
  fan(
    (u: number, v: number) => {
      const p = flank(0.327 + 0.527 * v, 0.25, -0.019)
      return p.add(
        V(
          u * (0.194 + 0.073 * v),
          u * (0.219 - 0.101 * v - 0.036 * sin(7 * PI * v) ** 2),
          0.032 * u * cos(tau * 7 * v),
        ),
      )
    },
    7,
    [rust, vermilion, gold],
  )
  for (const u of [0.178, 0.836]) {
    const top = flank(u, 0.25)
    const pivot = V(top.x, crossbar, 0)
    for (const v of [0.17, 0.33]) tube([pivot, flank(u, v)], 0.0055, ink)
    bead(pivot, 0.026, 0.033, 0.026, gold)
  }
  tube([V(-2.07, crossbar, 0), V(2.29, crossbar, 0)], 0.02, rust)
  const mesh = mergeGeometries(parts)
  mesh.translate(0, -crossbar, 0)
  return mesh
}

const vertexShader = `
  attribute float part;
  uniform float clock,flutter;
  varying vec3 tint,n,p;
  varying float kind;
  varying vec2 tile;
  void main(){
    vec3 local=position;
    float tail=smoothstep(.51,1.24,local.x)*(1.-smoothstep(-.36,0.,local.y))*
      (1.-smoothstep(1.36,1.84,local.x));
    local.z+=tail*(.103*sin(clock*2.21-local.x*4.6+local.y*1.6)
      +flutter*.157*sin(clock*7.49-local.x*4.));
    local.y+=tail*flutter*.107*cos(clock*6.3-local.x*6.);
    local.y+=.022*tail*cos(clock*2.78-local.x*5.);
    p=(modelMatrix*vec4(local,1.)).xyz;
    n=normalize(mat3(modelMatrix)*normal);
    kind=part;
    tile=uv;
    tint=color;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`

const fragmentShader = `
  uniform sampler2D silk, silkNormal, silkARM;
  uniform float lamps,blue,gain;
  varying vec3 tint,n,p;
  varying float kind;
  varying vec2 tile;
  float scales(vec2 st) {
    vec2 q=st*vec2(15.,16.);
    q.x-=.5*mod(floor(q.y),2.);
    float y=fract(q.y)-.5;
    float x=fract(q.x+.89*y*y);
    float w=15.*fwidth(st.x)+11.2*fwidth(st.y);
    float leaf=1.-smoothstep(.017,.039+w*.47,abs(x-.58));
    float border=1.-smoothstep(.048,.103+w*.46,abs(x-.595));
    return (1.56*leaf-.67*border)*(1.-smoothstep(.21,.94,w));
  }
  void main(){
    vec2 uv=tile*vec2(1.63,1.84);
    vec3 relief=texture2D(silkNormal,uv).rgb*2.-1.;
    vec2 weave=texture2D(silkARM,uv).rg;
    float cloth=texture2D(silk,uv).r;
    vec3 view=normalize(cameraPosition-p);
    vec3 normal=normalize(n+vec3(relief.xy*.14,0.));
    float wrap=abs(dot(normal,view));
    float key=max(0.,dot(normal,normalize(vec3(-.51,.72,.45))));
    float shine=pow(max(0.,dot(normal,normalize(view+vec3(-.5,.8,.31)))),mix(78.,19.,weave.g));
    vec3 pigment=tint;
    float lumen=0.;
    if(kind>.5){
      float edge=.31+.69*sqrt(wrap);
      if(kind<1.5){
        float ink=scales(tile)*smoothstep(.29,.33,tile.x)*(1.-smoothstep(.9,.95,tile.x));
        pigment=mix(pigment,vec3(.95,.478,.125),max(0.,ink))*(1.+min(0.,ink));
        float crest=tile.y*12.;
        float seam=abs(fract(crest+.5)-.5);
        float thread=1.-smoothstep(.009,.026+fwidth(crest)*.48,seam);
        pigment*=1.-.49*thread;
        float u=tile.x*18.;
        float rib=1.-smoothstep(.012,.043+fwidth(u)*.52,abs(fract(u+.5)-.5));
        float wick=.37+.49*sin(3.141593*tile.x)
          +.27*pow(max(0.,sin(20.*tile.x-1.4)),2.);
        lumen=1.19*edge*wick*(1.-.51*rib);
      }else{
        lumen=kind<2.5?.84*edge:.765;
      }
    }
    vec3 ambient=blue*vec3(.14,.27,.43)*(.34+.81*key);
    vec3 c=pigment*(ambient+lamps*(vec3(.163,.079,.03)+lumen))*(.58+.97*cloth)*weave.r;
    c+=shine*.75*(vec3(.1,.21,.32)*blue+vec3(.51,.26,.1)*lamps);
    float haze=.35*smoothstep(4.,17.,distance(p,cameraPosition));
    gl_FragColor=vec4(gain*mix(c,vec3(.028,.106,.184)*blue,haze),1.);
  }`

interface CarpOptions {
  group: THREE.Group
  uniforms: Uniforms & { clock: { value: number }; koiAt: { value: Vector3 } }
  textures: Textures
  simple: boolean
}
interface Carp {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  shake(x: number, power: number): void
  update(dt: number): void
  reset(): void
}
export function hangCarp({ group, uniforms, textures, simple }: CarpOptions): Carp {
  const flutter = { value: 0 }
  const material = new THREE.ShaderMaterial({
    name: 'Koi silk',
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader,
    fragmentShader,
    uniforms: {
      ...uniforms,
      flutter,
      silkNormal: { value: textures['silk-n'] },
      silkARM: { value: textures['silk-arm'] },
    },
  })
  const fish = new THREE.Mesh(frame(simple), material)
  fish.geometry.computeBoundingSphere()
  if (fish.geometry.boundingSphere) fish.geometry.boundingSphere.radius += 0.29
  const smooth = THREE.MathUtils.smoothstep
  fish.getVertexPosition = function (index, out) {
    out.fromBufferAttribute(this.geometry.attributes.position, index)
    const { x, y } = out
    if (x <= 0.51 || x >= 1.84 || y >= 0) return out
    const t = uniforms.clock.value,
      wind = flutter.value
    const tail = smooth(x, 0.51, 1.24) * (1 - smooth(y, -0.36, 0)) * (1 - smooth(x, 1.36, 1.84))
    out.z += tail * (0.103 * sin(t * 2.21 - x * 4.6 + y * 1.6) + wind * 0.157 * sin(t * 7.49 - x * 4))
    out.y += tail * (wind * 0.107 * cos(t * 6.3 - x * 6) + 0.022 * cos(t * 2.78 - x * 5))
    return out
  }
  fish.name = 'Silk carp'
  fish.position.set(basket[0], basket[1] + crossbar, basket[2])
  fish.rotation.order = 'YXZ'
  fish.rotation.y = yaw
  group.add(fish)
  let angle = 0,
    speed = 0
  return {
    mesh: fish,
    shake(x: number, power: number) {
      const kick = Math.min(2, power / (1 + Math.abs(x - basket[0])))
      speed = Math.min(0.88, speed + kick * 0.37)
      flutter.value = Math.min(1, flutter.value + kick * 0.49)
    },
    update(dt: number) {
      const steps = Math.max(1, Math.ceil(dt / 0.018)),
        h = dt / steps
      for (let i = 0; i < steps; i++) {
        speed -= h * ((9.81 / crossbar) * angle + 1.36 * speed)
        angle += h * speed
      }
      flutter.value *= Math.exp(-1.96 * dt)
      const t = uniforms.clock.value
      fish.rotation.x = 0.053 * sin(1.36 * t) + 0.022 * sin(2.016 * t) + angle
      uniforms.koiAt.value.set(-0.14, -crossbar, 0).applyQuaternion(fish.quaternion).add(fish.position)
    },
    reset() {
      speed = angle = flutter.value = 0
    },
  }
}
