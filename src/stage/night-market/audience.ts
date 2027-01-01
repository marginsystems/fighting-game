import { isMesh } from '../../geometry.ts'
import { frontFirst } from '../order.ts'
import { openCrowd, openMeshes, type MeshFile, type CrowdMove, type CrowdFile } from '../people.ts'
import type { Uniforms, StageFrame, Textures } from '../options.ts'
import type { ColorRepresentation, CylinderGeometry, LatheGeometry, ShaderMaterial, SphereGeometry } from 'three'
import * as THREE from 'three'
import { streetLight } from './light.ts'

const places = [
  [-5.86, -1.77, 2, 0x925535],
  [-4.7, -1.93, 3, 0x28675d],
  [-4.03, -1.65, 0, 0x743346],
  [-3.38, -1.95, 1, 0xa58456],
  [-2.73, -1.66, 4, 0x23595c],
  [-2.08, -2.01, 2, 0x456581],
  [-1.36, -1.74, 3, 0x933448],
  [2.75, -1.67, 0, 0x386d61],
  [3.37, -1.85, 3, 0xb16f39],
  [4.05, -1.99, 4, 0x572e3c],
  [4.7, -1.68, 1, 0x386171],
  [5.87, -1.78, 0, 0x9b6039],
  [0.1, -6.3, 4, 0x6b3633],
  [1.23, -7.15, 1, 0x90774f],
  [1.92, -6.15, 3, 0x35665c],
]
const complexions = [0xd39b74, 0xb97c5c, 0x815037, 0xc08869, 0xa66d51, 0x95583e]
const reed: Record<number, number[]> = {
  0: [0.232, 0.14, 0xb98149],
  3: [0.249, 0.117, 0xc19a69],
  5: [0.261, 0.111, 0x965836],
  8: [0.217, 0.139, 0x88553a],
  11: [0.242, 0.126, 0xce9653],
  13: [0.232, 0.108, 0xc09763],
}
const knots = new Set([1, 6, 7, 10, 14])
const wraps = new Set([0, 1, 4, 6, 8, 10, 12, 13])
const beards = new Set([0, 3, 5, 9, 12])
const habits = [
  ['fold', 'back', 'shout'],
  ['talk', 'mouth', 'clap'],
  ['stand', 'ward', 'both'],
  ['no', 'mouth', 'clap'],
  ['clap', 'back', 'fist'],
  ['stand', 'mouth', 'shout'],
  ['talk', 'ward', 'wave'],
  ['fold', 'gasp', 'clapup'],
  ['talk', 'back', 'clap'],
  ['no', 'ward', 'fist'],
  ['stand', 'gasp', 'both'],
  ['clap', 'mouth', 'shout'],
  ['stand', 'back', 'clapup'],
  ['no', 'mouth', 'clap'],
  ['fold', 'gasp', 'wave'],
]
const calm = ['stand', 'talk', 'fold', 'no', 'stand', 'clap', 'talk']
const reactions: Record<string, string[]> = {
  gasp: ['gasp', 'mouth', 'ward', 'mouth'],
  cheer: ['clap', 'fist', 'both', 'shout', 'clapup', 'wave'],
  clap: ['clapup', 'clap'],
}
const underBrim: Record<string, string[]> = { gasp: ['back', 'mouth'], cheer: ['shout', 'clap'], clap: ['clap'] }
function reaction(p: Spectator, name: string) {
  if (name === 'chant') return reed[p.row] ? 'clap' : p.row % 3 ? 'chant' : 'pair'
  if (p.cues % 2 && name !== 'clap') return habits[p.row][name === 'gasp' ? 1 : 2]
  const actions = (reed[p.row] ? underBrim : reactions)[name]
  const action = actions[p.serial % actions.length]
  return action === 'clapup' && p.type === 3 ? 'clap' : action
}
const { clamp, damp, smoothstep } = THREE.MathUtils

interface Motion extends CrowdMove {
  joints: Int16Array
  roots: Float32Array[]
}
interface Spectator {
  x: number
  z: number
  type: number
  dye: number
  row: number
  seed: number
  size: number
  yaw: number
  flip: number
  base: THREE.Matrix4
  pace: number
  pose: THREE.Quaternion[]
  from: THREE.Quaternion[]
  root: THREE.Vector4
  start: THREE.Vector4
  centre: number
  crown: number
  move: Motion
  beat: boolean
  fade: number
  since: number
  until: number
  speed: number
  phase: number
  look: number
  eyes: number
  pitch: number
  attention: number
  hitAt: number
  hitX: number
  power: number
  pending: { at: number; name: string; fade: number; hold: number } | null
  follow: string | null
  serial: number
  cues: number
}

const vertexShader = `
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
    float lift = smoothstep(-.007,.042,crop)*(1.-.88*outfit.x);
    float top = smoothstep(-.054,0.,fit.y);
    p += vec3(p.x*(.11-.14*top),.006+.018*top*(1.-smoothstep(.012,.084,abs(p.x))),p.z*.07-.009*outfit.y)*lift;
    cut.y = fit.y;
  }
  streetAt = vec4(p,1.)*skin;
  if(id==5){
    float sole = fit.y * length(skin[1].xyz);
    streetAt.y = max(.001,mix(.001+sole,streetAt.y,smoothstep(.004,.084,sole)));
  }
  basis = mat3(skin);
  gl_Position = hide ? vec4(0.,0.,2.,1.) : projectionMatrix*viewMatrix*vec4(streetAt,1.);
}`

const fragmentShader = `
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
    float skin = tex.a*smoothstep(.055,.21,tex.g);
    vec3 clean = mix(tex.rgb,sqrt(.5*tex.rgb),.58);
    albedo = mix(albedo,clean*dye.rgb*vec3(2.24,2.41,2.48),skin);
    occlusion = mix(occlusion,1.,.61);
    roughness = mix(.33,.56,tex.a);
  }else if(id==2){
    albedo = dye.rgb*(.48+1.22*tex.g);
    occlusion = mix(occlusion,1.,.61);
    roughness = .81;
  }
  if(id==0){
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

export function spectatorFaces(index: Uint16Array, part: Uint8Array): Uint16Array<ArrayBuffer> {
  const keep = new Set([0, 1, 2, 3, 4, 5, 9, 10, 14])
  const result = new Uint16Array(index.length)
  let n = 0
  for (let i = 0; i + 2 < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2]
    if (!keep.has(part[a]) || !keep.has(part[b]) || !keep.has(part[c])) continue
    result[n++] = a
    result[n++] = b
    result[n++] = c
  }
  return result.subarray(0, n)
}

function fitHands(p: Float32Array, part: Uint8Array, rig: CrowdFile, bind: THREE.Vector3[]) {
  const wrist = bind[rig.bones.indexOf('hand_l')]
  const ends = ['thumb', 'index', 'middle', 'ring', 'pinky'].map((finger) => {
    const j = rig.bones.indexOf(finger + '_03_l')
    return { joint: bind[j], axis: bind[j].clone().sub(bind[rig.up[j]]).normalize() }
  })
  const v = new THREE.Vector3(),
    delta = new THREE.Vector3()
  for (let i = 0; i < part.length; i++) {
    if (part[i] !== 2 && part[i] !== 3) continue
    v.fromArray(p, 3 * i)
    const sign = Math.sign(v.x)
    v.x = Math.abs(v.x)
    const distance = v.x - wrist.x
    if (distance < -0.115) continue
    if (part[i] === 3 || distance < 0.021) {
      const sleeve = part[i] === 3
      const amount = sleeve ? smoothstep(distance, -0.115, -0.022) : 1 - smoothstep(distance, -0.023, 0.021)
      v.x += (sleeve ? 0.009 : -0.021) * amount
      v.y += (v.y - wrist.y) * (sleeve ? -0.39 : 0.12) * amount
      v.z += (v.z - wrist.z) * (sleeve ? -0.39 : 0.12) * amount
    } else if (distance > 0.12 || v.z - wrist.z > 0.046) {
      let tip = ends[0]
      for (const end of ends) if (v.distanceToSquared(end.joint) < v.distanceToSquared(tip.joint)) tip = end
      const length = Math.max(0, delta.subVectors(v, tip.joint).dot(tip.axis))
      v.addScaledVector(tip.axis, -0.33 * length)
    }
    v.x *= sign
    v.toArray(p, 3 * i)
  }
}

function bodies(
  source: MeshFile,
  type: number,
  people: Spectator[],
  material: ShaderMaterial,
  rig: CrowdFile,
  bind: THREE.Vector3[],
) {
  const t = source.types[type],
    g = new THREE.InstancedBufferGeometry()
  const attr = <T extends Uint16Array | Uint8Array>(
    name: string,
    Type: new (file: ArrayBuffer, offset: number, count: number) => T,
    key: 'uv' | 'bones' | 'weights' | 'part',
    size: number,
    normalized = false,
  ) => {
    const data = source.read(Type, t[key], t.points * size)
    g.setAttribute(name, new THREE.BufferAttribute(data, size, normalized))
    return data
  }
  const p = source.read(Float32Array, t.place, t.points * 3).slice()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  attr('uv', Uint16Array, 'uv', 2, true)
  attr('bones', Uint8Array, 'bones', 4)
  attr('weights', Uint8Array, 'weights', 4, true)
  const part = attr('part', Uint8Array, 'part', 1)
  fitHands(p, part, rig, bind)
  const index = source.read(Uint16Array, t.index, t.triangles * 3)
  g.setIndex(new THREE.BufferAttribute(spectatorFaces(index, part), 1))
  frontFirst(g)
  const fit = new Float32Array(t.points * 2),
    floor = [Infinity, Infinity]
  let crown = 0,
    front = -Infinity,
    back = Infinity
  for (let i = 0; i < t.points; ++i) {
    const side = +(p[3 * i] > 0)
    if (!part[i]) crown = Math.max(crown, p[3 * i + 1])
    if (part[i] === 5) floor[side] = Math.min(floor[side], p[3 * i + 1])
  }
  for (let i = 0; i < t.points; ++i) {
    const x = p[i * 3],
      y = p[i * 3 + 1],
      z = p[i * 3 + 2]
    if (part[i] === 5) fit[i * 2 + 1] = y - floor[+(x > 0)]
    if (part[i]) continue
    const h = y - crown
    if (h > -0.08) {
      front = Math.max(front, z)
      back = Math.min(back, z)
    }
    fit[i * 2] = h + 0.169 - 0.112 * smoothstep(z, -0.079, 0.062) + 0.007 * Math.sin(83 * x + 13 * z)
    fit[i * 2 + 1] = h
  }
  g.setAttribute('fit', new THREE.BufferAttribute(fit, 2))
  const instances = people.filter((p) => p.type === type)
  for (const p of instances) {
    p.crown = crown
    p.centre = (front + back) * 0.5
  }
  const add = (name: string, n: number, fn: (p: Spectator) => number | number[]) =>
    g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(instances.flatMap(fn)), n))
  add('guest', 1, (p) => p.row)
  add('coat', 4, (p) => [...new THREE.Color(p.dye).toArray(), p.seed])
  add('complexion', 4, (p) => [
    ...new THREE.Color(complexions[p.row % complexions.length]).toArray(),
    +beards.has(p.row),
  ])
  add('outfit', 4, (p) => [
    reed[p.row] ? 1 : 0,
    +knots.has(p.row),
    p.type === 2 ? 0.86 : p.row === 10 ? 0.4 : 0,
    +wraps.has(p.row),
  ])
  g.instanceCount = instances.length
  const mesh = new THREE.Mesh(g, material)
  mesh.name = 'market-spectators-' + t.name
  mesh.frustumCulled = false
  return mesh
}

function headwear(people: Spectator[], uniforms: Uniforms, head: number, simple: boolean) {
  const pos: number[] = [],
    norm: number[] = [],
    st: number[] = [],
    detail: number[] = [],
    shade: number[] = [],
    index: number[] = []
  function add(
    p: Spectator,
    part: number,
    shape: LatheGeometry | CylinderGeometry | SphereGeometry,
    colour: ColorRepresentation,
  ) {
    const offset = pos.length / 3,
      a = shape.attributes
    const dye = new THREE.Color(colour)
    for (let i = 0; i < a.position.count; i++) {
      pos.push(a.position.getX(i), p.crown + a.position.getY(i), p.centre + a.position.getZ(i))
      norm.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i))
      st.push(a.uv.getX(i), a.uv.getY(i))
      detail.push(p.row, part)
      shade.push(dye.r, dye.g, dye.b)
    }
    if (shape.index) for (const i of shape.index.array) index.push(offset + i)
    shape.dispose()
  }
  for (const p of people) {
    if (reed[p.row]) {
      const [width, rise, dye] = reed[p.row]
      const brim = new THREE.LatheGeometry(
        [
          [0, 0.06],
          [0.25, 0.1],
          [0.3, 0.3],
          [0.3, 0.62],
          [0.68, 0.24],
          [0.98, -0.07],
          [1, -0.05],
          [1, 0],
          [0.98, 0.03],
          [0.66, 0.35],
          [0.34, 0.72],
          [0.14, 0.96],
          [0.08, 1],
          [0, 1],
        ].map(([r, y]) => new THREE.Vector2(width * r, rise * y)),
        simple ? 20 : 42,
      )
      brim
        .rotateX(-0.04)
        .rotateZ(0.21 * (p.seed - 0.5))
        .translate(0, 0.032 - 0.8 * rise, 0)
      add(p, 0, brim, dye)
    } else if (knots.has(p.row)) {
      const high = p.row === 6 || p.row === 7,
        woman = p.type === 3
      const y = high ? 0.008 : -0.037,
        z = high ? -0.05 : -0.091,
        r = woman ? 0.055 : 0.042
      const top = new THREE.LatheGeometry(
        [
          [0, -1],
          [0.64, -0.87],
          [0.75, -0.62],
          [0.7, -0.4],
          [0.94, -0.23],
          [1, 0.24],
          [0.83, 0.72],
          [0.42, 0.92],
          [0, 0.76],
        ].map(([a, b]) => new THREE.Vector2(a * r, b * r)),
        simple ? 10 : 18,
      )
      add(p, 1, top.rotateX(-0.56).translate(0, y, z), p.row === 10 ? 0x51473e : 0x281c18)
      if (woman && !simple) {
        const angle = p.row === 6 ? 1.23 : 1.84
        add(p, 2, new THREE.CylinderGeometry(0.004, 0.002, 0.17, 7).rotateZ(angle).translate(0, y, z), 0xb48246)
        add(
          p,
          2,
          new THREE.SphereGeometry(0.01, 8, 6).translate(-0.085 * Math.sin(angle), y + 0.085 * Math.cos(angle), z),
          0xc65132,
        )
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(index)
  for (const [name, data, n] of [
    ['position', pos, 3],
    ['normal', norm, 3],
    ['uv', st, 2],
    ['detail', detail, 2],
    ['shade', shade, 3],
  ] as const) {
    g.setAttribute(name, new THREE.Float32BufferAttribute(data, n))
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    defines: { HEAD: head * 4 },
    side: THREE.DoubleSide,
    vertexShader: `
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
    fragmentShader: `
      ${streetLight}
      uniform float rain;
      varying vec3 pos,face,tint;
      varying vec2 st;
      varying float kind;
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

function applause(rig: CrowdFile, rest: THREE.Vector3[][], moves: Record<string, Motion>) {
  const id = (name: string) => rig.bones.indexOf(name)
  const v = () => new THREE.Vector3()
  const axis = v(),
    pole = v(),
    upper = v(),
    lower = v(),
    scratch = v()
  const x = v(),
    y = v(),
    z = v(),
    basis = new THREE.Matrix4()
  const shoulder = new THREE.Quaternion(),
    elbow = new THREE.Quaternion(),
    hand = new THREE.Quaternion()
  const arms = rest.map((bind) =>
    ['l', 'r'].map((side) => {
      const wrist = id('hand_' + side),
        fore = rig.up[wrist],
        arm = rig.up[fore],
        collar = rig.up[arm]
      const a = v().subVectors(bind[fore], bind[arm]),
        b = v().subVectors(bind[wrist], bind[fore])
      const length = a.length(),
        reach = b.length()
      const thumb = id('thumb_01_' + side)
      const ray = v().subVectors(bind[id('thumb_03_' + side)], bind[thumb])
      const flat = ray.clone()
      flat.y = bind[wrist].y - bind[thumb].y
      const clear = new THREE.Quaternion().setFromUnitVectors(ray.normalize(), flat.normalize())
      return {
        sign: side === 'l' ? 1 : -1,
        arm,
        collar,
        fore,
        wrist,
        thumb,
        clear,
        index: id('index_01_' + side),
        length,
        reach,
        a: a.normalize(),
        b: b.normalize(),
      }
    }),
  )
  const pad = [0.04, 0.037, 0.036, 0.023, 0.035]
  const fingers = rig.bones.map((_, j: number) =>
    new THREE.Quaternion().fromArray(moves.talk.joints, 4 * j).normalize(),
  )
  const first = id('index_01_l')
  return function gesture(p: Spectator, t: number, phase: number) {
    const pose = p.pose,
      raised = p.move === moves.clapup
    const clap = p.move === moves.clap || raised
    const idle = p.move === moves.stand || p.move === moves.no || p.move === moves.fold
    if (idle) {
      const relax = (p.move === moves.fold ? 0.31 : 0.65) + 0.12 * p.seed + 0.065 * Math.sin(phase * 2)
      for (let j = first; j < pose.length; j++) pose[j].slerp(fingers[j], relax)
    }
    if (!clap) return

    const cycle = t / (raised ? 0.5 : 0.4) + (p.beat ? 0 : 0.064 * Math.sin(phase * 3.1))
    const u = cycle - Math.floor(cycle)
    const open = 1 - (1 - clamp((u - 0.055) / 0.5, 0, 1)) ** 2 - clamp((u - 0.555) / 0.405, 0, 1) ** 2
    const span = open * (0.115 + 0.06 * p.seed + 0.019 * Math.sin(phase * 4))
    const height = (raised ? 0.344 : -0.185) + 0.067 * p.seed + 0.015 * Math.sin(phase * 2.1) - 0.023 * open
    const centre = 0.029 * Math.sin(phase * 1.5) + 0.19 * span * p.flip
    const press = 0.07 - 0.18 * open
    const bind = rest[p.type]
    for (const { sign, arm, collar, fore, wrist, index, thumb, clear, length, reach, a, b } of arms[p.type]) {
      const tilt = (raised ? 1.24 : 0.64) + 0.24 * p.seed + 0.22 * sign + 0.06 * Math.sin(phase * 2.7)
      const s = Math.sin(tilt),
        c = Math.cos(tilt)
      x.set(-Math.sin(press), sign * s * Math.cos(press), sign * c * Math.cos(press))
      y.set(sign * Math.cos(press), s * Math.sin(press), c * Math.sin(press))
      hand.setFromRotationMatrix(basis.makeBasis(x, y, z.crossVectors(x, y)))
      pose[thumb].slerp(clear, 1 - 0.58 * open)
      axis.set(
        centre + sign * (pad[p.type] + span),
        bind[arm].y + height - 0.015 * sign,
        (raised ? 0.156 : 0.266) + 0.018 * sign - 0.026 * open,
      )
      axis.sub(scratch.subVectors(bind[arm], bind[collar]).applyQuaternion(pose[collar]).add(bind[collar]))
      const distance = Math.min(axis.length(), 0.995 * (length + reach))
      axis.normalize()
      pole.set(sign * (raised ? 1 : 0.42), raised ? -0.26 : -1, 0.21)
      pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      const along = (length * length - reach * reach + distance * distance) / (2 * distance)
      upper
        .copy(axis)
        .multiplyScalar(along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, length * length - along * along)))
      lower.copy(axis).multiplyScalar(distance).sub(upper).normalize()
      shoulder.setFromUnitVectors(a, upper.normalize())
      elbow.setFromUnitVectors(scratch.copy(b).applyQuaternion(hand), lower).multiply(hand)
      pose[arm].copy(pose[collar]).invert().multiply(shoulder)
      pose[fore].copy(shoulder).invert().multiply(elbow)
      pose[wrist].copy(elbow).invert().multiply(hand)
      for (let j = index; j < thumb; j++) pose[j].slerp(fingers[j], 0.24 * open)
    }
  }
}

interface AudienceOptions {
  group: THREE.Group
  uniforms: Uniforms
  file: ArrayBuffer | null
  near: ArrayBuffer | null
  textures: Textures
  simple: boolean
}
interface Audience {
  group: THREE.Group
  update: (dt?: number, _real?: number, frame?: StageFrame & { x?: number }) => void
  slam: (hit?: { x?: number; power?: number }) => void
  mood: (name: string, amount?: number) => void
  reset: () => void
  dispose(): void
}
export function createAudience({ group, uniforms, file, near, textures, simple }: AudienceOptions): Audience {
  const crowd = new THREE.Group()
  crowd.name = 'market-audience'
  group.add(crowd)
  if (!file)
    return {
      group: crowd,
      update() {},
      mood() {},
      slam() {},
      reset() {},
      dispose() {
        crowd.removeFromParent()
      },
    }
  const rig = openCrowd(file),
    count = rig.bones.length,
    head = rig.bones.indexOf('Head')
  let source: MeshFile = rig
  if (!simple && near) {
    try {
      const fine = openMeshes(near)
      if (fine.types.length === rig.types.length) source = fine
    } catch {}
  }
  const moves = Object.fromEntries(
    rig.moves.map((m) => [
      m.name,
      {
        ...m,
        joints: rig.read(Int16Array, m.turn, (m.frames + 1) * count * 4),
        roots: m.place.map((off) => rig.read(Float32Array, off, (m.frames + 1) * 4)),
      },
    ]),
  )
  const rest = rig.types.map((t) => t.joints.map((j) => new THREE.Vector3(...j)))
  const gesture = applause(rig, rest, moves)
  const rotations = () => rig.bones.map(() => new THREE.Quaternion())
  const people: Spectator[] = places.slice(0, simple ? 12 : places.length).map(([x, z, type, dye], row) => {
    const seed = (row * 0.618034 + 0.17) % 1,
      flip = row % 2 ? 1 : -1
    const yaw = Math.atan2(-x, -z) * 0.53 + 0.26 * (seed - 0.5)
    const size = rig.types[type].size * (0.943 + seed * 0.078)
    const base = new THREE.Matrix4()
      .makeRotationY(yaw)
      .scale(new THREE.Vector3(size * flip, size, size))
      .setPosition(x, 0, z)
    return {
      x,
      z,
      type,
      dye,
      row,
      seed,
      size,
      yaw,
      flip,
      base,
      pace: 0.87 + 0.25 * seed,
      pose: rotations(),
      from: rotations(),
      root: new THREE.Vector4(),
      start: new THREE.Vector4(),
      centre: 0,
      crown: 0,
      move: moves.stand,
      beat: false,
      fade: 0,
      since: 0,
      until: 0,
      speed: 1,
      phase: 0,
      look: 0,
      eyes: 0,
      pitch: 0,
      attention: 0,
      hitAt: -Infinity,
      hitX: 0,
      power: 0,
      pending: null,
      follow: null,
      serial: row,
      cues: 0,
    }
  })
  const pixels = new Float32Array(people.length * count * 16)
  const poses = new THREE.DataTexture(pixels, count * 4, people.length, THREE.RGBAFormat, THREE.FloatType)
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    vertexShader,
    fragmentShader,
    uniforms: {
      ...uniforms,
      poses: { value: poses },
      weave: { value: textures.color },
      relief: { value: textures.normal },
      shadeMap: { value: textures.mask },
    },
  })
  rig.types.forEach((_, type) => crowd.add(bodies(source, type, people, material, rig, rest[type])))

  const hats = headwear(people, { ...uniforms, poses: { value: poses } }, head, simple)
  crowd.add(hats)

  const feet = ['l', 'r'].map((side) => [rig.bones.indexOf('foot_' + side), rig.bones.indexOf('ball_' + side)])
  const contacts = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.72, 0.92),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { poses: { value: poses } },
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
      }`,
    }),
    2 * people.length,
  )
  contacts.frustumCulled = false
  contacts.name = 'market-foot-shadows'
  crowd.add(contacts)

  let time = 0,
    chant = 0,
    wave = 0
  const spine = rig.bones.indexOf('spine_02')
  const world = rotations(),
    at = rig.bones.map(() => new THREE.Vector3())
  const next = new THREE.Quaternion(),
    gaze = new THREE.Quaternion(),
    angles = new THREE.Euler()
  const offset = new THREE.Vector3(),
    matrix = new THREE.Matrix4(),
    root = new THREE.Vector4()
  function play(p: Spectator, name: string, fade: number, duration: number, start = time) {
    if (fade && !p.beat && duration !== Infinity && p.move === moves[name] && !p.move.once) {
      p.until = start + duration
      return
    }
    if (fade) {
      for (let j = 0; j < count; j++) p.from[j].copy(p.pose[j])
      p.start.copy(p.root)
    }
    if (fade && (p.move === moves.clapup || name === 'clapup')) fade = Math.max(fade, 0.33)
    p.move = moves[name]
    p.beat = duration === Infinity
    p.fade = fade
    p.since = start
    p.until = start + duration
    p.speed = p.beat ? (name === 'clap' ? 0.4 / 0.375 : 1) : p.pace
    p.phase = p.move.once ? 0 : p.beat ? start * p.speed + p.seed * 0.08 : p.seed * p.move.time
  }
  function pose(p: Spectator) {
    const clip = p.move,
      elapsed = time - p.since,
      turn = clip.joints,
      hips = clip.roots[p.type]
    const t = p.phase + elapsed * p.speed
    const frame = ((clip.once ? Math.min(t, clip.time) : t % clip.time) * clip.frames) / clip.time
    const a = Math.min(Math.floor(frame), clip.frames - 1),
      f = frame - a
    const blend = p.fade ? smoothstep(elapsed, 0, p.fade) : 1
    p.root.fromArray(hips, a * 4).lerp(root.fromArray(hips, (a + 1) * 4), f)
    if (blend < 1) p.root.lerp(p.start, 1 - blend)
    const bind = rest[p.type],
      phase = time * p.pace + p.row * 1.713
    for (let j = 0; j < count; ++j) {
      const q = p.pose[j],
        key = 4 * (a * count + j)
      q.fromArray(turn, key)
        .normalize()
        .slerp(next.fromArray(turn, key + 4 * count).normalize(), f)
    }
    gesture(p, t, phase)
    for (let j = 0; j < count; ++j) {
      const q = p.pose[j],
        parent = rig.up[j]
      if (blend < 1) q.slerp(p.from[j], 1 - blend)
      if (parent < 0) {
        world[j].copy(q)
        at[j].set(p.root.x, p.root.y, p.root.z)
      } else {
        world[j].multiplyQuaternions(world[parent], q)
        at[j].subVectors(bind[j], bind[parent]).applyQuaternion(world[parent]).add(at[parent])
      }
      if (j === spine) {
        const age = time - p.hitAt
        const recoil = p.power * smoothstep(age, 0, 0.13) * (1 - smoothstep(age, 0.13, 0.56))
        const lean = 0.016 * Math.sin(phase * 1.37) + 0.032 * (p.seed - 0.35) - 0.104 * recoil
        gaze.setFromEuler(
          angles.set(lean, 0.23 * p.look, 0.026 * Math.sin(phase * 0.69) - 0.05 * recoil * p.flip, 'YXZ'),
        )
        world[j].premultiply(gaze)
      } else if (j === head) {
        gaze.setFromEuler(
          angles.set(
            p.pitch + 0.024 * Math.sin(phase),
            p.look + 0.04 * Math.sin(phase * 0.7),
            0.02 * Math.sin(phase * 0.84),
            'YXZ',
          ),
        )
        world[j].slerp(gaze, p.attention)
      }
      offset.copy(bind[j]).applyQuaternion(world[j]).negate().add(at[j])
      matrix.makeRotationFromQuaternion(world[j]).setPosition(offset).premultiply(p.base)
      matrix.transpose().toArray(pixels, (p.row * count + j) * 16)
    }
    pixels[p.row * count * 16 + 12] = p.root.w
    for (let i = 0; i < 2; i++) {
      const o = (p.row * count + i + 1) * 16 + 12
      offset.lerpVectors(at[feet[i][0]], at[feet[i][1]], 0.58).applyMatrix4(p.base)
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
      p.eyes = (p.crown - 0.115) * p.size
      p.pitch = Math.atan2(p.eyes - 1.24, Math.hypot(p.x, p.z))
      p.attention = 0.76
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
  function update(dt = 0, _real = dt, { x = 0, fighters }: StageFrame & { x?: number } = {}) {
    time += dt
    for (const p of people) {
      if (p.pending && time >= p.pending.at) {
        const cue = p.pending
        p.pending = null
        play(p, cue.name, cue.fade, cue.hold, cue.at)
      } else if (!p.pending && time >= p.until) {
        if (p.follow) {
          play(p, p.follow, 0.28, 1.25 + p.seed)
          p.follow = null
        } else if (p.seed < chant) play(p, reaction(p, 'chant'), 0.34, Infinity)
        else {
          p.serial++
          const next = p.serial % 3 ? calm[p.serial % calm.length] : habits[p.row][0]
          play(p, next, 0.48, 2.4 + 2.8 * p.seed)
        }
      }
      const f = fighters?.length ? fighters[p.row % fighters.length] : null
      const age = time - p.hitAt
      const focus = smoothstep(age, 0, 0.13) * (1 - smoothstep(age, 0.48, 1.32))
      const target = x + ((f?.x ?? x) - x) * (0.36 + 0.45 * p.seed)
      const dx = target + (p.hitX - target) * focus - p.x
      const height = 1.24 + clamp(f?.y || 0, 0, 1.4) * (1 - focus) - 0.36 * focus
      const turn = clamp(Math.atan2(dx, -p.z) - p.yaw, -1.15, 1.15)
      const pitch = clamp(Math.atan2(p.eyes - height, Math.hypot(dx, p.z)), -0.36, 0.4)
      const rate = 4 + 2 * p.seed + 4 * focus
      p.look = damp(p.look, p.flip * turn, rate, dt)
      p.pitch = damp(p.pitch, pitch, rate, dt)
      p.attention = damp(p.attention, p.move.once ? 0.035 : 0.76, p.move.once ? 15 : 6, dt)
      pose(p)
    }
    poses.needsUpdate = true
  }
  function mood(name: string, amount = 1) {
    if (!['idle', 'cheer', 'chant', 'gasp', 'clap'].includes(name)) return
    const fright = name === 'gasp',
      sing = name === 'chant'
    chant = sing ? amount : 0
    if (!sing && name !== 'idle') wave = (wave + 0.382) % 1
    for (const p of people) {
      if (name === 'idle') {
        p.pending = p.follow = null
        p.until = time + 0.24 * p.seed
        continue
      }
      if (p.follow) continue
      const join = sing ? p.seed : (p.seed + wave) % 1
      if (join >= amount) {
        if (p.beat || p.pending?.hold === Infinity) {
          p.pending = null
          p.until = time + 0.24 * p.seed
        }
        continue
      }
      if (sing && (p.beat || p.pending?.hold === Infinity)) continue
      const delay = 0.033 + 0.23 * join + 0.024 * Math.max(0, -p.z - 2)
      p.serial++
      p.cues++
      p.pending = {
        at: time + delay,
        name: reaction(p, name),
        fade: fright ? 0.14 : 0.28,
        hold: sing ? Infinity : fright ? 1.5 + 0.68 * p.seed : 1.2 + amount * 1.25 + 0.55 * p.seed,
      }
    }
  }
  function slam({ x = 0, power = 1 }: { x?: number; power?: number } = {}) {
    for (const p of people) {
      const d = Math.hypot(p.x - x, p.z + 1.8)
      if (power <= 0 || d > 1.35 + power * 2.8 || p.follow) continue
      p.hitAt = time + 0.045 + d * 0.054 + p.seed * 0.055
      p.power = clamp(power, 0, 1.5) / (1 + 0.32 * d)
      p.hitX = x
      p.serial++
      p.cues++
      p.pending = { at: p.hitAt, name: reaction(p, 'gasp'), fade: 0.12, hold: 0.49 + 0.29 * p.seed }
      p.follow = reaction(p, 'cheer')
    }
  }
  reset()
  return {
    group: crowd,
    update,
    slam,
    mood,
    reset,
    dispose() {
      crowd.removeFromParent()
      for (const mesh of crowd.children) if (isMesh(mesh)) mesh.geometry.dispose()
      contacts.material.dispose()
      hats.material.dispose()
      contacts.dispose()
      material.dispose()
      poses.dispose()
    },
  }
}
