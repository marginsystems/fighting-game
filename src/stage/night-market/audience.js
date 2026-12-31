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
// Brim radius, rise and the colour of the reed. The merchant's lacquered
// hat sits low, the porter's wider hat is bleached at the edges.
const reed = {
  0: [.232, .14, 0xb98149], 3: [.249, .117, 0xc19a69], 5: [.261, .111, 0x965836],
  8: [.217, .139, 0x88553a], 11: [.242, .126, 0xce9653], 13: [.232, .108, 0xc09763],
}
const knots = new Set([1, 6, 7, 10, 14])
const wraps = new Set([0, 1, 4, 6, 8, 10, 12, 13])
const beards = new Set([0, 3, 5, 9, 12])
// A favourite gesture, the first reaction to a fright and the answer.
// Vary these on subsequent cues so neighbours don't move as a chorus.
const habits = [
  ['fold', 'back', 'shout'], ['talk', 'mouth', 'clap'], ['stand', 'ward', 'both'],
  ['no', 'mouth', 'clap'], ['clap', 'back', 'fist'], ['stand', 'mouth', 'shout'],
  ['talk', 'ward', 'wave'], ['fold', 'gasp', 'clapup'], ['talk', 'back', 'clap'],
  ['no', 'ward', 'fist'], ['stand', 'gasp', 'both'], ['clap', 'mouth', 'shout'],
  ['stand', 'back', 'clapup'], ['no', 'mouth', 'clap'], ['fold', 'gasp', 'wave'],
]
const calm = ['stand', 'talk', 'fold', 'no', 'stand', 'clap', 'talk']
const reactions = {
  gasp: ['gasp', 'mouth', 'ward', 'mouth'],
  cheer: ['clap', 'fist', 'both', 'shout', 'clapup', 'wave'],
  clap: ['clapup', 'clap'],
}
// Raised forearms would pass through a wide brim. Those spectators call
// out, cover their mouths or keep time at chest height instead.
const underBrim = { gasp: ['back', 'mouth'], cheer: ['shout', 'clap'], clap: ['clap'] }
function reaction(p, name) {
  if (name === 'chant') return reed[p.row] ? 'clap' : p.row % 3 ? 'chant' : 'pair'
  if (p.cues % 2 && name !== 'clap') return habits[p.row][name === 'gasp' ? 1 : 2]
  const actions = (reed[p.row] ? underBrim : reactions)[name]
  const action = actions[p.serial % actions.length]
  // Keep the overhead clap's inward swing clear of the temples on the
  // narrower shoulder rig by using the chest-height version there.
  return action === 'clapup' && p.type === 3 ? 'clap' : action
}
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
in vec4 bones, weights, complexion, coat, outfit;
in vec2 fit;
in float part, guest;
out vec2 fabricUV;
out vec3 streetAt, cut;
out mat3 basis;
out float crop;
flat out vec4 dye, style;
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
  if(id==1) tint = mix(vec3(.056,.038,.029),vec3(.23,.19,.146),outfit.z);
  dye = vec4(tint,part);
  style = outfit;
  mouth = texelFetch(poses,ivec2(3,row),0).x;
  fabricUV = uv;
  crop = fit.x+.011*(coat.a-.5)+.009*outfit.y;
  cut = position;
  vec3 p = position;
  if(id==0){
    // Sweep up towards the knot. Hair stays close to the scalp under a hat.
    float lift = smoothstep(-.007,.042,crop)*(1.-.88*outfit.x);
    float top = smoothstep(-.054,0.,fit.y);
    p += vec3(p.x*(.11-.14*top),.006+.018*top*(1.-smoothstep(.012,.084,abs(p.x))),p.z*.07-.009*outfit.y)*lift;
    cut.y = fit.y;
  }
  streetAt = vec4(p,1.)*skin;
  if(id==5){
    // All market clips are stationary. Keep both outsoles on the stones
    // through blends, softening the correction up to the ankle.
    float sole = fit.y * length(skin[1].xyz);
    streetAt.y = max(.001,mix(.001+sole,streetAt.y,smoothstep(.004,.084,sole)));
  }
  basis = mat3(skin);
  gl_Position = hide ? vec4(0.,0.,2.,1.) : projectionMatrix*viewMatrix*vec4(streetAt,1.);
}`

const fragmentShader = /* glsl */`
uniform sampler2D weave, relief, shadeMap;
uniform float rain;
in vec2 fabricUV;
in vec3 streetAt, cut;
in mat3 basis;
in float crop;
flat in vec4 dye, style;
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
  if(id==3){
    // The lapel, sash and threads live on the rest cloth and travel with
    // the folds through a clap. Soften the thin piping in the distance.
    vec3 cloth = mix(dye.rgb*.83+vec3(.045,.024,.016),2.*dye.rgb,tex.a);
    float x = cut.x, y = cut.y;
    float overlap = max(abs(x-.62*(y-1.33))-.027,1.33-y);
    float lapel = max(abs(x)-.17,min(abs(x+.64*(y-1.315))-.032,overlap));
    float sash = abs(y-1.055+.07*x)-.048;
    float front = smoothstep(.032,.085,cut.z)*smoothstep(1.002,1.053,y);
    float aa = clamp(fwidth(lapel)+fwidth(sash),.003,.03)*.55;
    float border = max((1.-smoothstep(-aa,aa,lapel))*front,1.-smoothstep(-aa,aa,sash));
    float seam = min(abs(sash+.011),abs(lapel+.01)+.1*(1.-front));
    float thread = (1.-smoothstep(.001,.003+aa,seam))*min(1.,.006/aa);
    vec3 trim = mix(vec3(.33,.164,.052),vec3(.55,.337,.128),style.y);
    cloth = mix(cloth,cloth*.37+vec3(.013,.009,.01),border*(.44+.56*style.w));
    cloth += trim*thread*(.17+.70*style.w);
    albedo = tex.rgb*cloth;
  }
  float occlusion = mask.r*mix(.66,1.,mask.g);
  float roughness = id==5 ? .39 : .77;
  if(id==0 || id==10){
    // The shared worker atlas includes coal soot. Lift its midtones on
    // skin without lifting the eyes, brows or the shadows of the folds.
    float skin = tex.a*smoothstep(.055,.21,tex.g);
    vec3 clean = mix(tex.rgb,sqrt(.5*tex.rgb),.58);
    albedo = mix(albedo,clean*dye.rgb*vec3(2.24,2.41,2.48),skin);
    occlusion = mix(occlusion,1.,.61);
    roughness = mix(.33,.56,tex.a);
  }else if(id==2){
    // The worker atlas is grey glove leather. Keep the underlying creases
    // but scatter the lanterns across skin instead of flashing on the tips.
    albedo = dye.rgb*(.48+1.22*tex.g);
    occlusion = mix(occlusion,1.,.61);
    roughness = .81;
  }
  if(id==0){
    // Keep the close crop fixed to the skull under turns. The packed face
    // mask also carries lip coverage and the last hip component opens it.
    float temple = smoothstep(.04,.068,abs(cut.x))*(1.-smoothstep(.07,.096,cut.z));
    float edge = crop+.049*temple+.007*cos(cut.x*74.)+.005*sin(cut.x*142.+cut.z*44.);
    float hair = smoothstep(-.008,.006,edge+.008*(tex.g-.35));
    vec3 locks = mix(vec3(.029,.019,.017),vec3(.17,.143,.117),style.z);
    float streak = cut.x*(470.-1100.*cut.y)+21.*cut.y;
    float strand = sin(streak)*(1.-smoothstep(1.2,3.,fwidth(streak)));
    albedo = mix(albedo,locks*(.64+tex.g*1.62+.17*strand),hair);
    albedo = mix(albedo,vec3(.054,.013,.009),smoothstep(.27,.74,mask.b)*smoothstep(.17,.69,mouth));
    occlusion *= 1.-.31*style.x*smoothstep(-.174,-.068,cut.y);
    roughness -= .035*hair;
  }
  float wet = smoothstep(.12,.85,n.y)*mask.g*rain*(id==2 ? .32 : 1.);
  float alley = smoothstep(3.6,5.7,-streetAt.z);
  roughness = clamp(roughness+.12*(.45-tex.g)-.18*wet+.09*alley,.31,.9);
  occlusion *= 1.-.24*alley;
  occlusion *= mix(.30,.92,smoothstep(.0,1.1,streetAt.y))*(inside ? .28 : 1.);
  pixel = vec4(illuminate(streetAt,n,albedo*occlusion,roughness,id==2 ? .19 : 1.),1.);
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

// The work gloves were padded over the hand and the jackets hung loose.
// Tailor the cuffs to the wrist, overlap the forearm inside the sleeve and
// round off the extra length beyond the last joint. Keep the palm intact.
function fitHands(p, part, rig, bind) {
  const wrist = bind[rig.bones.indexOf('hand_l')]
  const ends = ['thumb', 'index', 'middle', 'ring', 'pinky'].map(finger => {
    const j = rig.bones.indexOf(finger + '_03_l')
    return { joint: bind[j], axis: bind[j].clone().sub(bind[rig.up[j]]).normalize() }
  })
  const v = new THREE.Vector3(), delta = new THREE.Vector3()
  for (let i = 0; i < part.length; i++) {
    if (part[i] !== 2 && part[i] !== 3) continue
    v.fromArray(p, 3*i)
    const sign = Math.sign(v.x)
    v.x = Math.abs(v.x)
    const distance = v.x - wrist.x
    if (distance < -.115) continue
    if (part[i] === 3 || distance < .021) {
      const sleeve = part[i] === 3
      const amount = sleeve ? smoothstep(distance, -.115, -.022) : 1 - smoothstep(distance, -.023, .021)
      v.x += (sleeve ? .009 : -.021)*amount
      v.y += (v.y-wrist.y)*(sleeve ? -.39 : .12)*amount
      v.z += (v.z-wrist.z)*(sleeve ? -.39 : .12)*amount
    } else if (distance > .12 || v.z-wrist.z > .046) {
      let tip = ends[0]
      for (const end of ends) if (v.distanceToSquared(end.joint) < v.distanceToSquared(tip.joint)) tip = end
      const length = Math.max(0, delta.subVectors(v, tip.joint).dot(tip.axis))
      v.addScaledVector(tip.axis, -.33*length)
    }
    v.x *= sign
    v.toArray(p, 3*i)
  }
}

function bodies(source, type, people, material, rig, bind) {
  const t = source.types[type], g = new THREE.InstancedBufferGeometry()
  const attr = (name, Type, key, size, normalized = false) => {
    const data = source.read(Type, t[key], t.points * size)
    g.setAttribute(name, new THREE.BufferAttribute(data, size, normalized))
    return data
  }
  const p = source.read(Float32Array, t.place, t.points*3).slice()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  attr('uv', Uint16Array, 'uv', 2, true)
  attr('bones', Uint8Array, 'bones', 4)
  attr('weights', Uint8Array, 'weights', 4, true)
  const part = attr('part', Uint8Array, 'part', 1)
  fitHands(p, part, rig, bind)
  // Strip all factory equipment from the triangle list, including the lamps.
  const index = source.read(Uint16Array, t.index, t.triangles * 3)
  g.setIndex(new THREE.BufferAttribute(spectatorFaces(index, part), 1))
  // Fit to the actual silhouette of either level of detail. The shared
  // hip corrections were measured on the base mesh's lowest boot only.
  const fit = new Float32Array(t.points * 2), floor = [Infinity, Infinity]
  let crown = 0, front = -Infinity, back = Infinity
  for (let i = 0; i < t.points; ++i) {
    const side = +(p[3 * i] > 0)
    if (!part[i]) crown = Math.max(crown, p[3 * i + 1])
    if (part[i] === 5) floor[side] = Math.min(floor[side], p[3 * i + 1])
  }
  for (let i = 0; i < t.points; ++i) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]
    if (part[i] === 5) fit[i * 2 + 1] = y - floor[+(x > 0)]
    if (part[i]) continue
    const h = y - crown
    if (h > -.08) { front = Math.max(front, z); back = Math.min(back, z) }
    fit[i * 2] = h + .169 - .112 * smoothstep(z, -.079, .062) + .007 * Math.sin(83 * x + 13 * z)
    fit[i * 2 + 1] = h
  }
  g.setAttribute('fit', new THREE.BufferAttribute(fit, 2))
  const instances = people.filter(p => p.type === type)
  for (const p of instances) { p.crown = crown; p.centre = (front + back) * .5 }
  const add = (name, n, fn) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(instances.flatMap(fn)), n))
  add('guest', 1, p => p.row)
  add('coat', 4, p => [...new THREE.Color(p.dye).toArray(), p.seed])
  add('complexion', 4, p => [...new THREE.Color(complexions[p.row % complexions.length]).toArray(), +beards.has(p.row)])
  add('outfit', 4, p => [reed[p.row] ? 1 : 0, +knots.has(p.row), p.type === 2 ? .86 : p.row === 10 ? .4 : 0, +wraps.has(p.row)])
  g.instanceCount = instances.length
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'market-spectators-' + t.name
  mesh.frustumCulled = false // poses already include the street placement, also in the floor mirror
  return mesh
}

// One batch in bind space. A hat, knot or pin samples exactly the same
// packed head transform as its wearer, including the mirrored people.
function headwear(people, uniforms, head, simple) {
  const pos = [], norm = [], st = [], detail = [], shade = [], index = []
  function add(p, part, shape, colour) {
    const offset = pos.length / 3, a = shape.attributes
    const dye = new THREE.Color(colour)
    for (let i = 0; i < a.position.count; i++) {
      pos.push(a.position.getX(i), p.crown + a.position.getY(i), p.centre + a.position.getZ(i))
      norm.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i))
      st.push(a.uv.getX(i), a.uv.getY(i))
      detail.push(p.row, part)
      shade.push(dye.r, dye.g, dye.b)
    }
    for (const i of shape.index.array) index.push(offset + i)
    shape.dispose()
  }
  for (const p of people) {
    if (reed[p.row]) {
      const [width, rise, dye] = reed[p.row]
      // Start with the inner headband seated on the crown, then run along
      // the underside, over the rolled edge and back up to the bound tip.
      const brim = new THREE.LatheGeometry([
        [0,.06], [.25,.10], [.30,.30], [.30,.62], [.68,.24], [.98,-.07], [1,-.05], [1,0],
        [.98,.03], [.66,.35], [.34,.72], [.14,.96], [.08,1], [0,1],
      ].map(([r,y]) => new THREE.Vector2(width*r, rise*y)), simple ? 20 : 42)
      brim.rotateX(-.04).rotateZ(.21*(p.seed-.5)).translate(0, .032-.8*rise, 0)
      add(p, 0, brim, dye)
    } else if (knots.has(p.row)) {
      const high = p.row === 6 || p.row === 7, woman = p.type === 3
      const y = high ? .008 : -.037, z = high ? -.05 : -.091, r = woman ? .055 : .042
      const top = new THREE.LatheGeometry([
        [0,-1], [.64,-.87], [.75,-.62], [.7,-.4], [.94,-.23],
        [1,.24], [.83,.72], [.42,.92], [0,.76],
      ].map(([a,b]) => new THREE.Vector2(a*r, b*r)), simple ? 10 : 18)
      add(p, 1, top.rotateX(-.56).translate(0,y,z), p.row === 10 ? 0x51473e : 0x281c18)
      if (woman && !simple) {
        const angle = p.row === 6 ? 1.23 : 1.84
        add(p, 2, new THREE.CylinderGeometry(.004,.002,.17,7).rotateZ(angle).translate(0,y,z), 0xb48246)
        add(p, 2, new THREE.SphereGeometry(.010,8,6).translate(-.085*Math.sin(angle),y+.085*Math.cos(angle),z), 0xc65132)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(index)
  for (const [name, data, n] of [['position',pos,3], ['normal',norm,3], ['uv',st,2], ['detail',detail,2], ['shade',shade,3]]) {
    g.setAttribute(name, new THREE.Float32BufferAttribute(data, n))
  }
  const material = new THREE.ShaderMaterial({
    uniforms, defines: { HEAD: head * 4 }, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform highp sampler2D poses;
      attribute vec2 detail;
      attribute vec3 shade;
      varying vec3 pos,face,tint;
      varying vec2 st;
      varying float kind;
      void main(){
        mat3x4 skin;
        for(int j=0;j<3;j++) skin[j]=texelFetch(poses,ivec2(HEAD+j,int(detail.x)),0);
        pos=vec4(position,1.)*skin;
        face=normal*mat3(skin);
        st=uv;
        tint=shade;
        kind=detail.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: /* glsl */`
      ${streetLight}
      uniform float rain;
      varying vec3 pos,face,tint;
      varying vec2 st;
      varying float kind;
      // Fade the weave before the thread spacing drops below two pixels.
      float strand(float a){return sin(a)*(1.-smoothstep(1.2,3.1,fwidth(a)));}
      void main(){
        vec3 dye=tint;
        float rough=.51;
        if(kind<.5){
          float v=13.*st.y-2.;
          float reeds=st.x*150.796;
          float rib=strand(reeds);
          float binding=1.-smoothstep(1.25,1.5,abs(v-4.5));
          dye*=.85+.14*rib+.09*strand(43.*v+sin(reeds)*1.3);
          dye*=mix(vec3(1.),vec3(.37,.23,.15),max(binding,smoothstep(8.97,9.12,v)));
          dye*=mix(.32,1.,smoothstep(3.,5.,v));
          rough=.64-.18*rain+.06*rib;
        }else if(kind<1.5){
          dye*=.9+.13*strand(125.664*st.x+5.*st.y);
          dye=mix(dye,vec3(.305,.09,.032),1.-smoothstep(.055,.09,abs(st.y-.325)));
        }else rough=.33;
        dye*=1.-.24*smoothstep(3.6,5.7,-pos.z);
        gl_FragColor=vec4(illuminate(pos,normalize(face),dye,rough),1.);
      }`,
  })
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'River reed hats'
  mesh.frustumCulled = false
  return mesh
}

// Keep the recorded torso, clavicles and footwork. The factory clap's arm
// keys mix a guard with an aim, so neither the wrists nor the palms meet.
// Solve in chest space, before blending into or out of a gesture. The same
// contact then survives head tracking, torso sway, mirroring and reflection.
function applause(rig, rest, moves) {
  const id = name => rig.bones.indexOf(name)
  const v = () => new THREE.Vector3()
  const axis = v(), pole = v(), upper = v(), lower = v(), scratch = v()
  const x = v(), y = v(), z = v(), basis = new THREE.Matrix4()
  const shoulder = new THREE.Quaternion(), elbow = new THREE.Quaternion(), hand = new THREE.Quaternion()
  const arms = rest.map(bind => ['l', 'r'].map(side => {
    const wrist = id('hand_' + side), fore = rig.up[wrist], arm = rig.up[fore], collar = rig.up[arm]
    const a = v().subVectors(bind[fore], bind[arm]), b = v().subVectors(bind[wrist], bind[fore])
    const length = a.length(), reach = b.length()
    const thumb = id('thumb_01_' + side)
    // The relaxed thumb projects further through the contact plane than
    // the palm. Abduct at its base just enough to clear the opposite hand.
    const ray = v().subVectors(bind[id('thumb_03_' + side)], bind[thumb])
    const flat = ray.clone()
    flat.y = bind[wrist].y - bind[thumb].y
    const clear = new THREE.Quaternion().setFromUnitVectors(ray.normalize(), flat.normalize())
    return { sign: side === 'l' ? 1 : -1, arm, collar, fore, wrist, thumb, clear, index: id('index_01_' + side),
      length, reach, a: a.normalize(), b: b.normalize() }
  }))
  // Wrist to contact plane in metres, measured at the skinned palm pads
  // of the five bodies with the fingers tilted into the clap.
  const pad = [.040, .037, .036, .023, .035]
  const fingers = rig.bones.map((_, j) => new THREE.Quaternion().fromArray(moves.talk.joints, 4*j).normalize())
  const first = id('index_01_l')
  return function gesture(p, t, phase) {
    const pose = p.pose, raised = p.move === moves.clapup
    const clap = p.move === moves.clap || raised
    const idle = p.move === moves.stand || p.move === moves.no || p.move === moves.fold
    // The standing clips carry tight fighting fists. Borrow the relaxed
    // finger articulation from the same rig's conversation take.
    if (idle) {
      const relax = (p.move === moves.fold ? .31 : .65) + .12*p.seed + .065*Math.sin(phase*2)
      for (let j = first; j < pose.length; j++) pose[j].slerp(fingers[j], relax)
    }
    if (!clap) return

    // A short contact, quick rebound and an accelerating closing stroke.
    // Only chanting locks to the beat. Let the stronger hand travel further.
    const cycle = t / (raised ? .5 : .4) + (p.beat ? 0 : .064*Math.sin(phase*3.1))
    const u = cycle - Math.floor(cycle)
    const open = 1 - (1 - clamp((u-.055)/.5, 0, 1))**2 - clamp((u-.555)/.405, 0, 1)**2
    const span = open*(.115 + .06*p.seed + .019*Math.sin(phase*4))
    const height = (raised ? .344 : -.185) + .067*p.seed + .015*Math.sin(phase*2.1) - .023*open
    const centre = .029*Math.sin(phase*1.5) + .19*span*p.flip
    const press = .07 - .18*open
    const bind = rest[p.type]
    for (const { sign, arm, collar, fore, wrist, index, thumb, clear, length, reach, a, b } of arms[p.type]) {
      // Stagger the wrists so the palm pads overlap and the thumbs pass
      // beside one another. The fingers lead slightly at impact.
      const tilt = (raised ? 1.24 : .64) + .24*p.seed + .22*sign + .06*Math.sin(phase*2.7)
      const s = Math.sin(tilt), c = Math.cos(tilt)
      x.set(-Math.sin(press), sign*s*Math.cos(press), sign*c*Math.cos(press))
      y.set(sign*Math.cos(press), s*Math.sin(press), c*Math.sin(press))
      hand.setFromRotationMatrix(basis.makeBasis(x, y, z.crossVectors(x, y)))
      pose[thumb].slerp(clear, 1 - .58*open)
      axis.set(centre + sign*(pad[p.type] + span), bind[arm].y + height - .015*sign,
        (raised ? .156 : .266) + .018*sign - .026*open)
      axis.sub(scratch.subVectors(bind[arm], bind[collar]).applyQuaternion(pose[collar]).add(bind[collar]))
      const distance = Math.min(axis.length(), .995*(length + reach))
      axis.normalize()
      pole.set(sign*(raised ? 1 : .42), raised ? -.26 : -1, .21)
      pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      const along = (length*length - reach*reach + distance*distance)/(2*distance)
      upper.copy(axis).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, length*length - along*along)))
      lower.copy(axis).multiplyScalar(distance).sub(upper).normalize()
      shoulder.setFromUnitVectors(a, upper.normalize())
      // Match forearm roll to the open palm. Express the solved rotations
      // relative to their parents without translating or stretching a bone.
      elbow.setFromUnitVectors(scratch.copy(b).applyQuaternion(hand), lower).multiply(hand)
      pose[arm].copy(pose[collar]).invert().multiply(shoulder)
      pose[fore].copy(shoulder).invert().multiply(elbow)
      pose[wrist].copy(elbow).invert().multiply(hand)
      for (let j = index; j < thumb; j++) pose[j].slerp(fingers[j], .24*open)
    }
  }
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
  const gesture = applause(rig, rest, moves)
  const rotations = () => rig.bones.map(() => new THREE.Quaternion())
  const people = places.slice(0, simple ? 12 : places.length).map(([x, z, type, dye], row) => {
    const seed = (row * .618034 + .17) % 1, flip = row % 2 ? 1 : -1
    const yaw = Math.atan2(-x, -z) * .53 + .26 * (seed - .5)
    const size = rig.types[type].size * (.943 + seed * .078)
    const base = new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(size * flip, size, size)).setPosition(x, 0, z)
    return { x, z, type, dye, row, seed, size, yaw, flip, base, pace: .87 + .25 * seed,
      pose: rotations(), from: rotations(), root: new THREE.Vector4(), start: new THREE.Vector4() }
  })
  const pixels = new Float32Array(people.length * count * 16)
  const poses = new THREE.DataTexture(pixels, count * 4, people.length, THREE.RGBAFormat, THREE.FloatType)
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader, fragmentShader,
    uniforms: { ...uniforms, poses: { value: poses }, weave: { value: textures.color },
      relief: { value: textures.normal }, shadeMap: { value: textures.mask } }
  })
  rig.types.forEach((_, type) => crowd.add(bodies(source, type, people, material, rig, rest[type])))

  const hats = headwear(people, { ...uniforms, poses: { value: poses } }, head, simple)
  crowd.add(hats)

  // Store each boot's centre and heading in otherwise unused fourth rows
  // of the skin matrices. The denser contact patch turns with the sole.
  const feet = ['l', 'r'].map(side => [rig.bones.indexOf('foot_' + side), rig.bones.indexOf('ball_' + side)])
  const contacts = new THREE.InstancedMesh(new THREE.PlaneGeometry(.72, .92), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { poses: { value: poses } },
    vertexShader: `uniform highp sampler2D poses; varying vec2 q;
      void main(){
        vec4 foot = texelFetch(poses,ivec2(7+4*(gl_InstanceID%2),gl_InstanceID/2),0);
        vec2 toe = foot.zw/max(length(foot.zw),.001);
        vec2 p = foot.xy+vec2(toe.y,-toe.x)*position.x-toe*position.y;
        q = 2.*uv-1.;
        gl_Position = projectionMatrix*viewMatrix*vec4(p.x,.002,p.y,1.);
      }`,
    fragmentShader: `varying vec2 q;
      void main(){
        vec2 sole=q*vec2(2.85,2.04);
        float contact=.54*(1.-smoothstep(.15,1.3,dot(sole,sole)));
        float soft=.39*(1.-smoothstep(.01,1.,dot(q,q)));
        gl_FragColor=vec4(0.,0.,0.,mix(soft,1.,contact));
      }`
  }), 2 * people.length)
  contacts.frustumCulled = false
  contacts.name = 'market-foot-shadows'
  crowd.add(contacts)

  // A new reaction starts from the on-screen blend, even midway through a
  // previous flinch. Root keys carry the maker's per-body sole corrections.
  let time = 0, chant = 0, wave = 0
  const spine = rig.bones.indexOf('spine_02')
  const world = rotations(), at = rig.bones.map(() => new THREE.Vector3())
  const next = new THREE.Quaternion(), gaze = new THREE.Quaternion(), angles = new THREE.Euler()
  const offset = new THREE.Vector3(), matrix = new THREE.Matrix4(), root = new THREE.Vector4()
  function play(p, name, fade, duration, start = time) {
    // A second call for applause should extend a spectator's current beat
    // without freezing their hands mid-stroke and restarting the clip.
    if (fade && !p.beat && duration !== Infinity && p.move === moves[name] && !p.move.once) {
      p.until = start + duration
      return
    }
    if (fade) {
      for (let j = 0; j < count; j++) p.from[j].copy(p.pose[j])
      p.start.copy(p.root)
    }
    if (fade && (p.move === moves.clapup || name === 'clapup')) fade = Math.max(fade, .33)
    p.move = moves[name]
    p.beat = duration === Infinity
    p.fade = fade
    p.since = start
    p.until = start + duration
    // The chant beats every .75 s. The .4 s clap fits twice into that beat.
    p.speed = p.beat ? (name === 'clap' ? .4/.375 : 1) : p.pace
    p.phase = p.move.once ? 0 : p.beat ? start * p.speed + p.seed * .08 : p.seed * p.move.time
  }
  function pose(p) {
    const clip = p.move, elapsed = time - p.since, turn = clip.joints, hips = clip.roots[p.type]
    const t = p.phase + elapsed * p.speed
    const frame = (clip.once ? Math.min(t, clip.time) : t % clip.time) * clip.frames / clip.time
    const a = Math.min(Math.floor(frame), clip.frames - 1), f = frame - a
    const blend = p.fade ? smoothstep(elapsed, 0, p.fade) : 1
    p.root.fromArray(hips, a * 4).lerp(root.fromArray(hips, (a + 1) * 4), f)
    if (blend < 1) p.root.lerp(p.start, 1 - blend)
    const bind = rest[p.type], phase = time * p.pace + p.row * 1.713
    for (let j = 0; j < count; ++j) {
      const q = p.pose[j], key = 4 * (a * count + j)
      q.fromArray(turn, key).normalize().slerp(next.fromArray(turn, key + 4 * count).normalize(), f)
    }
    gesture(p, t, phase)
    for (let j = 0; j < count; ++j) {
      const q = p.pose[j], parent = rig.up[j]
      if (blend < 1) q.slerp(p.from[j], 1 - blend)
      if (parent < 0) {
        world[j].copy(q)
        at[j].set(p.root.x, p.root.y, p.root.z)
      } else {
        world[j].multiplyQuaternions(world[parent], q)
        at[j].subVectors(bind[j], bind[parent]).applyQuaternion(world[parent]).add(at[parent])
      }
      if (j === spine) {
        // Shift weight above the hips, leaving the corrected soles planted.
        const age = time - p.hitAt
        const recoil = p.power * smoothstep(age,0,.13) * (1-smoothstep(age,.13,.56))
        const lean = .016*Math.sin(phase*1.37) + .032*(p.seed-.35) - .104*recoil
        gaze.setFromEuler(angles.set(lean,.23*p.look,.026*Math.sin(phase*.69)-.05*recoil*p.flip,'YXZ'))
        world[j].premultiply(gaze)
      } else if (j === head) {
        gaze.setFromEuler(angles.set(p.pitch + .024*Math.sin(phase),p.look + .04*Math.sin(phase*.7),.02*Math.sin(phase*.84),'YXZ'))
        world[j].slerp(gaze, p.attention)
      }
      offset.copy(bind[j]).applyQuaternion(world[j]).negate().add(at[j])
      matrix.makeRotationFromQuaternion(world[j]).setPosition(offset).premultiply(p.base)
      matrix.transpose().toArray(pixels, (p.row * count + j) * 16)
    }
    pixels[p.row * count * 16 + 12] = p.root.w // unused fourth row of the pelvis matrix
    for (let i = 0; i < 2; i++) {
      const o = (p.row * count + i + 1) * 16 + 12
      offset.lerpVectors(at[feet[i][0]], at[feet[i][1]], .58).applyMatrix4(p.base)
      pixels[o] = offset.x
      pixels[o + 1] = offset.z
      offset.subVectors(at[feet[i][1]], at[feet[i][0]]).transformDirection(p.base)
      pixels[o + 2] = offset.x
      pixels[o + 3] = offset.z
    }
  }

  function reset() {
    time = chant = wave = 0
    for (const p of people) {
      p.look = (Math.atan2(-p.x, -p.z) - p.yaw) * p.flip
      p.eyes = (p.crown - .115) * p.size
      p.pitch = Math.atan2(p.eyes-1.24,Math.hypot(p.x,p.z))
      p.attention = .76
      p.hitAt = -Infinity
      p.power = p.hitX = 0
      p.pending = p.follow = null
      p.serial = p.row
      p.cues = 0
      play(p, habits[p.row][0], 0, 1.4 + p.seed * 5)
      pose(p)
    }
    poses.needsUpdate = true
  }
  function update(dt = 0, real = dt, { x = 0, fighters } = {}) {
    time += dt
    for (const p of people) {
      if (p.pending && time >= p.pending.at) {
        const cue = p.pending
        p.pending = null
        play(p, cue.name, cue.fade, cue.hold, cue.at)
      } else if (!p.pending && time >= p.until) {
        if (p.follow) {
          play(p, p.follow, .28, 1.25 + p.seed)
          p.follow = null
        } else if (p.seed < chant) play(p, reaction(p, 'chant'), .34, Infinity)
        else {
          p.serial++
          const next = p.serial % 3 ? calm[p.serial % calm.length] : habits[p.row][0]
          play(p, next, .48, 2.4 + 2.8*p.seed)
        }
      }
      // Alternate allegiance without steering the whole crowd as a unit.
      // A nearby blow pulls attention away from that fighter briefly.
      const f = fighters?.length ? fighters[p.row % fighters.length] : null
      const age = time - p.hitAt
      const focus = smoothstep(age,0,.13) * (1-smoothstep(age,.48,1.32))
      const target = x + ((f?.x ?? x)-x) * (.36+.45*p.seed)
      const dx = target + (p.hitX-target)*focus - p.x
      const height = 1.24 + clamp(f?.y || 0,0,1.4) * (1-focus) - .36*focus
      const turn = clamp(Math.atan2(dx,-p.z) - p.yaw, -1.15, 1.15)
      const pitch = clamp(Math.atan2(p.eyes-height, Math.hypot(dx,p.z)), -.36, .4)
      const rate = 4 + 2*p.seed + 4*focus
      p.look = damp(p.look, p.flip * turn, rate, dt)
      p.pitch = damp(p.pitch, pitch, rate, dt)
      // When the hands come up to the mouth or cheek, keep the recorded
      // neck pose. Resume tracking gradually as the arms come down.
      p.attention = damp(p.attention, p.move.once ? .035 : .76, p.move.once ? 15 : 6, dt)
      pose(p)
    }
    poses.needsUpdate = true
  }
  function mood(name, amount = 1) {
    if (!['idle', 'cheer', 'chant', 'gasp', 'clap'].includes(name)) return
    const fright = name === 'gasp', sing = name === 'chant'
    chant = sing ? amount : 0
    if (!sing && name !== 'idle') wave = (wave + .382) % 1
    for (const p of people) {
      if (name === 'idle') {
        p.pending = p.follow = null
        p.until = time + .24*p.seed
        continue
      }
      if (p.follow) continue
      const join = sing ? p.seed : (p.seed + wave) % 1
      if (join >= amount) {
        if (p.beat || p.pending?.hold === Infinity) { p.pending = null; p.until = time + .24*p.seed }
        continue
      }
      if (sing && (p.beat || p.pending?.hold === Infinity)) continue
      const delay = .033 + .23 * join + .024 * Math.max(0,-p.z-2)
      p.serial++
      p.cues++
      p.pending = { at: time + delay, name: reaction(p, name), fade: fright ? .14 : .28,
        hold: sing ? Infinity : fright ? 1.5 + .68*p.seed : 1.2 + amount*1.25 + .55*p.seed }
    }
  }
  function slam({ x = 0, power = 1 } = {}) {
    for (const p of people) {
      const d = Math.hypot(p.x - x, p.z + 1.8)
      if (power <= 0 || d > 1.35 + power * 2.8 || p.follow) continue
      p.hitAt = time + .045 + d*.054 + p.seed*.055
      p.power = clamp(power,0,1.5)/(1+.32*d)
      p.hitX = x
      p.serial++
      p.cues++
      p.pending = { at: p.hitAt, name: reaction(p, 'gasp'), fade: .12, hold: .49 + .29*p.seed }
      p.follow = reaction(p, 'cheer')
    }
  }
  reset()
  return {
    group: crowd, update, slam, mood, reset,
    dispose() {
      crowd.removeFromParent()
      for (const mesh of crowd.children) mesh.geometry.dispose()
      contacts.material.dispose()
      hats.material.dispose()
      contacts.dispose()
      material.dispose()
      poses.dispose()
    }
  }
}
