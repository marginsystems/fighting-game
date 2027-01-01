export function distances(alpha: ArrayLike<number>, w: number, h: number, soft: number): Float32Array {
  const big = 1e20,
    out = new Float32Array(w * h),
    n = Math.max(w, h),
    f = new Float64Array(n),
    v = new Int32Array(n),
    z = new Float64Array(n + 1),
    a = new Float64Array(w * h),
    b = new Float64Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const c = alpha[i * 4 + 3] / 255
    a[i] = c >= 1 ? 0 : c <= 0 ? big : Math.max(0, 0.5 - c) ** 2
    b[i] = c >= 1 ? big : c <= 0 ? 0 : Math.max(0, c - 0.5) ** 2
  }
  const line = (g: Float64Array, at: number, step: number, len: number) => {
    for (let q = 0; q < len; q++) f[q] = g[at + q * step]
    let k = 0
    v[0] = 0
    z[0] = -big
    z[1] = big
    for (let q = 1; q < len; q++) {
      let s: number
      do {
        const r = v[k]
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2
      } while (s <= z[k] && --k > -1)
      k++
      v[k] = q
      z[k] = s
      z[k + 1] = big
    }
    k = 0
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++
      const r = v[k]
      g[at + q * step] = f[r] + (q - r) * (q - r)
    }
  }
  for (const g of [a, b]) {
    for (let x = 0; x < w; x++) line(g, x, w, h)
    for (let y = 0; y < h; y++) line(g, y * w, 1, w)
  }
  for (let i = 0; i < w * h; i++) out[i] = Math.sqrt(b[i]) - Math.sqrt(a[i])
  const even = new Float32Array(w * h),
    mix = (g: Float32Array, r: Float32Array, step: number, len: number, from: number) => {
      for (let i = 0; i < len; i++) {
        const k = from + i * step,
          l = i ? k - step : k,
          m = i < len - 1 ? k + step : k
        r[k] = (g[l] + 2 * g[k] + g[m]) / 4
      }
    }
  for (let n = 0; n < soft; n++) {
    for (let y = 0; y < h; y++) mix(out, even, 1, w, y * w)
    for (let x = 0; x < w; x++) mix(even, out, w, h, x)
  }
  return out
}
