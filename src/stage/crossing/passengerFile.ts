export const LAYOUT = {
  pos: [2, 3],
  nor: [1, 4],
  uv: [2, 2],
  joints: [1, 4],
  weights: [1, 4],
  extra: [1, 2],
  index: [2, 1],
  moved: [2, 1],
  morph: [1, 3],
} as const
export const UV_STEPS = 8191
export type Stream = keyof typeof LAYOUT

export async function inflate(file: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(file, 0, Math.min(2, file.byteLength))
  if (head[0] !== 0x1f || head[1] !== 0x8b) return file
  const stream = new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

export function unfold(file: ArrayBuffer, at: number, rows: number, stream: Stream): ArrayBuffer {
  const [size, width] = LAYOUT[stream]
  const stride = size * width
  const src = new Uint8Array(file, at, rows * stride)
  const out = new ArrayBuffer(rows * stride)
  const dst = new Uint8Array(out)
  for (let p = 0; p < stride; p++) for (let i = 0; i < rows; i++) dst[i * stride + p] = src[p * rows + i]
  const v = size === 2 ? new Uint16Array(out) : dst
  if (stream === 'index') {
    let next = 0
    for (let i = 0; i < v.length; i++) {
      v[i] = next - v[i]
      if (v[i] >= next) next = v[i] + 1
    }
  } else for (let i = width; i < v.length; i++) v[i] += v[i - width]
  return out
}

export function tangents(position: Float32Array, normal: Int8Array, uv: Uint16Array, index: Uint16Array): Int8Array {
  const n = position.length / 3
  const out = new Int8Array(n * 4)
  const T = new Float32Array(n * 3),
    B = new Float32Array(n * 3)
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f],
      b = index[f + 1],
      c = index[f + 2]
    const e1x = position[b * 3] - position[a * 3],
      e1y = position[b * 3 + 1] - position[a * 3 + 1],
      e1z = position[b * 3 + 2] - position[a * 3 + 2]
    const e2x = position[c * 3] - position[a * 3],
      e2y = position[c * 3 + 1] - position[a * 3 + 1],
      e2z = position[c * 3 + 2] - position[a * 3 + 2]
    const u1 = (uv[b * 2] - uv[a * 2]) / UV_STEPS,
      v1 = (uv[b * 2 + 1] - uv[a * 2 + 1]) / UV_STEPS,
      u2 = (uv[c * 2] - uv[a * 2]) / UV_STEPS,
      v2 = (uv[c * 2 + 1] - uv[a * 2 + 1]) / UV_STEPS
    let r = u1 * v2 - u2 * v1
    if (Math.abs(r) < 1e-12) r = 1e-12
    const tx = (e1x * v2 - e2x * v1) / r,
      ty = (e1y * v2 - e2y * v1) / r,
      tz = (e1z * v2 - e2z * v1) / r
    const bx = (e2x * u1 - e1x * u2) / r,
      by = (e2y * u1 - e1y * u2) / r,
      bz = (e2z * u1 - e1z * u2) / r
    for (let k = 0; k < 3; k++) {
      const i = index[f + k] * 3
      T[i] += tx
      T[i + 1] += ty
      T[i + 2] += tz
      B[i] += bx
      B[i + 1] += by
      B[i + 2] += bz
    }
  }
  for (let i = 0; i < n; i++) {
    const nx = normal[i * 4] / 127,
      ny = normal[i * 4 + 1] / 127,
      nz = normal[i * 4 + 2] / 127
    let x = T[i * 3],
      y = T[i * 3 + 1],
      z = T[i * 3 + 2]
    const d = x * nx + y * ny + z * nz
    x -= nx * d
    y -= ny * d
    z -= nz * d
    let l = Math.hypot(x, y, z)
    if (l < 1e-10) {
      x = ny * 0.3 - nz * 0.9
      y = nz * 0.3 - nx * 0.3
      z = nx * 0.9 - ny * 0.3
      l = Math.hypot(x, y, z) || 1
    }
    x /= l
    y /= l
    z /= l
    const cx = ny * z - nz * y,
      cy = nz * x - nx * z,
      cz = nx * y - ny * x
    out[i * 4] = Math.round(x * 127)
    out[i * 4 + 1] = Math.round(y * 127)
    out[i * 4 + 2] = Math.round(z * 127)
    const along = cx * B[i * 3] + cy * B[i * 3 + 1] + cz * B[i * 3 + 2]
    out[i * 4 + 3] = (normal[i * 4 + 3] === 4 ? along : -along) < 0 ? -127 : 127
  }
  return out
}
