// What each recorded fighter is made of. plan: which pieces are left out and which are special, recipe: how the painted pictures become surfaces (paint.js), look: numbers for shared/materials.js,
// glsl: what the drawing programs do on top. Boxes are in 1400 steps over the picture of the body.
import { STRAND } from './strands.js'
import { smooth } from '../../math.js'

const SKIN = /* glsl */`
// brightness of the skin around here, without anything that is not skin
vec3 skinAround(float r) { vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 72; i++) { float a = float(i) * 2.39996, d = sqrt((float(i) + .5) / 72.) * r; vec3 p = textureLod(tMap, at + vec2(cos(a), sin(a)) * d / uSize, 2.5).rgb; float k = skinness(p); c += p * k; w += k; } return c / max(w, .5); }
`
// her painted hair, as an outline: shoes, scarf, back and neck lie close around it in the picture
const HAIR = [[137, 358], [154, 335], [171, 325], [208, 315], [219, 312], [352, 316], [356, 346], [430, 328], [478, 325], [500, 378], [510, 405], [505, 450], [479, 481], [462, 489], [420, 515], [401, 534], [452, 608], [471, 633], [477, 650], [479, 667], [471, 685], [458, 679], [400, 645], [352, 609], [338, 606], [340, 594], [336, 583], [250, 575], [227, 571], [215, 550], [208, 538], [171, 534], [121, 552], [49, 580], [22, 537], [42, 517], [121, 467], [125, 450], [117, 440], [112, 425], [121, 387]]
const outline = (name, P) => `float ${name}() { const vec2 P[${P.length}] = vec2[${P.length}](${P.map((p) => `vec2(${p[0]}., ${p[1]}.)`).join(', ')}); vec2 g = at * 1400.; bool c = false; for (int i = 0, j = ${P.length - 1}; i < ${P.length}; j = i++) if ((P[i].y > g.y) != (P[j].y > g.y) && g.x < (P[j].x - P[i].x) * (g.y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c ? 1. : 0.; }`
// how far a point is from an outline, in steps: below 0 is inside
const shape = (name, P) => `float ${name}(vec2 g) { const vec2 P[${P.length}] = vec2[${P.length}](${P.map((p) => `vec2(${p[0]}., ${p[1]}.)`).join(', ')}); float d = 1e6; bool c = false; for (int i = 0, j = ${P.length - 1}; i < ${P.length}; j = i++) { vec2 e = P[j] - P[i], w = g - P[i]; d = min(d, length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.))); if ((P[i].y > g.y) != (P[j].y > g.y) && g.x < e.x * w.y / e.y + P[i].x) c = !c; } return c ? -d : d; }`
// the guard over nose and mouth of mako, one half: steps from the middle line, height in the picture
const GUARD = [[-9, 1184], [9, 1184], [21, 1199], [38, 1213], [57, 1225], [75, 1234], [80, 1246], [70, 1262], [50, 1275], [26, 1283], [-9, 1285]]
// What lies where in Sable's picture. Where two materials come close, a box takes a corner of its neighbour along: a bit of sleeve turns into leather, the leather around a plate into metal
const PLACES = {
  // her trunk, between the leather of the leg above it and the red side of the top on its left
  trunk: [[474, 484], [574, 538], [630, 537], [686, 521], [742, 513], [794, 501], [794, 512], [774, 540], [770, 609], [712, 648], [711, 680], [686, 752], [685, 828], [698, 862], [698, 882], [504, 882], [500, 854], [520, 800], [520, 762], [512, 718], [488, 686], [498, 664], [452, 618], [465, 515]],
  upperArm: [[910, 940], [1110, 940], [1110, 1045], [1092, 1049], [1041, 1059], [938, 1086], [918, 1092]],
  // the bare metal of the three guards
  armPlate: [[515, 893], [544, 893], [560, 906], [574, 921], [582, 941], [588, 963], [591, 998], [593, 1030], [592, 1057], [588, 1083], [576, 1097], [560, 1102], [491, 1102], [480, 1091], [470, 1067], [463, 1041], [459, 1009], [461, 977], [465, 945], [475, 925], [491, 912]],
  shinPlate: [[539, 160], [587, 160], [595, 200], [609, 218], [617, 243], [621, 280], [624, 327], [626, 380], [625, 427], [623, 460], [615, 490], [611, 504], [523, 504], [516, 487], [506, 460], [498, 380], [498, 290], [502, 250], [512, 222], [527, 198], [536, 174]],
  fistPlate: [[778, 100], [787, 94], [800, 91], [814, 92], [827, 97], [836, 101], [838, 113], [837, 131], [834, 143], [780, 141], [776, 120]],
  // her glove beside the shorts, and the belt under the seam of the top
  glove: [[604, 0], [892, 0], [889, 60], [882, 94], [858, 117], [850, 125], [850, 142], [845, 152], [845, 176], [604, 176]],
  belt: [[8, 1229], [200, 1230], [330, 1223], [436, 1215], [470, 1204], [606, 1200], [606, 1390], [8, 1390]],
}

export const LOOKS = {
  // rim: the two edge lights (cool from the windows, hot from the pour), fill: how much of the light of the hall reaches the body, glow: strength of the painted lamps (embers, brighter the fuller the meter), front: the lamp beside the camera,
  // edge: strength of the light around the edges (warm on the side of the pour, cool on the other) and how narrow it is, relief: see bake.js
  // level: the eyes look out of the middle of their lids (a ball that sits deep), a number: and stay so many radians farther below the upper lid, moods: what this face shows in its own way (see shared/face.js). Hers keeps its mouth shut: with the common ones she pulled a crooked sneer in every close-up
  sable: {
    green: 1, rim: [[1.3, 1.6, 2.1], [2.7, 1.45, .7]], fill: 1.15, edge: [.10, .22, 3.2], front: [.75, .5, .7, 2.7], strands: { top: .15, locks: 1.5, slim: .62, thin: 620, down: 2600, fly: 760, ears: [.024, .084, .088, .024] }, seams: true,
    swing: { skirt: { part: 'cloth', box: [790, 473, 1397, 727], tuck: [861, -9, 1385, 190], rows: [.95, .87, .79, .71], cols: 12, near: ['pelvis', 'thigh_r', 'thigh_l', 'calf_r', 'calf_l'], shape: 170, lift: 1, drag: 6, g: 1.5, gap: .05, slack: .5, wide: 1.9, long: 1.45, short: .55, most: .11, back: .012 } },
    moods: {
      rage: { brow_down: 1, snarl: .12, lips_tight: .70, blinkL: .20, blinkR: .20 }, effort: { brow_down: .80, snarl: .14, lips_tight: .62, blinkL: .20, blinkR: .20 }, pain: { brow_down: .90, snarl: .28, mouth_wide: .30, jaw: .16, blinkL: .78, blinkR: .88 },
      shout: { jaw: .85, brow_down: .80, snarl: .16, mouth_wide: .12 }, fear: { brow_up: .95, mouth_wide: .12, jaw: .36, brow_down: .16, open: .30 },
    },
    relief: 'brawn = z.r * .5; lift = vec4(0., .45, .7, 1.1);',
    plan: {
      round: { turn: 10, least: .006, most: 3.2 },
      joints: ['Bow1', 'Bow2', 'Bow3', 'Bow4', 'Bow5', 'Bow6', 'Bow7', 'Bow8'],
      // sash tails, their rings, the bow on the back, coins, the painted string bow, ribbons in the hair, the loose end of the scarf
      off: [[712, 705, 1022, 890], [820, 326, 866, 480], [612, 1216, 1134, 1390], [440, 1112, 540, 1208], [718, 612, 800, 712], [1178, 858, 1312, 966], [212, 306, 370, 380], [255, 358, 312, 414], [0, 640, 76, 925]],
      eyes: [[0, 118, 66, 192]], hair: [HAIR, [74, 760, 192, 930]], loose: [[790, 473, 1397, 727], [0, 636, 320, 1062], [1022, 724, 1290, 862]],
    },
    tools: `float skinness(vec3 p) { vec3 s = eye(p); return smoothstep(.05, .12, s.g - s.b) * smoothstep(.14, .26, s.r - s.b) * (1. - smoothstep(.21, .27, s.g - s.b)); }\n${SKIN}${outline('inHair', HAIR)}${Object.entries(PLACES).map(([name, P]) => outline(name, P)).join('')}`,
    recipe: /* glsl */`
  vec3 p = colour, s = eye(p); float spec = lum(eye(textureLod(tSpec, at, 0.).rgb)), shine = lum(eye(textureLod(tSpec, at, 4.5).rgb));
  float can = max(max(max(box(0., 0., 512., 322.), box(0., 318., 116., 486.)), max(box(455., 484., 793., 882.), box(850., 0., 1392., 482.))), max(box(912., 930., 1108., 1100.), box(370., 0., 888., 174.)));
  float skin = can * smoothstep(.35, .65, skinness(mix(p, mapAt(1.5), .5))), head = box(0., 0., 512., 322., 6.) * (1. - box(366., -9., 640., 150.)), front = box(178., 82., 332., 204., 10.);
  if (head > .5 || box(0., 318., 116., 486.) > .5 || max(trunk(), upperArm()) > .5 || max(box(1140., 395., 1330., 478.), box(490., 88., 508., 108.)) > .5) skin = 1.;
  float metal = max(max(shinPlate(), armPlate()), fistPlate()) * smoothstep(.16, .26, shine), gold = box(866., 308., 1130., 352.) * smoothstep(.18, .26, s.g - s.b) * smoothstep(.3, .45, s.r);
  metal = max(metal, gold); skin *= 1. - metal;
  float leather = max(max(max(box(600., 196., 782., 514.), box(498., 160., 632., 512.)), max(max(box(52., 535., 222., 752.), box(52., 752., 200., 768.)), box(0., 580., 124., 634.))), max(max(box(405., 880., 636., 1118.) * (1. - smoothstep(.10, .20, s.r - s.g)), glove()), max(max(box(782., 180., 874., 476.), box(970., 218., 1044., 292.)), max(box(1022., 724., 1290., 862.), belt()))));
  leather = max(leather, max(box(604., 128., 735., 208.), box(572., 1100., 622., 1200.)));          // the buckles on her calves and the knot at her forearm
  leather *= 1. - max(skin, metal); zone = vec4(skin, 1. - max(max(skin, metal), leather), leather, metal);
  // ---- skin: the painted light goes, one living tone stays, with everything small that was painted
  if (skin > .001) {
    vec3 tone = lin(180., 130., 102.), wide = skinAround(150.), near_ = skinAround(26.); vec3 even = tone * mix(vec3(1.), clamp(p / max(wide, .02), .5, 1.35), .42) * mix(vec3(1.), clamp(p / max(near_, .02), .4, 1.25), .5);
    // weak differences in the painting are only flat patches of an old bake: they melt into their surroundings, brows, lashes, lips and folds stay
    vec3 rel = p / max(near_, .02); float drawn = smoothstep(.10, .30, abs(log(clamp(lum(rel), .05, 9.)))); vec3 painted = near_ * mix(vec3(1.), rel, drawn) * tone / lin(203., 148., 120.); even = mix(even, tone * mix(vec3(1.), clamp(near_ / max(wide, .02), .5, 1.35), .42), 1. - drawn); vec3 c = mix(even, painted, max(front, head * .45)); 
    colour = mix(colour, c, skin); orm.r = mix(orm.r, clamp(mix(1., lum(rel), drawn) * 1.1, .35, 1.), skin * .7); orm.g = mix(orm.g, .47 - .07 * front, skin);
    mask.r = max(max(box(6., 6., 146., 92., 3.) * .42, disc(253., 150., 16., 8.) * .45), box(370., 0., 888., 70., 6.) * .45); mask.g = clamp(.45 + .5 * head + .25 * box(455., 484., 793., 882.), 0., 1.); mask.b = 0.;
  }
  // ---- cloth
  if (zone.g > .001) { float red = smoothstep(.22, .4, s.r - s.g); vec3 c = mix(p, p * vec3(.92, .80, .80), red); c = mix(c, c * 1.5 + .004, 1. - smoothstep(.10, .2, lum(s))); colour = mix(colour, c, zone.g); orm.g = mix(orm.g, mix(.86, .74, red), zone.g); orm.r = mix(orm.r, clamp(.35 + lum(s) / max(lum(eye(mapAt(4.))), .05) * .65, .4, 1.), zone.g * .6);
    // the wraps of hand, arm and chest: old bandage, dull, grey with sweat and dust, dark in the folds
    float wrap = zone.g * smoothstep(.44, .60, lum(s)) * (1. - smoothstep(.12, .20, s.r - s.b)) * smoothstep(.44, .60, lum(eye(mapAt(3.)))); if (wrap > .001) {
      float fold = clamp(lum(s) / max(lum(eye(mapAt(4.5))), .05), .4, 1.15), dirt = smoothstep(.40, .70, fbm(at * 24. + 3.)) * .65 + smoothstep(.48, .75, fbm(at * 95. + 8.)) * .35; c = lin(162., 153., 138.) * pow(fold, 3.4); c = mix(c, c * vec3(.56, .46, .37), dirt * .85);
      colour = mix(colour, c, wrap); orm.g = mix(orm.g, .93, wrap); orm.r = mix(orm.r, clamp(pow(fold, 3.), .25, 1.), wrap); } }
  // ---- leather
  if (leather > .001) {
    vec3 c = mix(p, vec3(lum(p)), .3) * 1.15 + .002; float worn = smoothstep(.25, 1.1, bulge(3.)) * smoothstep(.35, .7, fbm(at * 90.)); c = mix(c, lin(104., 92., 82.), worn * .55); c = pow(c, vec3(1.25)) * .62;          // black and greased. Any lighter, and the lamps make it look like the steel beside it
    colour = mix(colour, c, leather); orm.g = mix(orm.g, mix(.49, .64, worn) - .08 * smoothstep(.4, .7, fbm(at * 40. + 4.)), leather); orm.r = mix(orm.r, clamp(.4 + lum(s) / max(lum(eye(mapAt(4.))), .05) * .6, .4, 1.), leather * .6); }
  // ---- metal: scratches and rubbed edges are bare and bright, the rest is dull with age
  if (metal > .001) { float bare = clamp(smoothstep(.25, .75, spec) + smoothstep(.3, 1.2, bulge(3.)) * .6, 0., 1.), dirt = smoothstep(.45, .75, fbm(at * 60. + 11.)) * (1. - bare), cloud = smoothstep(.25, .75, fbm(at * vec2(16., 7.) + 7.)); vec3 c = mix(lin(58., 59., 61.), lin(128., 126., 122.), bare) * mix(.76, 1.04, cloud); c = mix(c, lin(46., 38., 32.), dirt * .7);          // clouds of old polish and dust, so a lamp never fills a whole plate with white
    c = mix(c, lin(206., 158., 74.) * (.55 + .7 * lum(s)), gold); colour = mix(colour, c, metal); orm.g = mix(orm.g, mix(.62, .42, bare) + dirt * .2 + .10 * (1. - cloud) + .10 * (fbm(at * 30. + 2.) - .5), metal); orm.b = metal * (1. - dirt * .5); }
  if (inHair() + box(74., 760., 192., 930.) > .5) { zone = vec4(0.); mask = vec4(flow() * .5 + .5, smoothstep(.02, .16, lum(s)), .5); float red = smoothstep(.14, .3, s.r - s.g); colour = mix(mix(lin(26., 18., 15.), lin(74., 52., 39.), smoothstep(.12, .75, lum(s))), p, red); orm.g = .46; orm.r = clamp(.3 + lum(s) / max(lum(eye(mapAt(4.))), .04) * .6, .3, 1.); }
  if (box(0., 118., 66., 192.) > .5) zone = vec4(0.);
`,
    look: { skin: { pores: .9, oil: 1, tone: [.97, .985, 1.17] }, eyes: { iris: 0x3a2413, iris2: 0x6b4423 }, cloth: { fine: 'cloth_canvas', depth: .7, tint: .4, fuzz: [.034, .026, .024], fuzzR: .5 }, leather: { fine: 'leather', depth: .8, tint: .3 }, metal: { fine: 'metal', depth: .45, tint: .1 } },
  },
  mako: {
    green: -1, rim: [[.6, .76, 1.0], [1.4, .74, .36]], fill: 1.3, glow: .45, edge: [.16, .34, 2.8], front: [.75, .5, .7, 1.9],
    relief: 'vec2 g = at * 1400.; float cap = max(step(min(length(g - vec2(502., 1152.)), length(g - vec2(716., 1152.))), 88.), step(abs(g.x - 610.), 134.) * step(abs(g.y - 1195.), 136.)); keep = mix(1., .22, cap); soft = max(z.r * .5, cap * .9); brawn = 1.15 * (1. - .55 * max(z.b, z.a)); lift = vec4(0., 0., .9, .35); deep = 1.1; if (uFlat < .5) flat_ = smoothstep(-.1, -.5, vN.x) * smoothstep(.11, .05, abs(vP.z)) * smoothstep(.95, 1.05, vP.y) * .85;',
    // the brows come down toward the nose and stand out over the eyes, the guard gets a little more room. Places are metres from the joint of the head
    shape(p, n, u, v) {
      if (u > 420 && u < 606 && v > 696 && v < 850) return p      // skin around the eyes and the eyes themselves
      const z = Math.abs(p[2]), up = smooth(.158, .124, p[1]) * smooth(.100, .108, p[1]) * smooth(.072, .040, z) * smooth(.085, .105, p[0]), low = smooth(.092, .066, p[1]) * smooth(-.045, -.005, p[1]) * smooth(.080, .045, z) * smooth(.045, .085, p[0]), k = (.0085 - .0055 * smooth(.012, .055, z)) * up
      return [p[0] + .004 * up + n[0] * .0065 * low, p[1] - k + n[1] * .0065 * low, p[2] + n[2] * .0065 * low]
    },
    plan: { eyes: [[518, 803, 558, 843], [478, 803, 518, 843]], only: { cloth: [[-9, -9, 1409, 1409]], skin: [[423, 700, 604, 802]], metal: [[600, 814, 666, 846], [600, 855, 664, 893], [726, 1016, 913, 1050]] } },
    tools: /* glsl */`
float kneeOf() { vec2 g = at * 1400.; float x = g.x < 450. ? g.x : 900. - g.x, low = x < 150. ? 402. : x < 214. ? 441. : mix(441., 374., clamp((x - 214.) / 20., 0., 1.)); return step(g.x, 892.) * step(205., g.y) * (1. - smoothstep(low - 2., low + 2., g.y)); }
${shape('guardOf', GUARD)}
`,
    recipe: /* glsl */`
  vec3 p = colour, s = eye(p), q = eye(mapAt(4.)); float l = lum(s), L = lum(eye(mapAt(3.))), blood = smoothstep(.05, .16, s.r - max(s.g, s.b)), line = 1. - smoothstep(.028, .075, lum(eye(textureLod(tMap, at, 1.).rgb)));
  float ring = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; ring += smoothstep(.175, .215, eye(textureLod(tMap, at + vec2(cos(a), sin(a)) * 24. / 1400., 4.).rgb).g); }          // a lone bright spot in the painting is no blue cloth
  float stretch = smoothstep(.175, .215, q.g) * smoothstep(1.6, 3., ring) * (1. - line), scratch = smoothstep(.05, .20, l - L) * (1. - blood);
  float hands = max(box(690., 716., 994., 896.), box(470., 883., 764., 1064.)), soles = max(box(30., 500., 136., 716.), box(774., 528., 875., 744.)), feet = max(box(100., 640., 420., 792.), box(500., 640., 790., 792.)) * (1. - soles) * smoothstep(655., 690., at.y * 1400.);
  float skull = max(disc(502., 1152., 84., 3.), disc(716., 1152., 84., 3.)) * (1. - line);
  // the guard over nose and mouth: a hard shell with a rubber hem and slits to breathe through
  vec2 half_ = vec2(abs(at.x * 1400. - 610.), at.y * 1400.); float gd = guardOf(half_) - 3., on = box(500., 1150., 720., 1310.), guard = smoothstep(.8, -.8, gd) * on, slit = 0.;
  for (int i = 0; i < 4; i++) { float x = half_.x - 17. - float(i) * 14. + (half_.y - 1240.) * .32, l = 18. - float(i) * 2.5; slit = max(slit, smoothstep(2.6, 1.5, abs(x)) * smoothstep(l, l - 4., abs(half_.y - 1240.))); }
  line = max(line * (1. - guard), max(smoothstep(1.4, .4, abs(gd - 2.) - 1.3) * on, slit * guard));
  float plate = max(max(kneeOf(), max(box(0., 1046., 460., 1114.), box(162., 1022., 298., 1130.))), max(max(box(62., 690., 210., 975.), box(248., 690., 402., 975.)), max(box(868., 336., 1370., 430.), box(972., 0., 1268., 203.)))); plate = max(plate, max(box(1206., 900., 1400., 1052.), box(983., 1138., 1168., 1312.)));
  plate = clamp(max(plate * (1. - stretch) * (1. - line), max(skull, guard * (1. - line))), 0., 1.); stretch *= 1. - plate; float rib = (1. - max(max(stretch, plate), line)) * (1. - max(max(hands, soles), max(feet, box(392., 1058., 828., 1400.))));
  zone = vec4(stretch, rib, plate, line);
  // a heavy grey blue cloth, graphite plates that are rubbed bare at the edges, black rubber in the seams
  float age = fbm(at * 34.), fine = fbm(at * 160. + 5.), edge = smoothstep(.30, 1.5, abs(bulge(4.))), worn = clamp(edge * smoothstep(.38, .62, age * .6 + fine * .4) + scratch * .8, 0., 1.);
  vec3 cloth = mix(lin(46., 80., 98.), lin(68., 104., 120.), smoothstep(.2, .32, l)) * (.78 + .44 * age), dark = lin(52., 58., 66.) * (.78 + .44 * age), shell = lin(70., 74., 80.) * (.8 + .4 * age), glove = lin(46., 50., 56.) * (.75 + .5 * age);
  vec3 c = dark; c = mix(c, cloth, stretch); c = mix(c, shell, plate); c = mix(c, glove, max(hands, max(feet, soles)) * (1. - line)); c = mix(c, lin(44., 47., 52.) * (.8 + .4 * age), guard); c = mix(c, lin(22., 24., 26.), line); c = mix(c, lin(5., 5., 6.), slit * guard);
  c = mix(c, mix(lin(118., 132., 138.), lin(150., 150., 148.), plate), worn * mix(.12, .5, plate) * (1. - line)); c = mix(c, lin(58., 13., 9.) * (.6 + l * 2.), blood * .72);
  float gloss = texture(tGloss, at).g; colour = c; orm.g = .66; orm.g = mix(orm.g, .54, rib); orm.g = mix(orm.g, .40 + .20 * (1. - smoothstep(.35, .65, age)), plate); orm.g = mix(orm.g, .36, line); orm.g = mix(orm.g, .55, max(hands, max(feet, soles)) * (1. - line)); orm.g = clamp(orm.g - (gloss - .53) * .7, .2, .95); orm.g = mix(orm.g, .48, worn * plate); orm.g = mix(orm.g, .42, blood * .6);
  orm.b = worn * plate * .75; orm.r = clamp(.55 + .5 * l / max(L, .04), .55, 1.) * (1. - .25 * line); mask = vec4(worn, blood, plate, 1.);
  // around his eyes: black paint, smeared on by hand, a little skin shows where it is thin
  if (max(box(420., 696., 606., 802.), box(726., 1016., 913., 1050.)) > .5) { float thin = smoothstep(.56, .80, fbm(at * vec2(90., 34.) + 3.)) * smoothstep(.10, .34, l); zone = vec4(1., 0., 0., 1.); colour = mix(lin(24., 23., 24.) * (.8 + .4 * fine), mix(p, vec3(lum(p)), .3) * vec3(.50, .40, .37), thin * .45); orm = vec4(clamp(l / .5, .45, 1.), .74 - .10 * thin, 0., 1.); mask = vec4(0., 0., 0., 1.); }
  if (max(box(600., 814., 666., 846.), box(600., 855., 664., 893.)) > .5) { zone = vec4(1., 0., 0., 1.); colour = lin(40., 19., 9.); orm = vec4(1., .15, 0., 1.); }          // the glass of the lamps
`,
    look: { skin: { pores: 1.1, red: 1 }, eyes: { iris: 0x9ec2cc, iris2: 0x5d7f8c, white: 0xd6d2cc, veins: 1.1 }, cloth: { fine: 'cloth_canvas', depth: .75, tint: .35, fuzz: [.014, .019, .024], fuzzR: .42 }, metal: { fine: 'metal', depth: .4, tint: .1 } },
  },
}

// ---- what the drawing programs do on top: textures for every part, and text for the slots of shared/glsl.js. The relief picture (bake.js) also holds creases (b) and how open a place is (a)
const TOP = /* glsl */`
uniform sampler2D tZone, tGlow; float gLamp = 0.; float lampOf(vec2 at) { vec2 p = at * vec2(textureSize(tGlow, 0)), x = dFdx(p), y = dFdy(p); vec3 g = textureLod(tGlow, at, max(3., .5 * log2(max(max(dot(x, x), dot(y, y)), 1e-6)))).rgb; return max(g.r, max(g.g, g.b)); } uniform vec4 uOwn2, uFront; uniform float uCalm; uniform vec3 uPour, uBrim, uMid; varying float vNear; vec4 baked = vec4(.5, .5, 0., 1.);
// which way a height in metres rises on the surface
vec3 rise(float h, vec3 N) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, N), b = cross(N, px); float d = dot(px, a); d = abs(d) < 1e-14 ? 1e-14 : d; return (a * dFdx(h) + b * dFdy(h)) / d; }
`
const SHADE = 'baked = texture2D(tNormal, vMap); S.ao *= mix(1., baked.a, .9);'
// light around the edges: warm from the molten steel, cool from the lamp behind. Only on edges that look toward the lamp and where the body does not stand in its way, so it never becomes an outline. It gets its strength from the lamps of the stage, so it dims and flickers with them
const edge = (N, tint) => /* glsl */`
{ float e = pow(1. - saturate(dot(${N}, S.V)) + 1e-4, uBrim.z) * S.ao;
  c += (pourCol * uBrim.x * smoothstep(-.05, .65, dot(${N}, fromPour.xyz)) * fromPour.w + backCol * uBrim.y * smoothstep(-.05, .65, dot(${N}, fromBack.xyz)) * fromBack.w) * e * ${tint}; }`
const EDGE = edge('S.N', '(.30 + .70 * S.col)'), CLOTH_EDGE = edge('S.N', '(.07 + 1.3 * S.col)'), HAIR_EDGE = edge('S.N0', '(.05 + 1.6 * S.col)')
// a soft lamp beside the camera, always on the other side than the molten steel. It keeps both of them readable in front of the bright hall, and faces never sink into the dark.
// uFront: x sideways, y up, z toward the camera, w strength
const FRONT = (kind) => /* glsl */`
{ vec3 d = (viewMatrix * vec4(uPour, 1.)).xyz - (viewMatrix * vec4(uMid, 1.)).xyz, l = normalize(vec3(-clamp(d.x / max(length(d), 1e-3) * 7., -1., 1.) * uFront.x, uFront.y, uFront.z)); float k = uFront.w * mix(.78, 1., smoothstep(.6, 1.8, vNear))${kind === 'skin' || kind === 'eyes' ? ' * (1. + .55 * smoothstep(.4, .9, vFlesh.z))' : ''};
  lightD = vec3(0.); lightS = vec3(0.); shine(S, l, vec3(1., .93, .85) * k * mix(.45, 1., S.ao), 1., vec3(1., 1., 9.)); c += S.col * RECIPROCAL_PI * lightD * ${kind === 'eyes' ? 'S.ao' : '1.'} + soften(lightS, 1.1) * ${kind === 'eyes' ? 'smoothstep(.1, .6, S.ao)' : '1.'}; }`
// beside lamps and machines the light of the hall can come from everywhere at once and wash every shape away: more than usual counts only a little
const CALM = 'float room = luminance(amb); if (room > uCalm) c *= (uCalm + (room - uCalm) * .25) / room;'
// how large a metre is in the picture: 1 when two metres fill its height
// the tone at the seams (seams.js). A body without these numbers has zeros here: no change
const MEND = { vtop: '#ifndef CASTER\nattribute vec3 mend; varying vec3 vMend;\n#endif\n', vertex: '#ifndef CASTER\nvMend = mend;\n#endif\n', top: '#ifndef CASTER\nvarying vec3 vMend;\n#endif\n' }
const NEAR = { vtop: (kind) => '#ifndef CASTER\nvarying float vNear;\n#endif\n' + (kind === 'hair' ? STRAND.vtop : kind === 'skin' ? MEND.vtop : ''), vertex: (kind) => '#ifndef CASTER\nvNear = projectionMatrix[1][1] / max(length((modelViewMatrix * vec4(transformed, 1.)).xyz), .1);\n#endif\n' + (kind === 'hair' ? STRAND.vertex : kind === 'skin' ? MEND.vertex : '') }
// gums, tongue and the skin of the mouth are soft and dull, only the teeth shine
const MOUTH = 'if (vMap.y > .5) { S.rough = .58; S.film = .12; S.cav = .22; S.ao = max(S.ao, .30 * uMouth); S.thin = .5; S.col *= vec3(1.5, 1.15, 1.1); }'
// A head without lids that move: a closing lid is drawn on the ball: skin with a fold above and a dark line of lashes at the edge that comes down
const LID = (skin) => /* glsl */`
{ float shut = saturate(uLid), gap = (mix(e.y + .10, e.x - .06, shut) - tall) * uEye.x, over = shut < .02 ? 0. : smoothstep(.10, -.10, gap); if (over > 0. && !rim) {
  float fold = smoothstep(0., 3.4, (e.y + .06 - tall) * uEye.x), lash = smoothstep(-1.1, -.15, gap); vec3 lid_ = ${skin} * (.84 + .32 * noise3(vRest * 1100.));
  S.col = mix(S.col, mix(lid_, lid_ * .10, lash), over); S.ao = mix(S.ao, mix(.42, .92, fold), over); S.N = S.Nw = normalize(mix(S.Nw, S.N0, over)); S.cav = mix(S.cav, .20, over); tear = mix(tear, .8, over); eyeIn *= 1. - over; inside *= 1. - over; if (over > .5) rim = true; } }`
const SHARE = { skin: 'r', cloth: 'g', leather: 'b', metal: 'a' }
export const CHAPTER = {
  sable: {
    ...NEAR, top: (kind) => `#ifndef CASTER\n${TOP}\nuniform vec4 uBlush[10], uFace, uFaceAt;\n#endif\n${kind === 'hair' ? STRAND.top : kind === 'skin' ? MEND.top : ''}`,
    cut: (kind) => (SHARE[kind] ? `#ifndef CASTER\n{ vec4 z = texture2D(tZone, vMap); if (z.${SHARE[kind]} < max(max(z.r, z.g), max(z.b, z.a)) - .002) discard; }\n#endif` : ''),
    hurt: (kind) => (kind === 'eyes' ? 'S.ao = mix(S.ao, 1., .5); S.col *= 1.25;' : kind === 'teeth' ? MOUTH : SHADE) + (kind === 'skin' ? /* glsl */`if (vRest.y < .3) {          // between boot and guard: a dark wrap, no bare ankle
  float turn = fract(vRest.y * 62. + vRest.x * 9. - vRest.z * 7. + .5 * noise3(vRest * 21.)), edge = smoothstep(0., .22, turn) * (1. - .45 * smoothstep(.7, 1., turn)), weave = noise3(vRest * vec3(900., 1500., 900.));
  S.col = vec3(.020, .023, .036) * (.62 + .76 * weave) * mix(.35, 1., edge); S.rough = .93; S.ao *= mix(.5, 1., edge); S.cav *= .5;
} else {
  float b = 0.; for (int i = 0; i < 10; i++) { vec3 d = vRest - uBlush[i].xyz; b = max(b, exp(-dot(d, d) * uBlush[i].w)); }
  S.col *= 1. + vMend;
  S.col *= mix(vec3(1.), vec3(1.05, .80, .76), b * (.55 + .5 * spot)) * mix(vec3(1.), vec3(.86, .72, .68), baked.b * .6);
  // folds that come and go with the mood: two between the brows, some across the root of the nose, one from the wing of the nose to the corner of the mouth. a: aside, v: above the eyes, in half distances between them
  if (uFaceAt.w * head > .01 && vRest.x > 0.) {
    float a = abs(vRest.z - uFaceAt.y) / uFaceAt.z, v = (vRest.y - uFaceAt.x) / uFaceAt.z, t = clamp((-.92 - v) / 1.15, 0., 1.), d = a - .60 - .47 * pow(t + 1e-4, .62) + .12 * t * t, k1 = uFace.x * smoothstep(.08, .40, v) * smoothstep(1.30, .75, v), k2 = uFace.y * smoothstep(.52, .20, a) * smoothstep(-.50, -.25, v) * smoothstep(.36, .12, v), k3 = uFace.y * smoothstep(-.78, -.98, v) * smoothstep(-2.40, -1.90, v);
    float f1 = k1 * exp(-pow((a - .17 - .12 * (v - .3)) / .052, 2.)), f2 = k2 * pow(.5 + .5 * cos(v * 36.), 4.), f3 = k3 * exp(-d * d / .0135), h = .0004 * k1 * exp(-a * a / .012) - .0008 * f1 - .0004 * f2 - .0013 * f3 + .0007 * k3 * exp(-(d - .24) * (d - .24) / .030), deep = saturate(f1 * .8 + f2 * .5 + f3 * f3 * .55);
    vec3 g = rise(h, S.N0); S.N = normalize(S.N - g); S.Nw = normalize(S.Nw - g); S.col *= mix(vec3(1.), vec3(.72, .56, .50), deep * .8); S.ao *= 1. - .4 * deep; S.cav *= 1. - .6 * deep;
  }
  // soot and dust of the mill: wiped over arms, shoulders and legs in the direction of the limb, thin on the face. Where it lies the skin is dull, and sweat opens it again
  vec3 q = vRest * vec3(1., .42, 1.); float big = noise3(q * 11. + 3.) * .60 + noise3(q * 29. + 11.) * .28 + noise3(vRest * 85.) * .12, grit = noise3(vRest * 340.) * .6 + noise3(vRest * 760.) * .4;
  float soot = smoothstep(.45, .66, big) * mix(1., .22, head), dust = smoothstep(.38, .66, noise3(q * 17. + 21.) * .7 + noise3(vRest * 60. + 5.) * .3) * (1. - .7 * head); soot *= (.35 + 1.25 * grit) * (1. - .45 * S.film);
  S.col = mix(S.col * mix(vec3(1.), vec3(.84, .80, .76), dust * .8), vec3(.050, .045, .042) + S.col * .16, clamp(soot, 0., 1.) * .70); S.rough = mix(S.rough, .74, clamp(soot * .85 + dust * .35, 0., .9)); S.cav *= 1. - .45 * clamp(soot, 0., 1.);
  // the shine of skin is never even: patches of it, broken by the grain
  S.rough *= mix(1., .82 + .42 * (noise3(vRest * 48. + 2.) * .6 + grit * .4), close); }`
      : kind === 'leather' ? 'S.f0 *= .5;'          // grease and dust: half the shine of a clean skin
      : kind === 'cloth' ? 'if (side < 0.) { S.col *= .42; S.ao *= .45; S.cav *= .25; S.rough = max(S.rough, .92); }'          // the inside of a sleeve and of the skirt lies in its own shade
      : kind === 'hair' ? /* glsl */`{
  if (vStrand.w > .001) S.N0 = S.N = S.Nw = normalize(vNormal);
  vec4 f = texture2D(tMask, vMap); vec2 w = f.xy * 2. - 1.; float a = .5 * atan(w.y, w.x), one = baked.b, fat = length(fwidth(vMap)) * 2048.;
  // very near, one dot of the picture is larger than a dot of the screen: smeared along the strand, the dots become hairs
  if (fat < 1.6 && vStrand.w <= .001) { vec2 go = vec2(cos(a), sin(a)) / 2048.; float sum = one, low = f.z; for (int i = 1; i < 6; i++) { vec2 o = go * float(i) * 1.15; sum += texture2D(tNormal, vMap + o).b + texture2D(tNormal, vMap - o).b; low += texture2D(tMask, vMap + o).z + texture2D(tMask, vMap - o).z; } float k = smoothstep(1.6, .8, fat); one = mix(one, saturate((sum / 11. - .5) * 1.7 + .5), k); f.z = mix(f.z, low / 11., k); }
  vec3 t = gu * cos(a) + gv * sin(a); t -= S.N * dot(t, S.N); S.T = vStrand.w > .001 ? normalize(vStrand.xyz) : t / max(length(t), 1e-4); strand = one;
  S.col = texture2D(tMap, vMap).rgb * mix(.45, 1.55, one) * mix(.8, 1.2, f.z) * mix(1., .55, saturate(uWet + uSweat * .4)); S.cav = mix(.14, .95, one * one) * mix(.6, 1., f.z); S.ao = texture2D(tOrm, vMap).r * baked.a; loose = .62; melt = smoothstep(.00022, .00080, length(fwidth(vRest)) * .7); S.k1 = mix(.135, .085, wet); if (vStrand.w > .001) { S.ao = mix(S.ao, 1., .75); S.cav = max(S.cav, .5); S.col *= 1.35; loose = 1.; } }` : ''),
    end: (kind) => CALM + FRONT(kind) + (kind === 'eyes' ? '' : kind === 'hair' ? HAIR_EDGE : kind === 'cloth' || kind === 'leather' ? CLOTH_EDGE : EDGE),
  },
  mako: {
    ...NEAR, top: () => `#ifndef CASTER\n${TOP}\n#endif`,
    // the maker painted wide shade into his colours (spine, arm pits, belly). It is taken out again and counted once, as openness
    hurt: (kind) => (kind === 'eyes' ? 'S.ao = mix(S.ao, 1., .45);' + LID('vec3(.052, .036, .030)') : SHADE.replace('.9)', kind === 'cloth' ? '.35)' : '.9)')) + (kind === 'cloth' ? /* glsl */`{
  vec4 z = texture2D(tZone, vMap); vec2 m = vMap * uMetre; vec3 plainN = S.N0; { vec2 s = slopeOf(baked.xy) * uBump; plainN = normalize(S.N0 + gu * s.x - gv * s.y); }
  // red and alpha together: smooth, without the relief of the painting (war paint, glass)
  float even = smoothstep(.55, .9, min(z.r, z.a)), paint = even * step(.5, S.rough); z.r *= 1. - even;
  float hard = max(z.b, z.a); S.N = normalize(mix(mix(S.N, plainN, hard), S.N0, even)); S.cav = mix(S.cav, 1., hard); S.col = mix(S.col, texture2D(tMap, vMap).rgb, hard); S.wet = max(S.wet, hard) * (1. - paint); S.col *= 1. - .38 * baked.b * (1. - hard); S.col *= min(pow(max(baked.a, .25), -1.7), 3.2);
  // scales like the skin of a shark, pressed into the stretch cloth: deep blue, tight and a little wet, darker toward the inside of the limbs
  if (z.r > .02) {
    float deep = max(luminance(S.col), .004); S.col = mix(S.col, mix(vec3(deep), S.col, .84) * clamp(pow(deep / .060, -.62), .45, 1.7) * vec3(.25, .355, .47), z.r); S.rough = mix(S.rough, clamp(S.rough * .74, .26, .6), z.r);
    vec2 p = m / vec2(.0064, .0050); float w = max(fwidth(p.x), fwidth(p.y)), k = z.r * (1. - smoothstep(.22, .6, w)), h = 0., one = .5; if (k > .001) {
      for (int j = 0; j < 2; j++) { float r = floor(p.y) + float(j) - 0.; vec2 q = vec2(p.x + .5 * mod(r, 2.), p.y - r); float c = floor(q.x); vec2 f = vec2(fract(q.x) - .5, q.y); float d = length(vec2(f.x * 1.15, max(f.y * .78 + .02, 0.))), lie = smoothstep(.60, .50, d); float up = lie * (.35 + .65 * (1. - smoothstep(0., .5, abs(f.x))) + f.y * .5); if (up > h) { h = up; one = hash1(vec3(c, r, 3.)); } }
      S.N = normalize(S.N - rise(h * .00055 * k, S.N0)); S.col *= 1. + k * ((one - .5) * .34 + (h - .5) * .30); S.rough = mix(S.rough, S.rough * mix(1.12, .72, h), k); S.ao *= 1. - k * .35 * (1. - smoothstep(0., .5, h)); }
  }
  // ribs in the dark stretch zones
  if (z.g > .02) { float f = m.y / .0068, w = fwidth(f), k = z.g * (1. - smoothstep(.2, .55, w)), a = f * 6.2832; S.N = normalize(S.N - gv * cos(a) * .55 * k); S.ao *= 1. - k * .45 * (.5 - .5 * sin(a)); S.col *= 1. + k * .25 * sin(a); S.rough = mix(S.rough, .60, z.g); S.col = mix(S.col, min(vec3(luminance(S.col)) * vec3(.96, 1., 1.05) * .5, vec3(.019)), z.g * .94); }
  // fine twill pressed into the plates
  if (z.b > .02) { S.col *= mix(vec3(1.), vec3(.25, .262, .285), z.b); vec2 c = m / .0027; float w = max(fwidth(c.x), fwidth(c.y)), k = z.b * (1. - smoothstep(.25, .7, w)); vec2 i = floor(c); float o = mod(i.x + i.y * 1., 4.) < 2. ? 1. : 0.; vec2 e = fract(c) - .5; S.N = normalize(S.N + (o > .5 ? gu * e.x : gv * e.y) * .34 * k); S.rough = mix(S.rough, S.rough * (o > .5 ? .86 : 1.14), k); }
  // the lamps in the suit: smooth amber glass, dark while they are off
  gLamp = lampOf(vMap) * (1. - paint); { float glass = smoothstep(.06, .20, gLamp); S.col = mix(S.col, vec3(.040, .0125, .0035), glass); S.rough = mix(S.rough, .13, glass); S.metal *= 1. - glass; S.N = normalize(mix(S.N, S.N0, glass)); S.wet = max(S.wet, glass); S.ao = mix(S.ao, 1., glass * .6); }
  S.f0 = mix(vec3(.045), S.col, S.metal);
}` : ''),
    end: (kind) => CALM + FRONT(kind) + (kind === 'cloth' || kind === 'metal' ? `{ float hot = uOwn2.y * uOwn2.y, lamp = ${kind === 'metal' ? 'lampOf(vMap)' : 'gLamp'}; c += mix(vec3(1., .20, .03), vec3(1., .44, .13), hot) * smoothstep(.08, .34, lamp) * uOwn2.x * 7.7 * hot * (.86 + .14 * sin(uTime * 7.)); }` : '') + (kind === 'eyes' ? '' : EDGE),
  },
}

// What blows do to a suit, on top of the wounds of shared/hurt.js (w.r = how hard this spot was hit): plates chip and crack, cloth is rubbed pale, then torn open
const BATTERED = /* glsl */`{
  vec4 w = texture2D(tHurt, vWear); if (w.r > .03) {
    vec4 z = texture2D(tZone, vMap); vec2 m = vMap * uMetre; float hard = saturate(max(z.b, z.a) * 1.6), n = noise3(vRest * 38.) * .55 + noise3(vRest * 130.) * .30 + noise3(vRest * 420.) * .15, fine = noise3(vRest * 240.), k = w.r * 1.7 * (.40 + 1.2 * n);
    if (hard > .02) {
      vec2 q = m / .017 + (vec2(noise3(vRest * 95.), noise3(vRest * 95. + 7.)) - .5) * .9, id = floor(q), f = fract(q); float a = 9., b = 9.; for (int j = 0; j < 9; j++) { vec2 o = vec2(j % 3, j / 3) - 1.; float d = length(o + vec2(hash1(vec3(id + o, 1.)), hash1(vec3(id + o, 5.))) - f); if (d < a) { b = a; a = d; } else b = min(b, d); }
      float hit = smoothstep(.16, .42, w.r * 1.2 + (n - .5) * .3) * hard, crack = (1. - smoothstep(.01, .035 + .07 * w.r, b - a)) * hit, chip = smoothstep(.50, .62, k + fine * .22) * hard, edge = (1. - smoothstep(.04, .22, b - a)) * hit * (1. - crack);
      S.col = mix(S.col, S.col * 1.7 + .012, edge * .55); S.col = mix(S.col, vec3(.17, .175, .18) * (.6 + .8 * fine), chip * .85); S.metal = max(S.metal * (1. - chip), chip * .55); S.rough = mix(S.rough, .46, chip); S.col *= 1. - .9 * crack; S.ao *= 1. - .6 * crack; S.wet *= 1. - .6 * chip; S.N = normalize(S.N + rise(crack * .0009 + chip * .0005, S.N0));
    }
    if (hard < .98) {
      float soft_ = 1. - hard, rub = smoothstep(.10, .55, k) * soft_, open = k + (fine - .5) * .20, tear = smoothstep(.60, .64, open) * soft_, fray = smoothstep(.46, .60, open) * (1. - tear) * soft_, thread = noise3(vec3(m * vec2(2600., 420.), 3.));
      S.col = mix(S.col, S.col * 1.35 + .015, rub * thread * .6); S.col = mix(S.col, vec3(.20, .21, .21) * (.35 + thread), fray * .7); S.rough = mix(S.rough, .85, max(rub * .5, fray));
      vec3 raw = mix(vec3(.265, .118, .088), vec3(.135, .020, .019), smoothstep(.22, .66, noise3(vRest * 60. + 4.))) * (.75 + .5 * noise3(vRest * 800.)); raw = mix(raw, vec3(.070, .0042, .0036), smoothstep(.52, .66, noise3(vRest * 88. + 9.) * .7 + fine * .3));
      S.col = mix(S.col, raw, tear); S.rough = mix(S.rough, .36, tear); S.film = max(S.film, tear * .45); S.ao *= 1. - .45 * smoothstep(.60, .66, open) * (1. - smoothstep(.66, .80, open)) * soft_; S.N = normalize(mix(S.N, S.N0, tear * .7) + rise(tear * .0014, S.N0));
    }
    S.f0 = mix(vec3(.045), S.col, S.metal);
  }
}`
export const AFTER = { mako: { hurt: (kind) => (kind === 'cloth' ? BATTERED : '') } }

// Vesper (Eve) and Flint (Ely) each use a single atlas. Their painted suits
// have their own packed roughness and metalness, with separate face and eye
// islands. Keep the bright seams, lining and armor in the original palette.
const suit = (face, eyes, glow, iris) => ({
  green: 1, fill: 1.22, front: [.72, .52, .78, 2.25], edge: [.13, .28, 3.1], glow,
  plan: { eyes: [eyes] }, tools: outline('faceIsland', face),
  recipe: `
    float skin = faceIsland();
    vec3 surface = texture(tGloss, at).rgb;
    float plate = (1. - skin) * smoothstep(.14, .53, surface.b);
    zone = vec4(skin, 1. - skin - plate, 0., plate);
    vec3 shade = eye(colour);
    float middle = lum(eye(mapAt(4.)));
    float fabric = clamp(lum(shade) / max(.06, middle), .3, 1.1);
    colour *= mix(1.75, 1.08, smoothstep(.12, .5, middle));
    orm = vec4(clamp(.48 + .55 * fabric, .42, 1.), mix(surface.g, .54, skin * .55), surface.b * (1. - skin), 1.);
    mask = vec4(.08, .48 + skin * .36, 0., 1.);
  `,
  look: { skin: { pores: .9 }, eyes: { iris }, cloth: { fine: 'cloth_canvas', tint: .22, depth: .55, fuzz: [.016, .014, .018] }, metal: { fine: 'metal', tint: .12, depth: .35 } },
})
// Only Vesper's uncovered eye moves. The leather patch stays on her head.
LOOKS.vesper = suit([[0, 258], [220, 160], [288, 95], [355, 153], [606, 277], [320, 598], [258, 598]], [408, 461, 498, 532], 0, 0x665132)
LOOKS.flint = suit([[544, 927], [705, 650], [1130, 650], [1298, 928], [971, 1157], [800, 1130]], [[1114, 10], [1217, 10], [1217, 98], [1197, 113], [1114, 113]], .5, 0x39231a)
CHAPTER.vesper = CHAPTER.sable
CHAPTER.flint = {
  ...CHAPTER.sable,
  end: (kind) => CHAPTER.sable.end(kind) + (kind === 'cloth' || kind === 'metal' ?
    'c += texture2D(tGlow, vMap).rgb * uOwn2.x * (.45 + 3.5 * uOwn2.y * uOwn2.y);' : ''),
}

// ---- Wren (Lola B Styperek) and Bram (Brute): one picture each, put together from what their maker painted, everything on it by its place
// Hair and skin meet inside of triangles: those are drawn as both, the hair stands off the skin and ends where the painting says. A dot without a share is hair
const TRESS = (kind) => (kind === 'skin' ? CHAPTER.sable.cut(kind) : kind === 'hair' ? '#ifndef CASTER\n{ vec4 z = texture2D(tZone, vMap); if (z.r + z.g + z.b + z.a > .5) discard; }\n#endif' : SHARE[kind] ? `#ifndef CASTER\n{ vec4 z = texture2D(tZone, vMap); if (z.${SHARE[kind]} < max(max(max(z.r, z.g), max(z.b, z.a)), .5) - .002) discard; }\n#endif` : '')
// her face, from the neck up to the fringe and around the ears
const WREN = [[31, 485], [40, 391], [43, 328], [55, 322], [57, 301], [53, 281], [50, 236], [56, 201], [71, 184], [82, 170], [91, 191], [104, 221], [118, 244], [132, 244], [138, 234], [134, 206], [138, 194], [156, 198], [181, 207], [206, 216], [215, 206], [208, 184], [201, 166], [188, 136], [181, 108], [185, 91], [195, 80], [211, 91], [236, 108], [261, 126], [281, 144], [301, 158], [326, 172], [338, 161], [342, 141], [338, 124], [331, 116], [344, 114], [354, 101], [371, 118], [396, 141], [421, 158], [446, 166], [468, 184], [482, 187], [485, 176], [474, 146], [458, 118], [481, 122], [506, 136], [528, 156], [544, 178], [547, 206], [544, 231], [534, 254], [522, 268], [556, 271], [571, 254], [578, 236], [585, 221], [588, 240], [594, 244], [598, 228], [604, 201], [614, 181], [621, 175], [634, 186], [644, 211], [644, 241], [642, 281], [644, 321], [652, 336], [652, 386], [664, 416], [666, 485]]
LOOKS.wren = {
  green: 1, rim: [[1.2, 1.5, 1.9], [2.5, 1.4, .7]], fill: 1.15, front: [.75, .5, .7, 2.4], edge: [.11, .24, 3.1], strands: { top: .3, locks: 2.4, thin: 420, fly: 900 },
  plan: { tress: .0026, eyes: [[1371, 0, 1400, 55]] }, tools: outline('herFace', WREN),
  recipe: /* glsl */`
  vec3 p = colour, s = eye(p); float ratio = s.b / max(s.r, .02), hair = 0., skin = 0., l = lum(s), L = max(lum(eye(mapAt(4.5))), .05), age = fbm(at * 26.), fine = fbm(at * 130. + 5.);
  if (box(0., 0., 693., 480.) > .5) { skin = herFace(); hair = 1. - skin; }
  else { vec3 q = eye(mapAt(1.)); ratio = q.b / max(q.r, .02); if (box(831., 1060., 1149., 1395.) > .5) { skin = smoothstep(.24, .32, ratio); hair = 1. - skin; }
    else { float suit = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec3 c = eye(map(vec2(cos(a), sin(a)) * uSize * .0036)); suit = max(suit, step(c.b, c.r * .22)); } skin = smoothstep(.34, .42, ratio) * (1. - smoothstep(.70, .76, ratio)) * (1. - suit); } }
  zone = vec4(skin, 1. - max(skin, hair), 0., 0.);
  if (skin > .001) {
    vec3 tone = lin(196., 143., 117.), part = p / lin(222., 152., 128.); float lips = box(280., 290., 406., 350., 3.) * (1. - smoothstep(.26, .42, ratio)), red = smoothstep(.50, .34, ratio) * (1. - lips);
    vec3 c = tone * pow(clamp(part, .02, 1.6), vec3(.86)); c = mix(c, vec3(lum(c)) * vec3(1.30, .93, .76), red * .45); c = mix(c, lin(150., 80., 70.) * clamp(l / .42, .5, 1.3), lips); colour = mix(colour, c, skin);
    orm.g = mix(orm.g, mix(.47, .36, lips), skin); orm.r = mix(orm.r, 1., skin); mask = vec4(.12 + .3 * box(48., 170., 98., 320., 6.) + .3 * box(592., 170., 648., 320., 6.) + .35 * disc(343., 262., 26., 12.), .5 + .25 * box(0., 0., 693., 480.), 0., 1.);
  }
  // heavy cotton, washed a hundred times: the orange has lost its fire, the white is the white of old bandages. Dust of the mill in the folds and along the hems
  if (zone.g > .001) {
    float orange = 1. - smoothstep(.20, .55, ratio), fold = clamp(l / L, .35, 1.25), dirt = smoothstep(.42, .72, age) * .6 + smoothstep(.46, .74, fine) * .4, rub = smoothstep(.3, 1.3, bulge(3.)) * smoothstep(.35, .7, fine), shoe = box(0., 1128., 527., 1396.), zip = box(997., 712., 1017., 1052.);
    vec3 warm = lin(152., 80., 44.) * pow(fold, 2.1) * (.72 + .46 * age), pale = lin(160., 151., 134.) * pow(fold, 2.8); vec3 c = mix(pale, warm, orange); c = mix(c, c * vec3(.55, .48, .42), dirt * mix(.85, .75, orange)); c = mix(c, c * 1.35 + .012, rub * .6);
    c = mix(c, mix(lin(58., 40., 32.), lin(150., 143., 130.), smoothstep(.45, .75, ratio)) * (.7 + .5 * age) * fold, shoe); colour = mix(colour, c, zone.g); orm = mix(orm, vec4(clamp(.3 + .7 * fold, .3, 1.), mix(.86, .62, shoe) - .06 * rub, 0., 1.), zone.g);
    if (zip > .5 && ratio > .5) { colour = lin(120., 118., 112.) * fold; orm.g = .42; orm.b = .8; }
  }
  if (hair > .5) { zone = vec4(0.); mask = vec4(flow() * .5 + .5, smoothstep(.10, .42, l), .5); colour = mix(lin(34., 15., 10.), lin(104., 47., 27.), smoothstep(.12, .46, l)); orm.g = .46; orm.r = clamp(.35 + .65 * l / L, .3, 1.); }
`,
  look: { skin: { pores: .85, tone: [1, .965, 1.08], spots: 1.2 }, eyes: { iris: 0x43552f, iris2: 0x74562a }, hair: { rough: .15 }, cloth: { fine: 'cloth_canvas', depth: .95, tint: .5, fuzz: [.034, .024, .018], fuzzR: .5 } },
}
LOOKS.bram = {
  green: 1, rim: [[1.1, 1.4, 1.8], [2.4, 1.35, .68]], fill: 1.15, front: [.75, .5, .7, 2.2], edge: [.12, .26, 3.1],
  level: .15, plan: { tress: 0, eyes: [[700, 0, 840, 420]] },
  swing: { hair_tail: { chain: ['Hair1', 'Hair2', 'Hair3', 'Hair4'], near: ['Head', 'neck_01', 'spine_03', 'upperarm_r', 'upperarm_l'], shape: 60, lift: .8, drag: 4, g: 5, most: .15 } },
  recipe: /* glsl */`
  vec3 p = colour, s = eye(p); float l = lum(s), L = max(lum(eye(mapAt(4.5))), .03), age = fbm(at * 30.), fine = fbm(at * 150. + 5.);
  float mane = max(max(box(1249., 810., 1400., 1386.), box(846., 0., 1142., 136.)), max(box(0., 1278., 741., 1392.), box(703., 423., 837., 558.))), band = mane * smoothstep(-.012, .012, s.b - s.r) * box(1249., 810., 1400., 1386.);
  float trousers = box(843., 811., 1249., 1187.8), boots = max(box(843., 1187.8, 1206., 1400.), box(128., 632., 532., 727.)), belt = box(128., 560., 700., 632.), ring = box(744., 1284., 758., 1298.), cloth = max(max(trousers, boots), max(belt, max(ring, band))), skin = (1. - cloth) * (1. - mane);
  zone = vec4(skin, cloth, 0., 0.);
  if (skin > .5) {
    // the ink of his tattoos has gone blue and grey with the years
    float ink = smoothstep(.60, .50, s.g / max(s.r, .02)) * step(420., at.y * 1400.); float wide = clamp(lum(p) / max(lum(mapAt(5.5)), .02), .5, 1.5); vec3 c = mix(p / lin(200., 146., 126.), vec3(1., .98, .96) * wide, .5 * (1. - box(60., 40., 640., 470., 30.))); c = pow(c, vec3(1.08)) * lin(162., 108., 87.); // blood under the skin comes and goes from hand to hand, sun and years left spots on the shoulders
    c = mix(c, c * vec3(1.10, .88, .84), smoothstep(.44, .72, fbm(at * 16. + 3.)) * .55); c *= 1. + .16 * (fbm(at * 70. + 9.) - .5); c *= 1. - .30 * smoothstep(.62, .74, fbm(at * 330. + 1.)) * smoothstep(.40, .62, fbm(at * 9. + 7.));
    c = mix(c, lin(44., 47., 52.) * (.8 + 2. * l), ink * .78); colour = c;
    float head = box(100., 60., 600., 440., 20.); orm = vec4(1., .54 + .04 * head + .05 * ink, 0., 1.); mask = vec4(.12 + .35 * max(box(20., 570., 120., 690., 6.), box(720., 570., 820., 690., 6.)) + .3 * disc(350., 235., 40., 16.), .45 + .05 * head + .25 * box(20., 900., 820., 1266., 30.), 0., 1.);
  }
  if (cloth > .5) {
    float fold = clamp(l / L, .35, 1.3), dirt = smoothstep(.44, .74, age) * .6 + smoothstep(.48, .75, fine) * .4, worn = smoothstep(.3, 1.3, bulge(3.)) * smoothstep(.35, .7, fine), steel = max(ring, max(box(570., 560., 700., 632.) * smoothstep(.20, .32, l), band));
    vec3 c = mix(p, vec3(lum(p)), .35) * vec3(1.0, .96, .90) * 1.15; c = mix(c, c * vec3(.62, .55, .48), dirt * .7); c = mix(c, c * 1.5 + .012, worn * .6); colour = c; orm = vec4(clamp(.3 + .7 * fold, .3, 1.), trousers > .5 ? .88 : .58 - .10 * smoothstep(.4, .7, age), 0., 1.);
    if (steel > .01) { colour = mix(colour, lin(120., 112., 100.) * (.55 + .6 * age), steel); orm.g = mix(orm.g, .40, steel); orm.b = .85 * steel; }
  }
  if (mane > .5 && band < .5) { zone = vec4(0.); mask = vec4(flow() * .5 + .5, smoothstep(.10, .34, l), .5); colour = mix(lin(22., 15., 11.), lin(78., 54., 38.), smoothstep(.08, .34, l)); orm.g = .5; orm.r = clamp(.35 + .65 * l / L, .3, 1.); if (at.y * 1400. > 1278. || at.x * 1400. < 838.) cut = smoothstep(.10, .55, cut); }
`,
  look: { skin: { pores: 1.2, tone: [1, .955, 1.08], red: 1.1 }, eyes: { iris: 0x34433f, iris2: 0x5b4526, white: 0x857a70, veins: 1 }, hair: { rough: .16, grey: .03 }, cloth: { fine: 'cloth_canvas', depth: .9, tint: .45, fuzz: [.022, .020, .018], fuzzR: .5 } },
}
// dust and soot lie thinner on them, and without an edge: on so much bare skin the marks of Sable's would look like a rash
const DUSTY = (kind) => { const t = CHAPTER.sable.hurt(kind); return kind === 'skin' ? t.replace('smoothstep(.45, .66, big)', '.6 * smoothstep(.42, .84, big)').replace('if (vRest.y < .3)', 'if (false)') : t }
CHAPTER.wren = { ...CHAPTER.sable, cut: TRESS, hurt: DUSTY }
CHAPTER.bram = { ...CHAPTER.sable, cut: TRESS, hurt: DUSTY }
