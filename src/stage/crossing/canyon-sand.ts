import * as T from 'three'
import { sunGlsl } from './sun.ts'
import { tile } from './canyon-stone.ts'

type Level = { value: number }

const head = `
uniform float mistLight, mistGain, mistSun;
uniform sampler2D rockMap, rockRelief, rockPack;
varying vec3 strata;
varying vec3 facing;
varying float shone;
const vec3 sunWay = ${sunGlsl};
float rockHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rockNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(rockHash(i), rockHash(i + vec2(1, 0)), f.x), mix(rockHash(i + vec2(0, 1)), rockHash(i + 1.), f.x), f.y);
}
float rockLum(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
`

const surface = `
  vec3 gn = normalize(facing);
  vec3 bw = pow(abs(gn), vec3(5.));
  bw /= bw.x + bw.y + bw.z;
  vec3 sp = strata / ${tile.toFixed(1)};
  vec2 ux = sp.zy, uy = sp.xz * 1.3, uz = sp.xy;
  vec3 stone = texture2D(rockMap, ux).rgb * bw.x + texture2D(rockMap, uy).rgb * bw.y + texture2D(rockMap, uz).rgb * bw.z;
  vec3 pack = texture2D(rockPack, ux).rgb * bw.x + texture2D(rockPack, uy).rgb * bw.y + texture2D(rockPack, uz).rgb * bw.z;
  float lum = rockLum(stone);
  float relief = clamp(lum / .12, .4, 1.8);
  float broad = rockNoise(strata.xy * .045 + strata.z * .03) * .65 + rockNoise(strata.zy * .13 + 5.) * .35;
  stone = mix(vec3(lum), stone, .8) * vec3(1.04, 1.08, 1.14);
  float y = strata.y + 1.2 * rockNoise(strata.xz * .08) + .3 * (relief - 1.);
  float band = rockNoise(vec2(y * .45, 3.1));
  float fine = rockNoise(vec2(y * 2.6, 7.7));
  vec3 beds = mix(vec3(.98, .84, .78), vec3(1.2, 1.12, 1.02), smoothstep(.35, .7, band)) * (.9 + .2 * fine);
  float varnish = smoothstep(.55, .85, rockNoise(vec2((strata.x + strata.z) * .7, strata.y * .06)));
  float cap = smoothstep(.55, .85, gn.y + (relief - 1.) * .3);
  vec3 dust = vec3(lum * 1.15 + .015) * vec3(1.3, 1., .8);
  stone = mix(stone * beds * (1. - .32 * varnish), dust * (.85 + .3 * fine), cap * .5);
  diffuseColor.rgb *= stone * (.8 + .4 * broad);
`

const relief = `
  {
    vec3 tx = texture2D(rockRelief, ux).xyz * 2. - 1., ty = texture2D(rockRelief, uy).xyz * 2. - 1., tz = texture2D(rockRelief, uz).xyz * 2. - 1.;
    float k = 1.15;
    tx = vec3(tx.xy * k + gn.zy, abs(tx.z) * gn.x);
    ty = vec3(ty.xy * k + gn.xz, abs(ty.z) * gn.y);
    tz = vec3(tz.xy * k + gn.xy, abs(tz.z) * gn.z);
    vec3 wn = normalize(tx.zyx * bw.x + ty.xzy * bw.y + tz.xyz * bw.z);
    normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);
  }
`

const air = `
  {
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    float d = length(vViewPosition);
    float form = dot(gn, sunWay);
    float grainLit = dot(wn, sunWay);
    float lit = smoothstep(.3, .72, form + (grainLit - form) * .5) * mix(.12, 1., shone);
    float open = clamp(pack.r * 1.05, 0., 1.) * (.75 + .25 * relief);
    vec3 key = vec3(1., .84, .66) * 2.5 * lit * (.7 + .45 * max(grainLit, 0.));
    vec3 skyFill = vec3(.24, .31, .5) * (.6 + .4 * wn.y) * (.85 + .3 * wn.z);
    vec3 bounce = vec3(.26, .13, .07) * (.6 - .4 * wn.y);
    vec3 fill = skyFill * mistLight * 1.28 + bounce * mistSun;
    outgoingLight = diffuseColor.rgb * (key * mistSun + fill * open);
    float deep = max(-strata.y - 2. + 1.5 * rockNoise(strata.xz * .05), 0.);
    float haze = 1. - exp(-.0046 * max(d - 36., 0.) - deep * .02);
    vec3 sky = mix(vec3(.11, .13, .2), vec3(.56, .67, .9), smoothstep(40., 220., d));
    vec3 scatter = mix(sky, vec3(.6, .47, .42), .4 * smoothstep(2., 22., deep));
    outgoingLight = mix(outgoingLight, scatter * mistLight, haze) * mistGain;
  }
`

export function sandstone(
  rock: T.MeshStandardMaterialParameters,
  blue: Level,
  gain: Level,
  sun: Level,
): T.MeshStandardMaterial {
  const material = new T.MeshStandardMaterial({ vertexColors: true, name: 'Sandstone', roughness: 0.95 })
  material.customProgramCacheKey = () => 'sandstone'
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      mistLight: blue,
      mistGain: gain,
      mistSun: sun,
      rockMap: { value: rock.map ?? null },
      rockRelief: { value: rock.normalMap ?? null },
      rockPack: { value: rock.roughnessMap ?? null },
    })
    s.vertexShader =
      'attribute float sunlit; varying float shone; varying vec3 strata; varying vec3 facing;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nstrata = position; facing = normal; shone = sunlit;',
      )
    s.fragmentShader =
      head +
      s.fragmentShader
        .replace('#include <map_fragment>', surface)
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = clamp(roughness * (.75 + .3 * pack.g), .6, 1.);',
        )
        .replace('#include <normal_fragment_maps>', relief)
        .replace('#include <opaque_fragment>', air + '#include <opaque_fragment>')
  }
  return material
}
