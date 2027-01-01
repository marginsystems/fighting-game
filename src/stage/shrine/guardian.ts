import type { Material } from 'three'
import * as THREE from 'three'

const { abs, cos, sin, exp, PI } = Math
const turn = PI * 2
const bell = (x: number) => exp(-x * x)
const ramp = (lo: number, hi: number, x: number) => THREE.MathUtils.smoothstep(x, lo, hi)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const guardianEyes = `
#ifdef GUARDIAN
varying vec3 vCarving;
vec3 eyesOnStone(vec3 p, vec3 stone, vec3 normal, vec3 view, vec3 colour) {
  float x = p.x - .066 * (p.y - 2.35);
  float q = (abs(x) - .407) / .253;
  float slit = p.y - (2.293 + .065*q*q + .023*q);
  float lens = .052 * (1. - 2.18*q*q) - abs(slit - .007);
  float aa = clamp(fwidth(lens)*.62, .001, .018);
  vec2 iris = vec2(x - .401*sign(x),p.y - 2.301)/.069;
  float r = length(iris);
  float soft = clamp(fwidth(r)*.62,.014,.22);
  float front = smoothstep(.31,.60,p.z);
  float aperture = front*smoothstep(-aa,aa,lens);
  float pulse = .935 + .055*sin(.93*uGroveClock) + .016*sin(1.81*uGroveClock);
  vec3 socket = vec3(.407*sign(x)-x, 2.31-p.y, .929-p.z);
  vec3 ray = vec3(.92866*socket.x+.37092*socket.z, socket.y, .92866*socket.z-.37092*socket.x);
  float spill = max(0.,dot(normal,ray)) * inversesqrt(.004+dot(ray,ray));
  float falloff = exp(-1.5*q*q - 17.*(p.y-2.33)*(p.y-2.33));
  vec3 jade = vec3(.055,.83,.651);
  float bleed = exp(-3.8*q*q - 150.*slit*slit);
  colour += pulse*front*jade*(.18*bleed + falloff*(.043+stone*.47)*(.36+.87*spill));
  if (aperture > 0.) {
    float angle = atan(iris.y,abs(iris.x)+.0001);
    float fibres = (.13*sin(31.*angle+4.*r)+.09*cos(49.*angle-3.*r))*(1.-smoothstep(.025,.10,soft));
    float pupil = smoothstep(.44-soft,.44+soft,r);
    float rim = 1.-smoothstep(.89-soft,.89+soft,r);
    float ring = exp(-91.*(r-.565)*(r-.565));
    vec3 gem = jade*(1.21+fibres-.48*iris.y) + vec3(.68,.52,.13)*ring;
    vec3 edge = jade*(.17+.53*smoothstep(.93,1.48,r))*(1.-.91*q*q);
    vec3 eye = mix(edge, gem*pupil, rim);
    vec2 gaze = vec2(dot(view,vec3(.92866,0.,-.37092)),view.y);
    vec2 glint = iris - vec2(.19,.24) - .41*gaze;
    vec3 shine = vec3(1.4,1.68,1.53)*exp(-62.*dot(glint,glint));
    float lid = smoothstep(-.002,.026,lens);
    colour = mix(colour, (eye*pulse+shine)*(.17+.83*lid), aperture);
  }
  return colour;
}
#endif
`

function guardianStone(stone: Material) {
  if (!(stone instanceof THREE.ShaderMaterial)) return stone
  return new THREE.ShaderMaterial({
    name: stone.name,
    vertexColors: true,
    side: stone.side,
    lights: stone.lights,
    defines: { ...stone.defines, GUARDIAN: 1 },
    uniforms: { ...stone.uniforms },
    vertexShader: stone.vertexShader,
    fragmentShader: stone.fragmentShader,
  })
}

interface ShaderHooks {
  onBeforeCompile: (this: Material, ...args: Parameters<Material['onBeforeCompile']>) => void
  customProgramCacheKey: (this: Material) => string
}

function carving(material: Material, name: string) {
  const pos: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    index: number[] = [],
    seams: number[] = []
  function surface(sides: number, rows: number, sample: (u: number, v: number, j: number) => number[]) {
    const stride = sides + 1
    for (let j = 0; j <= rows; j++) {
      const start = pos.length / 3
      seams.push(start, start + sides)
      for (let i = 0; i <= sides; i++) {
        const [x, y, z, s, t, light = 1, stain = 0, leaf = 0] = sample(i / sides, j / rows, j)
        pos.push(x, y, z)
        uv.push(s * 0.5, t * 0.5)
        colors.push(
          light * (1 - 0.42 * stain) + leaf * 2.1,
          light * (1 - 0.24 * stain) + leaf * 0.98,
          light * (1 - 0.68 * stain) + leaf * 0.17,
        )
        if (i < sides && j < rows) {
          const a = start + i,
            b = a + stride
          index.push(a, a + 1, b, b, a + 1, b + 1)
        }
      }
    }
  }
  function finish() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    g.computeVertexNormals()
    const n = g.attributes.normal,
      left = new THREE.Vector3(),
      right = new THREE.Vector3()
    for (let i = 0; i < seams.length; i += 2) {
      const a = seams[i],
        b = seams[i + 1]
      left.fromBufferAttribute(n, a).add(right.fromBufferAttribute(n, b)).normalize()
      n.setXYZ(a, left.x, left.y, left.z)
      n.setXYZ(b, left.x, left.y, left.z)
    }
    let mat = material
    if (!mat.vertexColors) {
      mat = material.clone()
      mat.vertexColors = true
      const hooks: ShaderHooks = material
      mat.onBeforeCompile = hooks.onBeforeCompile
      mat.customProgramCacheKey = hooks.customProgramCacheKey
    }
    const mesh = new THREE.Mesh(g, mat)
    mesh.name = name
    mesh.receiveShadow = true
    return mesh
  }
  return { surface, finish }
}

function face(u: number, v: number) {
  const h = u * 2 - 1,
    a = h * (1.63 + (PI - 1.63) * h ** 8)
  const y = 1.015 + 2.24 * v,
    jaw = ramp(1, 1.97, y)
  const width = (0.54 + 0.435 * jaw + 0.047 * bell((y - 2.76) / 0.36)) * Math.sqrt(ramp(0.99, 1.21, y))
  const x = width * sin(a),
    c = cos(a),
    d = abs(x)
  const front = ramp(0.1, 0.49, c)
  const depth = 0.905 + 0.097 * bell((y - 2.74) / 0.43)
  let z = (depth * c + 0.18 * (1 - jaw) - 0.35 * bell((y - 0.975) / 0.13)) * (0.32 + 0.68 * ramp(1.015, 1.119, y))
  const eye = (d - 0.407) / 0.253,
    span = bell(eye * eye)
  const lid = y - (2.293 + 0.065 * eye * eye + 0.023 * eye)
  const arch = y - (2.588 - 0.085 * (eye - 0.19) ** 2)
  const bridge = bell(d / (0.132 + 0.057 * ramp(2.2, 2.67, y)))
  const nostril = bell((d - 0.129) / 0.064) * bell((y - 1.873 + d * 0.15) / 0.036)
  const corners = d / 0.35,
    lips = bell(corners ** 4)
  const split = y - (1.556 + 0.048 * corners * corners + 0.015 * bell((d - 0.088) / 0.063))
  const seal = bell(split / 0.024) * lips
  const cut = span * bell((lid - 0.007) / 0.045)
  let carve = 0.075 * bell((d - 0.56) / 0.25) * bell((y - 2.09) / 0.157)
  carve -= 0.151 * bell((d - 0.412) / 0.311) * bell((y - 2.372) / 0.205)
  carve += 0.118 * bell(arch / 0.088) * bell((eye * 0.72) ** 2)
  carve += span * (0.111 * bell((lid - 0.089) / 0.084) + 0.052 * bell((lid + 0.071) / 0.055))
  carve -= 0.018 * cut + 0.026 * span * bell((lid - 0.169) / 0.026)
  carve += 0.029 * bell((d - 0.401) / 0.101) * bell((y - 2.301) / 0.037)
  carve += 0.292 * bridge * ramp(1.806, 1.946, y) * (1 - ramp(2.12, 2.703, y))
  carve += 0.112 * bell(d / 0.123) * bell((y - 1.976) / 0.114)
  carve += 0.178 * bell((d - 0.175) / 0.085) * bell((y - 1.928) / 0.088) - 0.065 * nostril
  carve += 0.031 * bell((d - 0.067) / 0.04) * bell((y - 1.74) / 0.109)
  carve -= 0.035 * bell((d - 0.255 + 0.45 * (y - 1.88)) / 0.044) * bell((y - 1.77) / 0.19)
  carve += 0.098 * bell(d / 0.36) * bell((y - 1.62) / 0.255)
  carve += lips * (0.086 * bell((split - 0.048) / 0.05) + 0.091 * bell((split + 0.064) / 0.065))
  carve -= 0.033 * seal + 0.043 * bell(d / 0.176) * bell((y - 1.409) / 0.045)
  carve += 0.086 * bell(d / 0.273) * bell((y - 1.27) / 0.092)

  const fault = x + 0.61 - 0.31 * (y - 2.36) + 0.037 * sin(23 * y) + 0.018 * cos(61 * y)
  const chip =
    ramp(1.91, 2.37, y) * bell(fault / 0.031) +
    ramp(2.31, 2.67, y) * bell((fault + 0.93 * (y - 2.31)) / 0.039) +
    (1 - ramp(1.47, 1.945, y)) * bell((x - 0.456 - 0.036 * sin(34 * y)) / 0.063)
  const stone = sin(31 * x + 8 * y) * cos(22 * y - 13 * x) + 0.64 * sin(59 * y + 19 * x)
  const wet = ramp(0.34, 1.92, sin(x * 17 - y) + cos(x * 37 + y * 2) + 0.26 * stone)
  const lichen = wet * ramp(0.2, 0.76, d) + 0.35 * chip
  z += front * (carve - 0.089 * chip + 0.006 * stone * (0.52 + lichen))
  const shade = 0.76 * cut + 0.72 * seal + 0.68 * nostril + 0.65 * chip + 0.23 * span * bell((lid - 0.164) / 0.082)
  const occlusion =
    Math.max(0.11, 1 - front * shade) * (0.51 + 0.49 * ramp(1.02, 1.26, y)) * (1 - 0.42 * ramp(2.73, 3.06, y))
  const repair = front * ramp(0.49, 0.95, chip) * (0.75 + 0.17 * stone) * ramp(1.22, 1.71, y)
  return [x + 0.066 * (y - 2.35), y, z + 0.081 * (y - 2.35), a, y, occlusion, lichen, repair]
}

const crown = [
  [2.887, 0.953, 0.29, 0],
  [2.928, 1.101, 0.56, 0],
  [2.975, 1.147, 1, 0],
  [3.033, 1.146, 0.93, 0.016],
  [3.069, 1.096, 0.43, 0],
  [3.105, 1.097, 0.56, 0.018],
  [3.202, 1.11, 1, 0.105],
  [3.305, 1.072, 0.7, 0.02],
  [3.326, 1.05, 0.37, 0],
  [3.366, 1.144, 0.85, 0],
  [3.41, 1.144, 1, 0],
  [3.451, 1.03, 0.56, 0.023],
  [3.49, 0.909, 0.41, 0.036],
  [3.645, 0.91, 0.89, 0.139],
  [3.914, 0.83, 1, 0.142],
  [4.139, 0.74, 0.87, 0.095],
  [4.217, 0.736, 0.95, 0.057],
  [4.22, 0.594, 0.48, 0.03],
  [4.093, 0.552, 0.28, 0],
  [3.33, 0.03, 0.19, 0],
]

function diadem(u: number, v: number, j: number) {
  const a = turn * (u - 0.5),
    [level, r, ao, relief] = crown[j]
  const lower = j < 12,
    crest = (1 + cos(a * (lower ? 22 : 11))) * 0.5
  const erosion = 0.013 * sin(9 * a + 3 * level) + 0.009 * cos(24 * a - level)
  const broken = ramp(0.31, 0.649, sin(a + 0.13)) * (0.496 + 0.036 * sin(51 * a) + 0.088 * cos(17 * a))
  const radius = r + relief * crest + erosion - 0.13 * ramp(3.55, 4.22, level) * broken
  const top = lower ? 0 : Math.max(0, (level - 3.54) / 0.68) * (0.455 * crest - broken)
  const y = level + top + 0.165 * cos(a) - 0.094 * sin(a) - 0.128 * bell(a / 0.148)
  const x = radius * sin(a) + 0.066 * (y - 2.35)
  const z = radius * cos(a) + 0.081 * (y - 2.35)
  const rim = j === 2 || j === 9 ? 0.46 + 0.34 * sin(23 * a) : 0
  return [x, y, z, a * 1.1, y, ao * (1 - 2.41 * relief * (1 - crest)), 0.67 * ramp(-0.32, 1, sin(7 * a + level)), rim]
}

const bud = [
  [1, -0.18, 0.32],
  [1.04, -0.01, 0.67],
  [0.99, 0.059, 0.96],
  [0.86, 0.069, 0.94],
  [0.81, 0.035, 0.46],
  [0.61, 0.083, 0.86],
  [0.56, 0.092, 0.99],
  [0.49, 0.055, 0.39],
  [0.38, 0.069, 0.7],
  [0.25, 0.128, 1],
  [0, 0.155, 0.95],
]
function lotus(u: number, v: number, j: number) {
  const a = turn * u,
    [r, z, ao] = bud[j],
    y = 3.16 - 0.44 * r * cos(a)
  const x = r * 0.235 * sin(a) * (1 - 0.32 * cos(a))
  const flute = 0.5 + 0.5 * cos(12 * a)
  return [
    x + 0.066 * (y - 2.35),
    y,
    1.172 + (y - 3.16) * 0.253 + z + flute * 0.024 * r,
    x,
    y,
    ao * (1 - 0.22 * flute * r),
    0.28,
    j === 6 ? 0.75 : 0.05,
  ]
}

const shoulders = [
  [-1.14, 1.87, 0.96, 0.4],
  [0.11, 1.83, 1.03, 0.63],
  [0.41, 1.79, 1.014, 0.84],
  [0.58, 1.702, 0.98, 0.91],
  [0.682, 1.588, 0.935, 0.92],
  [0.709, 1.44, 0.792, 0.54],
  [0.742, 1.408, 0.788, 0.39],
  [0.764, 1.38, 0.849, 0.8],
  [0.806, 1.329, 0.85, 0.91],
  [0.87, 1.144, 0.744, 0.84],
  [0.908, 1.006, 0.61, 0.38],
  [0.99, 0.82, 0.607, 0.41],
  [1.097, 0.772, 0.608, 0.52],
  [1.302, 0.722, 0.633, 0.45],
  [1.777, 0.665, 0.62, 0.32],
]
function robe(u: number, v: number, j: number) {
  const a = turn * (u - 0.5),
    [y, w, r, ao] = shoulders[j]
  const fold = 0.073 * cos(13 * a + 3 * y) + 0.043 * sin(19 * a - y)
  const drape = (0.16 * sin(a) + 0.285 * cos(2 * a - 0.28) + 0.186 * cos(a)) * (1 - ramp(0.82, 1.32, y))
  const flutes = fold * (1 - ramp(0.47, 0.84, y)) + 0.023 * sin(37 * a)
  return [
    (w + flutes) * sin(a),
    y - drape,
    (r + flutes) * cos(a),
    1.54 * a,
    y - drape,
    ao * (0.85 + fold),
    0.39 + 0.31 * sin(9 * a),
  ]
}

function branch(batch: Carving, points: number[][], sides: number, rows: number, wood: boolean) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  const frames = path.computeFrenetFrames(rows, false),
    length = path.getLength()
  const centre = new THREE.Vector3(),
    p = new THREE.Vector3()
  batch.surface(sides, rows, (u: number, v: number, j) => {
    const f = path.getUtoTmapping(v, 0) * (points.length - 1),
      k = Math.min(points.length - 2, Math.floor(f))
    const r = mix(points[k][3], points[k + 1][3], f - k),
      a = turn * u
    const groove = wood ? 0.138 * cos(a * 4 + v * 11) + 0.073 * sin(6 * a - 7 * v) : 0
    path.getPointAt(v, centre)
    p.copy(centre)
      .addScaledVector(frames.normals[j], r * (1 + groove) * cos(a))
      .addScaledVector(frames.binormals[j], r * (1 + groove) * sin(a))
    return [p.x, p.y, p.z, a * points[0][3], v * length, 0.8 + groove, wood ? 0.38 + groove : 0.12]
  })
}

const roots = [
  [
    [0.16, 5.6, -1.44, 0.45],
    [-0.69, 4.67, -0.878, 0.53],
    [-1.23, 3.42, -0.34, 0.422],
    [-1.37, 2.476, 0.087, 0.337],
    [-1.501, 1.17, 0.08, 0.438],
    [-1.912, 0.541, 0.78, 0.27],
    [-2.832, -0.64, 1.53, 0.116],
  ],
  [
    [0.44, 5.39, -1.37, 0.39],
    [1.193, 3.72, -0.635, 0.556],
    [1.39, 2.71, -0.18, 0.317],
    [1.502, 1.32, -0.197, 0.386],
    [1.87, 0.636, 0.166, 0.439],
    [2.819, 0.21, -0.177, 0.213],
    [3.311, -0.65, 0.14, 0.08],
  ],
  [
    [1.12, 3.747, -0.81, 0.284],
    [1.168, 3.568, 0.589, 0.181],
    [0.842, 3.406, 1.012, 0.149],
    [0.83, 3.122, 1.048, 0.117],
    [1.17, 2.61, 0.671, 0.094],
    [1.281, 1.5, 0.45, 0.062],
    [1.371, 0.76, 0.29, 0.023],
  ],
  [
    [-1.21, 2.67, -0.42, 0.201],
    [-1.34, 1.344, 0.428, 0.24],
    [-1.099, 0.863, 0.663, 0.202],
    [-0.682, 0.477, 1.041, 0.136],
    [-0.38, 0.108, 1.26, 0.091],
    [0.247, -0.64, 1.66, 0.052],
  ],
  [
    [1.504, 1.774, -0.449, 0.246],
    [1.41, 1.03, 0.196, 0.233],
    [1.54, 0.74, 0.79, 0.187],
    [1.234, 0.48, 1.026, 0.125],
    [0.967, 0.149, 1.63, 0.089],
    [1.18, -0.63, 2.114, 0.044],
  ],
  [
    [-0.45, 4.625, -0.81, 0.21],
    [-0.78, 4.426, 0.456, 0.191],
    [-0.667, 3.945, 0.89, 0.133],
    [-0.83, 3.598, 0.998, 0.122],
    [-1.167, 3.086, 0.714, 0.093],
    [-1.121, 2.719, 0.26, 0.041],
  ],
  [
    [-1.387, 2.5, 0.02, 0.102],
    [-1.18, 1.781, 0.594, 0.14],
    [-1.199, 1.1, 0.68, 0.128],
    [-1.438, 0.67, 0.869, 0.074],
    [-1.32, -0.62, 1.192, 0.062],
  ],
  [
    [0.948, 3.605, 0.784, 0.08],
    [0.526, 3.242, 1.19, 0.075],
    [0.328, 3.06, 1.23, 0.048],
    [0.453, 2.635, 1.018, 0.035],
    [0.803, 2.229, 0.521, 0.013],
  ],
]

function ivy(tree: Carving, green: Carving, simple: boolean) {
  const trails = [
    [
      [-1.05, 3.4, 0.66],
      [-1.13, 3.13, 0.87],
      [-1.38, 2.73, 0.81],
      [-1.39, 2.04, 0.74],
      [-1.28, 1.55, 0.75],
    ],
    [
      [-0.31, 3.55, 1.09],
      [-0.49, 3.18, 1.21],
      [-0.73, 2.98, 1.04],
      [-0.84, 2.67, 0.86],
      [-0.926, 2.34, 0.77],
    ],
    [
      [1.02, 3.54, 0.682],
      [1.198, 3.2, 0.93],
      [1.34, 2.77, 0.921],
      [1.392, 2.185, 0.786],
      [1.311, 1.72, 0.681],
      [1.396, 1.262, 0.673],
    ],
    [
      [1.24, 3.073, 0.812],
      [1.516, 2.759, 0.497],
      [1.672, 2.368, 0.331],
      [1.764, 1.8, 0.233],
    ],
    [
      [-0.493, 3.27, 1.062],
      [-0.718, 2.983, 0.979],
      [-1.02, 2.663, 0.715],
      [-1.099, 2.106, 0.603],
    ],
  ]
  for (let i = 0; i < (simple ? 3 : trails.length); i++) {
    const path = trails[i],
      curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)))
    branch(
      tree,
      path.map((p, j) => [...p, j === path.length - 1 ? 0.002 : 0.016]),
      simple ? 4 : 6,
      simple ? 11 : 19,
      true,
    )
    const n = simple ? 12 : 22
    for (let j = 0; j < n; j++) {
      const t = (j + 0.24 * sin(j * 5.2)) / n,
        p = curve.getPointAt(t)
      const a = (j % 2 ? 1 : -1) * (0.82 + 0.42 * sin(j * 9.5 + i * 2.7))
      const length = (0.184 + 0.063 * cos(i + j * 17.18)) * (1 - 0.52 * t)
      green.surface(4, simple ? 2 : 3, (u: number, v: number) => {
        const r = length * sin(v * PI) * (0.46 - 0.2 * v)
        const d = r * cos(turn * u),
          l = length * v
        return [
          p.x + l * sin(a) + d * cos(a),
          p.y - l * cos(a) + d * sin(a) - 0.049 * v * v,
          p.z + 0.54 * l + r * sin(turn * u) * 0.27,
          p.x + d,
          p.y + l,
          0.82 + 0.48 * cos(i + j * 3) + v * 0.23,
        ]
      })
    }
  }
}

function growth(batch: Carving, simple: boolean) {
  const random = (seed: number) => 0.5 + 0.5 * sin(seed * 91.173)
  const spots = [
    [-0.89, 3.57, 0.835, 0.321],
    [-0.414, 3.562, 1.109, 0.264],
    [0.56, 3.478, 1.086, 0.24],
    [-1.103, 3.129, 0.439, 0.331],
    [0.973, 2.993, 0.805, 0.24],
    [-0.571, 3.167, 1, 0.141],
    [-1.347, 1.037, 0.51, 0.283],
    [1.522, 0.962, 0.25, 0.419],
    [-1.53, 0.76, 0.765, 0.268],
    [-0.85, 0.754, 0.852, 0.243],
    [1.27, 0.635, 0.868, 0.263],
    [-0.589, 4.128, 0.757, 0.279],
  ]
  for (let i = 0; i < spots.length; i++) {
    const [x, y, z, spread] = spots[i]
    for (let n = 0; n < (simple ? 2 : 4); n++) {
      const seed = i * 123 + n + 5
      const r = spread * (n === 0 ? 0.766 : 0.459)
      const cx = x + (n === 0 ? 0 : spread * (random(seed) - 0.5) * 1.63)
      const cy = y + spread * (random(seed + 91) - 0.5) * 0.372
      batch.surface(simple ? 7 : 9, simple ? 4 : 5, (u: number, v: number) => {
        const a = turn * u,
          b = PI * (v - 0.5),
          h = sin(b)
        const w = r * cos(b) * (1 + 0.147 * cos(4 * a + n) + 0.152 * sin(7 * b + 5 * a))
        return [cx + w * sin(a), cy + 0.664 * r * h, z + w * cos(a), a * r, r * b, 0.72 + 0.227 * h]
      })
    }
  }
}

interface GuardianOptions {
  simple: boolean
  stone: Material
  bark: Material
  moss: Material
}
export function createGuardian({ simple, stone, bark, moss }: GuardianOptions): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Sleeping guardian'
  group.position.set(-3.25, 0, -6.1)
  group.rotation.y = 0.38
  const idol = carving(guardianStone(stone), 'Guardian • stone'),
    tree = carving(bark, 'Guardian • roots'),
    green = carving(moss, 'Guardian • moss')
  idol.surface(simple ? 78 : 132, simple ? 68 : 112, face)
  idol.surface(simple ? 66 : 132, crown.length - 1, diadem)
  idol.surface(simple ? 24 : 48, bud.length - 1, lotus)
  idol.surface(simple ? 48 : 88, shoulders.length - 1, robe)
  for (const side of [-1, 1]) {
    idol.surface(simple ? 12 : 22, simple ? 11 : 19, (u: number, v: number) => {
      const a = turn * u,
        b = PI * (v - 0.5),
        r = cos(b)
      const x = r * sin(a),
        y = sin(b),
        hollow = bell((x - side * 0.11) / 0.54) * bell((y - 0.18) / 0.56)
      return [
        side * (1.014 + 0.066 * y) + 0.214 * x,
        2.119 + 0.573 * y,
        0.134 + 0.259 * r * cos(a) - 0.194 * hollow,
        a * 0.205,
        b * 0.46,
        0.87 - 0.557 * hollow,
        0.243,
      ]
    })
    const hoop: number[][] = []
    for (let i = 0; i <= 10; i++) {
      const a = (turn * i) / 10
      hoop.push([side * (1.015 + 0.15 * sin(a)), 1.505 + 0.277 * cos(a), 0.257 + 0.087 * sin(a), 0.068])
    }
    branch(idol, hoop, simple ? 6 : 10, simple ? 14 : 24, false)
  }
  for (const path of roots) branch(tree, path, simple ? 8 : 13, simple ? 18 : 31, true)
  growth(green, simple)
  ivy(tree, green, simple)
  group.add(idol.finish(), tree.finish(), green.finish())
  return group
}
type Carving = ReturnType<typeof carving>
