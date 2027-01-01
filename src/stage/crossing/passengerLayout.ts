import { openCrowd, openMeshes, type CrowdFile, type MeshFile } from '../people.ts'

interface PassengerLayout {
  meta: CrowdFile
  detail: MeshFile
}
export function passengerLayout(file: ArrayBuffer, near: ArrayBuffer | null): PassengerLayout {
  const meta = openCrowd(file)
  const detail = near ? openMeshes(near) : meta
  if (
    meta.types.length < 5 ||
    !meta.bones.includes('Head') ||
    !meta.bones.includes('spine_02') ||
    meta.types.length !== detail.types.length
  )
    throw Error('Invalid passenger skeleton')
  if (meta.types.some((t, i) => t.name !== detail.types[i].name)) throw Error('Passenger binding mismatch')
  return { meta, detail }
}
