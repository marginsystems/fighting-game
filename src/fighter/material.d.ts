import 'three'

declare module 'three' {
  interface MeshStandardMaterial {
    defines: Record<string, string | number | boolean>
  }
}
