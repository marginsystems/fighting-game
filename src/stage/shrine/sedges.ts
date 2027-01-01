import type { Grove } from './surfaces.ts'
import * as THREE from 'three'
import { bank } from './forest.ts'
import { dapple } from './dapple.ts'

export function sedges({
  group,
  simple,
  uniforms,
}: Grove): THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  let seed = 8363
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const v: number[] = [],
    uv: number[] = [],
    normals: number[] = [],
    faces: number[] = []
  const rows = simple ? 2 : 4
  const clumps = simple ? 99 : 184,
    blades = simple ? 18 : 33
  for (let i = 0; i < blades; i++) {
    const a = 2.39996 * i + 0.5 * random(),
      spread = random()
    const h = (0.14 + 0.26 * random()) * (1 - 0.43 * spread)
    const width = 0.0048 + 0.005 * random()
    const c = Math.cos(a),
      s = Math.sin(a),
      phase = random()
    for (let j = 0; j <= rows; j++) {
      const t = j / rows,
        k = v.length / 3
      const arc = 0.12 * spread + 0.045 * t + 0.138 * t * t * spread
      for (const d of [-1, 1]) {
        const l = d * width * (1.01 - t * t)
        v.push(arc * c - l * s, h * (t - 0.26 * spread * t * t * t), arc * s + l * c)
        normals.push(c - d * s * 0.4, 0.18 + 1.2 * t, s + d * c * 0.4)
        uv.push(phase, t)
      }
      if (j) faces.push(k - 2, k - 1, k, k - 1, k + 1, k)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(faces)
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: `
      ${dapple}
      uniform vec4 landings[3];
      uniform float cool, sunlight;
      varying vec3 shade;
      void main() {
        vec3 root = instanceMatrix[3].xyz, p = mat3(instanceMatrix)*position;
        vec3 n = normalize(mat3(instanceMatrix)*normal);
        float phase = 3.4*root.x + 1.6*root.z - 1.92*uGroveClock;
        vec2 wind = vec2(.025 + .052*sin(phase) + .015*cos(phase*2.65+uv.x),.018*cos(phase*.77));
        for (int i=0;i<3;i++) {
          vec4 hit = landings[i];
          vec2 delta = root.xz-hit.xy;
          float dist = length(delta), age = max(0.,hit.z - .09*dist);
          wind += delta * hit.w * sin(14.*age) * exp(-4.3*age-dist) * .71;
        }
        p.xz += uv.y*uv.y*wind;
        p.y -= uv.y*uv.y*length(wind)*.23;
        vec3 at = root + p;
        float dir = abs(dot(n,uGroveSun));
        float lit = canopy(at) * (.45+.73*dir);
        float lightness = smoothstep(-.17,1.12,uv.y);
        vec3 colour = mix(vec3(.031,.071,.018),vec3(.228,.293,.052),uv.x);
        float seed = fract(sin(dot(root.xz,vec2(13.,23.)))*726.3);
        colour = mix(colour,vec3(.43,.263,.093),smoothstep(.76,1.,seed)*uv.y);
        shade = colour * (cool*vec3(.42,.58,.78) + sunlight*lit*vec3(2.67,2.1,.87)) *
          (.115 + lightness * (.77 + .5*seed));
        gl_Position = projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader: `
      varying vec3 shade;
      uniform float gain;
      void main() { gl_FragColor = vec4(shade * gain,1.); }`,
  })
  const mesh = new THREE.InstancedMesh(g, m, clumps)
  const o = new THREE.Object3D()
  for (let i = 0; i < clumps; i++) {
    const x = (random() - 0.5) * 10.8,
      fore = i % 8 === 0
    const z = fore ? 1.53 + random() * 0.72 : -1.1 - random() ** 1.6 * 1.86
    const k = 0.61 + 0.76 * random()
    o.position.set(x, bank(x, z) - 0.008, z)
    o.rotation.y = random() * 6.28
    o.scale.set(k, k * (fore ? 0.31 : 0.47 + 0.85 * THREE.MathUtils.smoothstep(-z, 1.19, 2.82)), k)
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
  }
  mesh.name = 'Sedges'
  group.add(mesh)
  return mesh
}
