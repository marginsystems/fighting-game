import * as T from 'three'
import { cabinGlsl } from './cabinLight.ts'
import type { CabinUniforms } from './cabinLight.ts'
import { saloonStart } from './coachLayout.ts'

const inside = `
  vec3 cabinP = cabinAt;
  float indoors = step(abs(cabinP.z), 1.305) * step(.15, cabinP.y) * step(cabinP.y, 2.3) * step(${saloonStart(0).toFixed(2)}, cabinP.x);
  if (indoors > .5) {
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    reflectedLight.directDiffuse = vec3(0.);
    reflectedLight.directSpecular = vec3(0.);
    float through = cabinThrough(cabinP);
    if (through > 0.) {
      IncidentLight beam;
      beam.direction = normalize((viewMatrix * vec4(cabinL, 0.)).xyz);
      beam.color = cabinKey * sunlight * cabinMix.z * through * cabinCast(cabinP + wn * .01, 3.);
      beam.visible = true;
      RE_Direct(beam, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
    vec3 fill = cabinFill(cabinP + wn * .12, wn) * mix(.9, 1., smoothstep(-1.2, .8, cabinP.z));
    irradiance = fill * PI;
    iblIrradiance = vec3(0.);
    vec3 r = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
    radiance = cabinFill(cabinP + wn * .12, r) + vec3(.6, .7, .9) * blue * cabinWindow(cabinP, r, .1 + material.roughness) * .8;
  }
`

const outside = `
  if (indoors < .5) {
    outgoingLight -= (reflectedLight.directDiffuse + reflectedLight.directSpecular) * .3;
    float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
    outgoingLight *= (peak > 1.2 ? (1.2 + (peak - 1.2) / (1. + (peak - 1.2) * .9)) / peak : 1.);
  }
  outgoingLight *= gain;
`

const noise = `
float cabinHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cabinNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(cabinHash(i), cabinHash(i + vec3(1, 0, 0)), f.x), mix(cabinHash(i + vec3(0, 1, 0)), cabinHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(cabinHash(i + vec3(0, 0, 1)), cabinHash(i + vec3(1, 0, 1)), f.x), mix(cabinHash(i + vec3(0, 1, 1)), cabinHash(i + 1.), f.x), f.y), f.z);
}
`
const weave = `
  {
    float near = 1. - smoothstep(.002, .008, length(fwidth(cabinAt)));
    float nap = cabinNoise(cabinAt * 9.) * .6 + cabinNoise(cabinAt * 31.) * .4;
    float thread = cabinNoise(cabinAt * vec3(260., 90., 260.));
    diffuseColor.rgb *= (.78 + .44 * nap) * mix(1., .8 + .4 * thread, near);
  }
`
const patina = `
  {
    float wear = cabinNoise(cabinAt * vec3(14., 40., 14.)) * .65 + cabinNoise(cabinAt * 70.) * .35;
    diffuseColor.rgb *= mix(vec3(.62, .58, .52), vec3(1.08, 1.04, 1.), smoothstep(.25, .7, wear));
    roughnessFactor = clamp(roughnessFactor * (.75 + .7 * (1. - wear)), .2, 1.);
  }
`
const plush = `
  {
    float rim = pow(1. - clamp(dot(normal, geometryViewDir), 0., 1.), 3.);
    reflectedLight.indirectDiffuse += (irradiance + iblIrradiance) * RECIPROCAL_PI * (diffuseColor.rgb * 1.5 + .02) * rim;
    reflectedLight.directDiffuse *= 1. + rim;
  }
`

type Grain = 'plain' | 'weave' | 'patina'

export function shadeCabin(material: T.MeshStandardMaterial, cabin: CabinUniforms, low: boolean, grain: Grain): void {
  material.customProgramCacheKey = () => 'cabin' + (low ? 1 : 0) + grain
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, cabin)
    s.vertexShader =
      'uniform float cabinTail; varying vec3 cabinAt;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\ncabinAt = (modelMatrix * vec4(transformed, 1.)).xyz - vec3(cabinTail, 0., -6.6);',
      )
    s.fragmentShader =
      'varying vec3 cabinAt;\n' +
      cabinGlsl(low ? 3 : 6) +
      noise +
      s.fragmentShader
        .replace(
          '#include <lights_physical_fragment>',
          (grain === 'weave' ? weave : grain === 'patina' ? patina : '') + '#include <lights_physical_fragment>',
        )
        .replace(
          '#include <lights_fragment_end>',
          inside + '#include <lights_fragment_end>' + (grain === 'weave' ? plush : ''),
        )
        .replace('#include <opaque_fragment>', outside + '#include <opaque_fragment>')
  }
}

export function glaze(material: T.MeshStandardMaterial, cabin: CabinUniforms): void {
  material.transparent = true
  material.premultipliedAlpha = true
  material.depthWrite = false
  material.customProgramCacheKey = () => 'glaze'
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { gain: cabin.gain, sunlight: cabin.sunlight, cabinTail: cabin.cabinTail })
    s.vertexShader =
      'uniform float cabinTail; varying vec3 paneAt;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\npaneAt = (modelMatrix * vec4(transformed, 1.)).xyz - vec3(cabinTail, 0., -6.6);',
      )
    s.fragmentShader =
      `uniform float gain, sunlight; varying vec3 paneAt;
float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float smear(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + 1.), f.x), f.y);
}
` +
      s.fragmentShader
        .replace(
          '#include <opaque_fragment>',
          `
  vec3 v = normalize(vViewPosition);
  float facing = clamp(dot(normal, v), 0., 1.);
  float fres = .04 + .96 * pow(1. - facing, 5.);
  vec2 q = paneAt.xy;
  float grime = smear(q * 3.) * .6 + smear(q * 11.) * .4;
  float streak = smear(vec2(q.x * 26., q.y * 1.5));
  vec2 cell = floor(q * 7.), in_ = fract(q * 7.) - .5 - (vec2(speck(cell), speck(cell + 3.)) - .5) * .5;
  float print_ = step(.72, speck(cell + 7.)) * (1. - smoothstep(.05, .16, length(in_ * vec2(1.3, 1.)))) * (.6 + .4 * sin(length(in_) * 160.));
  float dust = (1. - smoothstep(1.1, 1.45, q.y)) * .6 + smoothstep(.55, .9, grime) * .5 + streak * .15;
  float dirt = clamp(dust * .05 + print_ * .025, 0., .12);
  vec3 mirror = reflectedLight.indirectSpecular;
  mirror = mix(vec3(dot(mirror, vec3(.3, .5, .2))), mirror, .6);
  float edge = diffuseColor.a;
  vec3 refl = mirror * (.035 + .8 * fres) * (.5 + .8 * edge);
  vec3 veil = vec3(.5, .45, .4) * dirt * (.25 + .5 * sunlight);
  gl_FragColor = vec4((refl + veil) * gain, clamp(.06 + fres * .6 + dirt, 0., .8));
`,
        )
        .replace('#include <premultiplied_alpha_fragment>', '')
  }
}

export function vista(cabin?: CabinUniforms): T.ShaderMaterial {
  const one = { value: 1 }
  return new T.ShaderMaterial({
    vertexColors: true,
    uniforms: {
      travel: cabin?.cabinTravel ?? { value: 0 },
      photo: cabin?.cabinPhoto ?? { value: null },
      blue: cabin?.blue ?? one,
      sunlight: cabin?.sunlight ?? one,
      gain: cabin?.gain ?? one,
    },
    vertexShader: `varying vec2 at; varying vec3 tint; varying vec3 ray;
void main() {
  at = uv; tint = color;
  vec4 w = modelMatrix * vec4(position, 1.);
  ray = w.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `uniform sampler2D photo; uniform float travel, blue, sunlight, gain; varying vec2 at; varying vec3 tint; varying vec3 ray;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(i), h1(i + 1.), f); }
float mesa(float x, float s) { float a = n1(x * s) * .7 + n1(x * s * 3.1) * .3; return smoothstep(.4, .55, a) * .8 + .12 * n1(x * s * 9.) + .08 * n1(x * s * 23.); }
vec3 cliff(float x, float s, float el, vec3 rock, float day) {
  float slope = mesa(x + .02, s) - mesa(x - .02, s);
  float face = smoothstep(-.25, .25, slope + .5 * (n1(x * s * 6. + el * 3.) - .5));
  float beds = .85 + .3 * n1(el * 60. + n1(x * 3.) * 2.);
  vec3 lit = rock * beds * 1.5 * day, dark = rock * vec3(.35, .4, .6) * beds;
  return mix(dark, lit, face);
}
void main() {
  vec3 r = normalize(ray);
  float az = r.x / max(-r.z, .2);
  float el = at.y - .36 + r.y * .6;
  float day = .35 + .65 * sunlight;
  vec3 up = normalize(vec3(r.x, max(el, 0.) * .6 + .08, r.z));
  vec3 shot = textureLod(photo, vec2(.5 + atan(up.z, up.x) / 6.2831853, .5 + asin(up.y) / 3.14159265), 2.).rgb;
  vec3 air = vec3(.5, .62, .88) * blue * .9;
  vec3 c = mix(shot * shot * 5. * blue * .9, air, .6 * (1. - smoothstep(.08, .35, up.y)));
  float fx = az * 1.5 + travel * .003, mx = az * 2.2 + travel * .012 + 7., nx = az * 4. + travel * .08;
  float far = .06 + .2 * mesa(fx, 1.6);
  float mid = -.02 + .17 * mesa(mx, 2.4);
  float near = -.2 + .08 * n1(nx);
  c = mix(c, mix(cliff(fx, 1.6, el, vec3(.5, .3, .2), day), air, .6), 1. - smoothstep(far - .008, far + .008, el));
  c = mix(c, mix(cliff(mx, 2.4, el, vec3(.5, .27, .16), day), air, .25 + .3 * (1. - smoothstep(-.2, .05, el))), 1. - smoothstep(mid - .01, mid + .01, el));
  c = mix(c, vec3(.36, .24, .16) * day * (.8 + .4 * n1(az * 30. + travel * 1.2)), 1. - smoothstep(near - .03, near + .03, el));
  vec2 e = vec2(fract(at.x), at.y);
  float frame = smoothstep(0., .12, min(min(e.x, 1. - e.x), min(e.y, 1. - e.y)));
  gl_FragColor = vec4(c * tint * .55 * (.5 + .5 * frame) * gain, 1.);
}`,
  })
}
