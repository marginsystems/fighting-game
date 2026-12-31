// Which recorded take belongs to which move, and which picture of it to which step of the rules.
// keys: [[step of the rules (60 a second), picture of the take (30 a second)], ...]   loop: goes round   swing: [a, b, steps] breathes between two pictures
// go: the way over the floor is taken out, the rules do the travelling, 'home': only what is left of it at the end, a lunge there and back stays   how: 'air' the hips fly, 'low' the lowest part of the body lies at the height of the rules
// rise: [[step, metres], ...] how much higher than the rules say a flying body is drawn   strikes: the parts that hit   each: [[...], ...] the same for every blow of its own, when the other leg stands   tilt: degrees the whole body leans forward
// fall: the hips of a flying body come down on the curve of a thing that falls, from where they were to where they lie. Without it a leg that still hangs down holds the body up, and when it swings away the body drops
// roll: how fast a turned body comes back flat, a share per step
// tip: [[step, degrees], ...] how far a flying body has turned, below 0 over its back   drag: arms and legs trail behind the way it flies
// blend: steps to enter the recording, including the first picture. settle: steps back to stance or a stride after getting up
// afterRise, afterLow, afterSweep, afterJump: earliest take picture when the wind-up starts from that pose
// recover: step to start settling into the stance when the grab found nobody
// turn: [[picture, degrees], ...] the whole body turned round on its spot, for a take that travels to one side. 90: what went to the own left goes ahead
// legs: { take, keys, on: [[step, share], ...] } hips and legs of another take, for a run with the arms out
// shock: a blow into the floor, its spark flies at the foot of the other one that stands nearer, not under the middle of the body
// stiff: 0 to 1, how much of the bend of the toes is taken out, for a boot on the foot of a take that was performed barefoot
// low: a standing take done deep in the knees (low.js), as low as the rules think the crouching body is
const DEEP = { sable: { top: 1.12, tilt: 24, bow: 16, back: .06 }, mako: { top: 1.36, tilt: 22, bow: 14, back: .08 } }
// Both wrists cover the face at frames 6–7. The rest of this take is a deep
// backward dodge that pulls the guard away from the incoming strike.
const GUARD = { take: 'block_high', keys: [[0, 4], [5, 6.25], [10, 7]] }
const JUMP = { take: 'jump_place', keys: [[0, 20.5], [2.4, 22.1], [7, 23.5], [50, 33], [100, 41.7]], how: 'air', rise: [[0, -.11], [2.4, -.12], [10, -.15], [50, 0], [80, 0], [100, -.09]] }
const BOTH = {
  walkF: { take: 'step_fwd_m', loop: true, go: true }, walkB: { take: 'step_back_m', loop: true, go: true },
  // the shoes leave the floor in picture 22 and touch it again in 41.7. The game leaves and meets it there too, with the hips as high as they were in the recording (rise), so nothing hangs and nothing drops
  squat: { take: 'jump_place', keys: [[0, 18], [1, 18.6], [2, 20], [3, 21.4], [4, 22]] }, jumpN: JUMP, jumpF: JUMP, jumpB: JUMP,
  // at the speed of the fall into the knees, then held low for a moment. The way up belongs to the stance (choose.js)
  land: { take: 'jump_place', keys: [[0, 41.7], [2, 43.2], [4, 44.3], [8, 45.3]] }, landHard: { take: 'jump_place', keys: [[0, 41.7], [2, 43.4], [6, 47.2], [14, 51]] },
  // out of a kick in the air: the legs look for the floor. Steps before it meets them, backwards
  reach: { take: 'jump_place', keys: [[0, 34], [9, 41.7]], how: 'air', rise: [[0, 0], [5, -.02], [9, -.09]] },
  dash: { take: 'step_fwd_l', go: true, keys: [[0, 2], [18, 34]] }, backdash: { take: 'dodge_back', go: true, keys: [[0, 15], [22, 46]] },
  guard: GUARD,
  // hits: from the first picture that shows the blow, over the farthest one, to the last
  hitHigh: [{ take: 'hit_head_l1', hit: [3, 8, 32] }, { take: 'hit_head_r2', hit: [3, 9, 35] }, { take: 'hit_head_s1', hit: [3, 8, 32] }], hitHigh2: [{ take: 'hit_head_l3', hit: [5, 13, 50] }, { take: 'hit_head_r3', hit: [4, 12, 46] }, { take: 'hit_head_s3', hit: [4, 12, 43] }],
  hitMid: [{ take: 'hit_body_s', hit: [8, 15, 40] }, { take: 'hit_rib', hit: [6, 14, 48] }], hitMid2: [{ take: 'hit_stomach', hit: [7, 14, 42] }, { take: 'hit_body_u', hit: [9, 17, 45] }], hitLow: [{ take: 'hit_side', hit: [6, 14, 48] }], hitUp: [{ take: 'hit_upper', hit: [5, 11, 50] }],
  float: { take: 'fall_fly', keys: [[0, 6], [25, 13], [50, 18], [100, 27]], how: 'low', fall: true, go: true, drag: 1, tip: [[0, 0], [30, -4], [60, -16], [100, -30]] }, floatDown: { take: 'fall_down', keys: [[0, 18], [45, 29], [100, 36]], how: 'low', fall: true, go: true, drag: .6 }, floatSpin: { take: 'fall_flip', keys: [[0, 15], [50, 27], [100, 36]], how: 'low', fall: true, go: true, drag: .6 }, floatTrip: { take: 'fall_sweep', keys: [[0, 28], [50, 36.9], [75, 39.4], [100, 42]], how: 'low', fall: true, go: true, drag: .6 },
  wall: { take: 'hit_upper_big', keys: [[0, 9], [6, 14], [16, 18]], go: true }, down: { take: 'fall_fly', keys: [[0, 28], [16, 38], [40, 50], [70, 60]], how: 'low', go: true, roll: .17 }, downTrip: { take: 'fall_sweep', keys: [[0, 42], [24, 56], [44, 66], [70, 75]], how: 'low', go: true }, downFront: { take: 'fall_flip', keys: [[0, 37], [20, 42], [60, 52]], how: 'low', go: true }, rise: { take: 'up_kip', keys: [[0, 13], [16, 30], [34, 50]], go: true },
  // from the belly: hands down, a knee under the body, up. The take rests on that knee for a second, that part goes by in five steps
  riseFront: { take: 'up_stomach', keys: [[0, 58], [7, 76], [15, 96], [20, 130], [32, 146]], go: true },
  daze: { take: 'stunned', loop: true }, held: { take: 'stunned', loop: true }, cinema: { take: 'idle_box', loop: true },
}
export const SCORE = {
  sable: {
    // what they do before the match, when the camera is on them and no entrance scene runs
    enter: { take: 'taunt_wrist', keys: [[0, 14], [40, 44], [72, 68]] },
    // won: what the winner of a round does, stay: the steps between which the winner of a match goes on breathing when no win scene runs. She bows to the one on the floor
    won: { take: 'bow', keys: [[0, 2], [24, 22], [38, 25], [72, 46], [104, 66]], stay: [92, 104] },
    ...BOTH,
    // down into herself, and out of the ashes with the right hand already over her head. In between nobody sees her
    bS: { take: 'stab_double', go: true, keys: [[0, 7], [12, 19], [30, 29.5], [37, 37], [40, 40], [62, 50]], strikes: ['RightHand', 'RightForeArm'] },
    idle: { take: 'idle_bounce', loop: true }, walkF: { ...BOTH.walkF, narrow: .88 }, walkB: { ...BOTH.walkB, narrow: .9 },
    hop: { take: 'jump_place', keys: [[0, 24], [30, 31], [66, 33], [100, 41.7]], how: 'air', rise: [[0, 0], [80, 0], [100, -.09]], drag: .4, tip: [[0, 0], [10, -24], [72, -322], [88, -358], [100, -360]] },          // off the one she has just kicked, over backwards
    crouchIdle: { take: 'idle_bounce', loop: true, low: DEEP.sable }, guardLow: { ...GUARD, low: DEEP.sable }, hitCrouch: [{ take: 'hit_head_s1', hit: [3, 8, 32], low: DEEP.sable }, { take: 'hit_body_u', hit: [12, 17, 45], low: { ...DEEP.sable, top: 1.02, tilt: 4, bow: 0 } }],
    A: { take: 'jab', afterLow: 6, keys: [[0, 6], [5, 12], [8, 13], [16, 21]], strikes: ['LeftHand', 'LeftForeArm'] }, B: { take: 'side_mma', afterLow: 11, keys: [[0, 7], [8, 18], [11, 20], [28, 34]], strikes: ['LeftFoot', 'LeftLeg'] }, C: { take: 'kick_round', keys: [[0, 6], [14, 22], [17, 24], [41, 44]], strikes: ['RightFoot', 'RightLeg'] },
    dA: { take: 'kick_low', keys: [[0, 9], [5, 17], [8, 19], [17, 26]], low: { ...DEEP.sable, top: 1.16, tilt: 10, bow: 14, back: .1 }, strikes: ['RightFoot', 'RightLeg'] }, dB: { take: 'sweep_front', keys: [[0, 14], [9, 25.6], [12, 26.7], [31, 42]], go: 'home', strikes: ['RightFoot', 'RightLeg'] }, dC: { take: 'snap_lead', keys: [[0, 17], [9, 29], [13, 32], [38, 46]], strikes: ['LeftFoot', 'LeftLeg'] },
    // the first five pictures of her flying kick are a knee driven forward: the leg opens only after them. She has no take called flying_knee, that one is his
    jA: { take: 'flying_kick', afterJump: 2, go: true, keys: [[0, 0], [5, 4.5], [11, 5.6], [30, 8]], how: 'air', strikes: ['LeftLeg', 'LeftUpLeg'] }, jB: { take: 'flying_kick', go: true, keys: [[0, 6], [7, 13], [14, 15], [34, 21]], how: 'air', strikes: ['LeftFoot', 'LeftLeg'] }, jC: { take: 'flip_kick_f', go: true, keys: [[0, 28], [11, 38], [16, 41], [40, 46]], how: 'air', strikes: ['RightFoot', 'RightLeg'] },
    S: { take: 'throw', keys: [[0, 13], [14, 26], [20, 30], [38, 44]] }, fS: { take: 'hurricane', go: true, keys: [[0, 0], [10, 12.7], [12, 14.3], [17, 26.4], [19, 28], [24, 40.2], [28, 42.4], [34, 52], [47, 55]], how: 'air', rise: [[0, 0], [8, .20], [17, .33], [25, .31], [36, .14], [47, 0]], strikes: ['LeftFoot', 'LeftLeg', 'RightFoot', 'RightLeg'] }, dS: { take: 'flip_kick', go: 'home', keys: [[0, 12], [5, 20], [11, 26], [17, 30], [34, 42], [54, 50]], how: 'air', strikes: ['RightFoot', 'RightLeg', 'LeftFoot', 'LeftLeg'] },
    jS: { take: 'flying_kick', go: true, keys: [[0, 7], [9, 13], [40, 14]], how: 'air', tilt: 32, strikes: ['LeftFoot', 'LeftLeg'] }, T: { take: 'spin_back', go: true, keys: [[0, 30], [12, 55], [20, 57], [50, 74], [74, 90]], strikes: ['RightFoot', 'RightLeg'] }, G: { take: 'a_shoulder', keys: [[0, 6], [6, 17], [34, 30]], go: true },
  },
  mako: {
    enter: { take: 'taunt_chest', keys: [[0, 8], [16, 22], [58, 56], [76, 74]] },
    won: { take: 'taunt_chest', keys: [[0, 8], [14, 20], [66, 58], [80, 72]], stay: [74, 80] },          // he beats his chest
    ...BOTH, idle: { take: 'idle_mma', loop: true }, walkF: { ...BOTH.walkF, narrow: .70 }, walkB: { ...BOTH.walkB, narrow: .78 },
    crouchIdle: { take: 'idle_mma', loop: true, low: DEEP.mako }, guardLow: { ...GUARD, low: DEEP.mako }, hitCrouch: [{ take: 'hit_head_s1', hit: [3, 8, 32], low: DEEP.mako }, { take: 'hit_body_u', hit: [12, 17, 45], low: { ...DEEP.mako, top: 1.24, tilt: 4, bow: 0 } }],
    A: { take: 'jab', keys: [[0, 9], [7, 16], [9, 17], [21, 26]], strikes: ['LeftHand', 'LeftForeArm'] }, B: { take: 'cross2', keys: [[0, 21], [12, 33], [15, 35], [33, 48]], strikes: ['RightHand', 'RightForeArm'] }, C: { take: 'bash', keys: [[0, 28], [20, 47], [23, 49], [48, 72]], strikes: ['RightHand', 'RightForeArm'] },
    dA: { take: 'kick_low', keys: [[0, 9], [7, 17], [9, 19], [22, 30]], low: { ...DEEP.mako, top: 1.40, tilt: 10, bow: 14, back: .1 }, strikes: ['RightFoot', 'RightLeg'] }, dB: { take: 'sweep_360b', keys: [[0, 17], [13, 30], [16, 33], [37, 52]], strikes: ['RightFoot', 'RightLeg'] }, dC: { take: 'uppercut', keys: [[0, 6], [14, 14], [18, 18], [46, 36]], strikes: ['LeftHand', 'LeftForeArm', 'RightHand', 'RightForeArm'] },
    jA: { take: 'flying_knee', go: true, keys: [[0, 17], [7, 25], [13, 28], [34, 40]], how: 'air', strikes: ['RightLeg', 'RightUpLeg'] }, jB: { take: 'flying_kick', go: true, keys: [[0, 5], [10, 12], [16, 14], [38, 21]], how: 'air', strikes: ['LeftFoot', 'LeftLeg'] }, jC: { take: 'flying_knee', go: true, keys: [[0, 34], [13, 45], [60, 48]], how: 'air', strikes: ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'] },
    S: { take: 'combo_quad', keys: [[0, 5], [18, 14], [23, 22], [28, 29], [33, 36], [58, 58]], strikes: ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'] }, fS: { take: 'thrust_rear', keys: [[0, 13], [12, 29], [27, 32], [50, 54]], strikes: ['RightFoot', 'RightLeg'] }, dS: { take: 'ground_blast', keys: [[0, 23], [19, 43], [30, 48], [52, 66]], strikes: ['LeftHand', 'RightHand'] },
    jS: { take: 'flying_knee', go: true, keys: [[0, 34], [11, 44], [40, 47]], how: 'air', tilt: 12, strikes: ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'] }, T: { take: 'right_hook', keys: [[0, 0], [13, 9], [24, 12], [82, 33]], strikes: ['RightHand', 'RightForeArm'] }, G: { take: 'grab_slam', keys: [[0, 17], [8, 27], [42, 48]] },
  },
}
// Two more fighters with takes of their own. What is not here is that of their style
SCORE.vesper = {
  ...SCORE.sable,
  // Return the kicking leg under her during recovery, before she can start the next jab.
  dA: { ...SCORE.sable.dA, afterRise: 15, keys: [[0, 9], [5, 17], [8, 19], [10, 20.3], [15, 30], [17, 31]] },
  // Fold the knees from the actual fall, drive both feet through the kick and ease into the first step.
  rise: { take: 'up_kip', go: true, blend: 13, settle: 11, keys: [[0, 18], [3, 18.45], [9, 22.75], [18, 31.25], [25, 40], [30, 48], [32, 48.8]] },
  enter: { take: 'taunt_wrist', keys: [[0, 14], [40, 44], [72, 68]] },
  won: { take: 'taunt_wrist', keys: [[0, 8], [18, 22], [56, 44], [76, 62]], stay: [34, 56] },
  B: { take: 'snap_double', keys: [[0, 8], [9, 19], [17, 27], [34, 40]], strikes: ['LeftFoot', 'LeftLeg', 'RightFoot', 'RightLeg'] }, C: { take: 'martelo', keys: [[0, 4], [13, 14], [16, 17], [38, 33]], strikes: ['LeftFoot', 'LeftLeg'] },
  S: { take: 'fireball', keys: [[0, 40], [18, 59], [27, 66], [48, 84]] },
  // the front arm goes out with the bow, the other hand stays at her chin with the string: deep in the knees, so that the arrow leaves close over the floor
  bS: { take: 'jab', go: 'home', keys: [[0, 6], [10, 11.6], [20, 12.3], [25, 13], [52, 24]], low: DEEP.sable }, bS2: { take: 'jab', go: 'home', keys: [[0, 6], [10, 11.6], [20, 12.2], [36, 12.8], [41, 13.6], [58, 24]], low: DEEP.sable }, bS2go: { take: 'jab', go: 'home', keys: [[0, 6], [10, 11.6], [20, 12.2], [36, 12.8], [41, 13.6], [58, 24]] },          // for the second arrow she stands up (view/skills.js)
 
  // both of these leave the floor by themselves: the rise is the way of her hips in the take
  fS: { take: 'butterfly', go: true, keys: [[0, 27], [10, 36], [19, 44], [27, 50], [38, 58], [52, 66]], how: 'air', rise: [[0, -.18], [7, -.16], [13, -.08], [17, .09], [20, .18], [24, .15], [28, .02], [33, -.16], [37, -.22], [42, -.19], [47, -.1], [52, -.08]], strikes: ['RightFoot', 'RightLeg', 'LeftFoot', 'LeftLeg'], each: [['RightFoot', 'RightLeg'], ['LeftFoot', 'LeftLeg']] },
  dS: { take: 'crescent', go: 'home', keys: [[0, 28], [7, 39], [13, 43], [24, 47], [34, 52], [50, 63]], how: 'air', rise: [[0, -.27], [2.5, -.09], [4.5, .17], [6.5, .33], [10, .33], [16, .28], [24, .18], [30, -.04], [35, -.3], [40, -.37], [44, -.34], [50, -.29]], strikes: ['RightFoot', 'RightLeg'] },
}
SCORE.flint = {
  ...SCORE.mako,
  enter: { take: 'taunt_flex', keys: [[0, 56], [30, 70], [52, 86], [76, 106]] },
  won: { take: 'win_box', keys: [[0, 4], [14, 14], [26, 26], [62, 58], [78, 98]], stay: [38, 62] },
  B: { take: 'hook_body', go: 'home', keys: [[0, 14], [11, 30], [14, 32], [32, 48]], strikes: ['LeftHand', 'LeftForeArm'] }, C: { take: 'round_kick', go: 'home', keys: [[0, 12], [18, 29], [21, 31], [46, 52]], strikes: ['RightFoot', 'RightLeg'] },
  S: { take: 'headbutt', go: true, keys: [[0, 4], [15, 21], [19, 24], [46, 42]], strikes: ['Head'] },
  // up with both feet, down on his back, and up again
  fS: { take: 'drop_kick', go: 'home', keys: [[0, 18], [10, 25], [19, 35], [25, 42], [34, 48], [50, 60], [74, 84]], how: 'air', rise: [[0, -.13], [3, -.17], [9, -.02], [13, .35], [16, .54], [20, .54], [23, .34], [28, 0], [34, -.27], [39, -.41], [45, -.49], [58, -.5], [62, -.47], [66, -.38], [70, -.26], [74, -.22]], strikes: ['RightFoot', 'RightLeg', 'LeftFoot', 'LeftLeg'] },
  dS: { take: 'stomp', shock: true, keys: [[0, 4], [20, 22], [26, 25], [50, 44]], strikes: ['RightFoot', 'RightLeg'] },
  // he closes his guard and hardens. From the step the stone stands on he is out of it: bSgo, see view/skills.js
  bS: { take: 'block_high', keys: [[0, 1], [7, 6.5], [44, 7]] }, bSgo: { take: 'dodge_back', go: true, keys: [[10, 13], [18, 27], [27, 42], [44, 55]] },
}
// she never stands still: the stance is the swing of the ginga itself, and all her kicks were recorded out of it
SCORE.wren = {
  ...SCORE.sable,
  enter: { take: 'taunt_wrist', keys: [[0, 14], [40, 44], [72, 68]] },
  won: { take: 'win_box', keys: [[0, 4], [14, 14], [26, 26], [62, 58], [78, 98]], stay: [38, 62] }, idle: { take: 'c_ginga_variation_3', loop: true }, dash: { take: 'c_ginga_forward', go: true, keys: [[0, 2], [18, 35]] }, backdash: { take: 'c_ginga_backward', go: true, keys: [[0, 2], [22, 33]] },
  A: { take: 'c_pontera', keys: [[0, 7], [6, 16], [8, 17.2], [19, 33]], strikes: ['RightFoot', 'RightLeg'] }, AA: { take: 'c_chapa_2', keys: [[0, 5], [9, 17.5], [11, 19.5], [25, 37]], strikes: ['RightFoot', 'RightLeg'] },
  B: { take: 'c_bencao', keys: [[0, 5], [9, 17], [12, 20], [31, 38]], strikes: ['RightFoot', 'RightLeg'] }, C: { take: 'c_martelo_2', keys: [[0, 2], [13, 14], [16, 17], [40, 37]], strikes: ['LeftFoot', 'LeftLeg'] },
  fC: { take: 'c_armada', go: true, keys: [[0, 9], [26, 37.5], [29, 40], [48, 49]], strikes: ['LeftFoot', 'LeftLeg'] },
  dA: { take: 'c_rasteira_1', keys: [[0, 6], [7, 16], [10, 20], [24, 34]], strikes: ['LeftFoot', 'LeftLeg'] }, dB: { take: 'c_rasteira_2', go: true, keys: [[0, 8], [12, 22], [16, 27], [36, 44]], strikes: ['RightFoot', 'RightLeg'] },
  dC: { ...SCORE.sable.dC, afterSweep: 24 },
  S: { take: 'c_meia_lua_de_compasso', go: true, keys: [[0, 12], [20, 35], [23, 37], [50, 50]], strikes: ['RightFoot', 'RightLeg'] },
  // a cartwheel goes sideways: she turns her left side to the other one and wheels over them
  fS: { take: 'c_au', go: true, keys: [[0, 22], [20, 43.5], [22, 45], [28, 53], [31, 55.5], [42, 66], [56, 82]], turn: [[22, 0], [32, 90], [60, 90], [76, 0]], strikes: ['RightFoot', 'RightLeg', 'LeftFoot', 'LeftLeg'], each: [['RightFoot', 'RightLeg'], ['LeftFoot', 'LeftLeg']] },
  dS: { take: 'c_chapaeu_de_couro', go: true, turn: [[9, 0], [19, -20], [30, -20], [42, 0]], keys: [[0, 9], [14, 25], [18, 30], [31, 46], [34, 48], [60, 64]], strikes: ['RightFoot', 'RightLeg', 'LeftFoot', 'LeftLeg'], each: [['RightFoot', 'RightLeg'], ['LeftFoot', 'LeftLeg']] },
}
SCORE.bram = {
  ...SCORE.mako,
  // Meet the paired slam at picture 134 in its own facing (recorded_mako.js). A miss draws both arms back.
  G: { take: 'a_slammer~', go: true, turn: [[0, 163.3]], blend: 7, recover: 14, keys: [[0, 132], [5, 134], [9, 135], [14, 135.5], [42, 136]] },
  enter: { take: 'roar', keys: [[0, 86], [30, 108], [76, 150]] },
  won: { take: 'roar', keys: [[0, 22], [18, 42], [26, 51], [62, 88], [80, 108], [106, 150]], stay: [100, 106] },
  A: { take: 'right_hook', keys: [[0, 0], [9, 9.5], [11, 11], [24, 24]], strikes: ['RightHand', 'RightForeArm'] }, AA: { take: 'uppercut', keys: [[0, 5], [10, 13.8], [13, 15.5], [30, 31]], strikes: ['LeftHand', 'LeftForeArm'] },
  B: { take: 'hook_lead', keys: [[0, 5], [14, 17], [17, 19], [35, 33]], strikes: ['LeftHand', 'LeftForeArm'] }, C: { take: 'bash', keys: [[0, 18], [29, 47], [32, 49], [62, 78]], strikes: ['RightHand', 'RightForeArm'] },
  S: { take: 'thrust_rear', stiff: .85, keys: [[0, 9], [20, 29], [23, 31], [52, 54]], strikes: ['RightFoot', 'RightLeg'] }, fS: { take: 'grab_slam', keys: [[0, 8], [24, 27], [31, 32], [62, 60]], legs: { take: 'step_fwd_l~', keys: [[0, 0], [10, 3], [14, 7], [18, 12], [22, 17], [26, 22], [31, 29]], on: [[31, 1], [44, 0]] } },
  dS: { take: 'ground_blast', keys: [[0, 21], [20, 41], [30, 46], [50, 64]], strikes: ['LeftHand', 'RightHand'] },
}
