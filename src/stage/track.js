// What lies level with the casting floor: the tram rails that lead the eye to the pour, and damp steel that mirrors in upright streaks. The floor and the plates behind and beside it draw both with
// the same lines, so nothing changes where one ends and the other begins. The mirrored picture comes from the camera (src/view/optics.js).
const f = (n) => n.toFixed(4)

// R: rails in layout.json. The text needs tDirt before it. uLens: half the picture in units of its focal length, one over it (from the camera that looks)
export function trackCode(R, half = R.head / 2, inner = R.x - half - R.groove - R.lip - .02, outer = R.x + half + .03) {
  return /* glsl */`
uniform vec2 uLens;
// how much of this pixel is x: the head of a rail, y: the groove beside it, z: the lip that holds the plates. What is narrower than a pixel counts for as much as it covers, so nothing breaks into dots
vec3 track(vec2 p) {
  float w = max(fwidth(p.x), 1e-5); vec3 half_ = vec3(${f(half)}, ${f(R.groove / 2)}, ${f(R.lip / 2)}), mid = vec3(0., ${f(-half - R.groove / 2)}, ${f(-half - R.groove - R.lip / 2)});
  return clamp((half_ - abs(abs(p.x) - ${f(R.x)} - mid)) / w + .5, vec3(0.), min(vec3(1.), 2. * half_ / w));
}
// the light on the floor was measured with rails lying on it: under them it is read from beside them
float aside(float x) { float a = abs(x); return a > ${f(inner)} && a < ${f(outer)} ? sign(x) * (a < ${f(R.x - half)} ? ${f(inner)} : ${f(outer)}) : x; }
// damp steel: six looks into the mirrored picture, one above the other. j: another number for each pixel
vec3 streaks(sampler2D pic, vec2 q, float reach, float lod, float j) {
  vec3 c = vec3(0.); for (int i = 0; i < 6; i++) { float k = (float(i) + .5 + j * .8) / 3. - 1.; c += min(textureLod(pic, clamp(q + vec2(k * reach * .10 * (float(i % 2) * 2. - 1.), k * reach), .002, .998), lod).rgb, vec3(7.)); } return c / 6.;
}
// Where the look goes in the mirrored picture when the ground is not level. n: which way it faces, v: the way to the eye. What stands there is about as far behind the spot as the eye is before it
vec2 leaning(vec3 n, vec3 v) {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(-viewMatrix[0][1], viewMatrix[1][1], -viewMatrix[2][1]), d = 2. * dot(n, v) * n - vec3(0., 2. * v.y, 0.);
  return vec2(dot(d, right), dot(d, up)) * uLens * .6 / max(dot(v, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])), .1);
}
// The wheels have polished the rails. Their heads are a little round and rounder at the corners (300 and 13 mm), so somewhere across a head there is always the line where it mirrors the pour, and that line runs with it to the pour.
// p: the place on the floor, px, py: how it changes from pixel to pixel, at: the place in the picture, light: what arrives there, rail: what track() said
vec3 rails(sampler2D pic, vec2 p, vec2 px, vec2 py, vec2 at, vec3 light, vec3 v, vec3 rail, float j) {
  vec2 s = vec2(17., .43), t = vec2(3.1, .47), w = vec2(.41, .37); vec3 fine = textureGrad(tDirt, p * s, px * s, py * s).rgb, old = textureGrad(tDirt, p * t + .6, px * t, py * t).rgb; float lip = rail.z / max(rail.x + rail.z, .001), side = clamp((abs(p.x) - ${f(R.x)}) / ${f(half)}, -1., 1.) * (1. - lip);
  float dull = clamp(.80 * smoothstep(.55, .95, old.r * .8 + fine.r * .2 + .34 * side * side - .05) + .45 * smoothstep(.90, 1., abs(side)) + .45 * lip + .30 * (fine.r - .5), 0., 1.), bend = clamp((abs(side) - .58) / .42, 0., .95), flat_ = 1. - bend * bend;
  float lean = sign(p.x) * (side * .10 + sign(side) * bend / sqrt(flat_)), wide = (abs(px.x) + abs(py.x)) * ${f(1 / half)} * (.10 + step(.001, bend) * 2.4 / (flat_ * sqrt(flat_))) * .5 + .035 + .05 * fine.g;
  vec2 q = vec2(at.x, 1. - at.y); float wave = (textureGrad(tDirt, p * w, px * w * 4., py * w * 4.).r - .5) * .03, lod = clamp(log2(max(wide * .12 * uLens.x * float(textureSize(pic, 0).x) * .4, 1.)), 1.5, 5.); vec3 c = vec3(0.);
  for (int i = 0; i < 7; i++) { float k = (float(i) + j * .6) / 3. - 1.; c += min(textureLod(pic, clamp(q + leaning(normalize(vec3(lean + k * wide, 1., wave)), v), .002, .998), lod).rgb, vec3(24.)) / 7.; }
  vec3 f0 = vec3(.60, .59, .575) * (.72 + .5 * fine.b); return mix(vec3(.050, .049, .047), vec3(.060, .050, .040), dull) * light + c * (f0 + (1. - f0) * pow(1. - max(v.y, .02), 5.) * .6) * mix(1.25, .14, dull);
}
`
}

// The triangles of a mesh in two lists of corners: those that lie level with the floor, and all others. y: the height of a corner in metres
export function parted(corners, y, high = .05) { const low = [], rest = []; for (let i = 0; i < corners.length; i += 3) { const three = [corners[i], corners[i + 1], corners[i + 2]]; (three.every((k) => Math.abs(y(k)) < high) ? low : rest).push(...three) } return [low, rest] }
