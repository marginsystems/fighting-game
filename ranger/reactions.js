// Footage-guided Ranger reactions, authored in the Last Rites pose format.
// First eight ticks are real game time. The driver fits the tail to hit stun.
// The match owns knockback. These poses shift weight around the planted toes.
// See credits.md and observations.json for references and timing estimates.
const guard = {
  root: [-.110, -.113, -.006], turn: [20, 5, 0], waist: [2, 6, 3],
  chest: [5, -1, -3], neck: [0, -9, -8], head: [10, 9, 2],
  aL: [.45, 6, 8, 20], aR: [.496, 5, 9, 14],
  hL: ['fist', 21, 0, 0], hR: ['fist', 25, 0, 0],
  // These are ball targets in the fitted Ranger solver (+.005 ankle allowance).
  pL: [.247, -.172, -7, 0, 0, -2], pR: [-.304, .269, 35, 0, 6, 3],
}
// Every key spells out the offset in time. Avoid delaying the gloves twice
// with the default procedural 'react' flow. The game still adds impact springs.
const take = (...keys) => ({ flow: 'none', keys })
const ready = (frame) => [frame, guard]
export const REACTIONS = {
  // Short straight. The chin yields first, hips load slightly later.
  hitHigh: take(
    [0, { ...guard, head: [13, 6, 2] }],
    [2, { head: [17, -3, 5], neck: [0, -12, -6], chest: [7, -4, -3] }],
    [6, { root: [-.129, -.112, -.004], turn: [21, 3, 0], waist: [2, 4, 2], chest: [8, -6, -3], head: [15, -2, 3], aL: [.42, 9, 10, 18], aR: [.49, 7, 7, 15] }],
    [9, { root: [-.134, -.118, -.002], head: [12, 5, 2], neck: [0, -7, -6], aR: [.46, 11, 7, 17] }],
    [15, { ...guard, root: [-.115, -.124, -.006], head: [9, 12, 2], aL: [.43, 9, 9, 17] }],
    ready(22)
  ),
  // Hook. Brief lift and cheek turn, then a late shoulder roll and cover.
  hitHigh2: take(
    [0, { ...guard, head: [16, 5, 4] }],
    [3, { turn: [22, 4, 1], waist: [4, 3, 2], chest: [11, -6, -1], neck: [5, -14, -6], head: [32, -7, 8], aL: [.45, 5, 7, 22] }],
    [7, { root: [-.144, -.107, .013], turn: [26, 1, 2], waist: [6, 3, 3], chest: [13, -7, 0], neck: [7, -12, -5], head: [46, -5, 11], aL: [.426, 9, 6, 21], aR: [.515, 13, 4, 16] }],
    [11, { root: [-.163, -.124, .018], turn: [27, 2, 3], waist: [6, 3, 2], chest: [10, -4, -1], neck: [4, -9, -5], head: [36, 3, 7], aL: [.42, 14, 12, 18], aR: [.515, 16, 3, 18] }],
    [17, { ...guard, root: [-.141, -.158, .008], turn: [23, 9, 1], chest: [6, 4, -2], head: [18, 17, 4], aL: [.426, 12, 9, 18], aR: [.46, 11, 5, 16] }],
    ready(28)
  ),
  // Body contact at the elbow. Keep the far glove by the face as the
  // near elbow closes, with the gaze still above the gloves.
  hitMid: take(
    [0, { ...guard, turn: [20, 7, 0] }],
    [3, { root: [-.134, -.124, -.003], turn: [20, 9, 0], chest: [3, 3, -2], head: [11, 11, 1], aL: [.42, 4, 7, 14], aR: [.47, 8, 7, 12] }],
    [7, { root: [-.153, -.146, .002], turn: [18, 10, 0], waist: [1, 10, 2], chest: [1, 6, -2], neck: [0, -11, -7], head: [9, 15, 1], aL: [.41, -4, 9, 9], aR: [.454, 10, 6, 12] }],
    [11, { root: [-.147, -.143, .002], chest: [3, 4, -2], aL: [.42, 2, 8, 11], aR: [.464, 12, 8, 13], head: [10, 12, 2] }],
    [16, { ...guard, root: [-.122, -.125, -.005], aL: [.43, 9, 7, 15] }],
    ready(23)
  ),
  // Heavier body contact. The pelvis gives ground before the shoulders
  // curl forward. The glove returns before the knees straighten.
  hitMid2: take(
    [0, { ...guard, turn: [20, 7, 0] }],
    [3, { root: [-.164, -.131, -.003], turn: [20, 10, -1], waist: [0, 9, 2], chest: [4, 5, -4], head: [9, 12, 0], aL: [.41, 1, 9, 15], aR: [.47, 8, 8, 12] }],
    [8, { root: [-.202, -.181, -.015], turn: [15, 15, -2], waist: [-3, 12, 2], chest: [1, 9, -4], neck: [0, -11, -6], head: [5, 21, -4], aL: [.385, -7, 10, 7], aR: [.442, 9, 8, 10] }],
    [12, { root: [-.191, -.19, -.021], turn: [14, 16, -3], waist: [-3, 12, 2], chest: [2, 9, -5], head: [5, 23, -6], aL: [.41, -2, 11, 9], aR: [.444, 12, 9, 12] }],
    [19, { ...guard, root: [-.158, -.156, -.014], turn: [18, 10, -2], chest: [4, 5, -4], head: [8, 15, -1], aL: [.425, 8, 8, 15], aR: [.46, 11, 8, 11] }],
    ready(30)
  ),
  // Game-specific deductions. Neither shot shows clear below-belt impacts.
  hitLow: take(
    ready(0),
    [3, { root: [-.152, -.154, .014], turn: [23, 10, 3], waist: [1, 7, 1], chest: [3, 4, -2], head: [8, 13, -2], aL: [.49, 7, 4, 24] }],
    [7, { root: [-.184, -.201, .032], turn: [25, 12, 5], waist: [3, 8, 1], chest: [3, 6, -2], head: [12, 18, -4], aL: [.51, 4, -5, 29], aR: [.45, 11, 7, 11], pL: [.247, -.172, -7, 0, 15, 0] }],
    [13, { ...guard, root: [-.154, -.16, .017], turn: [22, 10, 2], aL: [.47, 7, 5, 20] }],
    ready(24)
  ),
  hitCrouch: take(
    [0, { from: 'crouch', hL: guard.hL, hR: guard.hR, aL: [.48, 11, 8, 23], aR: [.49, 13, 10, 20] }],
    [3, { root: [-.089, -.449, .001], chest: [-5, 3, -1], head: [23, -3, 5], neck: [3, -14, -3] }],
    [7, { root: [-.127, -.461, .01], turn: [52, 10, 0], waist: [-4, 6, 0], head: [30, -1, 7], aL: [.43, 15, 7, 18], aR: [.47, 17, 7, 15] }],
    [13, { root: [-.088, -.465, .006], turn: [51, 15, 0], chest: [-7, 7, 0], head: [20, 10, 2] }],
    [22, { from: 'crouch' }]
  ),
}
