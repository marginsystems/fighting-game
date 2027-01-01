import type { Slam } from '../options.ts'
import { clamp } from '../../math.ts'
import { streamers } from './streamers.ts'
import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

function plumeMap() {
  const size = 128,
    pixels = new Uint8Array(size * size * 4).fill(255),
    noise = new ImprovedNoise()
  for (let i = 0; i < size * size; i++) {
    const u = ((i % size) + 0.5) / size - 0.5,
      v = (Math.floor(i / size) + 0.5) / size - 0.5
    let value = 0.46
    for (let f = 4; f <= 64; f *= 2) value += (noise.noise(u * f, v * f, 0.17) * 2.9) / f
    pixels[i * 4 + 3] = 255 * Math.max(0, 1 - 4 * (u * u + v * v)) ** 2 * clamp(value)
  }
  const tex = new T.DataTexture(pixels, size, size, T.RGBAFormat)
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

interface WindOptions {
  group: T.Group
  low: boolean
  blue: { value: number }
  gain: { value: number }
}
interface Wind {
  kick(options?: Slam): void
  update(dt: number, air: { wind: number; speed: number; dust: number }, rush: number): void
  reset(): void
  dispose(): void
}
export function createWind({ group, low, blue, gain }: WindOptions): Wind {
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
  function particles(n: number, cloud: boolean) {
    const geometry = new T.InstancedBufferGeometry()
    const quad = new T.PlaneGeometry()
    geometry.setIndex(quad.index)
    geometry.setAttribute('position', quad.attributes.position)
    geometry.setAttribute('uv', quad.attributes.uv)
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
          float y=-.44+seed.w*.98+.26*wave;
          alpha=smoothstep(0.,.13,cycle)*(1.-smoothstep(.85,1.,cycle));
          vec2 size;
          #ifdef PLUME
            size=vec2(4.3+3.*seed.w,.64+seed.y*1.42);
            if(seed.z<.17){z=seed.w*2.-1.;y=.07+.1*wave;size*=vec2(.81,.28);}
            alpha*=.074+rush*.177;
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
            float a=texture2D(cloud,st).a;
            vec3 tint=vec3(1.04,.52,.204);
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
    const puff = new T.Sprite(mat)
    puff.visible = false
    group.add(puff)
    return { puff, t: 2, x: 0, z: 0, vx: 0, vy: 0, size: 0 }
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
    update(dt: number, air: { wind: number; speed: number; dust: number }, rush: number) {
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
        p.scale.set(o.size * (0.65 + 1.91 * t), o.size * (0.3 + 0.91 * t), 1)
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
