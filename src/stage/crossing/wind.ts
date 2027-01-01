// @ts-nocheck
import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

function plumeMap() {
  const size = 128,
    pixels = new Uint8Array(size * size),
    noise = new ImprovedNoise()
  for (let i = 0; i < pixels.length; i++) {
    const u = ((i % size) + 0.5) / size - 0.5,
      v = (Math.floor(i / size) + 0.5) / size - 0.5
    let value = 0.46
    for (let f = 4; f <= 64; f *= 2) value += (noise.noise(u * f, v * f, 0.17) * 2.9) / f
    pixels[i] = 255 * Math.max(0, 1 - 4 * (u * u + v * v)) ** 2 * T.MathUtils.clamp(value, 0, 1)
  }
  const tex = new T.DataTexture(pixels, size, size, T.RedFormat)
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export function createWind({ group, low, blue, gain }) {
  const fly = streamers(group, low)
  const texture = plumeMap(),
    count = low ? 40 : 89,
    grit = low ? 136 : 412
  const uniforms = {
    cloud: { value: texture },
    blue,
    gain,
    density: { value: 1 },
    drift: { value: 0 },
    time: { value: 0 },
    rush: { value: 0 },
  }
  let seed = 436
  function rng() {
    return (seed = (seed * 16807) % 2147483647) / 2147483647
  }
  function particles(n, cloud) {
    const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
    geometry.instanceCount = n
    const seeds = new Float32Array(n * 4)
    for (let i = 0; i < seeds.length; i++) seeds[i] = rng()
    geometry.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
    const material = new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      defines: cloud ? { PLUME: 1 } : {},
      vertexShader: `
        attribute vec4 seed;
        uniform float drift, time, rush;
        varying float alpha;
        varying vec2 st;
        void main(){
          float cycle=fract(seed.x+drift*(.52+seed.y*.36));
          float x=10.-20.*cycle;
          float wave=sin(time*3.2+seed.z*69.);
          float z=-1.5-3.4*seed.z;
          float y=-.35+seed.w*1.12+.35*wave;
          alpha=smoothstep(0.,.13,cycle)*(1.-smoothstep(.85,1.,cycle));
          vec2 size;
          #ifdef PLUME
            size=vec2(4.3+3.*seed.w,.92+seed.y*1.7);
            if(seed.z<.17){z=seed.w*2.-1.;y=.07+.1*wave;size*=vec2(.81,.28);}
            alpha*=.102+rush*.158;
          #else
            z=1.44-seed.y*6.;
            y=seed.w*seed.w*3.+.09+wave*.065;
            size=vec2(.014+seed.y*.09,.002+seed.z*.005);
            alpha*=.48;
          #endif
          vec3 pos=vec3(x,y,z);
          pos.xy+=position.xy*size;
          pos.y+=position.x*wave*size.y*.47;
          st=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        }`,
      fragmentShader: `
        uniform float blue, gain, density;
        uniform sampler2D cloud;
        varying vec2 st;
        varying float alpha;
        void main(){
          #ifdef PLUME
            float a=texture2D(cloud,st).r;
            vec3 tint=vec3(1.15,.63,.313);
          #else
            float a=sin(st.x*3.14159);
            vec3 tint=vec3(2.9,1.84,.85);
          #endif
          gl_FragColor=vec4(tint*blue*gain,a*alpha*density);
        }`,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 5
    group.add(mesh)
  }
  particles(count, true)
  particles(grit, false)
  const clouds = Array.from({ length: low ? 12 : 28 }, () => {
    const mat = new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
    mat.onBeforeCompile = (s) => {
      s.uniforms.smoke = { value: texture }
      s.fragmentShader =
        'uniform sampler2D smoke;\n' +
        s.fragmentShader.replace('#include <map_particle_fragment>', 'diffuseColor.a*=texture2D(smoke,vUv).r;')
    }
    const puff = new T.Sprite(mat)
    puff.visible = false
    group.add(puff)
    return { puff, t: 2 }
  })
  let start = 0
  return {
    kick({ x = 0, z = 0, power = 1 } = {}) {
      for (let i = 0; i < (low ? 4 : 7); i++) {
        const o = clouds[start++ % clouds.length]
        Object.assign(o, {
          t: 0,
          x,
          z,
          vx: rng() * 4 - 2,
          vy: 0.17 + rng() * 0.57,
          size: (0.47 + rng()) * Math.min(2, power),
        })
        o.puff.material.rotation = rng() * 6
      }
    },
    update(dt, air, rush) {
      uniforms.density.value = air.dust
      uniforms.drift.value += dt * (0.34 + 0.82 * air.wind + 0.3 * air.speed)
      uniforms.time.value += dt
      uniforms.rush.value = rush
      fly(uniforms.time.value, air.wind, air.speed, rush)
      for (const o of clouds) {
        if (o.t > 1) continue
        o.t += dt * 1.43
        const t = o.t,
          p = o.puff
        p.visible = t < 1
        p.position.set(o.x + t * (o.vx - t * 5 * air.wind), 0.08 + o.vy * t, o.z)
        p.scale.setScalar(o.size * (0.5 + 1.6 * t))
        p.material.color.setRGB(1.51, 0.93, 0.46).multiplyScalar(gain.value * blue.value)
        p.material.opacity = T.MathUtils.smoothstep(t, 0, 0.075) * (1 - t) ** 2 * air.dust
      }
    },
    reset() {
      for (const o of clouds) {
        o.t = 2
        o.puff.visible = false
      }
    },
    dispose() {
      texture.dispose()
    },
  }
}

function streamers(group, low) {
  const n = low ? 12 : 28
  const cloth = new T.MeshStandardMaterial({ color: 0x9f2c12, roughness: 0.91, side: T.DoubleSide, vertexColors: true })
  const tails = []
  for (const i of [-1, 2]) {
    for (const k of [0, 1]) {
      const g = new T.PlaneGeometry(1, 1, n, 3)
      const uv = g.attributes.uv,
        p = g.attributes.position
      const dye = new Float32Array(p.count * 3)
      for (let j = 0; j < p.count; j++) {
        const x = uv.getX(j),
          y = uv.getY(j)
        const value = 0.48 + 0.52 * y
        dye.set(x > 0.18 && x < 0.24 ? [1.95, 5.3, 6] : [value, value, value], 3 * j)
      }
      g.setAttribute('color', new T.BufferAttribute(dye, 3))
      const flag = new T.Mesh(g, cloth)
      flag.position.set(i * 1.56, i < 0 ? 0.32 : 0.25, -1.74)
      flag.frustumCulled = false
      group.add(flag)
      tails.push({ p, uv, g, len: (i < 0 ? 0.47 : 0.64) * (k ? 0.68 : 1), phase: i * 5.12 + k * 2.02, k })
    }
  }
  return (t, wind, speed, wake) => {
    const pull = 0.5 * wind + 0.5 * speed
    for (const { p, uv, g, len, phase, k } of tails) {
      for (let j = 0; j < p.count; j++) {
        const u = uv.getX(j),
          v = uv.getY(j) - 0.5
        const angle = phase + u * 10 - t * 18
        const width = 0.063 * (1 - u ** 3 * 0.48) * v
        const length = len * (u + Math.sin(v * 10 + phase) * 0.029 * u ** 5)
        const flick = (0.014 + 0.032 * pull + 0.023 * wake) * u * Math.sin(angle)
        p.setXYZ(
          j,
          -length * (0.39 + 0.58 * pull),
          width + flick - u * (0.175 * (1 - pull) + k * 0.046),
          0.01 + u * 0.046 * (1 + Math.cos(angle * 0.63)) + 0.59 * width * Math.sin(angle),
        )
      }
      p.needsUpdate = true
      g.computeVertexNormals()
    }
  }
}
