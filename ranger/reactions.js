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
    [2, { root: [-.128, -.110, -.005], head: [18, -9, 5], neck: [0, -15, -6], chest: [8, -8, -3] }],
    [6, { root: [-.155, -.116, -.004], turn: [22, 0, 0], waist: [2, 0, 2], chest: [9, -9, -3], head: [16, -5, 3], aL: [.46, -2, 11, 20], aR: [.51, -2, 9, 17] }],
    [9, { root: [-.156, -.124, -.002], chest: [7, -4, -3], head: [13, 5, 2], neck: [0, -7, -6], aR: [.47, 5, 7, 17] }],
    [15, { ...guard, root: [-.115, -.124, -.006], head: [9, 12, 2], aL: [.43, 9, 9, 17] }],
    ready(22)
  ),
  // Hook or a boot to the head. The chin goes, the guard comes open, the
  // rear foot catches her a step further back and she covers up again.
  hitHigh2: take(
    [0, { ...guard, head: [18, -2, 5] }],
    [3, { root: [-.165, -.100, .004], turn: [27, -7, 3], waist: [5, -5, 2], chest: [14, -13, 1], neck: [6, -17, -5], head: [40, -20, 11], aL: [.60, -8, 18, 26], hL: ['half', 40, 0, 0], aR: [.58, -10, 20, 24], hR: ['half', 40, 0, 0], pR: [-.340, .272, 37, .045, 14, 4] }],
    [7, { root: [-.235, -.128, .012], turn: [32, -11, 4], waist: [7, -7, 3], chest: [16, -15, 1], neck: [6, -15, -5], head: [48, -17, 13], aL: [.70, -30, 16, 30], aR: [.66, -32, 28, 26], pL: [.235, -.170, -7, 0, -9, 0], pR: [-.440, .275, 39, 0, 4, 3] }],
    [12, { root: [-.245, -.172, .016], turn: [30, -3, 4], waist: [6, -1, 2], chest: [11, -7, 0], neck: [4, -10, -5], head: [36, 0, 9], aL: [.62, -20, 14, 26], aR: [.58, -18, 18, 22], pL: [.215, -.170, -7, 0, -3, 0] }],
    [19, { ...guard, root: [-.205, -.176, .008], turn: [25, 8, 1], chest: [6, 3, -2], head: [20, 17, 4], aL: [.47, 4, 10, 19], aR: [.49, 3, 8, 17], pL: [.215, -.170, -7, 0, 0, 0], pR: [-.440, .275, 39, 0, 8, 3] }],
    [24, { root: [-.155, -.146, 0], pL: [.232, -.171, -7, .022, 4, -1], pR: [-.36, .272, 37, .030, 10, 3] }],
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
  // Heavier body contact. The pelvis gives ground before the shoulders fold
  // over the blow, and both arms come down to where it hurt.
  hitMid2: take(
    [0, { ...guard, turn: [20, 7, 0] }],
    [3, { root: [-.195, -.135, -.003], turn: [20, 14, -1], waist: [0, 12, 2], chest: [4, 10, -4], head: [9, 18, 0], aL: [.44, -8, 9, 15], aR: [.48, 0, 8, 12], pR: [-.335, .272, 37, .040, 12, 4] }],
    [8, { root: [-.275, -.205, -.015], turn: [15, 22, -2], waist: [-3, 16, 2], chest: [1, 15, -4], neck: [0, -8, -6], head: [5, 27, -4], aL: [.42, -34, 12, 7], aR: [.45, -22, 10, 10], pL: [.232, -.170, -7, 0, -4, 0], pR: [-.430, .275, 39, 0, 8, 3] }],
    [13, { root: [-.265, -.218, -.021], turn: [14, 22, -3], waist: [-3, 16, 2], chest: [2, 14, -5], head: [5, 27, -6], aL: [.43, -26, 13, 9], aR: [.45, -14, 11, 12], pL: [.215, -.170, -7, 0, -2, 0] }],
    [20, { ...guard, root: [-.205, -.176, -.014], turn: [18, 12, -2], chest: [4, 6, -4], head: [8, 17, -1], aL: [.425, 4, 8, 15], aR: [.46, 7, 8, 11], pL: [.215, -.170, -7, 0, 0, 0], pR: [-.430, .275, 39, 0, 8, 3] }],
    [25, { root: [-.155, -.145, -.008], pL: [.232, -.171, -7, .022, 4, -1], pR: [-.36, .272, 37, .030, 10, 3] }],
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

// How she goes down. t: 0 leaves the floor, 50 the top of the way, 100 touches the floor. In the free bodies' own falls the
// hips stay at standing height until the landing, so she lay in the air and dropped a metre in three pictures. Here the body
// sinks on the way: at 100 it is where the clip 'down' starts.
const loose = { hL: ['relax', 60, 0, 0], hR: ['relax', 60, 0, 0] }
export const FALLS = {
  // thrown up from the front: the chin leads, the back arches, the legs come after
  float: take(
    [0, { from: 'lying', ...loose, root: [-.05, .01, 0], tip: -24, turn: [36, -14, 0], chest: [6, -16, 0], neck: [0, -14, 0], head: [20, -30, 8], aL: [.88, -8, 8, 40], aR: [.86, 0, 44, 40], kL: [.94, -68, -6, 40, 14], kR: [.97, -82, 12, 44, 12] }],
    [25, { root: [-.06, -.03, 0], tip: -52, aL: [.95, 34, 6, 40], aR: [.92, 44, 42, 40], kL: [.89, -50, -7, 40, 14], kR: [.94, -66, 13, 44, 12] }],
    [50, { root: [-.05, -.24, 0], tip: -78, turn: [34, -11, 0], chest: [6, -13, 0], head: [30, -22, 10], aL: [.95, 56, -6, 40], aR: [.94, 68, 54, 40], kL: [.85, -48, -8, 40, 14], kR: [.93, -63, 14, 44, 12] }],
    [75, { root: [-.04, -.62, 0], tip: -92, turn: [32, -9, 0], aL: [.95, 63, -26, 40], aR: [.94, 72, 70, 40], kL: [.82, -44, -8, 40, 17], kR: [.91, -60, 14, 44, 13] }],
    [100, { root: [-.03, -.79, 0], tip: -96, turn: [30, -8, 0], head: [30, -20, 10], aL: [.95, 52, -46, 40], aR: [.94, 66, 74, 40], kL: [.80, -44, -8, 40, 20], kR: [.90, -59, 14, 44, 14] }]
  ),
  // the feet are taken away: low and short, the hips drop at once
  floatTrip: take(
    [0, { from: 'lying', ...loose, root: [-.05, -.08, 0], tip: -14, turn: [34, 2, 0], chest: [6, 6, 0], neck: [0, -4, 0], head: [18, 6, 6], aL: [.86, -20, 10, 40], aR: [.84, -10, 50, 40], kL: [.95, -58, -6, 40, 14], kR: [.97, -72, 12, 44, 12] }],
    [25, { root: [-.08, -.27, 0], tip: -46, aL: [.93, 16, -10, 40], aR: [.92, 26, 50, 40], kL: [.90, -40, -7, 40, 14], kR: [.94, -54, 13, 44, 12] }],
    [50, { root: [-.07, -.50, 0], tip: -74, chest: [6, 2, 0], head: [26, 10, 8], aL: [.95, 18, -40, 40], aR: [.94, 34, 60, 40], kL: [.85, -42, -8, 40, 14], kR: [.92, -56, 14, 44, 12] }],
    [75, { root: [-.05, -.71, 0], tip: -89, chest: [6, -4, 0], head: [30, 2, 10], kL: [.82, -44, -8, 40, 17], kR: [.91, -58, 14, 44, 13] }],
    [100, { root: [-.03, -.79, 0], tip: -94, chest: [6, -10, 0], head: [30, -14, 10], aL: [.95, 28, -58, 40], aR: [.94, 58, 68, 40], kL: [.80, -45, -8, 40, 20], kR: [.90, -59, 14, 44, 14] }]
  ),
  // turned about her own axis by a round blow
  floatSpin: take(
    [0, { from: 'lying', ...loose, root: [-.05, 0, 0], tip: -30, spin: 0, turn: [50, -10, 0], chest: [20, -10, 0], head: [60, -18, 10], aL: [.93, 12, 26, 40], aR: [.92, 6, 90, 40], kL: [.94, -66, -6, 50, 14], kR: [.96, -82, 12, 50, 12] }],
    [50, { root: [-.05, -.26, 0], tip: -76, spin: 205, aL: [.95, 40, 20, 40], aR: [.94, 30, 100, 40], kL: [.90, -58, -7, 48, 14], kR: [.94, -74, 13, 48, 12] }],
    [75, { root: [-.04, -.63, 0], tip: -91, spin: 300, turn: [36, -9, 0], chest: [12, -10, 0], head: [40, -18, 10], aL: [.95, 52, -14, 40], aR: [.94, 48, 84, 40], kL: [.85, -52, -8, 44, 18], kR: [.92, -66, 14, 46, 14] }],
    [100, { root: [-.03, -.79, 0], tip: -95, spin: 360, turn: [30, -8, 0], chest: [6, -10, 0], head: [30, -16, 10], aL: [.95, 40, -54, 40], aR: [.94, 60, 70, 40], kL: [.81, -46, -8, 40, 20], kR: [.90, -60, 14, 44, 14] }]
  ),
  // struck from above: the head goes down, the knees give way and she sits down hard before she is on her back
  floatDown: take(
    [0, { from: 'lying', ...loose, root: [-.05, -.12, 0], tip: 0, turn: [32, 12, 0], chest: [2, 12, 0], neck: [0, 4, 0], head: [16, 22, 4], aL: [.84, -40, 6, 40], aR: [.82, -34, 44, 40], kL: [.92, -74, -5, 40, 14], kR: [.94, -96, 12, 48, 12] }],
    [25, { root: [-.11, -.33, 0], tip: -14, chest: [4, 14, 0], head: [18, 26, 5], aL: [.86, -34, -6, 40], aR: [.86, -26, 50, 40], kL: [.86, -58, -6, 40, 14], kR: [.88, -78, 12, 48, 12] }],
    [50, { root: [-.13, -.56, 0], tip: -44, chest: [6, 8, 0], neck: [0, 2, 0], head: [22, 22, 7], aL: [.92, -22, -36, 40], aR: [.90, -8, 60, 40], kL: [.84, -46, -7, 40, 16], kR: [.89, -62, 13, 46, 13] }],
    [75, { root: [-.08, -.73, 0], tip: -74, chest: [6, -2, 0], neck: [0, 0, 0], head: [27, 8, 9], aL: [.95, 4, -54, 40], aR: [.93, 30, 66, 40], kL: [.82, -45, -8, 40, 18], kR: [.90, -60, 14, 44, 14] }],
    [100, { root: [-.03, -.79, 0], tip: -93, chest: [6, -10, 0], head: [30, -14, 10], aL: [.95, 28, -60, 40], aR: [.94, 58, 66, 40], kL: [.80, -46, -8, 40, 20], kR: [.90, -60, 14, 44, 14] }]
  )
}
// Which one it is. It stays the same until she lies, also when she is struck again in the air
export const fallOf = (f) => (f.kick ? 'floatDown' : f.spun ? 'floatSpin' : f.vy0 < 4.7 ? 'floatTrip' : 'float')
