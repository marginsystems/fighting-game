import type { Look } from './looks.ts'

export const GROK_LOOK: Look = {
  green: 1,
  size: 2048,
  sock: -1,
  sure: 0.5,
  rim: [
    [1.6, 1.65, 1.75],
    [2.6, 1.8, 1.1],
  ],
  fill: 1.3,
  front: [0.85, 0.55, 0.6, 2.2],
  edge: [0.3, 0.5, 2.6],
  glow: 1.0,
  relief: 'brawn = 0.;',
  plan: { only: { metal: [[0, 0, 1400, 1400]] } },
  recipe: `
  vec3 g = texture(tGloss, at).rgb, e = eye(textureLod(tGlow, at, 0.).rgb);
  zone = vec4(0., 0., 0., 1.);
  orm = vec4(g, 1.);
  mask = vec4(e, .8 + .2 * clamp((cut - .6) / .4, 0., 1.));
  cut = 1.;
`,
  look: { metal: { fine: 'metal', depth: 0.12, tint: 0.03 } },
}
