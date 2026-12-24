// The pass that measures how far everything moved (view/motion.js) draws every mesh once more with a skin of its own.
// A mesh that bends in its own way would stand there in its resting pose, so it is left out. So it is in the black and white picture of a blow (cinema/index.js),
// where the soft shade on the floor would be a black slab. The pieces of a cut body belong into that picture: ink = false keeps them there.
export function quiet(o, ink = true) {
  const before = o.onBeforeRender, after = o.onAfterRender; let kept = -1
  o.onBeforeRender = (...x) => { if (x[4].uniforms?.tWas || (ink && x[4].name === 'ink')) { kept = x[3].drawRange.count; x[3].drawRange.count = 0 } else before.apply(o, x) }
  o.onAfterRender = (...x) => { if (kept >= 0) { x[3].drawRange.count = kept; kept = -1 } else after.apply(o, x) }
  return o
}
