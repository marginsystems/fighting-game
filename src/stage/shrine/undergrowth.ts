import type { Grove } from './surfaces.ts'
import type { Textures, Slam } from '../options.ts'
import * as THREE from 'three'
import { clamp, smooth } from '../../math.ts'
import { sedges } from './sedges.ts'
import { bank } from './forest.ts'
import { dapple } from './dapple.ts'

const beds = [
  [-4.67, -0.94, 1.24],
  [4.55, -0.97, 1.12],
  [-2.59, -1.74, 1.29],
  [1.69, -2.21, 1.56],
  [-0.49, -1.38, 0.84],
  [3.48, -1.42, 1.12],
  [-3.81, -2.76, 1.76],
  [4.28, -1.54, 1.41],
  [-1.44, -3.07, 1.43],
  [0.48, -2.69, 1.12],
  [2.42, -2.49, 1.61],
  [-3.67, -1.22, 1.07],
  [2.16, -1.16, 0.84],
  [-4.94, -2.04, 1.42],
  [-1.85, -1.1, 0.74],
  [3.64, -2.76, 1.09],
  [-2.38, -2.56, 1.51],
]
const near = [-2.21, 3.93, 1.64, -4.15, -0.56, 2.79, -3.23, 0.72]

function plant(mesh: THREE.InstancedMesh, fronds: boolean) {
  const pose = new THREE.Object3D()
  let seed = fronds ? 207 : 480
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < mesh.count; i++) {
    const foreground = !fronds && i % 6 === 0
    const [cx, cz, size] = beds[(fronds ? i : 5 * i) % beds.length]
    const angle = random() * Math.PI * 2
    const spread = fronds ? (i < beds.length ? 0.08 : 0.38 + random() * 0.28) : 0.22 + 0.54 * random()
    const x = foreground
      ? near[(i / 6) % near.length] + random() * 0.65 - 0.32
      : clamp(cx + Math.cos(angle) * spread, -4.96, 4.96)
    const lip = Math.abs(x) > 4 ? -0.8 : -1
    const z = foreground
      ? 1.57 + random() * 0.69
      : clamp(cz + Math.sin(angle) * spread + (fronds ? 0 : 0.16), -3.4, lip - random() * 0.19)
    const scale = size * (fronds ? 0.82 + random() * 0.46 : 0.64 + random() * 0.53)
    const height = foreground ? 0.21 + 0.23 * random() : scale * (0.69 + 0.39 * smooth(0.85, 2.52, -z))
    const width = foreground ? 0.74 + random() * 0.4 : scale * (0.94 + random() * 0.26)
    pose.position.set(x, bank(x, z) - 0.009, z)
    pose.rotation.y = random() * Math.PI * 2
    pose.scale.set(width, height, width * (0.82 + 0.31 * random()))
    pose.updateMatrix()
    mesh.setMatrixAt(i, pose.matrix)
  }
}

function clusters(mesh: THREE.InstancedMesh, kind: number) {
  const pose = new THREE.Object3D()
  const yard = [
    [-1.67, -1.94],
    [1.18, -2.09],
    [-3.21, -1.92],
    [2.72, -1.73],
    [-0.64, -1.88],
    [4.37, -1.64],
    [-4.93, -2.5],
    [3.99, -2.07],
    [0.66, -1.75],
    [-1.25, -2.58],
    [2.12, -2.92],
    [-3.35, -2.67],
    [1.86, -1.64],
    [-2.53, -1.62],
    [4.75, -2.86],
  ]
  let seed = 30 + kind
  function rand() {
    seed = (seed * 48271) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < mesh.count; i++) {
    const [cx, cz] = yard[(i * 7 + kind * 11) % yard.length]
    const x = cx + (rand() - 0.5) * 0.62
    const z = cz + (rand() - 0.5) * 0.42
    const w = [0.98, 1.82, 1.68, 1.96][kind] * (0.75 + 0.61 * rand())
    pose.position.set(x, bank(x, z) - 0.008, z)
    pose.rotation.set(0.22 * rand() - 0.11, rand() * 6.28, (rand() - 0.5) * 0.46, 'YXZ')
    pose.scale.set(w, w * (kind === 3 ? 1.85 : 1.3), w)
    pose.updateMatrix()
    mesh.setMatrixAt(i, pose.matrix)
  }
}

const vertex = `
  uniform float time;
  uniform vec4 landings[3];
  varying vec2 scanUV;
  varying vec3 here, up;
  varying float tip, warmth;
  vec3 tilt(vec3 v, vec3 axis, vec2 cs) {
    return v * cs.x + cross(axis,v) * cs.y + axis * dot(v,axis) * (1. - cs.x);
  }
  void main() {
    mat4 plant = modelMatrix * instanceMatrix;
    mat3 basis = mat3(plant);
    vec3 root = plant[3].xyz, branch = basis * position;
    vec3 sizes = vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
    vec3 n = normalize(basis * (normal / sizes));
    float phase = dot(root.xz, vec2(.92,-.63)) - time * 1.28;
    float rustle = 7.9 * branch.x + 4.3 * branch.z + phase * 1.7 + time * 6.1;
    float swell = .5 + .5 * sin(phase * .51 + .46 * sin(time * .83));
    float sway = .046 + .052 * sin(phase) + swell * (.084 + .036 * sin(rustle));
    vec2 bend = vec2(sway, .047 * cos(phase * .79) + .015 * sin(rustle));
    for (int i = 0; i < 3; i++) {
      vec4 hit = landings[i];
      if (hit.z >= 1.62) continue;
      vec2 radial = root.xz - hit.xy;
      float r = length(radial), t = max(0.,hit.z - .074 * r);
      float pulse = sin(15. * t) * exp(-4.8 * t) * (1. - smoothstep(.66,2.92,r));
      bend += radial / max(r,.01) * pulse * hit.w;
    }
    tip = clamp(3.15 * position.y + .65 * length(position.xz),0.,1.);
    float a = min(.76, length(bend) * tip * (.38 + .62 * tip));
    vec2 cs = vec2(cos(a),sin(a));
    vec3 axis = normalize(vec3(bend.y,.0001,-bend.x));
    vec3 bent = tilt(branch,axis,cs);
    bent.y = max(.14 * branch.y,bent.y);
    here = root + bent;
    up = tilt(n,axis,cs);
    scanUV = uv;
    warmth = .5 + .5 * sin(dot(root.xz,vec2(12.872,8.37)));
    gl_Position = projectionMatrix * viewMatrix * vec4(here,1.);
  }
`

const fragment = `
  ${dapple}
  uniform sampler2D leafColour;
  uniform float gain, multisampled, sunlight, cool;
  varying vec2 scanUV;
  varying vec3 here, up;
  varying float tip, warmth;
  #ifdef DETAIL
    uniform sampler2D leafNR;
  #endif
  void main() {
    vec4 leaf = texture2D(leafColour,scanUV);
    float edge = max(.035,.64 * fwidth(leaf.a));
    float coverage = smoothstep(.36 - edge,.36 + edge,leaf.a);
    #ifdef DETAIL
      vec3 dx = dFdx(here), dy = dFdy(here);
      vec2 du = dFdx(scanUV), dv = dFdy(scanUV);
    #endif
    if (coverage < mix(.5,.025,multisampled)) discard;

    vec3 n = normalize(up);
    float rough = .67;
    #ifdef DETAIL
      vec3 packedNR = textureGrad(leafNR,scanUV,du,dv).rgb;
      vec2 xy = packedNR.xy * 2. - 1.;
      vec3 bx = cross(dy,n), by = cross(n,dx);
      vec3 T = bx * du.x + by * dv.x, B = bx * du.y + by * dv.y;
      float s = inversesqrt(max(1e-12,max(dot(T,T),dot(B,B))));
      n = normalize(n * sqrt(max(.07,1. - dot(xy,xy))) + s * (T * xy.x + B * xy.y));
      rough = clamp(packedNR.b,.23,1.);
    #endif

    if (!gl_FrontFacing) n = -n;
    vec3 ray = cameraPosition - here, eye = normalize(ray);
    float light = canopy(here);
    float incidence = dot(n,uGroveSun);
    float through = pow(max(dot(-eye,uGroveSun),0.),3.);
    vec3 sky = vec3(.48,.64,.87) * (.8 + .2 * n.y);
    vec3 direct = vec3(3.65,2.86,1.48) * (.12 + .88 * max(incidence,0.));
    vec3 back = vec3(2.9,2.31,1.02) * max(-incidence,0.) * (.44 + through);
    vec3 albedo = leaf.rgb * mix(vec3(.73,1.04,.89),vec3(1.04,1.03,.66),warmth);
    vec3 c = albedo * (sky * cool + light * (direct + back) * sunlight);
    #ifdef BLOSSOM
      float yellow = smoothstep(.12,.59,leaf.r-leaf.b)*smoothstep(.42,.68,leaf.r);
      float purple = smoothstep(.1,.45,leaf.r-leaf.g)*smoothstep(.16,.43,leaf.b);
      vec3 petal = warmth < .38 ? vec3(.225,.345,.77) : vec3(.69,.058,.172);
      vec3 pigment = mix(c,petal*(.3+leaf.r*.7),purple);
      c = mix(pigment,vec3(.95,.83,.58)*leaf.r,yellow)*(.94+.55*light);
    #endif
    vec3 h = normalize(eye + uGroveSun);
    float gloss = pow(max(dot(h,n),0.),mix(66.,9.,rough));
    c += vec3(.087,.079,.052) * sunlight * light * (1. - rough) * gloss * max(incidence,0.);
    c *= .49 + .85 * smoothstep(.02,.83,tip);
    float fog = .16 * smoothstep(4.,12.,length(ray)-max(0.,cameraPosition.z-6.));
    gl_FragColor = vec4(mix(c,vec3(.129,.196,.198),fog) * gain,coverage);
  }
`

interface Foliage extends Grove {
  fern: THREE.BufferGeometry
  grass: THREE.BufferGeometry
  meadow?: THREE.BufferGeometry[]
  textures: Textures
}
interface Undergrowth {
  slam(options?: Slam): void
  update(dt?: number): void
  reset(): void
  dispose(): void
}
export function undergrowth({ group, simple, uniforms, fern, grass, meadow = [], textures }: Foliage): Undergrowth {
  const hits = Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 2, 0))
  const cost = (g: THREE.BufferGeometry) => (g.index || g.attributes.position).count / 3
  const limit = simple ? 22999 : 69999
  const ferns = Math.min(simple ? 13 : 40, Math.floor((0.46 * limit) / cost(fern)))
  const tufts = Math.min(simple ? 43 : 130, Math.floor((limit - ferns * cost(fern)) / cost(grass)))
  function patch(name: string, geometry: THREE.BufferGeometry, n: number, species = -1) {
    const multisampled = { value: 0 }
    const material = new THREE.ShaderMaterial({
      defines: { ...(!simple && { DETAIL: 1 }), ...(species >= 0 && species < 2 && { BLOSSOM: 1 }) },
      uniforms: {
        ...uniforms,
        multisampled,
        landings: { value: hits },
        leafColour: { value: textures[name] },
        leafNR: { value: textures[name + 'NR'] || null },
      },
      vertexShader: vertex,
      fragmentShader: fragment,
      side: THREE.DoubleSide,
      alphaToCoverage: true,
    })
    const mesh = new THREE.InstancedMesh(geometry, material, n)
    mesh.name = 'Shrine ' + name
    mesh.onBeforeRender = (renderer) => {
      multisampled.value = (renderer.getRenderTarget()?.samples ?? 0) > 0 ? 1 : 0
    }
    if (species < 0) plant(mesh, name === 'fern')
    else clusters(mesh, species)
    group.add(mesh)
    return mesh
  }
  const meshes = [patch('fern', fern, ferns), patch('grass', grass, tufts)]
  meshes.push(sedges({ group, simple, uniforms: { ...uniforms, landings: { value: hits } } }))
  meadow.forEach((g, i) => meshes.push(patch('meadow', g, (simple ? [8, 12, 8, 7] : [16, 31, 21, 16])[i], i)))
  return {
    slam({ x = 0, z = 0, power = 1 }: { x?: number; z?: number; power?: number } = {}) {
      const hit = hits.reduce((old, p) => (p.z > old.z ? p : old))
      if (hit.z > 0.88) hit.set(x, z, 0, clamp(power, 0, 1.42))
    },
    update(dt = 0) {
      for (const hit of hits) if (hit.z < 2) hit.z += dt
    },
    reset() {
      for (const hit of hits) hit.z = 2
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose()
    },
  }
}
