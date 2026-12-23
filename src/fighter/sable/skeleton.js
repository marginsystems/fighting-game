// Sable: 1.74 m, 64 kg.
import { human } from '../skeleton.js'
// Made by tools/anim/pack.py from the pack body: metres at real size, right side. size: real size over pack size. sole: thickness of the sole under the bare foot.
export const skeleton = human({
  size: 0.98492, sole: 0.012, root: 0.9177, ankle: 0.0696,
  waist: [.0301, .1209, 0], spine: [.0126, .1079, 0], chest: [.0006, .1245, 0], neck: [-.0383, .1914, 0], head: [.0293, .0637, 0],
  collar: [.0174, .1378, .0289], shoulder: [-.0692, -.0122, .1205], arm: 0.2367, fore: 0.2455,
  hip: [-.006, .0121, .1097], thigh: 0.4037, shin: 0.4591, toe: [.1362, -.0551, 0],
  hand: { thumb: [[.0295, .0028, -.0098], [.0133, -.0279, -.017], [.0131, -.0278, -.0169]], index: [[.0357, -.0869, -.0041], [-.0003, -.0312, 0], [-.0004, -.0267, 0]], middle: [[.0105, -.085, -.0019], [-.0008, -.0359, 0], [-.0004, -.0289, 0]], ring: [[-.0136, -.0792, -.0022], [.0003, -.0345, 0], [.0003, -.0272, 0]], pinky: [[-.0335, -.0689, -.0037], [-.0009, -.0304, 0], [-.0009, -.0262, 0]] },
})
