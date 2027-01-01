import type { Look } from './looks.ts'

const ATLAS = {
  face: [0, 0, 560, 560],
  vest: [560, 0, 1400, 560],
  arms: [0, 560, 420, 980],
  trousers: [420, 560, 840, 980],
  metal: [840, 560, 1400, 1060],
  hair: [0, 980, 480, 1260],
  neck: [0, 1260, 140, 1400],
  eyes: [140, 1260, 200, 1320],
  brow: [140, 1320, 200, 1400],
  sash: [200, 1260, 480, 1400],
  boots: [480, 980, 840, 1400],
  gloves: [840, 1060, 1100, 1400],
  trim: [1100, 1060, 1400, 1400],
}
type Tile = keyof typeof ATLAS
const SKIN: Tile[] = ['face', 'neck', 'arms'],
  CLOTH: Tile[] = ['vest', 'trousers', 'sash', 'trim'],
  LEATHER: Tile[] = ['boots', 'gloves'],
  METAL: Tile[] = ['metal'],
  HAIR: Tile[] = ['hair', 'brow']
const boxes = (list: Tile[]) => list.map((t) => ATLAS[t])
const region = (name: string, list: Tile[]) =>
  `float ${name}() { vec2 g = at * 1400.; ${list
    .map((t) => {
      const [a, b, c, d] = ATLAS[t]
      return `if (g.x >= ${a}. && g.y >= ${b}. && g.x < ${c}. && g.y < ${d}.) return 1.;`
    })
    .join(' ')} return 0.; }\n`

export const GROK_LOOK: Look = {
  green: 1,
  size: 4096,
  sock: -1,
  sure: 0.5,
  soot: [0.12, 0.5, 0.9],
  rim: [
    [1.5, 1.6, 1.8],
    [2.6, 1.7, 1.0],
  ],
  fill: 1.25,
  front: [0.85, 0.55, 0.6, 1.9],
  edge: [0.16, 0.32, 3.0],
  glow: 1.0,
  level: true,
  moods: {
    focus: { brow_down: 0.4, lips_tight: 0.3, blinkL: 0.08, blinkR: 0.08 },
    rage: { brow_down: 0.9, snarl: 0.2, lips_tight: 0.6, blinkL: 0.1, blinkR: 0.1 },
    effort: { brow_down: 0.7, snarl: 0.2, lips_tight: 0.55, blinkL: 0.12, blinkR: 0.12 },
    pain: { brow_down: 0.85, snarl: 0.35, mouth_wide: 0.3, jaw: 0.2, blinkL: 0.7, blinkR: 0.8 },
  },
  relief: 'brawn = 0.;',
  plan: {
    eyes: [ATLAS.eyes],
    hair: boxes(HAIR),
    only: { skin: boxes(SKIN), cloth: boxes(CLOTH), leather: boxes(LEATHER), metal: boxes(METAL) },
  },
  tools:
    region('isSkin', SKIN) +
    region('isCloth', CLOTH) +
    region('isLeather', LEATHER) +
    region('isMetal', METAL) +
    region('isHair', HAIR) +
    region('isFace', ['face']) +
    region('isArm', ['arms']),
  recipe: `
  vec3 p = colour, s = eye(p), g = texture(tGloss, at).rgb, e = eye(textureLod(tGlow, at, 0.).rgb); float l = lum(s);
  float skin = isSkin(), cloth = isCloth(), leather = isLeather(), metal = isMetal(), face = isFace(), arm = isArm();
  zone = vec4(skin, cloth, leather, metal);
  mask = vec4(e, 1.);
  if (skin > .5) {
    colour = mix(p, vec3(lum(p)), mix(.14, .24, arm)) * vec3(.92, .92, .94);
    float r = arm > .5 ? clamp(g.g, .36, .6) : clamp(g.g * .68, .42, .56);
    orm = vec4(mix(1., g.r, .7), r, 0., 1.);
    mask = arm > .5 ? vec4(.12, .6, g.b, 1.) : vec4(.12 + .35 * g.b * face, .5, 0., 1.);
  }
  if (cloth > .5) { colour = p * mix(1., 0.90, smoothstep(.3, .7, l) * (1. - g.b)); orm = vec4(g, 1.); }
  if (leather > .5) orm = vec4(g, 1.);
  if (metal > .5) orm = vec4(g, 1.);
  if (isHair() > .5) { if (uSize < 2000. && at.x * 1400. > 240. && at.y * 1400. < 1260.) cut = 1.; zone = vec4(0.); mask = vec4(0., .5, g.g, .5); orm = vec4(g.r, .45, g.b, 1.); }
`,
  look: {
    skin: { pores: 1.1, tone: [1, 0.96, 1.08], veins: 0.0016 },
    eyes: { iris: 0x7a4a16, iris2: 0xc48c36, white: 0xa89e94, veins: 0.5 },
    hair: { rough: 0.22, grey: 0, shades: 0.8 },
    cloth: { fine: 'cloth_canvas', depth: 0.8, tint: 0.3, fuzz: [0.025, 0.024, 0.022], fuzzR: 0.5 },
    leather: { fine: 'leather', depth: 0.5, tint: 0.2 },
    metal: { fine: 'metal', depth: 0.35, tint: 0.08 },
  },
}
