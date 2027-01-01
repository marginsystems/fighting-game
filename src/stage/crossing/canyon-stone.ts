import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'

export type Random = () => number
export const tau = 2 * Math.PI
export const tile = 18.3
export const bevel = (n: number, power: number): number => Math.sign(n) * Math.abs(n) ** power

export class Stone {
  private readonly vertices: number[] = []
  private readonly colour: number[] = []
  private readonly uv: number[] = []
  private readonly triangles: number[] = []
  private readonly seams: number[] = []

  point(x: number, y: number, z: number, value: number, ochre: number, u: number, v: number): void {
    this.vertices.push(x, y, z)
    this.colour.push(value * 1.24, value * (0.67 + 0.36 * ochre), value * (0.54 + 0.5 * ochre))
    this.uv.push(u, v)
  }

  ring(sides: number, start: boolean): void {
    const end = this.vertices.length / 3 - 1
    this.seams.push(end - sides, end)
    if (start) return
    for (let i = end - sides; i < end; i++) {
      const previous = i - sides - 1
      this.triangles.push(previous, i, i + 1, previous, i + 1, previous + 1)
    }
  }

  cap(sides: number): void {
    const centre = this.vertices.length / 3 - 1
    for (let i = centre - sides - 1; i < centre - 1; i++) this.triangles.push(i, centre, i + 1)
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setIndex(this.triangles)
    geometry.setAttribute('position', new Float32BufferAttribute(this.vertices, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.computeVertexNormals()
    const normal = geometry.getAttribute('normal')
    const a = new Vector3()
    const b = new Vector3()
    for (let i = 0; i < this.seams.length; i += 2) {
      const first = this.seams[i]
      const last = this.seams[i + 1]
      a.fromBufferAttribute(normal, first).add(b.fromBufferAttribute(normal, last)).normalize()
      normal.setXYZ(first, a.x, a.y, a.z)
      normal.setXYZ(last, a.x, a.y, a.z)
    }
    return geometry
  }
}
