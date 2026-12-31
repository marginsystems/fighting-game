// The Quaternius spectators use the game's existing crowd.bin rig and clips.
// Keep a clear sightline to the bridge between the two groups at the stalls.
import * as THREE from 'three'
import { streetLight } from './light.js'

// X, Z, body, coat dye. The last three watch from down the alley.
const places = [
  [-5.86, -1.77, 2, 0x925535], [-4.70, -1.93, 3, 0x28675d],
  [-4.03, -1.65, 0, 0x743346], [-3.38, -1.95, 1, 0xa58456],
  [-2.73, -1.66, 4, 0x23595c], [-2.08, -2.01, 2, 0x456581],
  [-1.36, -1.74, 3, 0x933448], [ 2.75, -1.67, 0, 0x386d61],
  [ 3.37, -1.85, 3, 0xb16f39], [ 4.05, -1.99, 4, 0x572e3c],
  [ 4.70, -1.68, 1, 0x386171], [ 5.87, -1.78, 0, 0x9b6039],
  [  .10, -6.30, 4, 0x6b3633], [ 1.23, -7.15, 1, 0x90774f],
  [ 1.92, -6.15, 3, 0x35665c]
]
const complexions = [0xd39b74, 0xb97c5c, 0x815037, 0xc08869, 0xa66d51, 0x95583e]
const calm = ['fold', 'talk', 'stand', 'no', 'clap', 'stand', 'talk']
const surprise = ['ward', 'gasp', 'mouth', 'back']
const applause = ['clap', 'fist', 'both', 'shout', 'clapup', 'clap']
const { clamp, damp, smoothstep } = THREE.MathUtils

function open(buffer) {
  const size = new DataView(buffer).getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)))
  if (header.types.some(t => 4 + size + t.index + 6 * t.triangles > buffer.byteLength)) throw Error('Incomplete crowd mesh')
  const read = (Type, offset, count) => new Type(buffer, size + 4 + offset, count)
  return { ...header, read }
}

// One draw per body. Each row contains the animated joint transforms of one
// person. The normal atlas is in bind space, so skin it with the same weights.
const vertexShader = /* glsl */`
uniform highp sampler2D poses;
in vec4 bones, weights, complexion, coat;
in float part, guest, hairline;
out vec2 fabricUV;
out vec3 streetAt;
out mat3 basis;
out float crop;
flat out vec4 dye;
flat out float mouth;
void main(){
  int row = int(guest);
  mat3x4 skin = mat3x4(0.);
  for(int i=0; i<4; i++) if(weights[i]>0.){
    int x = int(bones[i])*4;
    for(int j=0; j<3; j++) skin[j] += weights[i]*texelFetch(poses,ivec2(x+j,row),0);
  }
  int id = int(part);
  bool hide = (id==1 && complexion.a<.5) || (id==9 && coat.a<.5) || (id==14 && coat.a>.5);
  vec3 tint = complexion.rgb;
  if(id==3 || id==14) tint = coat.rgb;
  if(id==9) tint = mix(vec3(.40,.16,.055),vec3(.048,.16,.18),step(coat.r,coat.b));
  if(id==4) tint = vec3(.055,.049,.046)+coat.rgb*.11;
  if(id==5) tint = vec3(.084,.047,.032);
  if(id==1) tint = vec3(.056,.038,.029);
  dye = vec4(tint,part);
  mouth = texelFetch(poses,ivec2(3,row),0).x;
  fabricUV = uv;
  crop = hairline;
  vec3 p = position;
  if(id==0) p += vec3(p.x*.18,.017,p.z*.15)*smoothstep(-.01,.04,crop)*(.58+coat.a);
  streetAt = vec4(p,1.)*skin;
  basis = mat3(skin);
  gl_Position = hide ? vec4(0.,0.,2.,1.) : projectionMatrix*viewMatrix*vec4(streetAt,1.);
}`

const fragmentShader = /* glsl */`
uniform sampler2D weave, relief, shadeMap;
in vec2 fabricUV;
in vec3 streetAt;
in mat3 basis;
in float crop;
flat in vec4 dye;
flat in float mouth;
out vec4 pixel;
${streetLight}
void main(){
  vec4 tex = texture(weave,fabricUV);
  vec3 mask = texture(shadeMap,fabricUV).rgb;
  vec3 n = (texture(relief,fabricUV).rgb*2.-1.)*basis;
  n /= max(length(n),.0001);
  bool inside = gl_FrontFacing == (determinant(basis)<0.);
  if(inside) n = -n;
  int id = int(dye.a);
  vec3 albedo = tex.rgb*mix(vec3(1.),2.*dye.rgb,tex.a);
  if(id==3) albedo = tex.rgb*mix(dye.rgb*.83+vec3(.045,.024,.016),2.*dye.rgb,tex.a);
  float occlusion = mask.r*mix(.66,1.,mask.g);
  float roughness = id==0 || id==10 ? .54 : id==5 ? .39 : .77;
  if(id==0){
    // Keep the close crop fixed to the skull under turns. The packed face
    // mask also carries lip coverage and the last hip component opens it.
    float hair = smoothstep(-.006,.006,crop+.005*(tex.g-.35));
    albedo = mix(albedo,vec3(.037,.025,.021)*(.46+tex.g*2.),hair);
    albedo = mix(albedo,vec3(.054,.013,.009),smoothstep(.27,.74,mask.b)*smoothstep(.17,.69,mouth));
    occlusion = mix(occlusion,1.,.54);
  }
  float wet = smoothstep(.12,.85,n.y)*mask.g;
  roughness = clamp(roughness+.12*(.45-tex.g)-.18*wet,.31,.9);
  occlusion *= mix(.30,.92,smoothstep(.0,1.1,streetAt.y))*(inside ? .28 : 1.);
  pixel = vec4(illuminate(streetAt,n,albedo*occlusion,roughness),1.);
}`

// A face crossing a part boundary must be removed as one triangle.
export function spectatorFaces(index, part) {
  const keep = new Set([0, 1, 2, 3, 4, 5, 9, 10, 14])
  const result = new Uint16Array(index.length)
  let n = 0
  for (let i = 0; i + 2 < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2]
    if (!keep.has(part[a]) || !keep.has(part[b]) || !keep.has(part[c])) continue
    result[n++] = a
    result[n++] = b
    result[n++] = c
  }
  return result.subarray(0, n)
}

function bodies(source, type, people, material) {
  const t = source.types[type], g = new THREE.InstancedBufferGeometry()
  const attr = (name, Type, key, size, normalized = false) => {
    const data = source.read(Type, t[key], t.points * size)
    g.setAttribute(name, new THREE.BufferAttribute(data, size, normalized))
    return data
  }
  const p = attr('position', Float32Array, 'place', 3)
  attr('uv', Uint16Array, 'uv', 2, true)
  attr('bones', Uint8Array, 'bones', 4)
  attr('weights', Uint8Array, 'weights', 4, true)
  const part = attr('part', Uint8Array, 'part', 1)
  // Strip all factory equipment from the triangle list, including the lamps.
  const index = source.read(Uint16Array, t.index, t.triangles * 3)
  g.setIndex(new THREE.BufferAttribute(spectatorFaces(index, part), 1))
  const hair = new Float32Array(t.points)
  let crown = 0
  for (let i = 0; i < t.points; ++i) if (!part[i]) crown = Math.max(crown, p[3 * i + 1])
  for (let i = 0; i < t.points; ++i) if (!part[i]) {
    hair[i] = p[i * 3 + 1] - crown + .156 - .104 * smoothstep(p[i * 3 + 2], -.079, .057) + .006 * Math.sin(83 * p[i * 3])
  }
  g.setAttribute('hairline', new THREE.BufferAttribute(hair, 1))
  const instances = people.filter(p => p.type === type)
  const add = (name, n, fn) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(instances.flatMap(fn)), n))
  add('guest', 1, p => p.row)
  add('coat', 4, p => [...new THREE.Color(p.dye).toArray(), p.seed])
  add('complexion', 4, p => [...new THREE.Color(complexions[p.row % complexions.length]).toArray(), +(p.row % 3 === 0)])
  g.instanceCount = instances.length
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'market-spectators-' + t.name
  mesh.frustumCulled = false // poses already include the street placement, also in the floor mirror
  return mesh
}

export function createAudience({ group, uniforms, file, near, textures, simple }) {
  const crowd = new THREE.Group()
  crowd.name = 'market-audience'
  group.add(crowd)
  if (!file) return { group: crowd, update() {}, mood() {}, slam() {}, reset() {}, dispose() { crowd.removeFromParent() } }
  const rig = open(file), count = rig.bones.length, head = rig.bones.indexOf('Head')
  let source = rig
  if (!simple && near) {
    try { source = open(near) } catch { /* The base mesh shares the same rig. */ }
  }
  const moves = Object.fromEntries(rig.moves.map(m => [m.name, {
    ...m, joints: rig.read(Int16Array, m.turn, (m.frames + 1) * count * 4),
    roots: m.place.map(off => rig.read(Float32Array, off, (m.frames + 1) * 4))
  }]))
  const rest = rig.types.map(t => t.joints.map(j => new THREE.Vector3(...j)))
  const rotations = () => rig.bones.map(() => new THREE.Quaternion())
  const people = places.slice(0, simple ? 12 : places.length).map(([x, z, type, dye], row) => {
    const seed = (row * .618034 + .17) % 1, flip = row % 2 ? 1 : -1
    const yaw = Math.atan2(-x, -z) * .53 + .26 * (seed - .5)
    const size = rig.types[type].size * (.943 + seed * .078)
    const base = new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(size * flip, size, size)).setPosition(x, 0, z)
    return { x, z, type, dye, row, seed, yaw, flip, base, pace: .87 + .25 * seed,
      pose: rotations(), from: rotations(), root: new THREE.Vector4(), start: new THREE.Vector4() }
  })
  const pixels = new Float32Array(people.length * count * 16)
  const poses = new THREE.DataTexture(pixels, count * 4, people.length, THREE.RGBAFormat, THREE.FloatType)
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader, fragmentShader,
    uniforms: { ...uniforms, poses: { value: poses }, weave: { value: textures.color },
      relief: { value: textures.normal }, shadeMap: { value: textures.mask } }
  })
  rig.types.forEach((_, type) => crowd.add(bodies(source, type, people, material)))

  // Woven rain hats ride the same head joint as the spectators. The lower
  // face and binding continue underneath the brim in the mirror view.
  const brim = new THREE.LatheGeometry([
    [.001,.105],[.043,.099],[.168,.034],[.245,0],[.248,-.006],[.24,-.009],[.165,.025],[.04,.082],[.001,.086]
  ].map(p=>new THREE.Vector2(...p)),simple?24:48)
  const straw = new THREE.ShaderMaterial({
    uniforms:{...uniforms},side:THREE.DoubleSide,
    vertexShader:`
      varying vec3 pos,face;
      varying vec2 st;
      void main(){
        pos=(instanceMatrix*vec4(position,1.)).xyz;
        face=normalize(mat3(instanceMatrix)*normal);
        st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:`
      ${streetLight}
      varying vec3 pos,face;
      varying vec2 st;
      void main(){
        float rib=sin(st.x*163.3628);
        float strand=sin(st.y*420.+.9*sin(st.x*420.));
        float detail=1.-smoothstep(.004,.025,fwidth(st.x));
        vec3 straw=vec3(.44,.26,.093)*(.72+detail*(.24*rib+.14*strand));
        if(st.y>.435&&st.y<.577) straw*=vec3(.41,.17,.08);
        if(st.y>.54) straw*=.23;
        gl_FragColor=vec4(illuminate(pos,normalize(face),straw,.56),1.);
      }`,
  })
  const wearers = people.filter(p=>[0,3,5,8,11,13].includes(p.row))
  const hats = new THREE.InstancedMesh(brim,straw,wearers.length)
  hats.name='River reed hats'
  hats.frustumCulled=false
  hats.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  crowd.add(hats)
  for (const [id,p] of wearers.entries()) {
    const t=source.types[p.type]
    const points=source.read(Float32Array,t.place,t.points*3)
    const parts=source.read(Uint8Array,t.part,t.points)
    let crown=0
    for(let i=0;i<t.points;i++) if(!parts[i])crown=Math.max(crown,points[i*3+1])
    p.hat={id,local:new THREE.Matrix4().makeRotationZ((p.seed-.5)*.24).setPosition(0,crown-.064,0)}
  }

  // A soft contact under each boot follows the joint between ankle and toe.
  // Positions ride in the otherwise unused fourth rows of the skin matrices.
  const feet = ['l', 'r'].map(side => [rig.bones.indexOf('foot_' + side), rig.bones.indexOf('ball_' + side)])
  const contacts = new THREE.InstancedMesh(new THREE.PlaneGeometry(.72, .92), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { poses: { value: poses } },
    vertexShader: `uniform highp sampler2D poses; varying vec2 q;
      void main(){
        vec2 foot = texelFetch(poses,ivec2(7+4*(gl_InstanceID%2),gl_InstanceID/2),0).xy;
        q = 2.*uv-1.;
        gl_Position = projectionMatrix*viewMatrix*vec4(foot.x+position.x,.006,foot.y-position.y,1.);
      }`,
    fragmentShader: `varying vec2 q;
      void main(){ gl_FragColor=vec4(0.,0.,0.,.65*(1.-smoothstep(.015,1.,dot(q,q)))); }`
  }), 2 * people.length)
  contacts.frustumCulled = false
  contacts.name = 'market-foot-shadows'
  crowd.add(contacts)

  // A new reaction starts from the on-screen blend, even midway through a
  // previous flinch. Root keys carry the maker's per-body sole corrections.
  let time = 0, chant = 0
  const world = rotations(), at = rig.bones.map(() => new THREE.Vector3())
  const hatMatrix=new THREE.Matrix4()
  const next = new THREE.Quaternion(), gaze = new THREE.Quaternion(), angles = new THREE.Euler()
  const offset = new THREE.Vector3(), matrix = new THREE.Matrix4(), root = new THREE.Vector4()
  function play(p, name, fade, duration) {
    if (fade) {
      for (let j = 0; j < count; j++) p.from[j].copy(p.pose[j])
      p.start.copy(p.root)
    }
    p.move = moves[name]
    p.beat = name === 'chant' || name === 'pair'
    p.fade = fade
    p.since = time
    p.until = time + duration
    p.phase = p.move.once ? 0 : p.beat ? time + p.seed * .08 : p.seed * p.move.time
  }
  function pose(p) {
    const clip = p.move, elapsed = time - p.since, turn = clip.joints, hips = clip.roots[p.type]
    const t = p.phase + elapsed * (p.beat ? 1 : p.pace)
    const frame = (clip.once ? Math.min(t, clip.time) : t % clip.time) * clip.frames / clip.time
    const a = Math.min(Math.floor(frame), clip.frames - 1), f = frame - a
    const blend = p.fade ? smoothstep(elapsed, 0, p.fade) : 1
    p.root.fromArray(hips, a * 4).lerp(root.fromArray(hips, (a + 1) * 4), f)
    if (blend < 1) p.root.lerp(p.start, 1 - blend)
    const bind = rest[p.type], phase = time * p.pace + p.row * 1.713
    for (let j = 0; j < count; ++j) {
      const q = p.pose[j], parent = rig.up[j], key = 4 * (a * count + j)
      q.fromArray(turn, key).normalize().slerp(next.fromArray(turn, key + 4 * count).normalize(), f)
      if (blend < 1) q.slerp(p.from[j], 1 - blend)
      if (parent < 0) {
        world[j].copy(q)
        at[j].set(p.root.x, p.root.y, p.root.z)
      } else {
        world[j].multiplyQuaternions(world[parent], q)
        at[j].subVectors(bind[j], bind[parent]).applyQuaternion(world[parent]).add(at[parent])
      }
      if (j === head) {
        gaze.setFromEuler(angles.set(.12 + .036 * Math.sin(phase), p.look + .06 * Math.sin(phase * .7), 0, 'YXZ'))
        world[j].slerp(gaze, p.attention)
      }
      offset.copy(bind[j]).applyQuaternion(world[j]).negate().add(at[j])
      matrix.makeRotationFromQuaternion(world[j]).setPosition(offset).premultiply(p.base)
      if(j===head&&p.hat) {
        hats.setMatrixAt(p.hat.id,hatMatrix.multiplyMatrices(matrix,p.hat.local))
        hats.instanceMatrix.needsUpdate=true
      }
      matrix.transpose().toArray(pixels, (p.row * count + j) * 16)
    }
    pixels[p.row * count * 16 + 12] = p.root.w // unused fourth row of the pelvis matrix
    for (let i = 0; i < 2; i++) {
      const o = (p.row * count + i + 1) * 16 + 12
      offset.lerpVectors(at[feet[i][0]], at[feet[i][1]], .58).applyMatrix4(p.base)
      pixels[o] = offset.x
      pixels[o + 1] = offset.z
    }
  }

  function reset() {
    time = chant = 0
    for (const p of people) {
      p.look = (Math.atan2(-p.x, -p.z) - p.yaw) * p.flip
      p.attention = .71
      p.pending = p.follow = null
      p.serial = p.row
      play(p, calm[p.row % calm.length], 0, 1.4 + p.seed * 5)
      pose(p)
    }
    poses.needsUpdate = true
  }
  function update(dt = 0, real = dt, { x = 0 } = {}) {
    time += dt
    for (const p of people) {
      if (p.pending && time >= p.pending.at) {
        const cue = p.pending
        p.pending = null
        play(p, cue.name, cue.fade, cue.hold)
      } else if (!p.pending && time >= p.until) {
        if (p.follow) {
          play(p, p.follow, .28, 1.25 + p.seed)
          p.follow = null
        } else if (p.seed < chant) play(p, p.row % 3 ? 'chant' : 'pair', .34, Infinity)
        else play(p, calm[++p.serial % calm.length], .48, 3 + 3 * p.seed)
      }
      const turn = clamp(Math.atan2(x - p.x, -p.z) - p.yaw, -1.15, 1.15)
      p.look = damp(p.look, p.flip * turn, 3.8 + 2 * p.seed, dt)
      p.attention = damp(p.attention, p.move.once ? .16 : .71, 11, dt)
      pose(p)
    }
    poses.needsUpdate = true
  }
  function mood(name, amount = 1) {
    if (!['idle', 'cheer', 'chant', 'gasp', 'clap'].includes(name)) return
    chant = name === 'chant' ? amount : 0
    for (const p of people) {
      if (name === 'idle' || p.seed >= amount) {
        if (name === 'idle' || p.beat || p.pending?.hold === Infinity) { p.pending = p.follow = null; p.until = time + .24 * p.seed }
        continue
      }
      const fright = name === 'gasp', sing = name === 'chant'
      if (p.follow || (sing && p.beat)) continue // finish the local reaction first
      const actions = fright ? surprise : name === 'clap' ? ['clap', 'clapup'] : applause
      const move = sing ? (p.row % 3 ? 'chant' : 'pair') : actions[++p.serial % actions.length]
      p.pending = { at: time + .035 + .27 * p.seed, name: move, fade: fright ? .13 : .28,
        hold: sing ? Infinity : fright ? 2.15 : 1.5 + amount * 1.4 }
    }
  }
  function slam({ x = 0, power = 1 } = {}) {
    for (const p of people) {
      const d = Math.hypot(p.x - x, p.z + 1.8)
      if (power <= 0 || d > 1.35 + power * 2.8 || p.follow) continue
      const k = ++p.serial
      p.pending = { at: time + .045 + d * .054 + p.seed * .055, name: surprise[k % surprise.length],
        fade: .105, hold: .48 + .27 * p.seed }
      p.follow = applause[k % applause.length]
    }
  }
  reset()
  return {
    group: crowd, update, slam, mood, reset,
    dispose() {
      crowd.removeFromParent()
      for (const mesh of crowd.children) mesh.geometry.dispose()
      contacts.material.dispose()
      hats.dispose()
      straw.dispose()
      contacts.dispose()
      material.dispose()
      poses.dispose()
    }
  }
}
