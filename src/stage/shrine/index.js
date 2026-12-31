import * as THREE from 'three'
import { createLight } from '../light.js'
import { arrange } from '../order.js'
import { shade, sun } from './dapple.js'
import { loadGrove } from './scans.js'
import { forest } from './forest.js'
import { surfaces } from './surfaces.js'
import { createLife } from './life.js'
import { undergrowth } from './undergrowth.js'
import { offerings } from './offerings.js'
import { createMill } from './mill.js'

function sky(group, renderer, morning, gain) {
  const geometry = new THREE.SphereGeometry(76,48,24)
  const material = new THREE.ShaderMaterial({
    uniforms: { morning: { value: morning }, gain }, side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D morning;
      uniform float gain;
      void main() {
        vec3 n = normalize(ray);
        vec2 uv = vec2(.5 + atan(n.z,n.x)/6.2831853,.5 + asin(n.y)/3.14159265);
        vec3 c = texture2D(morning,uv).rgb;
        gl_FragColor = vec4(c*c*8.*gain,1.);
      }`,
  })
  const dome = new THREE.Mesh(geometry,material)
  dome.frustumCulled = false
  dome.renderOrder = 4
  const room = new THREE.Scene()
  let env
  function redraw() {
    const gen = new THREE.PMREMGenerator(renderer)
    const old = env, level = gain.value
    gain.value = 1
    room.add(dome)
    try {
      env = gen.fromScene(room,0,.1,100)
      if (old && group.parent?.environment === old.texture) group.parent.environment = env.texture
      old?.dispose()
    } finally {
      gain.value = level
      group.add(dome)
      gen.dispose()
    }
  }
  redraw()
  renderer.domElement.addEventListener('webglcontextrestored', redraw)
  return {
    get texture() { return env.texture },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextrestored', redraw)
      env.dispose()
    },
  }
}

const moods = {
  overcast: { gain: 1, sunlight: 0, cool: 1, rim: 1 },
  fight: { gain: 1, sunlight: 1, cool: 1, rim: 1 },
  super: { gain: .38, sunlight: .86, cool: .86, rim: 1.25 },
  finish: { gain: .67, sunlight: .79, cool: .43, rim: 1.16 },
}

export async function createShrine({renderer,quality,reflection}) {
  const simple = quality === 'low' || !!globalThis.matchMedia?.('(pointer: coarse)').matches
  const group = new THREE.Group()
  group.name = 'shrine'
  const { textures, rock, boulder, grass, fern, meadow, raw, bake } = await loadGrove(renderer,simple)
  const light = createLight({raw,bake})
  const time = { value: 0 }, gain = { value: 1 }, mist = { value: 1 }
  const flashAt = Array.from({length:4}, () => new THREE.Vector4())
  const flashCol = Array.from({length:4}, () => new THREE.Vector3())
  const uniforms = {
    ...light.field.uniforms, time, gain, mist, cool: { value: 1 }, sunlight: { value: 1 },
    uFlashAt: { value: flashAt }, uFlashCol: { value: flashCol },
    uGroveSun: { value: sun }, uGroveClock: time, uGroveMask: { value: textures.canopy },
  }
  const pmrem = sky(group,renderer,textures.morning,gain)
  const floor = surfaces({ renderer, uniforms, textures, quality, simple, group, reflection })
  const { mask, walls } = forest({ ...floor, group, simple, rock, boulder })
  offerings({ ...floor, group, simple })
  rock.dispose()
  const mill = createMill({ ...floor, group, simple, boulder, gearsMask: mask })
  boulder.dispose()
  // The distant forest is in the field. Cast from the walls, roots, rocks
  // and mill close to the ring, including the travelling stone stamp.
  group.traverse(o => {
    if (o.isMesh && o !== floor.ground && o.material.vertexColors &&
        !['Ash forest', 'Canopy', 'Leaf litter'].includes(o.name)) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  // What stands in front is drawn first (../order.js). Not on touch devices:
  // their chips leave out hidden dots by themselves, and draws cost them more.
  if (!globalThis.matchMedia?.('(pointer: coarse)').matches) {
    const root = group.getObjectByName('Shrine mill')
    arrange({ ground: floor.ground, still: [group,mask,mask.getObjectByName('Sleeping guardian'),root], moving: [root] })
  }
  const plants = undergrowth({ group, simple, uniforms, fern, grass, meadow, textures })
  const life = createLife({ group, simple, uniforms, onLanding: plants.slam })
  shade(group, uniforms)

  const key = new THREE.DirectionalLight(0xffdca8)
  key.castShadow = true
  key.shadow.mapSize.setScalar(simple ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left:-7, right:7, top:5, bottom:-4, near:1, far:34 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00045
  key.shadow.normalBias = .009
  key.shadow.intensity = .91
  key.target.position.set(0,.82,0)
  key.position.copy(key.target.position).addScaledVector(sun,17)
  const moon = new THREE.DirectionalLight(0xd4e8ff)
  moon.position.set(-2.7,4.2,6.2)
  const door = new THREE.DirectionalLight(0xffdda5)
  door.userData.back = true
  door.position.set(5.4,2.1,-7.6)
  const pour = new THREE.SpotLight(0xffe5be,1,0,1.02,.88,0)
  pour.position.set(-3.2,3.3,-5.7)
  pour.target.position.set(0,1,0)
  const lights = { key, moon, door, pour }
  for (const l of Object.values(lights)) group.add(l,l.target)
  const now = { ...moods.fight }, want = { ...now }
  let speed = 6, dust = 1
  const veil = mill.props.flood.dust
  mill.props.flood.dust = (amount=1,immediate=false) => {
    veil(amount,immediate)
    dust = amount
    if (immediate) mist.value = amount
  }
  let lens
  const aperture = 3.25
  const stage = {
    place: 'shrine',
    paved: 'stone',          // what the skills tear up here (fx/deck.js)
    group, light, field: light.field, steel: { shared: uniforms }, lights, get env() { return pmrem.texture },
    floor, ground: floor.ground, props: mill.props, nodes: Object.fromEntries(walls.map(({wall}) => [wall.name,wall])),
    layout: { sun: sun.toArray(), probes: bake.field.volumes },
    update(dt=0, real=dt, {camera,fighters=[],flashes=[],stroll=null}={}) {
      // The host publishes its post processor once the stage has loaded.
      // Only drive the fight lens. Authored cuts own their own focus and grade.
      const world = globalThis.window?.world
      if (!simple && world?.stage === stage && world.post?.high) {
        const post = world.post
        if (!lens) {
          lens = post.lens
          lens.open = aperture
          post.u.uGlow.value = .69
        }
        if (lens.open === aperture && post.behind.x > 0) lens.focus = post.behind.x + .5
      }
      time.value += dt
      for (const k in now) now[k] = THREE.MathUtils.damp(now[k],want[k],speed,real)
      mist.value = THREE.MathUtils.damp(mist.value,dust,4,real)
      gain.value = now.gain
      uniforms.cool.value = now.cool
      uniforms.sunlight.value = now.sunlight
      light.mix(now.cool,now.sunlight)
      // the shadows go along with somebody who walks around in the open world
      key.target.position.set(stroll?.x || 0,.82,stroll?.z || 0)
      key.position.copy(key.target.position).addScaledVector(sun,17)
      key.intensity = 8.4*now.sunlight
      moon.intensity = 4.9*now.cool
      door.intensity = 5.25*now.rim*now.sunlight
      pour.intensity = 6.8*now.rim*now.sunlight
      for (let i=0;i<4;i++) {
        const f = flashes[i]
        if (!f) { flashCol[i].setScalar(0); continue }
        const a = f.at, c = f.colour
        flashAt[i].set(a.x ?? a[0],a.y ?? a[1],a.z ?? a[2],f.radius || 4)
        flashCol[i].set(c.r ?? c[0],c.g ?? c[1],c.b ?? c[2]).multiplyScalar(f.power ?? 1)
      }
      for (const w of walls) {
        const n = Math.max(1,Math.ceil(dt/.008)), h = dt/n
        for (let i=0;i<n;i++) {
          w.speed -= (w.angle * 535 + w.speed * 15) * h
          w.angle += w.speed * h
        }
        w.wall.rotation.z = -w.side*w.angle
      }
      floor.update(dt,fighters)
      mill.update(dt,real)
      plants.update(dt)
      life.update(dt,real,{camera,fighters,flashes})
    },
    slam({x=0,z=0,power=1}={}) {
      life.slam({x,z,power})
      plants.slam({x,z,power})
      floor.ripple(x,z,power)
      mill.shake(power*.51)
    },
    wall({side=1,y=1,power=1}={}) {
      const w = walls[side < 0 ? 0 : 1]
      w.speed += .88*Math.min(3,power)
      life.wall({side:w.side,y,power})
      plants.slam({x:w.side*5,z:0,power})
      return 0
    },
    gust: life.gust, crowd: life.crowd,
    mood(name='fight',amount=1) {
      const t = moods[name] || moods.fight
      for (const k in now) want[k] = THREE.MathUtils.lerp(moods.fight[k],t[k],amount)
      speed = name === 'super' ? 16 : 6
    },
    reset() {
      Object.assign(now,moods.fight)
      Object.assign(want,now)
      for (const w of walls) w.wall.rotation.z = w.angle = w.speed = 0
      dust = mist.value = 1
      floor.still()
      plants.reset()
      life.reset()
      mill.reset()
    },
    dispose() {
      group.removeFromParent()
      plants.dispose()
      life.dispose()
      mill.dispose()
      const materials = new Set()
      group.traverse(o => {
        o.geometry?.dispose()
        if (o.material) materials.add(o.material)
        o.customDepthMaterial?.dispose()
      })
      for (const m of materials) m.dispose()
      for (const t of Object.values(textures)) t.dispose()
      for (const l of Object.values(lights)) l.dispose()
      light.dispose()
      pmrem.dispose()
    },
  }
  stage.update()
  return stage
}
