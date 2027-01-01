import { Vector3, type Matrix4 } from 'three'

export function chainAxis(
  x: number,
  y: number,
): (matrix: Matrix4, index: number, dx: number, dy: number, dz: number) => number {
  const X = new Vector3(),
    Y = new Vector3(),
    Z = new Vector3(),
    P = new Vector3(),
    V = new Vector3(x, y, 1)
  return (matrix, index, dx, dy, dz): number => {
    X.set(dx, dy, dz)
    const length = X.length() || 1
    X.divideScalar(length)
    Z.crossVectors(X, V).normalize()
    Y.crossVectors(Z, X)
    if (index % 2) {
      P.copy(Y)
      Y.copy(Z)
      Z.copy(P).negate()
    }
    matrix.makeBasis(X, Y, Z)
    return length
  }
}
