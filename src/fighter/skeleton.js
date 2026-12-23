// The bones every fighter has. Written for the right side; the left side is its mirror.
// Bone space: +x is the front, +y up, +z the character's own right. Limbs hang along -y in the rest pose. Metres.
const THUMB = [-.8128834, -.5824266, 0, -.3918946, .546961, .7397651, -.4308588, .6013427, -.6728653]

export function human({ root, waist, chest, neck, head, shoulder, arm, fore, hand = 1, hip, thigh, shin, toe }) {
  const b = (name, parent, at, rest = null) => ({ name, parent, at, rest }), h = (x, y, z) => [x * hand, y * hand, z * hand], out = [
    b('root', null, [0, root, 0]), b('waist', 'root', waist), b('chest', 'waist', chest), b('neck', 'chest', neck), b('head', 'neck', head),
    b('armR', 'chest', shoulder), b('foreR', 'armR', [0, -arm, 0]), b('handR', 'foreR', [0, -fore, 0]),
    b('thumb1R', 'handR', h(.0252, -.0380, -.0037), THUMB), b('thumb2R', 'thumb1R', h(0, -.0322, 0)), b('thumb3R', 'thumb2R', h(0, -.0374, 0)),
    b('index1R', 'handR', h(.0272, -.1067, -.0107)), b('index2R', 'index1R', h(0, -.0281, 0)), b('index3R', 'index2R', h(0, -.0251, 0)),
    b('middle1R', 'handR', h(0, -.1057, -.0095)), b('middle2R', 'middle1R', h(0, -.0371, 0)), b('middle3R', 'middle2R', h(0, -.0303, 0)),
    b('ring1R', 'handR', h(-.0199, -.1000, -.0082)), b('ring2R', 'ring1R', h(0, -.0322, 0)), b('ring3R', 'ring2R', h(0, -.0272, 0)),
    b('pinky1R', 'handR', h(-.0387, -.0899, -.0107)), b('pinky2R', 'pinky1R', h(0, -.0234, 0)), b('pinky3R', 'pinky2R', h(0, -.0170, 0)),
    b('thighR', 'root', hip), b('shinR', 'thighR', [0, -thigh, 0]), b('footR', 'shinR', [0, -shin, 0]), b('toeR', 'footR', toe),
  ]
  const flip = (s) => (s && s.endsWith('R') ? s.slice(0, -1) + 'L' : s)
  for (const r of out.filter((x) => x.name.endsWith('R'))) { const m = r.rest; out.push(b(flip(r.name), flip(r.parent), [r.at[0], r.at[1], -r.at[2]], m && [m[0], m[1], -m[2], m[3], m[4], -m[5], -m[6], -m[7], m[8]])) }
  const index = new Map(out.map((x, i) => [x.name, i])); for (const x of out) x.up = x.parent ? index.get(x.parent) : -1
  return { bones: out, index }
}
