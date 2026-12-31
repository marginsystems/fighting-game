// Fire that eats across a body: a thin hot edge runs away from the place where it starts. Behind it skin blisters and turns to cracked char with embers in the seams,
// cloth and hair burn away in holes, leather chars, steel glows dull, eyes go blind. All patterns lie on the resting body, so nothing swims when the fighter moves.
//   body.burn(.4, { from: 'handR' })     from: a point in the world, a bone, or nothing (up from the feet, hands and head follow). It counts when the fire starts
//   body.fire.points(6)                  places on the burning edge right now, for flames, smoke and light
import * as THREE from 'three'
import { add, sub, mad, rot, qinv, len, dot, clamp, lerp } from '../../math.js'

// the fire runs along the bones, so it never jumps through the air from a leg to an arm: [joint, joint above it]
const LINKS = [['pelvis'], ['spine_01', 'pelvis'], ['spine_02', 'spine_01'], ['spine_03', 'spine_02'], ['neck_01', 'spine_03'], ['Head', 'neck_01'],
  ...['_r', '_l'].flatMap((s) => [['clavicle', 'spine_03', 1], ['upperarm', 'clavicle'], ['lowerarm', 'upperarm'], ['hand', 'lowerarm'], ['middle_02', 'hand'], ['thigh', 'pelvis', 1], ['calf', 'thigh'], ['foot', 'calf'], ['ball', 'foot']].map(([a, b, mid]) => [a + s, mid ? b : b + s]))]
const COUNT = LINKS.length + 2, TAIL = .50           // plus the crown of the head and the place where it starts; how far the edge runs on after the last point, so that everything gets time to char
const AHEAD = { cloth: .12, hair: .17 }              // thin things catch fire earlier, metres before the skin

const TOP = /* glsl */`
#ifdef BURN
uniform vec4 uFire, uFireMouth, uFireKeep[2];                // metres the edge has come, heat that is left, time, height of the shoulders; places where cloth chars but stays
varying float vHeat;                                 // metres behind the edge, before it gets ragged
#ifdef CLOTH
varying float vBare;                                 // metres from this piece of cloth to skin that lies under it
#endif
float fireB = -9., fireG = -9.;
vec3 fireHash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float fireChance(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float fireNoise(vec3 x) {
  vec3 i = floor(x), f = x - i; f = f * f * (3. - 2. * f); vec2 X = fract(vec2(i.x, i.x + 1.) * .1031), Y = fract(vec2(i.y, i.y + 1.) * .1031), Z = fract(vec2(i.z, i.z + 1.) * .1031);          // fireChance for all eight corners in one go
  vec4 x4 = X.xyxy, y4 = Y.xxyy, a = x4 * (Z.x + 31.32) + y4 * (y4 + 31.32) + Z.x * (x4 + 31.32), b = x4 * (Z.y + 31.32) + y4 * (y4 + 31.32) + Z.y * (x4 + 31.32), m = mix(fract((x4 + a + (y4 + a)) * (Z.x + a)), fract((x4 + b + (y4 + b)) * (Z.y + b)), f.z);
  vec2 n = mix(m.xy, m.zw, f.y); return mix(n.x, n.y, f.x);
}
const mat3 FIRETURN = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float fireBehind(vec3 p) { vec3 a = FIRETURN * p, b = FIRETURN * a, c = FIRETURN * b; return vHeat + (fireNoise(a * 7.) + fireNoise(b * 7.7 + 40.) - 1.) * .10 + (fireNoise(b * 24. + 7.) + fireNoise(c * 27. + 60.) - 1.) * .034 + (fireNoise(c * 80. + 3.) - .5) * .015 + (fireNoise(a * 240.) - .5) * .0042; }
// above 0 in a hole, in metres
float fireGone(vec3 p, float b) { return b - .03 - fireNoise(p * 19. + 5.) * .10 - fireNoise(p * 58.) * .035; }
float fireKept(vec3 p) {
  #ifdef CLOTH
  float d = min((.013 - vBare) * 4., 9.);
  #else
  float d = 9.;
  #endif
  for (int i = 0; i < 2; i++) d = min(d, distance(p, uFireKeep[i].xyz) - uFireKeep[i].w); return d + (fireNoise(p * 13. + 9.) - .5) * .15 + (fireNoise(p * 47.) - .5) * .05 + (fireNoise(p * 160.) - .5) * .014; }
#endif
`
const LOOK = /* glsl */`
#ifdef BURN
vec3 fireOut = vec3(0.); float fireDull = 0.;
// the colour of heat: dark red, orange, yellow, nearly white
vec3 fireGlow(float t) { t = clamp(t, 0., 1.15); return vec3(1., .028 + .46 * t * t, .20 * t * t * t * t) * t * t * t * 2.6; }
vec3 fireNoise3(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3. - 2. * f); return mix(mix(mix(fireHash(i), fireHash(i + vec3(1, 0, 0)), f.x), mix(fireHash(i + vec3(0, 1, 0)), fireHash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fireHash(i + vec3(0, 0, 1)), fireHash(i + vec3(1, 0, 1)), f.x), mix(fireHash(i + vec3(0, 1, 1)), fireHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// flesh splits along the limb: arms lie along z, everything else stands along y
vec3 fireGrain(vec3 p, out vec3 k) { float a = abs(p.z), arm = smoothstep(.19, .28, a); k = vec3(1., mix(.58, 1., arm), mix(1., .58, arm)); return vec3(p.x, (p.y - uFire.w) * k.y, sign(p.z) * (a - .42 * max(a - .235, 0.))); }
// plates between cracks: metres to the next crack, which way that grows, and three numbers for every plate. fireHub = way from the middle of the plate and metres, fireSeam = a number for the crack itself
vec4 fireHub = vec4(0., 0., 0., 1.); float fireSeam = 0.;
float firePlates(vec3 p, float many, out vec3 rise, out vec3 id) {
  p *= many; vec3 c = floor(p), f = p - c, va = vec3(9.), vb = vec3(9.1), own = c, next = c; float a = 99., b = 99.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(x, y, z), v = o + fireHash(c + o) * .9 + .05 - f; float d = dot(v, v);
    if (d < a) { b = a; vb = va; next = own; a = d; va = v; own = c + o; } else if (d < b) { b = d; vb = v; next = c + o; }
  }
  vec3 n = vb - va; n /= max(length(n), 1e-3); rise = -n; id = fireHash(own + 17.); fireSeam = fireChance((own + next) * 1.7 + 3.); a = sqrt(a); fireHub = vec4(-va / max(a, 1e-3), a / many); return max(dot((va + vb) * .5, n), 0.) / many;
}
// which way a height rises on the skin
vec3 fireRise(float h, vec3 N) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, N), b = cross(N, px); float d = dot(px, a); d = abs(d) < 1e-14 ? 1e-14 : d; return (a * dFdx(h) + b * dFdy(h)) / d; }
// the burning edge itself: a ragged line of a millimetre or two, sharp toward what is still whole, fading into the char. Only pieces of it are white hot. x = metres behind it
vec3 fireEdge(float x, float jag, float px) { float hot = smoothstep(.47, .68, jag), a = max(.0010, px * .8), b = max(.0036, px), c = max(.0006, px * .6); return (fireGlow(mix(.60, 1.03, hot)) * (x > 0. ? exp(-x / a) : exp(x / c)) * sqrt(.0010 / a) + fireGlow(.60) * (x > 0. ? exp(-x / b) : exp(x / c)) * .55) * smoothstep(.20, .46, jag); }
#endif
`
// skin and leather: scorched and blistered before the edge, then a crust of plates with embers between them
const crust = (leather) => /* glsl */`
#ifdef BURN
{
  float b = fireB, heat = uFire.y, now = uFire.z, px = length(fwidth(vRest)), x = b / clamp(length(fireRise(b, S.N0)), .5, 6.), fine = 1. - smoothstep(.0007, .0024, px);
  vec3 k, r1 = vec3(0.), r2 = vec3(0.), id1 = vec3(.5), id2 = vec3(.5), lean = vec3(0.), jit = fireNoise3(vRest * 140.), q = fireGrain(vRest, k) + (fireNoise3(vRest * 21.) - .5) * .026 + (jit - .5) * .0050;
  float e1 = 1., e2 = 1., seam = 0., rough = fireNoise(vRest * 75.), patchy = fireNoise(vRest * 6. + 11.), grain = mix(.5, fireNoise(vRest * 560.), fine), gape = fireNoise(vRest * 34. + 5.); x += ((grain - .5) * .0032 + (jit.x - .5) * .0036) * fine;
  vec4 h1 = fireHub, h2 = fireHub; if (b > -.13) { e1 = firePlates(q, ${leather ? '90.' : '58.'}, r1, id1); h1 = fireHub; seam = fireSeam;
#ifndef LOW
    e2 = firePlates(q + 3., 175., r2, id2); h2 = fireHub;
#endif
  }
  r1 *= k; r2 *= k; vec3 g1 = grad[0] * r1.x + grad[1] * r1.y + grad[2] * r1.z, g2 = grad[0] * r2.x + grad[1] * r2.y + grad[2] * r2.z, own = grad[0] * (id1.x - .5) + grad[1] * (id1.y - .5) + grad[2] * (id1.z - .5), bit = grad[0] * (id2.x - .5) + grad[1] * (id2.y - .5) + grad[2] * (id2.z - .5);
  float red = smoothstep(-.15, -.03, b), scorch = smoothstep(-.050, -.004, b + (rough - .5) * .03), burnt = smoothstep(-.001, .010, x), old = smoothstep(.05, .38, b);
  // before the edge: red and dry, blisters, then brown and black
  float bub = 0.; vec3 swell = vec3(0.);
${leather ? '' : `  { float c1 = .0070 * id1.y * smoothstep(.56, .60, id1.x) * smoothstep(-.115 + id1.z * .05, -.055 + id1.z * .03, b), c2 = .0026 * smoothstep(.35, .40, id2.x) * smoothstep(-.095 + id2.z * .05, -.045 + id2.z * .03, b), d1 = h1.w / max(c1, 1e-5), d2 = h2.w / max(c2, 1e-5), o1 = 1. - smoothstep(.86, 1.06, d1), o2 = (1. - smoothstep(.80, 1.10, d2)) * (1. - o1) * fine;
    swell = (grad[0] * h1.x + grad[1] * h1.y + grad[2] * h1.z) * o1 * min(d1, 1.) * 1.15 + (grad[0] * h2.x + grad[1] * h2.y + grad[2] * h2.z) * o2 * min(d2, 1.) * .8; bub = max(o1, o2 * .8) * (1. - smoothstep(-.018, -.004, b)); }`}
  vec3 col = mix(S.col, S.col * ${leather ? 'vec3(.80, .68, .60)' : 'vec3(.88, .60, .50)'}, red * .9); col = mix(col, S.col * vec3(1.08, .84, .70) + vec3(.030, .012, .006), bub * .7);
  col = mix(col, mix(vec3(.060, .024, .013), vec3(.020, .012, .009), rough), scorch * .97); lean += swell * bub;
  // the crust: plates of their own black, each at its own angle. Some cracks gape, many are only a hair
  float open = smoothstep(.34, .72, gape * .7 + jit.y * .3) * smoothstep(.24, .62, seam), w = mix(.00025, .0019, open) * mix(.6, 1.15, old) * (1. - .55 * clamp(dot(S.V, g1), -1., 1.)); e1 = max(e1 + ((grain - .5) * .0011 + (rough - .5) * .0009) * fine, 0.); float wide = max(w, px * .8), thin = w / wide, deep = (1. - smoothstep(wide * .55, wide * 1.25, e1)) * thin, wall = exp(-max(e1 - w, 0.) / .0026) * mix(.35, 1., open);
  float w2 = .00055 * smoothstep(.38, .66, rough), wide2 = max(max(w2, px * .7), 1e-5), deep2 = (1. - smoothstep(wide2 * .4, wide2 * 1.4, e2)) * w2 / wide2;
  vec3 black = mix(vec3(.022, .0205, .0200), vec3(.074, .068, .064), id1.z * .60 + rough * .40) * (.55 + .9 * grain); black = mix(black, vec3(.062, .030, .018) * (.6 + .8 * grain), smoothstep(.56, .80, patchy + (rough - .5) * .3) * (1. - old) * .75);
  float sky = inverseTransformDirection(S.N0, viewMatrix).y, soot = 1. - smoothstep(.55, 1., length((vRest - uFireMouth.xyz) * vec3(1., 1.15, .9)) / uFireMouth.w), pit = smoothstep(.45, .92, S.ao) * smoothstep(.25, .8, S.cav) * (1. - soot), ash = smoothstep(.40, .74, sky * .40 + patchy * .46 + (id1.x - .5) * .42 + (rough - .5) * .45 + (jit.y - .5) * .30 + (grain - .5) * .30) * smoothstep(.05, .30, b) * smoothstep(w * .8, w + .0022, e1) * pit, lip = exp(-abs(e1 - w - .0008) / .0008) * thin * smoothstep(.35, .65, rough) * old;
  black = mix(black, vec3(.235, .226, .217) * (.30 + .75 * grain + .5 * rough * jit.x), clamp(ash * (.30 + .42 * id1.y) + lip * .50 * pit, 0., .85)); black *= 1. - .72 * soot; black *= (1. - .90 * deep) * (1. - .7 * deep2);
  lean -= (g1 * wall * .85 * max(thin, .35) - own * .42 + g2 * exp(-e2 / .0013) * .40 * fine * smoothstep(.3, .6, rough)) * burnt;
  lean -= fireRise((rough * .0021 + jit.x * .0011 * fine + grain * .00030) * max(burnt, scorch * .5), S.N0);
  // flakes that lift right behind the edge
  float flake = burnt * (1. - smoothstep(.012, .045, b)) * fine; lean += bit * flake * 1.5; black = mix(black, vec3(.20, .19, .183) * (.25 + 1.5 * grain * rough), flake * smoothstep(.60, .85, id2.y) * .7); black *= 1. - .7 * flake * (1. - smoothstep(0., .0011, e2));
  lean *= min(1., 1.3 / max(length(lean), 1e-4)); S.col = mix(col, black, burnt); S.N = normalize(mix(S.N, S.N0, burnt * .7) + lean); S.Nw = normalize(mix(S.Nw, S.N0, red) + lean * .6);
  S.ao *= mix(1., (1. - .75 * deep) * (1. - .42 * wall * thin), burnt); S.rough = mix(mix(S.rough, .32, bub), mix(mix(.50, .78, id1.y * .5 + rough * .5), .95, ash), max(burnt, scorch * .7)); S.cav = mix(S.cav, (.95 - .5 * ash) * mix(.25, 1., pit), burnt); S.metal *= 1. - scorch; S.f0 = mix(S.f0, vec3(.042), scorch); S.thin *= 1. - scorch; S.curve *= 1. - scorch; S.film = S.film * (1. - red) + bub * .45;
  // embers in the cracks: hottest behind the edge, then they cool, breathe and gather in a few places
  float draught = fireNoise(vRest * 9. + vec3(0., -now * .20, now * .06)), breath = .86 + .14 * sin(now * 1.1 + patchy * 14.), cool = exp(-max(b - .02, 0.) / .13), last = smoothstep(.46, .80, patchy * .62 + draught * .42) * .80;
  float temp = heat * breath * max(cool * (.70 + .40 * draught), last), core = 1. - clamp(e1 / wide, 0., 1.), coal = mix(1., .35 + 1.3 * jit.x * grain * 2., fine), live = smoothstep(.30, .66, fireNoise(vRest * 47. + vec3(now * .05, -now * .16, 0.)) * .75 + draught * .25);
  temp *= (.35 + .65 * live) * (1. - .45 * soot) * mix(.62, 1.06, smoothstep(.2, .8, seam)); core *= core * pow(thin, .45); fireOut += (fireGlow(temp * (.80 + .28 * core)) * core * coal * mix(.5, 1.5, open) + fireGlow(temp * .60) * exp(-e1 / .0028) * .16 * open * (.4 + 1.2 * rough) + fireGlow(temp * .7) * deep2 * smoothstep(.45, .8, temp) * coal) * burnt * ${leather ? '.5' : '1.'};
  float jag = fireNoise(vRest * 60. + vec3(0., now * .5, 0.)) * .65 + jit.z * .35; fireOut += (fireEdge(x, jag, px) + fireGlow(.72) * smoothstep(.72, .92, grain * .88 + jit.x * .16) * exp(-max(x, 0.) / .010) * burnt * fine) * heat; S.ao *= 1. - .45 * exp(-abs(x - .004) / .003);
  lightD += vec3(2.7, .84, .15) * heat * .20 * exp(-abs(b + .006) / .038) * (.6 + .8 * draught);
}
#endif
`
const HURT = {
  skin: crust(false), leather: crust(true),
  // cloth: brown, then black toward the holes, with a crumbling edge; where it stays it is a black rag with ash on the threads
  cloth: /* glsl */`
#ifdef BURN
{
  float heat = uFire.y, now = uFire.z, far = max(-fireG, 0.), n = fireNoise(vRest * 64.), fibre = fireNoise(vRest * 210. + 3.), wide = fireNoise(vRest * 9. + 21.), grain = fireNoise(vRest * 420.), old = smoothstep(.0, .13, fireB + (n - .5) * .05), brown = max(1. - smoothstep(.012, .075, far), smoothstep(-.07, .02, fireB)), black = max(1. - smoothstep(.004, .030, far + (n - .5) * .012), old);
  S.col = mix(S.col, S.col * vec3(.50, .33, .22) + vec3(.006, .003, .001), brown * .92); S.col = mix(S.col, vec3(.0105, .0098, .0094) * (.6 + 1.1 * grain), black); S.col = mix(S.col, vec3(.150, .143, .137), black * smoothstep(.50, .92, fibre * .42 + grain * .38 + wide * .30) * .42);
  S.rough = mix(S.rough, .92, brown); S.f0 = mix(S.f0, vec3(.03), black); S.film *= 1. - brown; S.metal *= 1. - black; S.cav *= mix(1., .6, black);
  S.N = normalize(S.N - fireRise(.0030 * exp(-far / .0060) + .0010 * n * black, S.N0));
  float px = length(fwidth(vRest)), jag = fireNoise(vRest * 52. + vec3(0., now * .6, 0.)) * .7 + grain * .3; fireOut += fireEdge(far - .0008, jag, px) * heat;
  fireOut += fireGlow(.64 * heat) * smoothstep(.70, .86, grain * .8 + n * .25) * exp(-far / .010) * black;
  // where it cannot burn through, thin lines of embers creep through the threads
  float worm = abs(fireNoise(vRest * 31. + vec3(0., now * .03, 0.)) * .6 + n * .25 + fibre * .15 - .5), live = smoothstep(.52, .72, fireNoise(vRest * 7. + vec3(now * .04, -now * .07, 3.))); fireOut += fireGlow((.55 + .40 * jag) * heat) * (exp(-worm / max(.010, px * 5.)) + .10 * exp(-worm / .05)) * live * black * smoothstep(.2, .5, jag) * smoothstep(-.2, .06, fireB) * min(1., .010 / max(px * 5., 1e-4) + .25);
  lightD += vec3(3.1, 1.02, .20) * heat * .40 * exp(-abs(vHeat + ${AHEAD.cloth.toFixed(2)}) / .05);
}
#endif
`,
  hair: /* glsl */`
#ifdef BURN
{
  float heat = uFire.y, now = uFire.z, far = max(-fireG, 0.), singe = max(1. - smoothstep(.006, .055, far), smoothstep(-.08, .03, fireB)), jag = fireNoise(vRest * 80. + vec3(0., now * .8, 0.));
  S.col = mix(S.col, S.col * vec3(.40, .26, .18), singe); S.col = mix(S.col, vec3(.012, .010, .009), 1. - smoothstep(.002, .018, far)); S.k1 = mix(S.k1, 60., singe); S.cav *= 1. - .6 * singe;
  fireOut += fireEdge(far - .0005, jag, length(fwidth(vRest))) * heat * .8; lightD += vec3(3.1, 1.02, .20) * heat * .30 * exp(-far / .035);
}
#endif
`,
  // steel only takes the heat: scale on it, a dull glow that stays
  metal: /* glsl */`
#ifdef BURN
{
  float b = vHeat + (fireNoise(vRest * 9.) - .5) * .10, n = fireNoise(vRest * 160.) * .6 + fireNoise(vRest * 420.) * .4, m = fireNoise(vRest * 13. + 3.), hot = smoothstep(-.12, .14, b), cool = exp(-max(b - .10, 0.) / .55), scale = smoothstep(.25, .85, n * .7 + m * .4) * hot;
  float t = uFire.y * hot * (mix(.34, .56, cool) + (m - .5) * .16) * (.95 + .05 * sin(uFire.z * .9 + m * 9.)) * (1. - .22 * scale);
  S.col = mix(S.col, S.col * vec3(.36, .31, .30) * (.6 + .7 * n), hot * .85); S.f0 = mix(S.f0, S.f0 * vec3(.40, .34, .33), hot * .8 + scale * .2); S.rough = mix(S.rough, .46 + .36 * scale, hot * .85); fireOut += fireGlow(t) * (.45 + .8 * n) * S.ao;
}
#endif
`,
  teeth: /* glsl */`
#ifdef BURN
{ float t = smoothstep(-.02, .14, vHeat); S.col = mix(S.col, vec3(.085, .050, .030) * (.6 + .8 * fireNoise(vRest * 200.)), t * .92); S.rough = mix(S.rough, .7, t); S.film *= 1. - t; S.metal *= 1. - t; S.f0 = mix(S.f0, vec3(.04), t); lightD += vec3(3.1, 1.02, .20) * uFire.y * .2 * exp(-abs(vHeat) / .06); }
#endif
`,
  eyes: /* glsl */`
#ifdef BURN
{ float n = fireNoise(vRest * 130.) * .6 + fireNoise(vRest * 420.) * .4; fireDull = smoothstep(-.07, .04, vHeat); float dead = smoothstep(.03, .20, vHeat); S.col = mix(S.col, vec3(.31, .265, .215) * (.45 + 1.0 * n), fireDull * .86); S.col = mix(S.col, vec3(.030, .024, .020) * (.5 + 1.1 * n), dead * .93); S.k1 = mix(S.k1, 1., fireDull); lightD += vec3(3.1, 1.02, .20) * uFire.y * .30 * exp(-abs(vHeat) / .06); }
#endif
`,
}

const glsl = {
  vtop: (kind) => `#ifdef BURN\nuniform vec4 uFire, uFireAt[${COUNT}]; varying float vHeat;${kind === 'cloth' ? ' attribute float bare; varying float vBare;' : ''}\n#endif`,
  // char is thinner than flesh: the surface sinks by a few millimetres, less where the limb itself is thin
  vertex: (kind) => `#ifdef BURN\n{ float d = 99.; for (int i = 0; i < ${COUNT}; i++) d = min(d, uFireAt[i].w + distance(position, uFireAt[i].xyz)); vHeat = uFire.x - d;${kind === 'cloth' ? ' vBare = bare;' : ''}${kind === 'skin' ? ' transformed -= objectNormal * smoothstep(.0, .22, vHeat) * min(.0048, .20 / max(flesh.x, 1.));' : ''} }\n#endif`,
  top: () => `${TOP}\n#ifndef CASTER\n${LOOK}\n#endif`,
  cut: (kind) => (kind === 'cloth' || kind === 'hair' ? `#ifdef BURN\nfireB = fireBehind(vRest) + ${AHEAD[kind].toFixed(2)}; fireG = fireGone(vRest, fireB);${kind === 'cloth' ? ' if (fireG > -.2) fireG = min(fireG, fireKept(vRest));' : ''} if (fireG > 0.) discard;\n#endif` : kind === 'skin' || kind === 'leather' ? '#if defined(BURN) && !defined(CASTER)\nfireB = fireBehind(vRest);\n#endif' : ''),
  hurt: (kind) => HURT[kind] || '',
  end: (kind) => `#ifdef BURN\n${kind === 'eyes' ? 'c = mix(c, S.col * RECIPROCAL_PI * lightD, fireDull * .94);' : ''} c += fireOut;\n#endif`,
}

const box = (a, b, c) => ((a + 512) * 1024 + b + 512) * 1024 + c + 512          // the number of a little box, from its three places
export class Burn {
  constructor(body) {
    this.body = body; this.on = this.drawn = false; this.amount = 0; this.calm = 0; this.near = 0; this.far = 1; this.time = 0
    const B = body.bones, ix = (n) => body.index.get(n), links = LINKS.map(([a, b]) => [ix(a), b === undefined ? -1 : LINKS.findIndex((l) => l[0] === b)]), head = ix('Head')
    this.nodes = links.map(([i, u]) => ({ i, p: B[i].p, near: u < 0 ? [] : [u] })); this.nodes.push({ i: head, p: add(B[head].p, [.01, .21, 0]), near: [5] })
    const chest = B[ix('spine_03')].p, hips = B[ix('pelvis')].p
    this.u = { uFire: { value: new THREE.Vector4(-9, 1, 0, B[ix('upperarm_r')].p[1]) }, uFireAt: { value: Array.from({ length: COUNT }, () => new THREE.Vector4(0, -9, 0, 99)) }, uFireMouth: { value: new THREE.Vector4(0, -9, 0, 1) }, uFireKeep: { value: [new THREE.Vector4(hips[0], hips[1] - .03, 0, .23), new THREE.Vector4(chest[0] + .05, chest[1] + .02, 0, .20)] } }
    const eyes = body.parts.find((p) => p.kind === 'eyes'); if (eyes) { eyes.geometry.computeBoundingBox(); const c = eyes.geometry.boundingBox.getCenter(new THREE.Vector3()); this.u.uFireMouth.value.set(c.x + .020, c.y - .078, 0, .058) }
    this.glsl = glsl
  }

  // a body made for the picture has no skin under its clothes: cloth that hides nothing may turn black, but it must not burn away
  own(part) {
    if (part.kind !== 'cloth' || part.geometry.attributes.bare) return null
    const CELL = .03, p = part.geometry.attributes.position.array, n = p.length / 3, out = new Float32Array(n).fill(.06), grid = this.under ||= this.inner(CELL)
    for (let v = 0; v < n; v++) {
      const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], a = Math.floor(x / CELL), b = Math.floor(y / CELL), c = Math.floor(z / CELL); let best = .06 ** 2
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const q of grid.get(box(a + i, b + j, c + k)) || []) best = Math.min(best, (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2)
      out[v] = Math.sqrt(best)
    }
    part.geometry.setAttribute('bare', new THREE.BufferAttribute(out, 1)); return null
  }
  // every point of the skin that is not at an open edge, sorted into little boxes
  inner(CELL) {
    const id = new Map(), at = [], edge = new Map(), grid = new Map()
    for (const part of this.body.parts) {
      if (part.kind !== 'skin') continue
      const p = part.geometry.attributes.position.array, ix = part.geometry.index.array, of = new Int32Array(p.length / 3)
      for (let v = 0; v < of.length; v++) { const q = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]], key = q.map((x) => Math.round(x * 2e4)).join(' '); if (!id.has(key)) { id.set(key, at.length); at.push(q) } of[v] = id.get(key) }
      for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) { const a = of[ix[i + e]], b = of[ix[i + (e + 1) % 3]], key = a < b ? a * 1e6 + b : b * 1e6 + a; if (a !== b) edge.set(key, (edge.get(key) || 0) + 1) }
    }
    const rim = new Set(); for (const [key, n] of edge) if (n === 1) { rim.add(Math.floor(key / 1e6)); rim.add(key % 1e6) }
    at.forEach((q, i) => { if (rim.has(i)) return; const key = box(...q.map((x) => Math.floor(x / CELL))); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(q) }); return grid
  }

  // a point in the world, on the resting body: [place, the two nodes it lies between]
  home(at) {
    if (at.isVector3) at = at.toArray(); const { P, D, bones, group, facing } = this.body, g = group.position, q = [(at[0] - g.x) * facing, at[1] - g.y, at[2] - g.z]; let best = null, low = 9
    this.nodes.forEach((n, k) => { if (!n.near.length || k === this.nodes.length - 1) return; const u = n.near[0], o = this.nodes[u].i, a = P[o], w = sub(P[n.i], a), t = clamp(dot(sub(q, a), w) / (dot(w, w) || 1)), d = len(sub(q, mad(a, w, t))); if (d < low) { low = d; best = [add(bones[o].p, rot(qinv(D[o]), sub(q, a))), [u, k]] } })
    return best
  }

  // how far the fire has to run to every node, from where it starts
  start(from) {
    const N = this.nodes, d = N.map(() => 99), at = this.u.uFireAt.value, last = at[COUNT - 1], spot = (name) => LINKS.findIndex((l) => l[0] === name); last.set(0, -9, 0, 99)
    if (from) {
      const [p, near] = this.home(typeof from === 'string' ? this.body.where(from) : from); last.set(p[0], p[1], p[2], 0); for (const k of near) d[k] = len(sub(p, N[k].p))
    } else { d[spot('ball_r')] = 0; d[spot('ball_l')] = .10; d[spot('middle_02_r')] = .62; d[spot('middle_02_l')] = .50; d[N.length - 1] = 1.02 }
    for (let again = true; again;) { again = false; N.forEach((n, k) => { for (const u of n.near) { const l = len(sub(n.p, N[u].p)); if (d[u] + l < d[k] - 1e-6) { d[k] = d[u] + l; again = true } if (d[k] + l < d[u] - 1e-6) { d[u] = d[k] + l; again = true } } }) }
    N.forEach((n, k) => at[k].set(n.p[0], n.p[1], n.p[2], d[k]))
    // the first and the last piece of the body to burn, from a few hundred points
    this.spots = []; let near = 99, far = 0
    for (const part of this.body.parts) { const p = part.geometry.attributes.position.array, n = p.length / 3, jump = Math.max(1, Math.floor(n / 260)); for (let i = 0; i < n; i += jump) { const s = this.way(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); near = Math.min(near, s); far = Math.max(far, s); if (part.kind === 'skin' || (this.body.under && part.kind === 'cloth')) this.spots.push({ part, i, s }) } }
    this.near = near - .42; this.far = far + TAIL
  }
  way(x, y, z) { let d = 99; for (const a of this.u.uFireAt.value) d = Math.min(d, a.w + Math.hypot(x - a.x, y - a.y, z - a.z)); return d }

  set(amount = 0, { from } = {}) {
    amount = clamp(amount); if (!(amount > 0)) { this.reset(); return }
    if (!this.on) { this.start(from); this.on = true; this.calm = this.time = 0 }
    if (Math.abs(amount - this.amount) > 1e-4) this.calm = 0
    // the first few hundredths rush through the warm air before the body, so nothing pops at the start
    this.amount = amount; this.u.uFire.value.x = lerp(this.near, this.far, amount + .11 * (1 - amount) * (1 - Math.exp(-amount * 25))); this.show(true)
  }

  // up to n places on the burning edge right now, as far apart as they can be
  points(n = 6) {
    if (!this.on) return []
    const { P, D, bones, group, facing } = this.body, front = this.u.uFire.value.x, g = group.position, out = []
    const hit = this.spots.filter((s) => Math.abs(front - s.s) < .05).map(({ part, i }) => {
      const a = part.geometry.attributes, p = [a.position.getX(i), a.position.getY(i), a.position.getZ(i)], q = [0, 0, 0]
      for (let j = 0; j < 4; j++) { const w = a.skinWeight.getComponent(i, j); if (!w) continue; const b = a.skinIndex.getComponent(i, j), r = add(P[b], rot(D[b], sub(p, bones[b].p))); for (let c = 0; c < 3; c++) q[c] += r[c] * w }
      return { at: [q[0] * facing + g.x, q[1] + g.y, q[2] + g.z], far: 9 }
    })
    while (hit.length && out.length < n) {
      const next = hit.reduce((a, b) => (b.far > a.far ? b : a)); if (next.far < .02) break
      out.push(next.at); for (const h of hit) h.far = Math.min(h.far, len(sub(h.at, next.at)))
    }
    return out
  }

  // the burning programs are a second set, so a body that does not burn pays nothing
  show(on) {
    if (this.drawn === on || !this.body.meshes || (on && this.building)) return          // building: the shaders are not there yet (view/world.js)
    this.drawn = on; const all = [...this.body.meshes.flatMap((m) => [m.material, m.customDepthMaterial]), ...this.body.shade.children.filter((c) => c.material).map((c) => c.material), ...(this.body.cutter?.programs || [])]
    for (const m of all) { const d = m.userData.soft?.defines || m.defines; if (on) d.BURN = ''; else delete d.BURN; m.needsUpdate = true }
  }
  // draws with the burning programs for a picture, so that the first flame never stutters. The body looks the same meanwhile
  warm(on) { if (!this.on) this.show(on) }

  update(dt) {
    if (!this.on) return
    // embers cool down once the fire has stopped running, but never quite
    this.time += dt; this.calm += dt; this.u.uFire.value.y = .62 + .38 * Math.exp(-Math.max(0, this.calm - 1.5) / 5); this.u.uFire.value.z = this.time
  }
  // always whole again, also between two rounds of a match: nobody fights on as char
  reset() { this.on = false; this.amount = 0; this.u.uFire.value.x = -9; this.show(false) }
  dispose() {}
}
