import * as T from 'three'

export function streamers(group: T.Group, low: boolean) {
  const n = low ? 12 : 28
  const cloth = new T.MeshStandardMaterial({ color: 0x9f2c12, roughness: 0.91, side: T.DoubleSide, vertexColors: true })
  const tails: {
    p: T.BufferAttribute | T.InterleavedBufferAttribute
    uv: T.BufferAttribute | T.InterleavedBufferAttribute
    g: T.PlaneGeometry
    len: number
    phase: number
    k: number
  }[] = []
  for (const i of [-1, 2]) {
    for (const k of [0, 1]) {
      const g = new T.PlaneGeometry(1, 1, n, 3)
      const uv = g.attributes.uv,
        p = g.attributes.position
      const dye = new Float32Array(p.count * 3)
      for (let j = 0; j < p.count; j++) {
        const x = uv.getX(j),
          y = uv.getY(j)
        const value = 0.48 + 0.52 * y
        dye.set(x > 0.18 && x < 0.24 ? [1.95, 5.3, 6] : [value, value, value], 3 * j)
      }
      g.setAttribute('color', new T.BufferAttribute(dye, 3))
      const flag = new T.Mesh(g, cloth)
      flag.position.set(i * 1.56, i < 0 ? 0.32 : 0.25, -1.74)
      flag.frustumCulled = false
      group.add(flag)
      tails.push({ p, uv, g, len: (i < 0 ? 0.47 : 0.64) * (k ? 0.68 : 1), phase: i * 5.12 + k * 2.02, k })
    }
  }
  return (t: number, wind: number, speed: number, wake: number): void => {
    const pull = 0.5 * wind + 0.5 * speed
    for (const { p, uv, g, len, phase, k } of tails) {
      for (let j = 0; j < p.count; j++) {
        const u = uv.getX(j),
          v = uv.getY(j) - 0.5
        const angle = phase + u * 10 - t * 18
        const width = 0.063 * (1 - u ** 3 * 0.48) * v
        const length = len * (u + Math.sin(v * 10 + phase) * 0.029 * u ** 5)
        const flick = (0.014 + 0.032 * pull + 0.023 * wake) * u * Math.sin(angle)
        p.setXYZ(
          j,
          -length * (0.39 + 0.58 * pull),
          width + flick - u * (0.175 * (1 - pull) + k * 0.046),
          0.01 + u * 0.046 * (1 + Math.cos(angle * 0.63)) + 0.59 * width * Math.sin(angle),
        )
      }
      p.needsUpdate = true
      g.computeVertexNormals()
    }
  }
}
