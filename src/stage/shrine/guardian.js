// The sleeping guardian. Dimensions are in metres. The front of the carving faces +Z.
import * as THREE from 'three'

const { abs, cos, sin, exp, PI } = Math
const turn = PI * 2
const bell = x => exp(-x * x)
const ramp = (lo, hi, x) => THREE.MathUtils.smoothstep(x, lo, hi)
const mix = (a, b, t) => a + (b - a) * t

// The iris is cut by both lids. Its dark centre stays clear of the jade
// spilling onto the brow. All of it goes through the same haze as the stone.
export const guardianEyes = /* glsl */ `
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
  // Transform the direction to the same space as the scan normal.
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
    // A convex polished inlay catches the bright opening above the spring.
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

function guardianStone(stone) {
  if (!stone.isShaderMaterial) return stone
  return new THREE.ShaderMaterial({
    name: stone.name, vertexColors: true, side: stone.side, lights: stone.lights,
    defines: { ...stone.defines, GUARDIAN: 1 },
    uniforms: { ...stone.uniforms },
    vertexShader: stone.vertexShader, fragmentShader: stone.fragmentShader,
  })
}

// Each surface has a UV seam down the back. Join the normals there after all
// the cuts and chips, keeping just one indexed draw per kind of material.
function carving(material, name) {
  const pos = [], uv = [], colors = [], index = [], seams = []
  function surface(sides, rows, sample) {
    const stride = sides + 1
    for (let j = 0; j <= rows; j++) {
      const start = pos.length / 3
      seams.push(start, start + sides)
      for (let i = 0; i <= sides; i++) {
        const [x, y, z, s, t, light = 1, stain = 0, leaf = 0] = sample(i / sides, j / rows, j)
        pos.push(x, y, z)
        uv.push(s * .5, t * .5)
        // Remnants of ochre and gold leaf in the incisions. No emission.
        colors.push(light * (1 - .42 * stain) + leaf * 2.1,
          light * (1 - .24 * stain) + leaf * .98, light * (1 - .68 * stain) + leaf * .17)
        if (i < sides && j < rows) {
          const a = start + i, b = a + stride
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
    const n = g.attributes.normal, left = new THREE.Vector3(), right = new THREE.Vector3()
    for (let i = 0; i < seams.length; i += 2) {
      const a = seams[i], b = seams[i + 1]
      left.fromBufferAttribute(n, a).add(right.fromBufferAttribute(n, b)).normalize()
      n.setXYZ(a, left.x, left.y, left.z)
      n.setXYZ(b, left.x, left.y, left.z)
    }
    let mat = material
    if (!mat.vertexColors) {
      mat = material.clone()
      mat.vertexColors = true
      mat.onBeforeCompile = material.onBeforeCompile
      mat.customProgramCacheKey = material.customProgramCacheKey
    }
    const mesh = new THREE.Mesh(g, mat)
    mesh.name = name
    mesh.receiveShadow = true
    return mesh
  }
  return { surface, finish }
}

// One continuous relief from the jaw to the hairline. Give the eyelids,
// nostrils and lips most of the samples, even on the small mesh.
function face(u, v) {
  const h = u * 2 - 1, a = h * (1.63 + (PI - 1.63) * h ** 8)
  const y = 1.015 + 2.24 * v, jaw = ramp(1, 1.97, y)
  const width = (.54 + .435 * jaw + .047 * bell((y - 2.76) / .36)) * Math.sqrt(ramp(.99, 1.21, y))
  const x = width * sin(a), c = cos(a), d = abs(x)
  const front = ramp(.1, .49, c)
  const depth = .905 + .097 * bell((y - 2.74) / .43)
  let z = (depth * c + .18 * (1 - jaw) - .35 * bell((y - .975) / .13)) * (.32 + .68 * ramp(1.015, 1.119, y))
  const eye = (d - .407) / .253, span = bell(eye * eye)
  const lid = y - (2.293 + .065 * eye * eye + .023 * eye)
  const arch = y - (2.588 - .085 * (eye - .19) ** 2)
  const bridge = bell(d / (.132 + .057 * ramp(2.2, 2.67, y)))
  const nostril = bell((d - .129) / .064) * bell((y - 1.873 + d * .15) / .036)
  const corners = d / .35, lips = bell(corners ** 4)
  const split = y - (1.556 + .048 * corners * corners + .015 * bell((d - .088) / .063))
  const seal = bell(split / .024) * lips
  const cut = span * bell((lid - .007) / .045)
  let carve = .075 * bell((d - .56) / .25) * bell((y - 2.09) / .157)
  // Recessed sockets, curved brows, lowered lids and a narrow incision.
  carve -= .151 * bell((d - .412) / .311) * bell((y - 2.372) / .205)
  carve += .118 * bell(arch / .088) * bell((eye * .72) ** 2)
  carve += span * (.111 * bell((lid - .089) / .084) + .052 * bell((lid + .071) / .055))
  carve -= .018 * cut + .026 * span * bell((lid - .169) / .026)
  carve += .029 * bell((d-.401)/.101) * bell((y-2.301)/.037)
  // Plane of the nose, wings, philtrum and planes either side of the mouth.
  carve += .292 * bridge * ramp(1.806, 1.946, y) * (1 - ramp(2.12, 2.703, y))
  carve += .112 * bell(d / .123) * bell((y - 1.976) / .114)
  carve += .178 * bell((d - .175) / .085) * bell((y - 1.928) / .088) - .065 * nostril
  carve += .031 * bell((d - .067) / .04) * bell((y - 1.74) / .109)
  carve -= .035 * bell((d - .255 + .45 * (y - 1.88)) / .044) * bell((y - 1.77) / .19)
  carve += .098 * bell(d / .36) * bell((y - 1.62) / .255)
  carve += lips * (.086 * bell((split - .048) / .05) + .091 * bell((split + .064) / .065))
  carve -= .033 * seal + .043 * bell(d / .176) * bell((y - 1.409) / .045)
  carve += .086 * bell(d / .273) * bell((y - 1.27) / .092)

  // A forked fracture near one temple, and the chipped corner of the jaw.
  const fault = x + .61 - .31 * (y - 2.36) + .037 * sin(23 * y) + .018 * cos(61 * y)
  const chip = ramp(1.91, 2.37, y) * bell(fault / .031)
    + ramp(2.31, 2.67, y) * bell((fault + .93 * (y - 2.31)) / .039)
    + (1 - ramp(1.47, 1.945, y)) * bell((x - .456 - .036 * sin(34 * y)) / .063)
  const stone = sin(31 * x + 8 * y) * cos(22 * y - 13 * x) + .64 * sin(59 * y + 19 * x)
  const wet = ramp(.34, 1.92, sin(x * 17 - y) + cos(x * 37 + y * 2) + .26 * stone)
  const lichen = wet * ramp(.2, .76, d) + .35 * chip
  z += front * (carve - .089 * chip + .006 * stone * (.52 + lichen))
  const shade = .76 * cut + .72 * seal + .68 * nostril + .65 * chip + .23 * span * bell((lid - .164) / .082)
  const occlusion = Math.max(.11, 1 - front * shade) * (.51 + .49 * ramp(1.02, 1.26, y)) * (1 - .42 * ramp(2.73, 3.06, y))
  const repair = front * ramp(.49, .95, chip) * (.75 + .17 * stone) * ramp(1.22, 1.71, y)
  return [x + .066 * (y - 2.35), y, z + .081 * (y - 2.35), a, y, occlusion, lichen, repair]
}

// Section of the crown from the undercut at the forehead up to the broken
// finials. Each row is height, radius, cavity light and depth of fluting.
const crown = [
  [2.887, .953, .29, 0], [2.928, 1.101, .56, 0], [2.975, 1.147, 1, 0],
  [3.033, 1.146, .93, .016], [3.069, 1.096, .43, 0], [3.105, 1.097, .56, .018],
  [3.202, 1.11, 1, .105], [3.305, 1.072, .7, .02], [3.326, 1.05, .37, 0],
  [3.366, 1.144, .85, 0], [3.41, 1.144, 1, 0], [3.451, 1.03, .56, .023],
  [3.49, .909, .41, .036], [3.645, .91, .89, .139], [3.914, .83, 1, .142],
  [4.139, .74, .87, .095], [4.217, .736, .95, .057], [4.22, .594, .48, .03],
  [4.093, .552, .28, 0], [3.33, .03, .19, 0]
]

function diadem(u, v, j) {
  const a = turn * (u - .5), [level, r, ao, relief] = crown[j]
  const lower = j < 12, crest = (1 + cos(a * (lower ? 22 : 11))) * .5
  const erosion = .013 * sin(9 * a + 3 * level) + .009 * cos(24 * a - level)
  const broken = ramp(.31, .649, sin(a + .13)) * (.496 + .036 * sin(51 * a) + .088 * cos(17 * a))
  const radius = r + relief * crest + erosion - .13 * ramp(3.55, 4.22, level) * broken
  const top = lower ? 0 : Math.max(0, (level - 3.54) / .68) * (.455 * crest - broken)
  const y = level + top + .165 * cos(a) - .094 * sin(a) - .128 * bell(a / .148)
  const x = radius * sin(a) + .066 * (y - 2.35)
  const z = radius * cos(a) + .081 * (y - 2.35)
  const rim = j === 2 || j === 9 ? .46 + .34 * sin(23 * a) : 0
  return [x, y, z, a * 1.1, y, ao * (1 - 2.41 * relief * (1 - crest)), .67 * ramp(-.32, 1, sin(7 * a + level)), rim]
}

// A carved bud at the join of the two bands on the brow.
const bud = [[1, -.18, .32], [1.04, -.01, .67], [.99, .059, .96], [.86, .069, .94],
  [.81, .035, .46], [.61, .083, .86], [.56, .092, .99], [.49, .055, .39], [.38, .069, .7], [.25, .128, 1], [0, .155, .95]]
function lotus(u, v, j) {
  const a = turn * u, [r, z, ao] = bud[j], y = 3.16 - .44 * r * cos(a)
  const x = r * .235 * sin(a) * (1 - .32 * cos(a))
  const flute = .5 + .5 * cos(12 * a)
  return [x + .066 * (y - 2.35), y, 1.172 + (y - 3.16) * .253 + z + flute * .024 * r, x, y, ao * (1 - .22 * flute * r), .28, j === 6 ? .75 : .05]
}

const shoulders = [
  [-1.14, 1.87, .96, .4], [.11, 1.83, 1.03, .63], [.41, 1.79, 1.014, .84],
  [.58, 1.702, .98, .91], [.682, 1.588, .935, .92], [.709, 1.44, .792, .54],
  [.742, 1.408, .788, .39], [.764, 1.38, .849, .8], [.806, 1.329, .85, .91],
  [.87, 1.144, .744, .84], [.908, 1.006, .61, .38], [.99, .82, .607, .41],
  [1.097, .772, .608, .52], [1.302, .722, .633, .45], [1.777, .665, .62, .32]
]
function robe(u, v, j) {
  const a = turn * (u - .5), [y, w, r, ao] = shoulders[j]
  const fold = .073 * cos(13 * a + 3 * y) + .043 * sin(19 * a - y)
  const drape = (.16 * sin(a) + .285 * cos(2 * a - .28) + .186 * cos(a)) * (1 - ramp(.82, 1.32, y))
  const flutes = fold * (1 - ramp(.47, .84, y)) + .023 * sin(37 * a)
  return [(w + flutes) * sin(a), y - drape, (r + flutes) * cos(a), 1.54 * a, y - drape, ao * (.85 + fold), .39 + .31 * sin(9 * a)]
}

// Sweep a grooved, tapering root or a smooth carved ring along its centreline.
function branch(batch, points, sides, rows, wood) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  const frames = path.computeFrenetFrames(rows, false), length = path.getLength()
  const centre = new THREE.Vector3(), p = new THREE.Vector3()
  batch.surface(sides, rows, (u, v, j) => {
    const f = path.getUtoTmapping(v) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(f))
    const r = mix(points[k][3], points[k + 1][3], f - k), a = turn * u
    const groove = wood ? .138 * cos(a * 4 + v * 11) + .073 * sin(6 * a - 7 * v) : 0
    path.getPointAt(v, centre)
    p.copy(centre).addScaledVector(frames.normals[j], r * (1 + groove) * cos(a))
      .addScaledVector(frames.binormals[j], r * (1 + groove) * sin(a))
    return [p.x, p.y, p.z, a * points[0][3], v * length, .8 + groove, wood ? .38 + groove : .12]
  })
}

const roots = [
  [[.16, 5.6, -1.44, .45], [-.69, 4.67, -.878, .53], [-1.23, 3.42, -.34, .422], [-1.37, 2.476, .087, .337],
    [-1.501, 1.17, .08, .438], [-1.912, .541, .78, .27], [-2.832, -.64, 1.53, .116]],
  [[.44, 5.39, -1.37, .39], [1.193, 3.72, -.635, .556], [1.39, 2.71, -.18, .317], [1.502, 1.32, -.197, .386],
    [1.87, .636, .166, .439], [2.819, .21, -.177, .213], [3.311, -.65, .14, .08]],
  [[1.12, 3.747, -.81, .284], [1.168, 3.568, .589, .181], [.842, 3.406, 1.012, .149],
    [.83, 3.122, 1.048, .117], [1.17, 2.61, .671, .094], [1.281, 1.5, .45, .062], [1.371, .76, .29, .023]],
  [[-1.21, 2.67, -.42, .201], [-1.34, 1.344, .428, .24], [-1.099, .863, .663, .202],
    [-.682, .477, 1.041, .136], [-.38, .108, 1.26, .091], [.247, -.64, 1.66, .052]],
  [[1.504, 1.774, -.449, .246], [1.41, 1.03, .196, .233], [1.54, .74, .79, .187],
    [1.234, .48, 1.026, .125], [.967, .149, 1.63, .089], [1.18, -.63, 2.114, .044]],
  [[-.45, 4.625, -.81, .21], [-.78, 4.426, .456, .191], [-.667, 3.945, .89, .133],
    [-.83, 3.598, .998, .122], [-1.167, 3.086, .714, .093], [-1.121, 2.719, .26, .041]],
  [[-1.387, 2.5, .02, .102], [-1.18, 1.781, .594, .14], [-1.199, 1.1, .68, .128],
    [-1.438, .67, .869, .074], [-1.32, -.62, 1.192, .062]],
  [[.948, 3.605, .784, .08], [.526, 3.242, 1.19, .075], [.328, 3.06, 1.23, .048],
    [.453, 2.635, 1.018, .035], [.803, 2.229, .521, .013]]
]

// Vine and tendril paths lie on the old roots. Each leaflet grows from
// its stem and folds along the midrib, casting a fine broken silhouette.
function ivy(tree, green, simple) {
  const trails = [
    [[-1.05, 3.4, .66], [-1.13, 3.13, .87], [-1.38, 2.73, .81], [-1.39, 2.04, .74], [-1.28, 1.55, .75]],
    [[-.31, 3.55, 1.09], [-.49, 3.18, 1.21], [-.73, 2.98, 1.04], [-.84, 2.67, .86], [-.926, 2.34, .77]],
    [[1.02, 3.54, .682], [1.198, 3.2, .93], [1.34, 2.77, .921], [1.392, 2.185, .786], [1.311, 1.72, .681], [1.396, 1.262, .673]],
    [[1.24, 3.073, .812], [1.516, 2.759, .497], [1.672, 2.368, .331], [1.764, 1.8, .233]],
    [[-.493, 3.27, 1.062], [-.718, 2.983, .979], [-1.02, 2.663, .715], [-1.099, 2.106, .603]]
  ]
  for (let i = 0; i < (simple ? 3 : trails.length); i++) {
    const path = trails[i], curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)))
    branch(tree, path.map((p, j) => [...p, j === path.length - 1 ? .002 : .016]), simple ? 4 : 6, simple ? 11 : 19, true)
    const n = simple ? 12 : 22
    for (let j = 0; j < n; j++) {
      const t = (j + .24 * sin(j * 5.2)) / n, p = curve.getPointAt(t)
      const a = (j % 2 ? 1 : -1) * (.82 + .42 * sin(j * 9.5 + i * 2.7))
      const length = (.184 + .063 * cos(i + j * 17.18)) * (1 - .52 * t)
      green.surface(4, simple ? 2 : 3, (u, v) => {
        const r = length * sin(v * PI) * (.46 - .2 * v)
        const d = r * cos(turn * u), l = length * v
        return [p.x + l * sin(a) + d * cos(a), p.y - l * cos(a) + d * sin(a) - .049 * v * v,
          p.z + .54 * l + r * sin(turn * u) * .27, p.x + d, p.y + l, .82 + .48 * cos(i + j * 3) + v * .23]
      })
    }
  }
}

function growth(batch, simple) {
  const random = seed => .5 + .5 * sin(seed * 91.173)
  // Keep patches fixed across quality levels. These sit on projecting lips
  // where leaf litter and water collect.
  const spots = [
    [-.89, 3.57, .835, .321], [-.414, 3.562, 1.109, .264], [.56, 3.478, 1.086, .24],
    [-1.103, 3.129, .439, .331], [.973, 2.993, .805, .24], [-.571, 3.167, 1, .141],
    [-1.347, 1.037, .51, .283], [1.522, .962, .25, .419], [-1.53, .76, .765, .268],
    [-.85, .754, .852, .243], [1.27, .635, .868, .263], [-.589, 4.128, .757, .279]
  ]
  for (let i = 0; i < spots.length; i++) {
    const [x, y, z, spread] = spots[i]
    for (let n = 0; n < (simple ? 2 : 4); n++) {
      const seed = i * 123 + n + 5
      const r = spread * (n === 0 ? .766 : .459)
      const cx = x + (n === 0 ? 0 : spread * (random(seed) - .5) * 1.63)
      const cy = y + spread * (random(seed + 91) - .5) * .372
      batch.surface(simple ? 7 : 9, simple ? 4 : 5, (u, v) => {
        const a = turn * u, b = PI * (v - .5), h = sin(b)
        const w = r * cos(b) * (1 + .147 * cos(4 * a + n) + .152 * sin(7 * b + 5 * a))
        return [cx + w * sin(a), cy + .664 * r * h, z + w * cos(a), a * r, r * b, .72 + .227 * h]
      })
    }
  }
}

export function createGuardian({ simple, stone, bark, moss }) {
  const group = new THREE.Group()
  group.name = 'Sleeping guardian'
  group.position.set(-3.25, 0, -6.1)
  group.rotation.y = .38
  const idol = carving(guardianStone(stone), 'Guardian • stone'), tree = carving(bark, 'Guardian • roots'), green = carving(moss, 'Guardian • moss')
  idol.surface(simple ? 78 : 132, simple ? 68 : 112, face)
  idol.surface(simple ? 66 : 132, crown.length - 1, diadem)
  idol.surface(simple ? 24 : 48, bud.length - 1, lotus)
  idol.surface(simple ? 48 : 88, shoulders.length - 1, robe)
  for (const side of [-1, 1]) {
    // The auricle tapers down into the carved pendant.
    idol.surface(simple ? 12 : 22, simple ? 11 : 19, (u, v) => {
      const a = turn * u, b = PI * (v - .5), r = cos(b)
      const x = r * sin(a), y = sin(b), hollow = bell((x - side * .11) / .54) * bell((y - .18) / .56)
      return [side * (1.014 + .066 * y) + .214 * x, 2.119 + .573 * y, .134 + .259 * r * cos(a) - .194 * hollow,
        a * .205, b * .46, .87 - .557 * hollow, .243]
    })
    const hoop = []
    for (let i = 0; i <= 10; i++) {
      const a = turn * i / 10
      hoop.push([side * (1.015 + .15 * sin(a)), 1.505 + .277 * cos(a), .257 + .087 * sin(a), .068])
    }
    branch(idol, hoop, simple ? 6 : 10, simple ? 14 : 24, false)
  }
  for (const path of roots) branch(tree, path, simple ? 8 : 13, simple ? 18 : 31, true)
  growth(green, simple)
  ivy(tree, green, simple)
  group.add(idol.finish(), tree.finish(), green.finish())
  return group
}
