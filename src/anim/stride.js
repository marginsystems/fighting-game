// A picture can span several simulation ticks or only part of one. Count the
// ground actually covered between pictures, including the first step from rest.
export function walkDistance(h, f, x, df) {
  const last = h.seen === false ? null : h.walkX
  h.walkX = f.state === 'walk' || f.state === 'idle' ? x : null
  if (df <= 0 || f.state !== 'walk') return 0
  return Math.abs(x - (last ?? f.prevX))
}
