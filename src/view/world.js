// Puts the picture together: stage, both fighters, effects, camera, last step. It only reads the match, it never changes it.
import * as THREE from 'three'
import { createStage } from '../stage/index.js'
import { createFx } from '../fx/index.js'
import { Post } from './post.js'
import { Director } from './camera.js'
import { choose } from './driver.js'
import { Animator } from '../anim/animator.js'
import * as MAKO from '../anim/mako.js'
import * as SABLE from '../anim/sable.js'
import { createMako } from '../fighter/mako/index.js'
import { createSable } from '../fighter/sable/index.js'
import { lerp } from '../math.js'

const MAKE = { mako: createMako, sable: createSable }, CLIPS = { mako: MAKO, sable: SABLE }

export async function createWorld({ canvas, quality = 'high', pair = ['sable', 'mako'] }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.setPixelRatio(1)
  const scene = new THREE.Scene(), stage = await createStage({ renderer: gl, quality }), fx = createFx({ renderer: gl, quality }), post = new Post(gl, { samples: quality === 'low' ? 0 : 4 }), director = new Director()
  scene.add(stage.group, fx.group); if (stage.env) scene.environment = stage.env
  const cast = await Promise.all(pair.map(async (who) => { const f = await MAKE[who]({ renderer: gl, quality }); scene.add(f.group); return { who, body: f, anim: new Animator(f.skeleton, CLIPS[who]), clock: 0, cycle: 0, face: 0 } }))
  let time = 0
  const world = {
    gl, scene, stage, fx, post, director, cast,
    size(w, h, ratio = 1) { gl.setSize(w, h, false); gl.domElement.width = Math.round(w * ratio); gl.domElement.height = Math.round(h * ratio); post.size(gl.domElement.width, gl.domElement.height); director.cam.aspect = w / h },
    where(side, bone) { return cast[side].body.where(bone) },
    reset(m) { cast.forEach((h, i) => { h.anim.cut(); h.body.reset(); h.face = m.f[i].face; h.clock = i * 31; h.cycle = 0 }); fx.clear(); stage.reset(); director.reset(m.f[0], m.f[1]) },
    // m: the match, a: how far between two steps (0..1), df: steps since the last picture, dt: slowed seconds, real: true seconds
    update(m, a, df, dt, real, over = []) {
      time += real; const still = m.stop > 0 ? 1 : a, spots = []
      cast.forEach((h, i) => {
        const f = m.f[i]; if (f.face !== h.face) { if (h.face) h.anim.flip(); h.face = f.face }
        let x = lerp(f.prevX, f.x, still); const y = lerp(f.prevY, f.y, still); if (m.stop > 0 && (f.state === 'hit' || f.state === 'float')) x += (m.stop % 2 ? 1 : -1) * .012 * Math.min(1, m.stop / 6)
        const p = over[i] || choose(h, f, still, df); h.anim.play({ ...p, df, x: x * f.face, y, dt }); h.body.setPose(h.anim.rig, f.face, dt); h.body.update(dt, real); spots.push({ x, y, vx: f.vx, vy: f.vy, face: f.face })
      })
      const view = director.update(real, spots[0], spots[1]); stage.update(dt, real, { camera: director.cam, fighters: spots }); fx.update(dt, director.cam, real); post.u.uTime.value = time; return view
    },
    render() { gl.setRenderTarget(post.main); gl.clear(); gl.render(scene, director.cam); post.finish(null) },
    dispose() { for (const h of cast) h.body.dispose(); fx.dispose(); stage.dispose(); post.dispose(); gl.dispose() },
  }
  return world
}
