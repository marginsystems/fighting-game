export const FRACTURE = `
uniform vec4 uStill, uSplit; uniform vec2 uSplitAt; uniform float uBars;
float fh(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(fh(i), fh(i + vec2(1., 0.)), f.x), mix(fh(i + vec2(0., 1.)), fh(i + vec2(1., 1.)), f.x), f.y); }
const float SPOKES = 9.;
float spokeAt(float i, float r) {
  float id = mod(i, SPOKES), base = i + (fh(vec2(id, uSplit.w)) - .5) * .7;
  float q = log2(r * 6. + 1.) * 2.2 + fh(vec2(id, uSplit.w + 5.)) * 3., c = floor(q);
  float k = mix(fh(vec2(id, c + uSplit.w)), fh(vec2(id, c + 1. + uSplit.w)), fract(q)) - .5;
  return base + k * .16;
}
vec3 pane(vec2 p, out float seam, out float along) {
  float r = max(length(p), 1e-4), s = (atan(p.y, p.x) / 6.2832 + .5) * SPOKES, i = floor(s);
  float lo = spokeAt(i, r), hi = spokeAt(i + 1., r);
  if (s < lo) { i -= 1.; hi = lo; lo = spokeAt(i, r); } else if (s > hi) { i += 1.; lo = hi; hi = spokeAt(i + 1., r); }
  float id = mod(i, SPOKES), f = clamp((s - lo) / max(hi - lo, .05), 0., 1.), hs = fh(vec2(id, uSplit.w + 11.));
  float arc = 6.2832 / SPOKES * r, near = f < .5 ? mod(i, SPOKES) : mod(i + 1., SPOKES);
  float reach = .25 + 1. * fh(vec2(near, uSplit.w + 3.));
  float ds = min(s - lo, hi - s) * arc + step(reach, r / max(uSplit.y, .05));
  float lr = log2(r * 7. + 1.) * 1.1 + hs;
  float c = floor(lr), tilt = (fh(vec2(id, c + 31.)) - .5) * .9;
  float x = lr + (f - .5) * tilt - (abs(f - .5)) * .5, ring = floor(x), fr = fract(x);
  float tall = (r * 7. + 1.) / 7. * .63;
  float edge = fr < .5 ? ring : ring + 1.;
  float dr = min(fr, 1. - fr) * tall;
  float on = step(.55, fh(vec2(id * 3.1 + edge, uSplit.w + 7.))) * step(1., edge) * step(r, uSplit.y * .6);
  seam = min(ds, mix(1., dr, on));
  along = r / (.6 + .6 * hs);
  vec2 cell = vec2(id, ring) + uSplit.w;
  return vec3(fh(cell) - .5, fh(cell + 17.) - .5, fh(cell + 41.));
}
`
export const FRACTURE_BEND = `
  float seam = 0., facet = 0.;
  if (uSplit.x > .001) {
    vec2 p = (uv - uSplitAt) * vec2(asp, 1.); float d, along; vec3 h = pane(p, d, along);
    float reach = 1. - smoothstep(uSplit.y * .55, uSplit.y, along), back = tap(tScene, uv).a;
    float k = uSplit.x * reach * back;
    vec2 moved = uv + (h.xy * .06 + p * .07 * (h.z - .3)) * k / vec2(asp, 1.);
    uv = mix(uv, moved, tap(tScene, moved).a);
    float px = 1. / uRes.y, thin = px * (.6 + 1.4 * (1. - smoothstep(0., uSplit.y, along)));
    float glint = .15 + 1.1 * smoothstep(.3, .8, fn(p * 7. + uSplit.w));
    seam = ((1. - smoothstep(thin * .3, thin * 1.5, d)) * glint + exp(-d * 260.) * .12) * k;
    facet = (h.z - .5) * k;
  }`
export const FRACTURE_TONE = `
  if (uStill.x > .001) {
    float back = tap(tScene, uv).a, l = dot(c, vec3(.2126, .7152, .0722)), hot = smoothstep(1.5, 5., max(c.r, max(c.g, c.b)));
    float k = uStill.x * back * (1. - hot * .7);
    c = mix(c, vec3(l) * vec3(1.03, 1., .96), k * .9) * (1. - uStill.y * k);
  }
  if (uSplit.x > .001) {
    c *= 1. + facet * 1.1;
    c += vec3(1., .82, .58) * seam * uSplit.z * 1.1;
  }
  if (uStill.z > .001) {
    vec2 p = (vUv - uSplitAt) * vec2(asp, 1.); float r = length(p), a = atan(p.y, p.x + 1e-6);
    float rays = fn(vec2(a * 23., uStill.w)) * fn(vec2(a * 71. + 3., uStill.w * 1.3));
    c += (c * 1.5 + vec3(.05, .04, .03)) * smoothstep(.3, .7, rays) * smoothstep(.3, 1.1, r) * uStill.z * tap(tScene, uv).a;
  }`
export const FRACTURE_BARS = `
  if (uBars > .001) { float b = uBars * .075, e = min(vUv.y, 1. - vUv.y); c *= smoothstep(b, b + 1.5 / uRes.y, e); }`
