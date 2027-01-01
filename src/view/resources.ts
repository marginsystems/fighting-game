import type { Object3D } from 'three'
import { DataTexture, Material, Texture } from 'three'
import { isList, isRecord } from '../data.ts'

type Use = 'hall' | 'fighter' | 'arena'

export function pictures(groups: Object3D[], use: Use): Set<Texture> {
  const all = new Set<Texture>()
  function add(value: unknown) {
    if (!(value instanceof Texture) || value.isRenderTargetTexture) return
    if (use === 'hall' ? !(value instanceof DataTexture) : value.image && (use === 'fighter' || value.source.dataReady))
      all.add(value)
  }
  function read(m: unknown) {
    if (isList(m)) return m.forEach(read)
    if (!(m instanceof Material)) return
    Object.values(m).forEach(add)
    if (!('uniforms' in m) || !isRecord(m.uniforms)) return
    for (const u of Object.values(m.uniforms)) {
      if (!isRecord(u)) continue
      if (use === 'arena' && isList(u.value)) u.value.forEach(add)
      else add(u.value)
    }
  }
  for (const group of groups)
    group.traverse((object) => {
      if ('material' in object) read(object.material)
      if (use === 'arena') read(object.customDepthMaterial)
    })
  return all
}
