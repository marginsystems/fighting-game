// A body that comes apart, as chapters for the drawing programs (glsl.js). They sleep in every program of a recorded fighter until uCutOn wakes them: the pieces (src/cinema/recorded_pieces.js) are
// drawn by the very programs of the whole body, so the driver has nothing left to build when somebody is cut. The casting of steel uses the same text.
// A cut is closed: seen through the back of the far wall, the eye enters the piece at the plane of the cut, and that is the place that gets drawn, with muscle, bone and marrow where the bones really are.

// how many cuts a piece can have, and the distance of a plane that cuts nothing
export const MOST = 3, NEVER = 1e4

// uCutOn: 0 the whole body, 1 cut, 2 cut and closed. uCutAt: the planes in the world, a piece lies where they are positive
const TOP = (kind) => /* glsl */`uniform int uCutOn; uniform vec3 uShow, uLine, uInside, uSide; uniform vec4 uCutAt[${MOST}], uEdge, uSoak, uBone[${MOST * 3}]; uniform vec2 uRag; uniform mat4 uHome; vec3 homeAt = vec3(0.); float rag = 0.;
float cutNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = vec4(0., 1., 57., 58.) + dot(i, vec3(1., 57., 113.)); vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 113.) * 43758.5453); vec4 m = mix(a, b, f.z); vec2 n = mix(m.xz, m.yw, f.x); return mix(n.x, n.y, f.y); }
float cutFar(int i) { return dot(vWorldAt, uCutAt[i].xyz) + uCutAt[i].w; }
${kind === 'hair' ? '' : /* glsl */`// where the line of sight enters the piece through a cut: how far along it (1 is here), number of the cut (-1: through none)
vec2 capOf(vec3 R) { float t = 0., k = -1.; for (int i = 0; i < ${MOST}; i++) { float w = dot(cameraPosition, uCutAt[i].xyz) + uCutAt[i].w, s = dot(R, uCutAt[i].xyz); if (w < 0. && s > 0. && -w / s > t) { t = -w / s; k = float(i); } } return vec2(t, k); }
vec3 capLight(vec3 n, vec3 V, vec3 col, float gloss) { vec3 d = vec3(.17, .165, .16), s = vec3(0.);
  #if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 l = directionalLights[i].direction; float nl = max(dot(n, l), 0.); d += directionalLights[i].color * nl * .30; s += directionalLights[i].color * pow(max(dot(n, normalize(l + V)), 0.), 48.) * nl * gloss; }
  #endif
  return col * d + s; }
// distance to the middle of the nearest bone (x) and how thick that is (y)
vec2 boneOf(vec3 at, int k) { vec2 b = vec2(9., .01); for (int i = 0; i < 3; i++) { vec4 B = uBone[k * 3 + i]; float d = distance(at, B.xyz); if (B.w > 0. && d - B.w < b.x - b.y) b = vec2(d, B.w); } return b; }`}`

// a torn edge instead of a ruled one. Both sides of a cut read the same pattern, so they still fit together
const CUT = (kind) => /* glsl */`
  if (uCutOn > 0) {
    homeAt = (uHome * vec4(vWorldAt, 1.)).xyz; rag = ((cutNoise(homeAt * uRag.y) - .5) * 2. + (cutNoise(homeAt * uRag.y * 3.7) - .5) * .9) * uRag.x;
    for (int i = 0; i < ${MOST}; i++) if (uCutAt[i].w < 5e3 && cutFar(i) + rag * uSide[i] < 0.) discard;
    ${kind === 'steel' ? '{ vec3 q = vOwnAt * uHeat.w; runs = vWorldAt.y - uHeat.z + .20 * pow(cutNoise(vec3(q.x * 33., q.y * 2.5, q.z * 33.)), 1.6) + .05 * cutNoise(vec3(q.x * 90., q.y * 6., q.z * 90.)); if (runs < 0.) discard; }' : ''}
  }`

const LIQUID = /* glsl */`
    // liquid: runs down in streaks, cooler toward the rims. Then a dark skin grows on it, cracks, and what is below shines through the cracks until that is cold as well
    float face_ = saturate(dot(normalize(vNormal) * (gl_FrontFacing ? 1. : -1.), normalize(vViewPosition))), stream = cutNoise(vec3(oreAt.x * 30., oreAt.y * 6.5 + uHeat.y * 1.5, oreAt.z * 30.)) * .62 + cutNoise(vec3(oreAt.x * 74., oreAt.y * 15. + uHeat.y * 3.1, oreAt.z * 74.)) * .38;
    float wetT = hot * (.76 + .34 * stream) - .26 * pow(1. - face_, 1.5) * hot - .10 * (1. - smoothstep(0., .02, runs)), seamT = hot * (1.02 - .30 * coldK) * (.80 + .35 * cutNoise(oreAt * 21.)), skinT = hot * .62 * (1. - smoothstep(0., .42, oreGap)) * coldK, t = mix(mix(wetT, seamT, coldK), skinT, crust);
    c = c * mix(mix(.25, 1., 1. - hot), 1., crust) + heatOf(t);
    float line = (1. - smoothstep(uEdge.y * .25, uEdge.y * (.6 + 1.3 * cutNoise(homeAt * 37.)), near)) * uEdge.x, halo = exp(-max(near, 0.) / .016) * uEdge.x; c += heatOf(.92) * line * uEdge.w * uEdge.w + heatOf(.42 * uEdge.w) * halo;`
const EDGE = /* glsl */`
    float width = uEdge.y * (.12 + 1.5 * cutNoise(homeAt * 46.) * cutNoise(homeAt * 13. + 5.)), line = 1. - smoothstep(width * .25, width, near); c = mix(c, uLine * uEdge.w, line * uEdge.x);
    // what runs out of the cut soaks into the cloth beside it
    { float k = uSoak.w * (1. - smoothstep(.0, .085, ripped + (cutNoise(homeAt * 27.) - .4) * .10 + (cutNoise(homeAt * 95.) - .5) * .03)); c = mix(c, c * .16 + uSoak.rgb, k); }`
const FACE = (kind) => /* glsl */`
    if (uCutOn > 1) { float ray = length(fwidth(vViewPosition.xy / vViewPosition.z)) * .7; vec3 R = vWorldAt - cameraPosition; vec2 cap = gl_FrontFacing ? vec2(0., -1.) : capOf(R); if (cap.y > -.5) {          // ray: how far apart two pixels look, for every metre of distance
      int k = int(cap.y + .5); vec3 at = (uHome * vec4(cameraPosition + R * cap.x, 1.)).xyz, V = normalize(vViewPosition), n = -(viewMatrix * vec4(uCutAt[k].xyz, 0.)).xyz; vec2 bone = boneOf(at, k); float dot_ = ray * abs(vViewPosition.z * cap.x) / max(abs(dot(n, V)), .25), sharp = 1. - smoothstep(.0016, .0050, dot_), clear = 1. - smoothstep(.005, .014, dot_), big = cutNoise(at * 34.), mid = mix(.5, cutNoise(at * 120.), clear), fine = mix(.5, cutNoise(at * 420.), sharp);          // from afar the fine grain fades instead of glittering
      ${kind === 'steel' ? /* glsl */`// still soft in the middle, set at the rim
      float core = 1. - smoothstep(.0, .13, bone.x + (big - .5) * .05); n = normalize(n + (vec3(mid, fine, big) - .5) * .8); c = capLight(n, V, vec3(.085, .080, .076) * (.6 + .8 * mid), .05) + heatOf((.40 + .56 * core) * (.86 + .28 * mid) * min(uEdge.w, 1.1)) * uEdge.z;` : /* glsl */`n = normalize(n + (vec3(cutNoise(at * 90.), cutNoise(at * 90. + 31.), cutNoise(at * 90. + 67.)) - .5) * .9 * clear); vec3 f = uInside * (.55 + .9 * mid); float gloss = .06;
      if (uSoak.w > .001) {          // bundles of muscle in pale sheaths, round the bone a white ring with marrow inside
        float sheath = (1. - smoothstep(.0, .05, abs(big - .5))) * clear, r = bone.y, d = bone.x + (mid - .5) * .0035, ring = 1. - smoothstep(r - .0010 - dot_ * .5, r + .0008 + dot_ * .5, d), marrow = 1. - smoothstep(r * .48 - dot_ * .5, r * .62 + dot_ * .5, d);
        f = mix(vec3(.030, .0014, .0012), vec3(.092, .0066, .0050), big * .5 + mid * .3 + fine * .2); f = mix(f, vec3(.115, .034, .024), sheath * .32 * (.4 + .6 * fine)); f = mix(f, vec3(.27, .205, .135) * (.72 + .4 * fine), ring); f = mix(f, vec3(.060, .0052, .0034) * (.6 + .9 * mid), marrow); f *= mix(1., .55, (1. - smoothstep(r, r + .006, d)) * (1. - ring)); gloss = mix(.050, .02, ring);
      }
      c = capLight(n, V, f, gloss);`} } }`
const END = (kind) => /* glsl */`
  if (uCutOn > 0) {
    float near = 9., ripped = 9.; for (int i = 0; i < ${MOST}; i++) if (uCutAt[i].w < 5e3) { float d = cutFar(i) + rag * uSide[i]; ripped = min(ripped, d); near = min(near, d + (1. - uShow[i]) * 9.); }${kind === 'steel' ? LIQUID : EDGE}${kind === 'hair' ? '' : FACE(kind)}
  }`

const drawn = (f) => (kind) => `#ifndef CASTER\n${f(kind)}\n#endif`
export const CUTS = { top: drawn(TOP), cut: drawn(CUT), end: drawn(END) }
