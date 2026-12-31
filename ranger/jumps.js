// How Dawn Mage leaves the floor and comes back to it, and how she gets up when she fell. The free bodies' jump begins and ends beside her own stance: she rose without bending a knee, hung over the floor
// with both arms up and then dropped into the crouch in two steps. Here both ends meet her guard: the feet land where they will stand.
// Jumps run on the height of the arc: 0 leaves the floor, 50 the top, 100 touches it. The rest runs on steps of the match.
const fists = { hL: ['fist', 21, 0, 0], hR: ['fist', 25, 0, 0] }
const legs = { stand: true, pL: [.247, -.172, -7, 0, 0, -2], pR: [-.304, .269, 35, 0, 6, 3] }
const take = (...keys) => ({ flow: 'none', keys })
// touch-down: long legs, the toes first, elbows still up from the fall
const touch = { root: [-.10, -.035, 0], turn: [23, 5, 0], waist: [2, 5, 0], chest: [4, 2, -1], neck: [-6, -4, 0], head: [6, 10, 0],
  aL: [.62, 8, 0, 34], aR: [.62, 0, 46, 32], ...fists, kL: [.955, -74, -9, 26, 3], kR: [.965, -107, 4, 34, 6] }
const start = { ...touch, root: [-.09, -.02, 0], turn: [24, 9, 0], chest: [4, 5, -1], aL: [.60, -12, 6, 28], aR: [.60, -26, 34, 26], kL: [.965, -76, -9, 52, 3], kR: [.985, -108, 4, 58, 6] }
export const JUMPS = {
  // four steps: a short give of the knees and then up through the toes, so that she already rises when the feet leave the floor
  squat: take(
    [0, { root: [-.10, -.17, 0], turn: [23, 10, 0], waist: [2, 5, 0], chest: [4, 5, -1], neck: [-5, -6, 0], head: [6, 8, 0], aL: [.54, -8, 8, 26], aR: [.55, -14, 24, 21], ...fists, kL: touch.kL, kR: touch.kR, ...legs }],
    [1, { root: [-.095, -.225, 0], turn: [24, 14, 0], aL: [.56, -14, 8, 27], aR: [.57, -24, 29, 22] }],
    [2, { root: [-.09, -.165, 0], turn: [24, 12, 0], aL: [.58, -18, 7, 28], aR: [.58, -30, 32, 24], pR: [-.304, .269, 35, 0, 18, 3], pL: [.247, -.172, -7, 0, 8, -2] }],
    [3, { root: [-.09, -.075, 0], turn: [24, 9, 0], aL: [.60, -12, 6, 28], aR: [.60, -26, 34, 26], pR: [-.304, .269, 35, 0, 32, 3], pL: [.247, -.172, -7, 0, 24, -2] }]
  ),
  jumpN: take(
    [0, start],
    [14, { ...start, root: [-.08, .02, 0], aL: [.60, 14, 2, 32], aR: [.60, 4, 40, 30] }],
    [34, { ...start, root: [-.06, .03, 0], turn: [26, 12, 0], chest: [4, 8, -1], aL: [.62, 26, -4, 36], aR: [.62, 14, 50, 34], kL: [.68, -44, -6, 34, 6], kR: [.72, -98, 6, 44, 10] }],
    [62, { ...touch, root: [-.06, .03, 0], turn: [26, 13, 0], chest: [4, 8, -1], aL: [.64, 8, -10, 36], aR: [.63, 2, 56, 34], kL: [.64, -42, -6, 26, 6], kR: [.70, -100, 6, 36, 10] }],
    [86, { ...touch, root: [-.08, 0, 0], aL: [.63, 18, -4, 36], aR: [.63, 12, 50, 34], kL: [.86, -66, -8, 22, 4], kR: [.88, -105, 5, 30, 7] }],
    [100, touch]
  ),
  jumpF: take(
    [0, { ...start, turn: [24, 14, 0] }],
    [14, { ...start, root: [-.07, .02, 0], tip: 7, aL: [.62, 20, 0, 34], aR: [.62, -20, 58, 32], kL: [.86, -52, -7, 44, 4], kR: [.985, -116, 4, 60, 6] }],
    [36, { ...start, root: [-.05, .03, 0], tip: 11, aL: [.64, 24, -8, 36], aR: [.64, -14, 74, 34], kL: [.66, -28, -6, 34, 6], kR: [.82, -124, 6, 54, 8] }],
    [62, { ...touch, root: [-.05, .03, 0], tip: 4, aL: [.64, 6, -10, 36], aR: [.64, -8, 66, 34], kL: [.72, -36, -6, 24, 6], kR: [.76, -118, 6, 44, 10] }],
    [86, { ...touch, root: [-.08, 0, 0], tip: -2, aL: [.63, 18, -4, 36], aR: [.63, 10, 52, 34], kL: [.90, -64, -8, 18, 4], kR: [.88, -108, 5, 34, 7] }],
    [100, { ...touch, tip: 0 }]
  ),
  jumpB: take(
    [0, { ...start, turn: [24, 2, 0] }],
    [14, { ...start, root: [-.09, .02, 0], tip: -7, aL: [.60, 20, 0, 34], aR: [.60, 12, 44, 32], kL: [.97, -66, -8, 58, 4], kR: [.92, -98, 4, 50, 6] }],
    [40, { ...start, root: [-.08, .03, 0], tip: -12, aL: [.64, 30, -6, 36], aR: [.64, 24, 58, 34], kL: [.74, -36, -6, 36, 6], kR: [.66, -78, 6, 40, 10] }],
    [68, { ...touch, root: [-.08, .02, 0], tip: -7, aL: [.63, 10, -8, 36], aR: [.63, 6, 56, 34], kL: [.76, -50, -7, 26, 6], kR: [.76, -96, 6, 34, 10] }],
    [100, { ...touch, tip: 0 }]
  ),
  // the knees take the speed of the fall in six steps, the arms drop after the hips. The guard takes over from there
  land: take(
    [0, { ...touch, ...legs, root: [-.10, -.07, 0], pL: [.247, -.172, -7, 0, 10, -2], pR: [-.304, .269, 35, 0, 16, 3] }],
    [2, { ...touch, ...legs, root: [-.10, -.20, 0], turn: [23, 9, 0], aL: [.61, 6, 2, 32], aR: [.61, -2, 40, 28] }],
    [6, { ...touch, ...legs, root: [-.10, -.325, 0], turn: [23, 17, 0], chest: [4, 6, -1], neck: [-6, -9, 0], head: [6, 9, 0], aL: [.56, -14, 6, 28], aR: [.57, -20, 28, 24] }],
    [10, { ...touch, ...legs, root: [-.105, -.27, 0], turn: [22, 12, 0], chest: [4, 4, -1], neck: [-4, -8, 0], head: [8, 9, 0], aL: [.51, -8, 7, 24], aR: [.54, -12, 18, 20] }]
  ),
  landHard: take(
    [0, { ...touch, ...legs, root: [-.10, -.09, 0], pL: [.247, -.172, -7, 0, 8, -2], pR: [-.304, .269, 35, 0, 16, 3] }],
    [2, { ...touch, ...legs, root: [-.09, -.24, 0], turn: [24, 14, 0], aL: [.62, 12, 0, 32], aR: [.62, 6, 44, 28] }],
    [7, { ...touch, ...legs, root: [-.07, -.42, 0], turn: [26, 26, 0], chest: [4, 10, -1], neck: [-6, -14, 0], head: [6, 6, 0], aL: [.60, -34, 2, 30], aR: [.60, -30, 44, 28], pR: [-.304, .269, 35, 0, 26, 8] }],
    [15, { ...touch, ...legs, root: [-.09, -.33, 0], turn: [24, 18, 0], chest: [4, 6, -1], neck: [-4, -10, 0], head: [8, 8, 0], aL: [.53, -16, 6, 26], aR: [.55, -16, 24, 22] }]
  ),
  // From her back to her feet in 32 steps: she sits up on the hand behind her, sets the front foot, folds the other leg under her and stands up over it into her guard.
  // The borrowed one threw both legs up in a single step and stood after eleven
  rise: take(
    [0, { from: 'lying', aL: [.95, -50, -66, 40], head: [34, 2, 12], pL: [.30, -.17, -7, 0, 0, 4], pR: [.12, .20, 40, 0, 30, 20] }],
    [5, { root: [-.05, -.80, 0], tip: -72, turn: [28, 8, 0], waist: [0, 12, 0], chest: [4, 14, 0], neck: [0, 6, 0], head: [22, 24, 6], aL: [.86, -30, -30, 30], hL: ['relax', 40, 0, 0], aR: [.95, -120, 40, 20], hR: ['spread', 0, 50, 0], kL: [.66, -40, -8, 20, 16], kR: [.80, -58, 16, 36, 22] }],
    [11, { root: [-.08, -.79, 0], tip: -36, turn: [26, 12, 0], waist: [0, 14, 0], chest: [4, 14, 0], head: [12, 20, 2], aL: [.74, -26, -6, 28], aR: [.97, -146, 30, 16], pL: [.30, -.17, -7, 0, 0, 4], kR: [.60, -74, 26, 30, 34] }],
    [14, { root: [-.03, -.69, 0], tip: -21 }],
    [17, { root: [.02, -.52, 0], tip: -6, turn: [24, 24, 0], waist: [0, 12, 0], chest: [4, 14, 0], neck: [-4, -6, 0], head: [8, 10, 0], aL: [.62, -34, 0, 30], ...fists, aR: [.80, -96, 40, 20], pL: [.27, -.172, -7, 0, 0, 0], pR: [-.16, .25, 38, 0, 44, 12] }],
    [24, { root: [-.03, -.33, 0], tip: 0, turn: [24, 20, 0], waist: [2, 6, 0], chest: [4, 8, -1], neck: [-6, -10, 0], head: [6, 9, 0], aL: [.57, -14, 6, 28], aR: [.60, -30, 30, 24], pL: legs.pL, pR: [-.25, .262, 36, .02, 22, 6] }],
    [32, { root: [-.105, -.16, 0], turn: [22, 8, 0], waist: [2, 3, 0], chest: [4, 4, -1], neck: [-10, -3, 0], head: [4, 10, 0], aL: [.50, 3, 9, 22], aR: [.55, -2, 14, 17], ...legs }]
  ),
  // The round is hers: a breath, the open hand goes up to the light and the eyes after it, the other fist comes to the hip. The hand closes, and she sinks back into her guard
  won: take(
    [0, { root: [-.105, -.16, 0], turn: [22, 8, 0], waist: [2, 3, 0], chest: [4, 4, -1], neck: [-10, -3, 0], head: [4, 10, 0], aL: [.50, 3, 9, 22], aR: [.55, -2, 14, 17], ...fists, ...legs }],
    [10, { root: [-.11, -.19, 0], turn: [18, 12, 0], chest: [2, 8, -1], neck: [-8, -4, 0], head: [4, 14, 0], aL: [.52, -30, 12, 26], aR: [.56, -34, 20, 22], hL: ['relax', 10, 0, 0], ...legs }],
    [26, { root: [-.13, -.085, 0], turn: [30, -2, 0], waist: [4, -3, 0], chest: [8, -7, 2], neck: [-6, 6, 0], head: [2, -8, 0], aL: [.93, 70, 14, 24], hL: ['spread', 0, -14, 0], aR: [.60, -62, 58, 46], ...legs }],
    [34, { root: [-.13, -.075, 0], turn: [31, -4, 0], waist: [4, -4, 0], chest: [9, -9, 3], neck: [-6, 8, 0], head: [2, -12, 0], aL: [.965, 76, 12, 22], hL: ['spread', 0, -18, 0], aR: [.60, -64, 60, 48], ...legs }],
    [50, { root: [-.13, -.08, 0], turn: [31, -3, 0], waist: [4, -4, 0], chest: [9, -8, 3], neck: [-6, 7, 0], head: [2, -10, 0], aL: [.95, 75, 12, 22], hL: ['fist', 0, -6, 0], aR: [.60, -64, 60, 48], ...legs }],
    [62, { root: [-.13, -.085, 0], turn: [30, -1, 0], waist: [4, -2, 0], chest: [8, -5, 2], neck: [-7, 4, 0], head: [3, -3, 0], aL: [.93, 72, 12, 22], hL: ['fist', 4, 0, 0], aR: [.60, -60, 56, 46], ...legs }],
    [80, { root: [-.105, -.16, 0], turn: [22, 8, 0], waist: [2, 3, 0], chest: [4, 4, -1], neck: [-10, -3, 0], head: [4, 10, 0], aL: [.50, 3, 9, 22], aR: [.55, -2, 14, 17], ...fists, ...legs }]
  ),
  // The match is hers: the same, but the arm comes down open and she stays like that, the fist on the hip, and breathes between the last two keys
  champion: take(
    [0, { root: [-.105, -.16, 0], turn: [22, 8, 0], waist: [2, 3, 0], chest: [4, 4, -1], neck: [-10, -3, 0], head: [4, 10, 0], aL: [.50, 3, 9, 22], aR: [.55, -2, 14, 17], ...fists, ...legs }],
    [10, { root: [-.11, -.19, 0], turn: [18, 12, 0], chest: [2, 8, -1], neck: [-8, -4, 0], head: [4, 14, 0], aL: [.52, -30, 12, 26], aR: [.56, -34, 20, 22], hL: ['relax', 10, 0, 0], ...legs }],
    [26, { root: [-.13, -.085, 0], turn: [30, -2, 0], waist: [4, -3, 0], chest: [8, -7, 2], neck: [-6, 6, 0], head: [2, -8, 0], aL: [.93, 70, 14, 24], hL: ['spread', 0, -14, 0], aR: [.60, -62, 58, 46], ...legs }],
    [34, { root: [-.13, -.075, 0], turn: [31, -4, 0], waist: [4, -4, 0], chest: [9, -9, 3], neck: [-6, 8, 0], head: [2, -12, 0], aL: [.965, 76, 12, 22], hL: ['spread', 0, -18, 0], aR: [.60, -64, 60, 48], ...legs }],
    [50, { root: [-.13, -.08, 0], turn: [31, -3, 0], waist: [4, -4, 0], chest: [9, -8, 3], neck: [-6, 7, 0], head: [2, -10, 0], aL: [.95, 75, 12, 22], hL: ['fist', 0, -6, 0], aR: [.60, -64, 60, 48], ...legs }],
    [62, { root: [-.13, -.085, 0], turn: [30, -1, 0], waist: [4, -2, 0], chest: [8, -5, 2], neck: [-7, 4, 0], head: [3, -3, 0], aL: [.93, 72, 12, 22], hL: ['fist', 4, 0, 0], aR: [.60, -60, 56, 46], ...legs }],
    [92, { root: [-.13, -.075, 0], turn: [36, -1, 0], waist: [4, -2, 0], chest: [8, -5, 1], neck: [-2, 3, 0], head: [8, 0, -2], aL: [.93, -74, 16, 16], hL: ['relax', 14, 0, 0], aR: [.60, -63, 58, 47], ...legs }],
    [138, { root: [-.128, -.069, 0], turn: [36, -2, 0], waist: [4, -3, 0], chest: [8, -7, 1], neck: [-2, 4, 0], head: [9, -1, -3], aL: [.93, -72, 18, 17], hL: ['relax', 14, 0, 0], aR: [.60, -61, 59, 49], ...legs }]
  ),
  // Before the match, with the camera on her face: she stands with a fist on the hip and looks over, draws breath, and both hands come up
  enter: take(
    [0, { root: [-.13, -.075, 0], turn: [36, -1, 0], waist: [4, -2, 0], chest: [8, -5, 1], neck: [-2, 3, 0], head: [8, 0, -2], aL: [.93, -74, 16, 16], hL: ['relax', 14, 0, 0], aR: [.60, -63, 58, 47], hR: ['fist', 25, 0, 0], ...legs }],
    [22, { root: [-.128, -.066, 0], turn: [36, -2, 0], waist: [4, -3, 0], chest: [8, -8, 1], neck: [-2, 4, 0], head: [10, -4, -4], aL: [.93, -71, 18, 18], aR: [.60, -61, 60, 50], ...legs }],
    [40, { root: [-.12, -.12, 0], turn: [31, 4, 0], waist: [3, 0, 0], chest: [6, 0, 0], neck: [-6, 1, 0], head: [8, 4, -2], aL: [.80, -42, 14, 24], hL: ['fist', 16, 0, 0], aR: [.60, -50, 42, 34], ...legs }],
    [58, { root: [-.10, -.20, 0], turn: [22, 11, 0], waist: [2, 4, 0], chest: [4, 6, -1], neck: [-8, -4, 0], head: [5, 9, 0], aL: [.52, 6, 8, 22], aR: [.56, -6, 18, 18], ...fists, ...legs }],
    [76, { root: [-.105, -.16, 0], turn: [22, 8, 0], waist: [2, 3, 0], chest: [4, 4, -1], neck: [-10, -3, 0], head: [4, 10, 0], aL: [.50, 3, 9, 22], aR: [.55, -2, 14, 17], ...fists, ...legs }]
  ),
  // Her super begins: the rules stand still, the camera is on her face. Both hands come together under her chin, the light grows between them, she breathes in and lifts her eyes over it. Ends where the cast begins to gather (lightning.js)
  flash: take(
    [0, { root: [-.105, -.16, 0], turn: [22, 8, 0], waist: [2, 3, 0], chest: [4, 4, -1], neck: [-10, -3, 0], head: [4, 10, 0], aL: [.50, 3, 9, 22], aR: [.55, -2, 14, 17], ...fists, ...legs }],
    [9, { root: [-.125, -.19, .01], turn: [28, 8, 1], waist: [3, 2, 0], chest: [8, 6, 0], neck: [-6, -4, 0], head: [2, 17, 2], aL: [.50, -22, 18, 30], aR: [.50, -20, -6, 34], hL: ['claw', 30, 0, 0], hR: ['claw', 30, 0, 0], ...legs }],
    [22, { root: [-.15, -.165, .02], turn: [31, 3, 1], waist: [4, -2, 0], chest: [11, -2, 0], neck: [-8, 2, 0], head: [0, 4, -2], aL: [.47, -25, 24, 34], aR: [.51, -17, -5, 39], hL: ['claw', 22, 6, 0], hR: ['claw', 26, 6, 0], ...legs }],
    [33, { root: [-.17, -.185, .03], turn: [33, 3, 0], waist: [5, -3, 0], chest: [12, -2, 0], neck: [-8, 2, 0], head: [-3, 6, 0], aL: [.48, -26, 28, 35], aR: [.54, -14, -3, 41], hL: ['claw', 20, 8, 0], hR: ['claw', 25, 8, 0], ...legs }]
  )
}
