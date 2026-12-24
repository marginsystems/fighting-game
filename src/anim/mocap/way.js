// Time and way of a take. curve: from steps of the rules to pictures of the take, round and never backwards. wayOf: how far the hips travel over the floor.
import { clamp } from '../../math.js'

// keys: [[step, picture], ...]. Monotone cubic, so the speed changes softly at every key
export function curve(keys) {
  const n = keys.length; if (n === 1) return () => keys[0][1]
  const h = [], d = [], m = []; for (let i = 0; i < n - 1; i++) { h[i] = keys[i + 1][0] - keys[i][0]; d[i] = (keys[i + 1][1] - keys[i][1]) / h[i] }
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])
  return (x) => { if (x <= keys[0][0]) return keys[0][1]; if (x >= keys[n - 1][0]) return keys[n - 1][1]; let i = 0; while (x > keys[i + 1][0]) i++; const u = (x - keys[i][0]) / h[i], v = u * u, w = v * u; return keys[i][1] * (2 * w - 3 * v + 1) + m[i] * h[i] * (w - 2 * v + u) + keys[i + 1][1] * (3 * v - 2 * w) + m[i + 1] * h[i] * (w - v) }
}

// path of the hips in a take, softened, so that small sway stays with the body and only the real way is taken out
function soft(p, n, k, wide) { const out = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let j = -wide * 2; j <= wide * 2; j++) { const a = clamp(i + j, 0, n - 1), w = Math.exp(-j * j / (2 * wide * wide)); s += p[a * 3 + k] * w; m += w } out[i] = s / m } return out }

/* at(picture): [forward, sideways] in metres that belong to the rules and not to the picture. A take that stays on the spot keeps all of its sway
   long: the whole way, steps: forward way per step of the rules, for the table of the rules
   go: true takes the whole way out, 'home' only what is left of it at the end: a lunge there and back stays with the body, and so do the feet on the floor */
export function wayOf(take, c) {
  const n = take.n, p = take.p
  if (c.loop) { const L = p[(n - 1) * 3] - p[0], Z = p[(n - 1) * 3 + 2] - p[2]; let x = 0, z = 0; for (let i = 0; i < n - 1; i++) { x += p[i * 3] - L * i / (n - 1); z += p[i * 3 + 2] - Z * i / (n - 1) } x /= n - 1; z /= n - 1; return { long: L, at: (f) => { const u = (((f % (n - 1)) + n - 1) % (n - 1)) / (n - 1); return [x + L * u, z + Z * u] }, steps: [] } }
  if (!c.go) return { long: 0, at: () => [0, 0], steps: [] }
  const wide = c.soft ?? 3, X = soft(p, n, 0, wide), Z = soft(p, n, 2, wide), get = (a, f) => { f = clamp(f, 0, n - 1); const i = Math.min(n - 2, Math.floor(f)); return a[i] + (a[i + 1] - a[i]) * (f - i) }
  if (c.go === 'home') { const a = c.map(0), b = c.map(c.end), run = (A) => { const s = get(A, a), l = get(A, b) - s; return (f) => s + l * clamp((f - a) / Math.max(1e-6, b - a), 0, 1) }, x = run(X), z = run(Z); return { long: 0, at: (f) => [x(f), z(f)], steps: [] } }
  const steps = []; for (let t = 0; t <= c.end; t++) steps.push(+(get(X, c.map(t)) - get(X, c.map(0))).toFixed(3))
  return { long: steps.at(-1), at: (f) => [get(X, f), get(Z, f)], steps }
}
