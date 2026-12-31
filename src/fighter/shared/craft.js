// What a skill does to a body, as one more chapter in every program of a recorded fighter: it burns up into ash and comes back out of it, it turns to stone, it falls to pieces.
// All of it sleeps until its number is above 0, so nothing is built while somebody fights. A statue is the same body once more with a pose of its own (view/skills.js).
//   uAsh: how much of the body is gone (0 to 1), how hot the edge is
//   uStone: how much of it is stone (0 to 1), which stone
//   uBreak: seconds since it broke, the way the blow pushes along x, how hard
import * as THREE from 'three'

const TOP = 'uniform vec2 uAsh, uStone; uniform vec3 uBreak; varying float vChip; float ashLeft = 9., stoneK = 0.; vec3 stoneLit = vec3(0.);'
const NOISE = /* glsl */`
float craftHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 craftHash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float craftNoise(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3. - 2. * f); return mix(mix(mix(craftHash(i), craftHash(i + vec3(1, 0, 0)), f.x), mix(craftHash(i + vec3(0, 1, 0)), craftHash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(craftHash(i + vec3(0, 0, 1)), craftHash(i + vec3(1, 0, 1)), f.x), mix(craftHash(i + vec3(0, 1, 1)), craftHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`
const LOOK = /* glsl */`
vec3 craftRise(float h, vec3 N) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, N), b = cross(N, px); float d = dot(px, a); d = abs(d) < 1e-14 ? 1e-14 : d; return (a * dFdx(h) + b * dFdy(h)) / d; }
// plates between cracks: metres to the next crack, and three numbers for the plate
float craftPlates(vec3 p, float many, out vec3 id) {
  p *= many; vec3 c = floor(p), f = p - c, va = vec3(9.), vb = vec3(9.1), own = c; float a = 99., b = 99.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), v = o + craftHash3(c + o) * .9 + .05 - f; float d = dot(v, v); if (d < a) { b = a; vb = va; a = d; va = v; own = c + o; } else if (d < b) { b = d; vb = v; } }
  vec3 n = vb - va; id = craftHash3(own + 7.); return max(dot((va + vb) * .5, n / max(length(n), 1e-3)), 0.) / many;
}
// grey stone of the hall: large clouds of two tones, dark and pale grains, sand, pits. It is cracked into plates that sit a little askew, some cracks gape, most are a hair
void craftStone(vec3 p, vec3 was, vec3 N0, vec3 N1, float up, out vec3 col, out vec3 n, out float rough, out float shut) {
  float s = uStone.y, big = craftNoise(p * 4.6 + s), mid = craftNoise(p * 17. + s), fine = craftNoise(p * 71.), px = length(fwidth(p)), near = 1. - smoothstep(.0009, .0034, px), sand = mix(.5, craftNoise(p * 330.), near), grain = mix(.5, craftNoise(p * 190. + 9.), 1. - smoothstep(.0016, .0060, px)); vec3 id;
  float e = craftPlates(p + (vec3(mid, fine, big) - .5) * vec3(.030, .024, .030), 8.6, id), gape = smoothstep(.40, .74, craftNoise(p * 6.3 + s * 3.) * .72 + id.z * .28), w = mix(.0005, .0034, gape), wide = max(w, px * .8), deep = (1. - smoothstep(wide * .35, wide * 1.35, e)) * min(1., w / wide + .18), lip = exp(-max(e - w, 0.) / .0050) * gape, pit = smoothstep(.70, .84, craftNoise(p * 47. + 5.)) * (.4 + .6 * mid);
  col = mix(vec3(.205, .199, .188), vec3(.400, .386, .360), smoothstep(.22, .80, big * .55 + mid * .30 + id.x * .15)) * (.80 + .40 * sand); col *= mix(1., .52, smoothstep(.70, .82, grain)); col = mix(col, vec3(.56, .54, .50), smoothstep(.27, .17, grain) * .42);
  col = mix(col, vec3(.210, .150, .102), smoothstep(.62, .86, craftNoise(vec3(p.x * 13., p.y * 2.4, p.z * 13.) + 3.)) * .34);          // rust that ran down over it
  col *= mix(.72, 1.22, smoothstep(.01, .30, dot(was, vec3(.3, .59, .11))));          // what was dark on the body stays a little darker, so that a face stays a face
  col = mix(col, vec3(.48, .465, .43), smoothstep(.35, .95, up) * (.18 + .42 * mid)); col = mix(col, vec3(.52, .50, .465) * (.7 + .5 * sand), lip * .55); col *= (1. - .90 * deep) * (1. - .40 * pit);
  vec3 b = normalize(mix(N1, N0, .55)); float tall = -deep * .0026 * gape - lip * .0011 - pit * .0011 + fine * .0010 + mid * .0016 + (sand * .00022 + grain * .00020) * near; n = normalize(b - craftRise(tall, b) * .85 + (id - .5) * .20 * (1. - deep)); rough = .93 - .16 * sand * mid; shut = (1. - .72 * deep) * (1. - .32 * lip) * (1. - .30 * pit);
}
`
// a body burns away in ragged holes, hands, feet and head first
const CUT = /* glsl */`
if (uBreak.x > 0. && fwidth(vChip) > 2e-5) discard;          // a triangle between two pieces: only there its number is not the same everywhere
if (uAsh.x > 0.) { vec3 p = vRest; float n = craftNoise(p * 8.) * .46 + craftNoise(p * 23. + 5.) * .32 + craftNoise(p * 66.) * .22, core = 1. - clamp(length((p - vec3(0., 1.08, 0.)) * vec3(1., .92, 1.1)) * 1.05, 0., 1.); ashLeft = mix(n, .28 + .62 * core, .42) - mix(.20, .80, uAsh.x); if (ashLeft < 0.) discard; }`
const HURT = {
  solid: /* glsl */`
if (uStone.x > 0.) {
  float spread = craftNoise(vRest * 5.) * .45 + craftNoise(vRest * 19. + 3.) * .35 + craftNoise(vRest * 80.) * .20, at = uStone.x * 1.30 - .15 - spread; stoneK = smoothstep(-.05, .05, at);
  if (stoneK > 0.) {
    vec3 col, n; float rough, shut; craftStone(vRest, S.col, S.N0, S.N, inverseTransformDirection(S.N0, viewMatrix).y, col, n, rough, shut); col = mix(vec3(.50, .48, .445), col, smoothstep(-.02, .14, at));          // pale dust where it is just growing
    // a piece that turns over shows its own faces to the lamps, the inner side as well, or it would be as dark as the hollow it came from
    if (uBreak.x > 0.) { n = normalize(mix(n, normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition))), smoothstep(0., .12, uBreak.x) * .8)); shut = mix(shut, 1., .6); }
    S.col = mix(S.col, col, stoneK); S.N = normalize(mix(S.N, n, stoneK)); S.Nw = normalize(mix(S.Nw, n, stoneK)); S.rough = mix(S.rough, rough, stoneK); S.f0 = mix(S.f0, vec3(.034), stoneK); S.ao *= mix(1., shut, stoneK); S.cav *= mix(1., shut, stoneK); { float k = 1. - stoneK; S.metal *= k; S.film *= k; S.thin *= k; S.curve *= k; S.wet *= k; }
  }
}`,
  // eyes, teeth and hair only take the colour: their light is replaced at the end
  plain: /* glsl */`
if (uStone.x > 0.) { float g = craftNoise(vRest * 300.), m = craftNoise(vRest * 40.); stoneK = smoothstep(.30, .62, uStone.x); S.col = mix(S.col, mix(vec3(.205, .199, .188), vec3(.390, .376, .350), m) * (.72 + .56 * g), stoneK); }`,
}
const END = (kind) => /* glsl */`
if (stoneK > 0.) c = mix(c, stoneLit + S.col * RECIPROCAL_PI * lightD, stoneK);          // lightD: only the soft lamp beside the camera by now (looks.js)
if (uAsh.x > 0.) { float black = 1. - smoothstep(.02, .17, ashLeft), hot = 1. - smoothstep(0., .055, ashLeft), flick = .55 + .9 * craftNoise(vRest * 60. + uAsh.x * 9.); c = mix(c, vec3(.016, .013, .011), black * .92); c += (vec3(3.2, .86, .13) * hot * hot + vec3(2.4, 1.5, .55) * pow(hot, 7.)) * flick * uAsh.y; }`

const glsl = {
  vtop: () => 'uniform vec3 uBreak; varying float vChip;\nvec3 craftHash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }',
  // it breaks into pieces as large as a fist: each falls by itself, turns over, stays on the floor for a moment and crumbles there
  vertex: () => /* glsl */`
vChip = 0.; if (uBreak.x > 0.) {
  vec3 q = position * 7.4 + sin(position.yzx * 23.) * .22, cell = floor(q), h = craftHash3(cell + 11.), d = position - (cell + .5) / 7.4; float id = craftHash3(cell).x, t = max(uBreak.x - h.x * .07, 0.), mid = transformed.y - d.y;
  vec3 go = vec3((h.x - .5) * 1.5 + uBreak.y * uBreak.z * (.5 + 1.9 * h.z), .25 + h.y * 1.5 * uBreak.z, (h.z - .5) * 1.7) * t; go.y = max(go.y - 4.9 * t * t, .045 - mid);
  float a = t * (h.y - .5) * 13. * smoothstep(0., .08, t), c = cos(a), s = sin(a), k = 1. - smoothstep(.42, .80, t + h.y * .12); vec3 r = vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z);
  transformed += go + r * k - d; vChip = id;
}`,
  top: () => `${TOP}\n${NOISE}\n#ifndef CASTER\n${LOOK}\n#endif`,
  cut: () => CUT,
  hurt: (kind) => (/^(eyes|hair|teeth)$/.test(kind) ? HURT.plain : HURT.solid),
  end: END,
}

// what the lamps of the hall throw on it, before the looks of a fighter add lamps of their own
const LIT = { end: (kind) => `if (stoneK > 0.) stoneLit = S.col * RECIPROCAL_PI * lightD${/^(eyes|hair|teeth)$/.test(kind) ? ' * S.ao' : ' + lightS * .8'}; if (stoneK > 0. && uBreak.x > 0.) { float g = max(dot(stoneLit, vec3(.3, .59, .11)), 0.); stoneLit = max(mix(vec3(g), stoneLit, .5), S.col * vec3(.150, .142, .130) * smoothstep(0., .12, uBreak.x)); }` }          // the inner side of a shell was never meant to be seen: it gets at least the soft light of the hall
export class Craft {
  constructor() { this.glsl = glsl; this.lit = { glsl: LIT }; this.u = { uAsh: { value: new THREE.Vector2(0, 1) }, uStone: { value: new THREE.Vector2(0, 0) }, uBreak: { value: new THREE.Vector3(0, 0, 1) } } }
  // how much of the body is stone, and how much of it is gone
  stone(k) { this.u.uStone.value.x = k }
  ash(k, heat = 1) { this.u.uAsh.value.set(k, heat) }
  reset() { this.stone(0); this.ash(0) }
}

// The same stone on a body with ordinary three.js materials, which has no chapters of its own (Dawn Mage). Before its first picture; k is shared by all of its surfaces. Asleep it costs one comparison
export function coat(meshes, k = { value: new THREE.Vector2(0, 3) }) {
  for (const m of new Set(meshes.flatMap((mesh) => mesh.material))) {
    const compile = m.onBeforeCompile, key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-stone'
    m.onBeforeCompile = (shader, renderer) => {
      compile.call(m, shader, renderer); shader.uniforms.uStone = k
      // metres in the pose it was made in, whatever units the file has
      shader.vertexShader = 'varying vec3 vRock;\n' + shader.vertexShader.replace('#include <skinning_vertex>', `#ifdef USE_SKINNING\n vRock = (bindMatrix * vec4(transformed, 1.)).xyz;\n#else\n vRock = (modelMatrix * vec4(transformed, 1.)).xyz;\n#endif\n#include <skinning_vertex>`)
      shader.fragmentShader = 'uniform vec2 uStone; varying vec3 vRock; float rockK = 0.;\n' + shader.fragmentShader.replace('void main() {', `${NOISE}\n${LOOK}\nvoid main() {`).replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
if (uStone.x > 0.) {
  float spread = craftNoise(vRock * 5.) * .45 + craftNoise(vRock * 19. + 3.) * .35 + craftNoise(vRock * 80.) * .20, at = uStone.x * 1.30 - .15 - spread; rockK = smoothstep(-.05, .05, at);
  vec3 col, n, flat_ = normalize(normal); float rough, shut; craftStone(vRock, diffuseColor.rgb, flat_, flat_, inverseTransformDirection(flat_, viewMatrix).y, col, n, rough, shut); col = mix(vec3(.50, .48, .445), col, smoothstep(-.02, .14, at)) * shut * .74;          // these surfaces take more of the lamps than the others
  diffuseColor.rgb = mix(diffuseColor.rgb, col, rockK); normal = normalize(mix(normal, n, rockK)); roughnessFactor = mix(roughnessFactor, rough, rockK); metalnessFactor *= 1. - rockK; totalEmissiveRadiance *= 1. - rockK;
}`).replace('#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat *= 1. - rockK;
#endif
#ifdef USE_SHEEN
material.sheenColor *= 1. - rockK;
#endif`)
    }
  }
  return (x) => { k.value.x = x }
}
