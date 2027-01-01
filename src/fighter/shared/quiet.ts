// @ts-nocheck
export function quiet(o, ink = true) {
  const before = o.onBeforeRender,
    after = o.onAfterRender
  let kept = -1
  o.onBeforeRender = (...x) => {
    if (x[4].uniforms?.tWas || (ink && x[4].name === 'ink')) {
      kept = x[3].drawRange.count
      x[3].drawRange.count = 0
    } else before.apply(o, x)
  }
  o.onAfterRender = (...x) => {
    if (kept >= 0) {
      x[3].drawRange.count = kept
      kept = -1
    } else after.apply(o, x)
  }
  return o
}
