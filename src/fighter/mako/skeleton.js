// Mako: 1.96 m, 118 kg.
import { human } from '../skeleton.js'
// Made by tools/anim/pack.py from the pack body: metres at real size, right side. size: real size over pack size. sole: thickness of the sole under the bare foot.
export const skeleton = human({
  size: 1.08283, sole: 0.022, root: 1.0277, ankle: 0.0937,
  waist: [.0391, .1331, 0], spine: [.0117, .1146, 0], chest: [.0032, .1441, 0], neck: [-.0523, .227, 0], head: [.026, .0859, 0],
  collar: [.0288, .1997, .034], shoulder: [-.1071, -.0431, .1956], arm: 0.2719, fore: 0.2638,
  hip: [.0076, .0239, .1238], thigh: 0.4643, shin: 0.4968, toe: [.154, -.0772, 0],
  hand: { thumb: [[.0445, -.0366, -.0298], [.0163, -.0337, -.0208], [.0146, -.0302, -.0187]], index: [[.044, -.1271, -.0078], [-.0005, -.0353, -.0013], [-.0005, -.0302, -.0012]], middle: [[.0164, -.125, -.0051], [-.001, -.0406, -.0016], [-.0006, -.0326, -.0012]], ring: [[-.0134, -.1185, -.0051], [.0002, -.039, -.0015], [.0003, -.0306, -.0012]], pinky: [[-.0375, -.1067, -.0065], [-.0011, -.0342, -.0013], [-.001, -.0297, -.0011]] },
})
