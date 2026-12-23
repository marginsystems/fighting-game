// The bones every fighter has: one for every joint of the pack body (Quaternius). Written for the right side; the left side is its mirror.
// Bone space: +x is the front, +y up, +z the character's own right. Limbs hang along -y in the rest pose. Metres.
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']

export function human(d) {
  const b = (name, parent, at) => ({ name, parent, at }), out = [
    b('root', null, [0, d.root + d.sole, 0]), b('waist', 'root', d.waist), b('spine', 'waist', d.spine), b('chest', 'spine', d.chest), b('neck', 'chest', d.neck), b('head', 'neck', d.head),
    b('collarR', 'chest', d.collar), b('armR', 'collarR', d.shoulder), b('foreR', 'armR', [0, -d.arm, 0]), b('handR', 'foreR', [0, -d.fore, 0]),
    ...FINGERS.flatMap((f) => d.hand[f].map((at, i) => b(`${f}${i + 1}R`, i ? `${f}${i}R` : 'handR', at))),
    b('thighR', 'root', d.hip), b('shinR', 'thighR', [0, -d.thigh, 0]), b('footR', 'shinR', [0, -d.shin, 0]), b('toeR', 'footR', d.toe),
  ]
  const flip = (s) => (s && s.endsWith('R') ? s.slice(0, -1) + 'L' : s)
  for (const r of out.filter((x) => x.name.endsWith('R'))) out.push(b(flip(r.name), flip(r.parent), [r.at[0], r.at[1], -r.at[2]]))
  const index = new Map(out.map((x, i) => [x.name, i])); for (const x of out) x.up = x.parent ? index.get(x.parent) : -1
  // size: real size over pack size. ankle: height of the ankle when standing in shoes. sole: thickness of the sole under the bare foot
  return { bones: out, index, size: d.size, ankle: d.ankle + d.sole, sole: d.sole }
}
