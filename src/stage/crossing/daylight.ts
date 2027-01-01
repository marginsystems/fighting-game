import type { Post } from '../../view/post.ts'
import type { Stage, Lights } from '../options.ts'
import * as T from 'three'
import { SUN } from './sun.ts'

interface Daylight {
  lights: Lights
  update(hot: number, cool: number, rim: number): void
}
export function daylight(group: T.Group, low: boolean): Daylight {
  const key = new T.DirectionalLight(0xffe2bc)
  key.castShadow = true
  key.shadow.mapSize.setScalar(low ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5.8, bottom: -5.8, near: 1, far: 29 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00023
  key.shadow.normalBias = 0.006
  const moon = new T.DirectionalLight(0xb3d9ff)
  moon.userData.back = true
  moon.position.set(4, 3, -8)
  const door = new T.DirectionalLight(0xffc482)
  door.position.set(-4, 4, -7)
  const pour = new T.SpotLight(0xffebce, 1, 0, 1.06, 0.81, 0)
  pour.position.set(1.6, 3.1, 3.2)
  pour.target.position.set(0, 0.88, 0)
  const lights = { key, moon, door, pour }
  for (const l of Object.values(lights)) group.add(l, l.target)
  return {
    lights,
    update(hot: number, cool: number, rim: number) {
      key.target.position.set(0, 0.87, 0)
      key.position
        .set(...SUN)
        .multiplyScalar(14)
        .add(key.target.position)
      key.intensity = 5.65 * hot
      moon.intensity = 0.63 * cool * rim
      door.intensity = 1.17 * hot * rim
      pour.intensity = 0.55 * cool
    },
  }
}

export function focusPull(low: boolean) {
  let lens: Post['lens'] | undefined
  return (stage: Stage): void => {
    const world = globalThis.window?.world
    if (low || !world || world.stage !== stage || !world.post?.high) return
    const post = world.post
    if (lens !== post.lens) {
      lens = post.lens
      lens.open = 1.65
      post.u.uGlow.value = 0.46
      post.behind.y = 0.13
      post.behind.z = 0.035
    }
    if (lens.open === 1.65 && post.behind.x > 0) lens.focus = post.behind.x + 0.12
  }
}
