// @ts-nocheck
export function walkDistance(h, f, x, df) {
  const last = h.seen === false ? null : h.walkX
  h.walkX = f.state === 'walk' || f.state === 'idle' ? x : null
  if (df <= 0 || f.state !== 'walk') return 0
  return Math.abs(x - (last ?? f.prevX))
}
