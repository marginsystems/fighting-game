const SIDED: Record<string, string> = {
  collar: 'Shoulder',
  arm: 'Arm',
  fore: 'ForeArm',
  hand: 'Hand',
  thigh: 'UpLeg',
  shin: 'Leg',
  foot: 'Foot',
  toe: 'ToeBase',
}
const NAMES: Record<string, string> = {
  root: 'Hips',
  waist: 'Spine',
  spine: 'Spine1',
  chest: 'Spine2',
  neck: 'Neck',
  head: 'Head',
}
export const jointOf = (bone: string): string => {
  if (NAMES[bone]) return NAMES[bone]
  const s = bone.endsWith('R') ? 'Right' : 'Left',
    stem = bone.slice(0, -1)
  if (SIDED[stem]) return s + SIDED[stem]
  const f = /^(thumb|index|middle|ring|pinky)(\d)$/.exec(stem)
  return f ? `${s}Hand${f[1][0].toUpperCase()}${f[1].slice(1)}${f[2]}` : bone
}
