import type { Chapter } from '../shared/glsl.ts'

type Family = Record<'vtop' | 'vertex' | 'top' | 'cut' | 'hurt' | 'end', (kind: string) => string>

const guard = (text: string) => `#ifndef CASTER\n${text}\n#endif\n`
const solid = (kind: string) => kind === 'cloth' || kind === 'leather' || kind === 'metal'

const SURFACE = `{
  vec3 gk = texture2D(tMask, vMap).rgb;
  float lit = gk.g * step(gk.b / max(gk.g, .05) * 1.25 - .12, uOwn2.w) * step(.05, uOwn2.w);
  gGrok = vec2(gk.r, lit);
  float on = max(gk.r * (.15 + .85 * uOwn2.y), lit);
  S.col *= 1. - .5 * on;
  if (S.metal > .5) { S.rough = max(S.rough, .24); gGold = S.col * S.metal; }
  S.ao *= S.ao * .6 + .4;
}`
const LIGHT = `{
  float hot = uOwn2.y, flare = uOwn2.z;
  float run = .82 + .18 * sin(uTime * 5. - vRest.y * 40. + abs(vRest.z) * 30.);
  float k = gGrok.x * (.05 + 1.8 * hot * hot + 4. * flare) * run + gGrok.y * (2.0 + 2.5 * flare);
  vec3 tint = mix(vec3(1., .62, .24), vec3(1., .90, .70), saturate(k * .25));
  c += tint * k * uOwn2.x;
  float facing = saturate(dot(S.N, S.V));
  c += gGold * (.04 + .10 * facing * facing) * S.ao;
}`
const SHOULDER = `{ float m = max(c.r, max(c.g, c.b)); if (m > 1.1) c *= (1.1 + .9 * (1. - exp(-(m - 1.1) / .9))) / m; }`
const IRIS = `if (!rim) {
  float fib = noise3(vec3(go * 28., qr * 2.2 + 11.)) * .6 + noise3(vec3(go * 60., qr * 4. + 2.)) * .4;
  float dq = (qr - frill) / .07, collar = exp(-dq * dq), limb_ = smoothstep(.62, .98, qr + (ray - .5) * .08);
  float lid = smoothstep(-.1, .75, q.x), low_ = smoothstep(.1, -.8, q.x) * smoothstep(p, .8, qr);
  vec3 tone = mix(vec3(1.18, 1.08, .92), vec3(.86, .70, .58), smoothstep(frill, .85, qr));
  vec3 ir = S.col * tone * mix(.62, 1.35, smoothstep(.25, .75, fib)) * (1. + .25 * collar) * (1. - .7 * limb_);
  ir *= mix(1., .55, lid) * (1. + .35 * low_) * smoothstep(p - .01, p + .08, qr);
  S.col = mix(S.col, ir, eyeIn * inside);
  S.ao *= mix(1., shade_, .6);
}`
const IRIS_LIGHT = `if (!rim) {
  float ring = eyeIn * inside * smoothstep(p, p + .15, qr) * (1. - smoothstep(.6, .95, qr));
  float hot = uOwn2.y * uOwn2.y, rest = .012 * smoothstep(.2, -.7, q.x);
  c += vec3(1., .62, .2) * ring * (rest + 1.0 * hot + 3. * uOwn2.z) * (.4 + 1.2 * ray) * smoothstep(.1, .5, S.ao);
}`

const HAIR = `if (vMap.y < .9) {
  if (a < .35) discard; a = 1.;
  vec3 own = texture2D(tMap, vMap).rgb, o = texture2D(tOrm, vMap).rgb; float one = texture2D(tMask, vMap).b;
  vec3 bend = S.N - S.N0; S.N0 = normalize(vNormal + 1e-6); S.N = S.Nw = normalize(S.N0 + bend * .7);
  float lock = noise3(vRest * vec3(40., 120., 160.));
  S.col = own * mix(.80, 1.12, strand) * mix(.84, 1.06, lock) * .88; S.ao = o.r * mix(1., max(baked.a, .5), .3);
  strand = mix(strand, one, .6); S.cav = mix(.35, 1., strand) * mix(.3, 1., smoothstep(.0, .4, o.b)); S.k1 = mix(.15, .10, wet); loose = .8;
} else { vec3 own = texture2D(tMap, vMap).rgb; S.col = own * mix(.72, 1.18, strand) * .92; S.ao = mix(S.ao, 1., .25); S.cav = mix(.35, 1., strand); }`
const HAIR_END = `{ float m = max(c.r, max(c.g, c.b)); if (m > .9) c *= (.9 + .6 * (1. - exp(-(m - .9) / .6))) / m; }`

export const grokChapter = (family: Family): Chapter => ({
  ...family,
  top: (kind) => family.top(kind) + (solid(kind) ? guard('vec2 gGrok = vec2(0.); vec3 gGold = vec3(0.);') : ''),
  hurt: (kind) => family.hurt(kind) + (solid(kind) ? SURFACE : kind === 'eyes' ? IRIS : kind === 'hair' ? HAIR : ''),
  end: (kind) => {
    const base = family.end(kind).replace(/if \(uOwn2\.x > 0\.\) c \+= texture2D\(tGlow, vMap\)[^;]*;/, '')
    if (solid(kind)) return base + (kind === 'cloth' ? SHOULDER : '') + LIGHT
    return kind === 'eyes' ? base + IRIS_LIGHT : kind === 'hair' ? base + HAIR_END : base
  },
})
export const GROK_AFTER: Chapter = {}
