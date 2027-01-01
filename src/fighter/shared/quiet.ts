import type { Material, Object3D } from 'three'
function measuresMotion(material: Material): boolean {
  if (!('uniforms' in material)) return false
  const uniforms = material.uniforms
  return !!uniforms && typeof uniforms === 'object' && 'tWas' in uniforms && !!uniforms.tWas
}

export function quiet<T extends Pick<Object3D, 'onBeforeRender' | 'onAfterRender'>>(o: T, ink = true): T {
  const before = o.onBeforeRender,
    after = o.onAfterRender
  let kept = -1
  o.onBeforeRender = (...x) => {
    if (measuresMotion(x[4]) || (ink && x[4].name === 'ink')) {
      kept = x[3].drawRange.count
      x[3].drawRange.count = 0
    } else before.apply(o, x)
  }
  o.onAfterRender = (...x) => {
    if (kept >= 0) {
      x[3].drawRange.count = kept
      kept = -1
    } else after.apply(o, x)
  }
  return o
}
