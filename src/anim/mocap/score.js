// Which recorded take belongs to which move, and which picture of it to which step of the rules.
// keys: [[step of the rules (60 a second), picture of the take (30 a second)], ...]   loop: goes round   swing: [a, b, steps] breathes between two pictures
// go: the way over the floor is taken out, the rules do the travelling, 'home': only what is left of it at the end, a lunge there and back stays   how: 'air' the hips fly, 'low' the lowest part of the body lies at the height of the rules
// rise: [[step, metres], ...] how much higher than the rules say a flying body is drawn   strikes: the parts that hit   top: take for everything above the hips   tilt: degrees the whole body leans forward
// tip: [[step, degrees], ...] how far a flying body has turned, below 0 over its back   drag: arms and legs trail behind the way it flies
// low: a standing take done deep in the knees (low.js), as low as the rules think the crouching body is
const DEEP = { sable: { top: 1.12, tilt: 24, bow: 16, back: .06 }, mako: { top: 1.36, tilt: 22, bow: 14, back: .08 } }
// Both wrists cover the face at frames 6–7. The rest of this take is a deep
// backward dodge that pulls the guard away from the incoming strike.
const GUARD = { take: 'block_high', keys: [[0, 4], [5, 6.25], [10, 7]] }
const BOTH = {
  walkF: { take: 'step_fwd_m', loop: true, go: true }, walkB: { take: 'step_back_m', loop: true, go: true },
  squat: { take: 'jump_place', keys: [[0, 12], [4, 17]] }, jumpN: { take: 'jump_place', keys: [[0, 19], [50, 33], [100, 44]], how: 'air' }, jumpF: { take: 'jump_place', keys: [[0, 19], [50, 33], [100, 44]], how: 'air' }, jumpB: { take: 'jump_place', keys: [[0, 19], [50, 33], [100, 44]], how: 'air' },
  land: { take: 'jump_place', keys: [[0, 46], [4, 49], [20, 64]] }, landHard: { take: 'jump_place', keys: [[0, 46], [5, 50], [26, 66]] },
  dash: { take: 'step_fwd_l', go: true, keys: [[0, 2], [18, 34]] }, backdash: { take: 'dodge_back', go: true, keys: [[0, 15], [22, 46]] },
  guard: GUARD,
  // hits: from the first picture that shows the blow, over the farthest one, to the last
  hitHigh: [{ take: 'hit_head_l1', hit: [3, 8, 32] }, { take: 'hit_head_r2', hit: [3, 9, 35] }, { take: 'hit_head_s1', hit: [3, 8, 32] }], hitHigh2: [{ take: 'hit_head_l3', hit: [5, 13, 50] }, { take: 'hit_head_r3', hit: [4, 12, 46] }, { take: 'hit_head_s3', hit: [4, 12, 43] }],
  hitMid: [{ take: 'hit_body_s', hit: [8, 15, 40] }, { take: 'hit_rib', hit: [6, 14, 48] }], hitMid2: [{ take: 'hit_stomach', hit: [7, 14, 42] }, { take: 'hit_body_u', hit: [9, 17, 45] }], hitLow: [{ take: 'hit_side', hit: [6, 14, 48] }], hitUp: [{ take: 'hit_upper', hit: [5, 11, 50] }],
  float: { take: 'fall_fly', keys: [[0, 6], [25, 13], [50, 18], [100, 27]], how: 'low', go: true, drag: 1, tip: [[0, 0], [30, -4], [60, -20], [100, -40]] }, floatDown: { take: 'fall_down', keys: [[0, 18], [45, 29], [100, 36]], how: 'low', go: true, drag: .6 }, floatSpin: { take: 'fall_flip', keys: [[0, 15], [50, 27], [100, 36]], how: 'low', go: true, drag: .6 }, floatTrip: { take: 'fall_sweep', keys: [[0, 25], [50, 33], [100, 42]], how: 'low', go: true, drag: .8, tip: [[0, 0], [50, -6], [100, -16]] },
  wall: { take: 'hit_upper_big', keys: [[0, 9], [6, 14], [16, 18]], go: true }, down: { take: 'fall_fly', keys: [[0, 28], [16, 38], [40, 50], [70, 60]], how: 'low', go: true }, downFront: { take: 'fall_flip', keys: [[0, 37], [20, 42], [60, 52]], how: 'low', go: true }, rise: { take: 'up_kip', keys: [[0, 13], [16, 30], [34, 50]], go: true },
  daze: { take: 'stunned', loop: true }, held: { take: 'stunned', loop: true }, cinema: { take: 'idle_box', loop: true },
}
export const SCORE = {
  sable: {
    ...BOTH, idle: { take: 'idle_bounce', loop: true }, walkF: { ...BOTH.walkF, narrow: .88 }, walkB: { ...BOTH.walkB, narrow: .9 },
    hop: { take: 'jump_place', keys: [[0, 24], [30, 31], [66, 33], [100, 44]], how: 'air', drag: .4, tip: [[0, 0], [10, -24], [72, -322], [88, -358], [100, -360]] },          // off the one she has just kicked, over backwards
    crouchIdle: { take: 'idle_bounce', loop: true, low: DEEP.sable }, guardLow: { ...GUARD, low: DEEP.sable }, hitCrouch: [{ take: 'hit_head_s1', hit: [3, 8, 32], low: DEEP.sable }, { take: 'hit_body_u', hit: [12, 17, 45], low: { ...DEEP.sable, top: 1.02, tilt: 4, bow: 0 } }],
    A: { take: 'jab', keys: [[0, 6], [5, 12], [8, 13], [16, 21]], strikes: ['LeftHand', 'LeftForeArm'] }, B: { take: 'side_mma', keys: [[0, 7], [8, 18], [11, 20], [28, 34]], strikes: ['LeftFoot', 'LeftLeg'] }, C: { take: 'kick_round', keys: [[0, 6], [14, 22], [17, 24], [41, 44]], strikes: ['RightFoot', 'RightLeg'] },
    dA: { take: 'kick_low', keys: [[0, 9], [5, 17], [8, 19], [17, 26]], low: { ...DEEP.sable, top: 1.16, tilt: 10, bow: 14, back: .1 }, strikes: ['RightFoot', 'RightLeg'] }, dB: { take: 'sweep_front', keys: [[0, 14], [9, 25.6], [12, 26.7], [31, 42]], go: 'home', strikes: ['RightFoot', 'RightLeg'] }, dC: { take: 'snap_lead', keys: [[0, 17], [9, 29], [13, 32], [38, 46]], strikes: ['LeftFoot', 'LeftLeg'] },
    // the first five pictures of her flying kick are a knee driven forward: the leg opens only after them. She has no take called flying_knee, that one is his
    jA: { take: 'flying_kick', go: true, keys: [[0, 0], [5, 4.5], [11, 5.6], [30, 8]], how: 'air', strikes: ['LeftLeg', 'LeftUpLeg'] }, jB: { take: 'flying_kick', go: true, keys: [[0, 6], [7, 13], [14, 15], [34, 21]], how: 'air', strikes: ['LeftFoot', 'LeftLeg'] }, jC: { take: 'flip_kick_f', go: true, keys: [[0, 28], [11, 38], [16, 41], [40, 46]], how: 'air', strikes: ['RightFoot', 'RightLeg'] },
    S: { take: 'throw', keys: [[0, 13], [14, 26], [20, 30], [38, 44]] }, fS: { take: 'hurricane', go: true, keys: [[0, 0], [10, 12.7], [12, 14.3], [17, 26.4], [19, 28], [24, 40.2], [28, 42.4], [34, 52], [47, 55]], how: 'air', rise: [[0, 0], [8, .20], [17, .33], [25, .31], [36, .14], [47, 0]], strikes: ['LeftFoot', 'LeftLeg', 'RightFoot', 'RightLeg'] }, dS: { take: 'flip_kick', go: 'home', keys: [[0, 12], [5, 20], [11, 26], [17, 30], [34, 42], [54, 50]], how: 'air', strikes: ['RightFoot', 'RightLeg', 'LeftFoot', 'LeftLeg'] },
    jS: { take: 'flying_kick', go: true, keys: [[0, 7], [9, 13], [40, 14]], how: 'air', tilt: 32, strikes: ['LeftFoot', 'LeftLeg'] }, T: { take: 'spin_back', go: true, keys: [[0, 30], [12, 55], [20, 57], [50, 74], [74, 90]], strikes: ['RightFoot', 'RightLeg'] }, G: { take: 'a_shoulder', keys: [[0, 6], [6, 17], [34, 30]], go: true },
  },
  mako: {
    ...BOTH, idle: { take: 'idle_mma', loop: true }, walkF: { ...BOTH.walkF, narrow: .70 }, walkB: { ...BOTH.walkB, narrow: .78 },
    crouchIdle: { take: 'idle_mma', loop: true, low: DEEP.mako }, guardLow: { ...GUARD, low: DEEP.mako }, hitCrouch: [{ take: 'hit_head_s1', hit: [3, 8, 32], low: DEEP.mako }, { take: 'hit_body_u', hit: [12, 17, 45], low: { ...DEEP.mako, top: 1.24, tilt: 4, bow: 0 } }],
    A: { take: 'jab', keys: [[0, 9], [7, 16], [9, 17], [21, 26]], strikes: ['LeftHand', 'LeftForeArm'] }, B: { take: 'cross2', keys: [[0, 21], [12, 33], [15, 35], [33, 48]], strikes: ['RightHand', 'RightForeArm'] }, C: { take: 'bash', keys: [[0, 28], [20, 47], [23, 49], [48, 72]], strikes: ['RightHand', 'RightForeArm'] },
    dA: { take: 'kick_low', keys: [[0, 9], [7, 17], [9, 19], [22, 30]], low: { ...DEEP.mako, top: 1.40, tilt: 10, bow: 14, back: .1 }, strikes: ['RightFoot', 'RightLeg'] }, dB: { take: 'sweep_360b', keys: [[0, 17], [13, 30], [16, 33], [37, 52]], strikes: ['RightFoot', 'RightLeg'] }, dC: { take: 'uppercut', keys: [[0, 6], [14, 14], [18, 18], [46, 36]], strikes: ['LeftHand', 'LeftForeArm', 'RightHand', 'RightForeArm'] },
    jA: { take: 'flying_knee', go: true, keys: [[0, 17], [7, 25], [13, 28], [34, 40]], how: 'air', strikes: ['RightLeg', 'RightUpLeg'] }, jB: { take: 'flying_kick', go: true, keys: [[0, 5], [10, 12], [16, 14], [38, 21]], how: 'air', strikes: ['LeftFoot', 'LeftLeg'] }, jC: { take: 'flying_knee', go: true, keys: [[0, 34], [13, 45], [60, 48]], how: 'air', strikes: ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'] },
    S: { take: 'combo_quad', keys: [[0, 5], [18, 14], [23, 22], [28, 29], [33, 36], [58, 58]], strikes: ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'] }, fS: { take: 'thrust_rear', keys: [[0, 13], [12, 29], [27, 32], [50, 54]], strikes: ['RightFoot', 'RightLeg'] }, dS: { take: 'ground_blast', keys: [[0, 23], [19, 43], [30, 48], [52, 66]], strikes: ['LeftHand', 'RightHand'] },
    jS: { take: 'flying_knee', go: true, keys: [[0, 34], [11, 44], [40, 47]], how: 'air', tilt: 12, strikes: ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'] }, T: { take: 'right_hook', keys: [[0, 0], [13, 9], [24, 12], [82, 33]], strikes: ['RightHand', 'RightForeArm'] }, G: { take: 'grab_slam', keys: [[0, 17], [8, 27], [42, 48]] },
  },
}
