import * as T from 'three'
import { instances } from '../frame.ts'
import { pictureBank, type PictureBank } from '../pictures.ts'
import { sunWay } from './sun.ts'
import type { CabinUniforms } from './cabinLight.ts'
import { CAST, passengerRig } from './passengerRig.ts'
import type { BodyMesh, PassengerRig } from './passengerRig.ts'
import { passengerLight, shapeTexture } from './passengerLight.ts'
import type { Shared, Skin } from './passengerLight.ts'
import { inflate } from './passengerFile.ts'
import { seating } from './seating.ts'
import type { Traveller } from './seating.ts'
import { passengerMotion } from './passengerMotion.ts'

const base = import.meta.env?.BASE_URL || './'
const root = base + 'crossing/'

interface PassengerFiles {
  rig: PassengerRig
  skins: Skin[]
  strands: T.Texture
  low: boolean
}

async function read(name: string) {
  const res = await fetch(root + name)
  if (!res.ok) throw Error('Passenger asset unavailable ' + name)
  return res.arrayBuffer()
}

export async function loadPassengers(low: boolean, bank?: PictureBank): Promise<PassengerFiles> {
  const own = bank ?? pictureBank(null, low)
  const tail = low ? '-s' : ''
  const picture = (name: string, srgb = false) =>
    own.load(root + name + tail + '.webp', { srgb, wrap: false, aniso: 8, flip: false })
  const [files, skins, strands] = await Promise.all([
    Promise.all(CAST.map(async (c) => inflate(await read(`rider-${c}${tail}.bin`)))),
    Promise.all(
      CAST.map(async (c) => {
        const [colour, relief, finish] = await Promise.all([
          picture(`rider-${c}`, true),
          picture(`rider-${c}-n`),
          picture(`rider-${c}-orm`),
        ])
        return { colour, relief, finish }
      }),
    ),
    picture('rider-strands'),
  ])
  return { rig: passengerRig(files), skins, strands, low }
}

function geometry(m: BodyMesh) {
  const g = new T.BufferGeometry()
  g.setIndex(new T.BufferAttribute(m.index, 1))
  g.setAttribute('position', new T.BufferAttribute(m.position, 3))
  g.setAttribute('facing', new T.BufferAttribute(m.normal, 4, true))
  g.setAttribute('along', new T.BufferAttribute(m.tangent, 4, true))
  g.setAttribute('uv', new T.BufferAttribute(m.uv, 2, true))
  g.setAttribute('bones', new T.BufferAttribute(m.joints, 4))
  g.setAttribute('weights', new T.BufferAttribute(m.weights, 4, true))
  g.setAttribute('extra', new T.BufferAttribute(m.extra, 4, true))
  g.setAttribute('slot', new T.BufferAttribute(m.slot, 1))
  return g
}

export function reach(x: number, z: number, into: T.Sphere): T.Sphere {
  const throwX = (-sunWay.x / sunWay.z) * 0.5
  into.center.set(x + throwX, 1.4, z)
  into.radius = 0.9 + Math.abs(throwX)
  return into
}

interface Batch {
  seats: Traveller[]
  rows: T.InstancedBufferAttribute
  parts: T.InstancedBufferGeometry[]
  meshes: T.Mesh[]
  count: number
}

interface Passengers {
  update(dt: number, focus: number, height: number): void
  startle(x: number, power: number): void
  reset: () => void
  dispose(): void
}

export function passengers(
  train: T.Group,
  renderer: T.WebGLRenderer,
  { rig, skins, strands, low }: PassengerFiles,
  cabin: CabinUniforms,
): Passengers {
  const seats = seating(rig)
  const group = new T.Group()
  group.name = 'Sunwake passengers'
  train.add(group)
  const motion = passengerMotion(rig, seats)
  const shared: Shared = {
    poses: { value: motion.texture },
    strands: { value: strands },
    extraAt: { value: rig.count * 4 },
    origin: { value: new T.Vector3() },
  }
  const casters = new T.Scene()
  const owned: { dispose(): void }[] = [motion.texture, strands]
  const batches: Batch[] = []
  const part = (g: T.InstancedBufferGeometry, mat: T.Material, name: string, into: T.Object3D, order = 0) => {
    const mesh = new T.Mesh(g, mat)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.renderOrder = order
    into.add(mesh)
    owned.push(g, mat)
    return mesh
  }
  for (const [type, model] of rig.models.entries()) {
    const mine = seats.filter((p) => p.type === type)
    const skin = skins[type]
    owned.push(skin.colour, skin.relief, skin.finish)
    if (!mine.length) continue
    const shapes = shapeTexture(model)
    owned.push(shapes)
    const looks = passengerLight(model, skin, shapes, shared, cabin, low)
    const whole = geometry(model.mesh)
    const rows = new T.InstancedBufferAttribute(new Float32Array(mine.map((p) => p.index)), 1)
    rows.setUsage(T.DynamicDrawUsage)
    const make = () => {
      const g = instances(whole)
      g.setAttribute('row', rows)
      g.instanceCount = 1
      return g
    }
    const body = make(),
      veil = make()
    veil.setDrawRange(model.mesh.solid * 3, model.mesh.index.length - model.mesh.solid * 3)
    const solid = part(body, looks.solid, 'Travellers ' + model.name, group)
    const hair = part(veil, looks.veil, 'Travellers ' + model.name + ' hair', group, -2)
    const cast = part(body, looks.cast, 'Shade ' + model.name, casters)
    batches.push({ seats: mine, rows, parts: [body, veil], meshes: [solid, hair, cast], count: -1 })
  }

  const size = low ? new T.Vector2(1024, 512) : new T.Vector2(4096, 1024)
  const shade = new T.WebGLRenderTarget(size.x, size.y, {
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    generateMipmaps: false,
    depthBuffer: true,
  })
  cabin.cabinShade.value = shade.texture
  owned.push(shade)
  const eye = new T.OrthographicCamera()
  const view = new T.Frustum(),
    m4 = new T.Matrix4(),
    ball = new T.Sphere(new T.Vector3(), 0.75),
    box = new T.Box3(),
    corner = new T.Vector3(),
    kept = new T.Color(),
    mid = new T.Vector3()

  function fit(from: number, to: number) {
    mid.set((from + to) / 2, 1.4, 0.8)
    eye.position.copy(mid).addScaledVector(sunWay, 10)
    eye.up.set(0, 1, 0)
    eye.lookAt(mid)
    eye.updateMatrixWorld()
    box.makeEmpty()
    for (const x of [from, to])
      for (const y of [0.8, 2.05])
        for (const z of [0.3, 1.3]) box.expandByPoint(corner.set(x, y, z).applyMatrix4(eye.matrixWorldInverse))
    const texel = Math.max(box.max.x - box.min.x, 2.5) / size.x
    eye.left = (box.min.x + box.max.x - texel * size.x) / 2
    eye.right = eye.left + texel * size.x
    eye.bottom = box.min.y
    eye.top = box.max.y
    eye.near = -box.max.z - 0.5
    eye.far = -box.min.z + 3
    eye.updateProjectionMatrix()
    cabin.cabinShadeAt.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    const spread = 0.0016 / texel
    cabin.cabinShadeTexel.value.set(spread / size.x, 0.0016 / (eye.top - eye.bottom), 0.004 / (eye.far - eye.near), 1)
  }

  function draw(camera: T.Camera) {
    train.updateWorldMatrix(true, false)
    const o = shared.origin.value.setFromMatrixPosition(train.matrixWorld)
    cabin.cabinTail.value = o.x
    view.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let from = Infinity,
      to = -Infinity
    for (const b of batches) {
      let n = 0
      let changed = false
      for (const p of b.seats) {
        if (Math.abs(p.x + o.x) >= 24) continue
        if (!view.intersectsSphere(reach(p.x + o.x, p.z + o.z, ball))) continue
        if (b.rows.getX(n) !== p.index) {
          b.rows.setX(n, p.index)
          changed = true
        }
        n++
        from = Math.min(from, p.x - 0.7)
        to = Math.max(to, p.x + 0.7)
      }
      if (changed || n !== b.count) {
        if (changed) b.rows.needsUpdate = true
        b.count = n
        for (const g of b.parts) g.instanceCount = n
        for (const m of b.meshes) m.visible = n > 0
      }
    }
    if (from > to) {
      cabin.cabinShadeAt.value.makeScale(0, 0, 0).setPosition(0, 0, 9)
      return
    }
    fit(from, to)
    const was = renderer.getRenderTarget(),
      auto = renderer.autoClear,
      shadows = renderer.shadowMap.autoUpdate,
      alpha = renderer.getClearAlpha()
    renderer.getClearColor(kept)
    try {
      renderer.shadowMap.autoUpdate = false
      renderer.autoClear = false
      renderer.setRenderTarget(shade)
      renderer.setClearColor(0xffffff, 1)
      renderer.clear()
      renderer.render(casters, eye)
    } finally {
      renderer.setRenderTarget(was)
      renderer.setClearColor(kept, alpha)
      renderer.autoClear = auto
      renderer.shadowMap.autoUpdate = shadows
    }
  }

  const hook = new T.Mesh(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)),
    new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }),
  )
  hook.name = 'Passenger shade'
  hook.frustumCulled = false
  hook.renderOrder = -1000
  hook.onBeforeRender = (_r, _s, camera) => draw(camera)
  group.add(hook)

  return {
    update(dt, focus, height) {
      motion.update(dt, train.position.x, focus, height)
      cabin.cabinTail.value = train.position.x
      group.visible = seats.some((p) => Math.abs(p.x + train.position.x) < 24)
    },
    startle(x, power) {
      motion.startle(train.position.x, x, power)
    },
    reset: motion.reset,
    dispose() {
      for (const o of owned) o.dispose()
    },
  }
}
