export interface Boulder {
  points: Float32Array
  faces: Uint16Array
  height: number
}

export function boulders(file: ArrayBuffer, low: boolean): Boulder[] {
  const view = new DataView(file)
  const count = view.getUint32(0, true)
  if (count > 64) throw Error('Invalid boulder file')
  const all: Boulder[] = []
  let at = 4
  for (let i = 0; i < count; i++) {
    const n = view.getUint32(at, true),
      m = view.getUint32(at + 4, true)
    at += 8
    if (at + (n + m) * 6 > file.byteLength) throw Error('Incomplete boulder file')
    const raw = new Int16Array(file, at, n * 3)
    const faces = new Uint16Array(file, at + n * 6, m * 3)
    at += (n + m) * 6
    at += (4 - (at % 4)) % 4
    if (i % 2 !== (low ? 1 : 0)) continue
    const points = Float32Array.from(raw, (v) => v / 20000)
    let height = 0.01
    for (let k = 1; k < points.length; k += 3) height = Math.max(height, points[k])
    if (faces.some((f) => f >= n)) throw Error('Invalid boulder face')
    all.push({ points, faces, height })
  }
  return all
}
