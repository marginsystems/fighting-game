import * as THREE from 'three'
import { clamp, lerp, smooth } from '../../math.js'
import { dapple, air } from './dapple.js'

const { sin, cos, PI, atan2, sqrt, max, floor } = Math
const tau = 2 * PI
const sides = [-1, 1]

// One skeleton and one draw for the residents of the spring. Model each in
// its rest pose facing +X, with the tips of its toes on y=0. A section is
// [x,y,z,height radius,width radius,optional joint] in metres.
function anatomy(simple) {
  const bones = [], xyz = [], colours = [], faces = [], jointIDs = [], weights = []
  const paints = new Map()
  const vector = (row, v) => v.set(row[0], row[1], row[2])
  const tangent = new THREE.Vector3(), up = new THREE.Vector3(), across = new THREE.Vector3()
  function joint(parent, x = 0, y = 0, z = 0) {
    const b = new THREE.Bone()
    b.userData = { slot: bones.length, pivot: new THREE.Vector3(x, y, z) }
    bones.push(b)
    if (parent) {
      parent.add(b)
      b.position.copy(b.userData.pivot).sub(parent.userData.pivot)
    }
    return b
  }
  function loft(bone, rows, count, paint) {
    const n = simple ? max(4, Math.round(count * .61)) : count
    for (let j = 0; j < rows.length; j++) {
      const [x,y,z,h,w = h,link = bone] = rows[j]
      vector(rows[Math.min(j + 1, rows.length - 1)], tangent).sub(vector(rows[max(0,j - 1)], up)).normalize()
      if (Math.abs(tangent.y) > .95) up.set(1,0,0)
      else up.set(0,1,0)
      across.crossVectors(tangent, up).normalize()
      up.crossVectors(across, tangent)
      const start = xyz.length / 3
      for (let k = 0; k < n; k++) {
        const a = tau * k / n, u = cos(a), v = sin(a)
        xyz.push(x + h*u*up.x + w*v*across.x, y + h*u*up.y + w*v*across.y, z + h*u*up.z + w*v*across.z)
        const hex = typeof paint === 'number' ? paint : paint(j, u, v, k)
        if (!paints.has(hex)) paints.set(hex, new THREE.Color(hex))
        const c = paints.get(hex)
        colours.push(c.r, c.g, c.b)
        jointIDs.push(link.userData.slot, 0, 0, 0)
        weights.push(1, 0, 0, 0)
        if (j) {
          const l = start + k, r = start + (k + 1) % n
          faces.push(l - n, r - n, l, l, r - n, r)
        }
      }
    }
  }
  function bead(bone, x, y, z, r, colour) {
    loft(bone, [-1,-.7,0,.7,1].map(k => [x + r*k, y, z, r*sqrt(1 - k*k)]), 8, colour)
  }
  function eye(bone, x, y, z, r, rim) {
    for (const s of sides) {
      bead(bone,x,y,s*z,r,rim)
      bead(bone,x+.12*r,y,s*(z+.35*r),.87*r,0x151214)
      bead(bone,x+.38*r,y+.38*r,s*(z+1.05*r),.20*r,0xd9ddcb)
    }
  }
  function finish(group, uniforms) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours,3))
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(jointIDs,4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights,4))
    geo.setIndex(faces)
    geo.computeVertexNormals()
    const material = new THREE.ShaderMaterial({
      uniforms, vertexColors: true, defines: { SHAFT_STEPS: simple ? 1 : 3 },
      vertexShader, fragmentShader,
    })
    const mesh = new THREE.SkinnedMesh(geo, material)
    mesh.name = 'Kingfishers and striped skinks'
    mesh.castShadow = true
    mesh.frustumCulled = false
    mesh.add(...bones.filter(b => !b.parent))
    mesh.bind(new THREE.Skeleton(bones))
    group.add(mesh)
    return () => {
      mesh.removeFromParent()
      mesh.skeleton.dispose()
      geo.dispose()
      material.dispose()
    }
  }
  return { simple, joint, loft, eye, finish }
}

// The six opposing hemispheres are directional irradiance, already integrated
// in Cycles. Keep the two halves separate so supers can cool the skylight.
const vertexShader = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 at, surface, pigment;
  void main() {
    #include <skinbase_vertex>
    #include <beginnormal_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    surface = mat3(modelMatrix) * objectNormal;
    at = (modelMatrix * vec4(transformed,1.)).xyz;
    pigment = color;
    gl_Position = projectionMatrix * viewMatrix * vec4(at,1.);
  }
`
const fragmentShader = /* glsl */ `
  ${dapple}
  ${air}
  varying vec3 at, surface, pigment;
  uniform highp sampler3D tHall;
  uniform vec3 uFieldAt[2], uFieldStep[2], uFieldN[2];
  uniform vec2 uWarm;
  vec3 field(float z, vec2 uv) {
    return uWarm.x * texture(tHall,vec3(uv,z)).rgb * vec3(.75,.92,1.1)
         + uWarm.y * texture(tHall,vec3(uv,z+.5)).rgb;
  }
  void main() {
    vec3 n = normalize(surface + vec3(0.,1e-7,0.)), v = normalize(cameraPosition-at);
    vec3 cell = (at + n*.065 - uFieldAt[1])/uFieldStep[1];
    vec3 q = (clamp(cell,vec3(0.),uFieldN[1]-1.)+.5)/uFieldN[1];
    vec3 face = (vec3(0.,2.,4.) + step(n,vec3(0.)) + q.z)/12.;
    vec3 w = n*n;
    vec3 bounce = w.x*field(face.x,q.xy)+w.y*field(face.y,q.xy)+w.z*field(face.z,q.xy);
    float sun = canopy(at) * sunlight;
    float lit = max(0.,dot(n,uGroveSun));
    float rim = pow(1.-clamp(dot(v,n),0.,1.),3.);
    float gloss = pow(max(0.,dot(n,normalize(uGroveSun+v))),37.);
    vec3 warm = vec3(1.,.714,.391) * sun;
    vec3 c = pigment * (bounce + 2.674 * warm * lit);
    c += warm * (.15 * gloss + .21 * rim * lit);
    gl_FragColor = vec4(atmosphere(c,at),1.);
  }
`

// Amber breast, white throat, cobalt mantle and a spotted turquoise crown.
// The wrist folds back across the forearm to lay the primaries over the tail.
function kingfisher({ joint, loft, eye, simple }, hen) {
  const base = joint(), body = joint(base,0,.082,0), head = joint(body,.041,.11,0)
  const tail = joint(body,-.06,.085,0)
  const blue = hen ? 0x267474 : 0x1c647e, bright = hen ? 0x419e94 : 0x449fac
  const copper = hen ? 0xbb6530 : 0xd27733, navy = 0x1d3541, cream = 0xebe0c3
  loft(body,[
    [-.092,.082,0,.006],[-.074,.082,0,.018,.02],[-.047,.081,0,.033,.034],
    [-.015,.08,0,.044,.041],[.016,.083,0,.046,.043],[.042,.089,0,.039,.037],
    [.059,.101,0,.026,.028],[.069,.109,0,.007],
  ],20,(j,u) => u > .32 ? (u > .85 ? bright : blue) : j > 4 ? cream : copper)
  loft(head,[
    [.002,.125,0,.005],[.011,.128,0,.026],[.033,.132,0,.037,.035],[.056,.132,0,.04,.038],
    [.075,.129,0,.034,.032],[.089,.124,0,.022,.023],[.098,.122,0,.01],
  ],24,(j,u,v,k) => {
    if (u > .32) return (j*2+k)%5 < 2 ? bright : blue
    if (u > -.08) return navy
    if (u < -.72 || j === 1) return cream
    return j > 2 ? copper : blue
  })
  loft(head,[[.082,.122,0,.011,.016],[.107,.12,0,.009,.01],[.149,.117,0,.004],[.173,.114,0,.0003]],
    10,(j,u) => hen && u < -.3 && j < 2 ? 0xad5028 : u > .5 ? 0x41434a : 0x191b24)
  eye(head,.074,.131,.029,.0063,0x68553c)
  // Tapered nape feathers break up the outline of the head.
  for (let i = -3; i <= 3; i++) {
    const z = i * .006, y = .156 - .0013 * i*i
    loft(head,[[-.015+.001*i*i,y+.003,z,.0003],[.019,y,z,.006,.004],[.043,y+.007,z,.004]],5,i % 2 ? blue : bright)
    loft(tail,[[-.151+.002*i*i,.084,z*1.34,.001,.003],[-.105,.087,z,.003,.005],[-.055,.085,z*.72,.005]],5,i % 2 ? navy : blue)
  }
  const arms = []
  for (const side of sides) {
    const z = v => v * side
    const shoulder = joint(body,.022,.102,z(.028)), elbow = joint(shoulder,-.013,.102,z(.075))
    const wrist = joint(elbow,.028,.102,z(.129))
    loft(shoulder,[
      [.012,.102,z(.021),.011,.026],[0,.103,z(.046),.014,.034],
      [-.013,.102,z(.075),.012,.04,elbow],[.005,.107,z(.102),.01,.042,elbow],
      [.028,.102,z(.129),.008,.036,wrist],[.02,.102,z(.159),.004,.022,wrist],
    ],12,(j,u,v,k) => j && k%4 === 2 ? bright : u < -.34 ? navy : blue)
    const featherCount = simple ? 6 : 10
    for (let i = 0; i < featherCount; i++) {
      const f = i / (featherCount-1), x = -.09 + .126*f
      const length = .065 + .059 * sin(2.38*f)
      loft(wrist,[
        [lerp(-.009,.048,f),.102,z(.122),.004,.012],
        [lerp(.008,x,.55),.1+.003*f,z(.13+.54*length),.003,.014],
        [x-.01,.095,z(.13+length),.001,.003],
      ],6,(j,u) => !j ? blue : u > .2 ? (i%2 ? 0x284759 : 0x326174) : navy)
      loft(elbow,[
        [-.009,.106,z(.033+.088*f),.005,.012],
        [-.048,.104,z(.04+.103*f),.003,.012],
        [-.081+.012*f,.098,z(.057+.112*f),.001,.003],
      ],5,(j,u) => j === 2 ? navy : u > .5 ? blue : 0x25495d)
    }
    const leg = joint(base,.004,.046,z(.009))
    loft(leg,[[.005,.049,z(.009),.005],[-.011,.021,z(.009),.0035],[0,.004,z(.009),.0026]],6,0xb66234)
    for (const d of [-1,0,1]) {
      loft(leg,[[0,.004,z(.009),.0025],[.01,.002,z(.009+.004*d),.002],[.017,.0005,z(.009+.006*d),.0006]],5,0x82401f)
    }
    arms.push({side,shoulder,elbow,wrist,leg})
  }
  return { base, body, head, tail, arms }
}

// Stand on the flat tips of the three stone lanterns in forest.js. The pair
// trade lookouts in three flights, with one bird always watching the water.
const west = [-2.7,1.4565*1.1,-2.86,-.23]
const east = [2.98,1.4565*1.36,-3.15,-PI+.22]
const bank = [4.49,1.4565*1.07,-2.34,-PI+.18]
const round = 13.81
function fish(bird, second, clock) {
  const t = clock % round, wait = second ? .91 : 0
  const leader = Boolean(floor(clock / round) % 2) === second
  const returning = leader && t > 7
  const start = returning ? bank : leader ? west : east
  const end = returning ? east : leader ? bank : west
  const duration = returning ? .97 : leader ? 2.13 : 1.95
  const elapsed = t - (returning ? 8.7 : leader ? 1.84 : 4.91)
  const a = clamp(elapsed / duration)
  const airborne = smooth(0,.18,elapsed) * smooth(duration,duration-.28,elapsed)
  const open = smooth(-.12,.16,elapsed) * smooth(duration+.19,duration-.13,elapsed)
  const crouch = smooth(-.24,-.06,elapsed)*smooth(.14,0,elapsed)
  // Fast launch into a shallow dive, then flare and extend the feet.
  const travel = a - .68 * sin(tau*a)/tau
  const arch = sin(PI*a), dip = returning ? 0 : arch**4
  const beat = tau*(clock*(second ? 6.71 : 6.19) + .14*sin(clock*4))
  const flap = open * (1 - .68*dip)
  const y = lerp(start[1],end[1],travel) + .52 * arch - (leader ? 1.36 : 1.21) * dip
  const yaw = lerp(start[3],end[3],smooth(.69,1,a))
  const { base, body, head, tail, arms } = bird
  base.position.set(lerp(start[0],end[0],travel),y - .012*sin(beat)*airborne,
    lerp(start[2],end[2],travel) + (returning ? .23 : 1.16)*arch)
  base.rotation.y = yaw + (returning || leader ? -.27 : .27) * sin(tau*a)
  const rest = .3 + .024 * sin(clock*3.4 + wait)
  const pitch = lerp(rest,.39 * cos(tau*a*1.43),airborne) - .19 * crouch
  body.rotation.set(airborne*.24*sin(tau*a),0,pitch)
  body.position.y = .082 + .002*sin(clock*5.2 + wait) - .013*crouch
  const search = sin(clock*2.37+wait*4)+.5*sin(clock*4.6-wait)
  head.rotation.set(0,(1-open)*.45*Math.tanh(4*search),
    -.77*pitch - .11 - (1-open)*.18*smooth(.1,.8,sin(clock*3.55+wait)), 'YZX')
  tail.rotation.z = .12 * sin(3.5*clock+wait) + .33 * open - .24 * crouch
  for (const { side, shoulder, elbow, wrist, leg } of arms) {
    const tuck = 1-open
    shoulder.rotation.set(-side*(.14*open + .93*flap*sin(beat)), -side*.72*tuck, -.18*tuck,'YXZ')
    elbow.rotation.set(side*.12*open, side*1.35*tuck, .17*tuck,'YXZ')
    wrist.rotation.set(-side*(.34*flap*sin(beat-.94)), -side*2.15*tuck, .52*tuck,'YXZ')
    leg.rotation.z = -1.32*airborne
  }
}

// Calculate the heights of the worn stone lips once. Only triangles around
// a skink's route enter the little grid. No raycasting while a fight runs.
function ledge(group, x, z) {
  const geo = group.getObjectByName('Tumbled walls')?.geometry
  if (!geo?.index) return () => 0
  const p = geo.attributes.position, faces = geo.index.array
  const size = 45, step = .029, left = x - 22 * step, front = z - 22 * step
  const levels = new Float32Array(size*size)
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i], b = faces[i+1], c = faces[i+2]
    const ya = p.getY(a), yb = p.getY(b), yc = p.getY(c)
    if (max(ya,yb,yc) > .095 || max(ya,yb,yc) < 0) continue
    const ax = (p.getX(a)-left)/step, bx = (p.getX(b)-left)/step, cx = (p.getX(c)-left)/step
    const az = (p.getZ(a)-front)/step, bz = (p.getZ(b)-front)/step, cz = (p.getZ(c)-front)/step
    const u0 = max(0,Math.ceil(Math.min(ax,bx,cx))), u1 = Math.min(size-1,max(ax,bx,cx))
    const v0 = max(0,Math.ceil(Math.min(az,bz,cz))), v1 = Math.min(size-1,max(az,bz,cz))
    const area = (bx-ax)*(cz-az) - (cx-ax)*(bz-az)
    if (u1 < u0 || v1 < v0 || Math.abs(area) < .0001) continue
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
      const j = ((u-ax)*(cz-az) - (v-az)*(cx-ax))/area
      const k = ((v-az)*(bx-ax) - (u-ax)*(bz-az))/area
      if (j >= 0 && k >= 0 && j+k <= 1) {
        const index = v*size + u
        levels[index] = max(levels[index],ya+j*(yb-ya)+k*(yc-ya))
      }
    }
  }
  return (a,b) => {
    const u = clamp((a-left)/step,0,size-1.001), v = clamp((b-front)/step,0,size-1.001)
    const i = floor(v)*size + floor(u)
    return lerp(lerp(levels[i],levels[i+1],u%1),lerp(levels[i+size],levels[i+size+1],u%1),v%1)
  }
}

function skink({ joint, loft, eye, simple }, group, x, z, young) {
  const base = joint()
  const back = young ? 0x75673c : 0x806338, pale = 0xe3c689, stripe = 0x31291d
  const throat = young ? 0xa2b29b : 0xd98b46
  // One continuous surface from the long taper of the tail through the
  // shoulder girdle into a wedge-shaped snout. Narrow gold dorsolateral
  // stripes carry the curvature of the spine even at gameplay distance.
  const sections = [
    [-.326,.006,.0004],[-.281,.007,.004],[-.237,.009,.007],[-.194,.014,.009],
    [-.16,.017,.011],[-.129,.022,.014],[-.104,.025,.016],[-.078,.027,.019],
    [-.052,.028,.021],[-.027,.029,.024],[0,.028,.024],[.027,.028,.023],
    [.052,.03,.02],[.072,.033,.017],[.087,.039,.015],[.103,.043,.019],
    [.119,.046,.018],[.137,.046,.012],[.151,.045,.006],[.154,.045,.0006],
  ]
  const spine = sections.slice(0,16).map(([a,b]) => joint(base,a,b,0))
  const head = spine[15]
  const rings = sections.map(([a,b,r],i) => [a,b,0,r*.84,r,i > 15 ? head : spine[i]])
  loft(base,rings,28,(j,u,v,k) => {
    if (j < 6 && young) return u > -.23 ? 0x25677c : 0x62837f
    if (u < -.44) return j > 12 ? throat : pale
    if (j > 15 && u > .2) return back
    if (u > .71) return u > .985 ? 0xb69756 : back
    if (u > .42 || u < -.24) return pale
    return j%3 === 0 && k%2 ? 0x92572b : stripe
  })
  eye(head,.121,.051,.015,.0049,0xb7a057)
  for (const side of sides) {
    loft(head,[[.105,.041,.017*side,.0012],[.127,.042,.016*side,.001],
      [.149,.043,.007*side,.0004]],5,0x423522)
    loft(head,[[.107,.056,.013*side,.001],[.12,.057,.015*side,.002],
      [.135,.054,.01*side,.0004]],5,0xa48c51)
  }
  const limbs = []
  for (const s of sides) for (const d of sides) {
    const i = d > 0 ? 12 : 7, [a,b] = sections[i]
    const knee = joint(base,a-d*.021,.021,s*.043), paw = joint(base,a,.005,s*.058)
    loft(base,[
      [a,b,.009*s,.01,.009,spine[i]],
      [a-d*.014,.024,s*.034,.009,.008,knee],
      [a-d*.021,.021,s*.043,.0067,.006,knee],
      [a,.005,s*.058,.004,.004,paw],
      [a+.012,.003,s*.061,.002,.004,paw],
    ],10,(j,u) => u > .35 ? back : u > -.25 ? stripe : pale)
    for (let digit = -2; digit <= 2; digit++) {
      if (simple && Math.abs(digit) === 2) continue
      const tip = a + .035 - .004*Math.abs(digit)
      loft(paw,[[a+.007,.003,s*.061,.0014],[a+.017,.002,s*(.062+digit*.004),.0012],
        [tip,.0007,s*(.061+digit*.007),.0003]],5,0x9d7948)
    }
    limbs.push({ s, d, knee, paw, i })
  }
  return { base, spine, limbs, sections, head, x, z, young, height: ledge(group,x,z),
    cycle: young ? 6.94 : 8.07, from: new THREE.Vector2(), to: new THREE.Vector2() }
}

// A short scurry to the opposite end of the stone, a pause to bask, then
// back along its far lip. Keep each diagonal pair of toes fixed in world
// space until its swing phase. The tail trails the undulating shoulders.
const halfSteps = 10
function heading(a) { return atan2(.104*sin(a),.226*cos(a)) }
function localHeading(step, yaw) {
  const difference = heading(PI*step/halfSteps) - yaw
  return atan2(sin(difference),cos(difference))
}
function contact(out, step, x, z) {
  const a = PI * step / halfSteps, yaw = heading(a)
  out.set(.226*sin(a) + cos(yaw)*x + sin(yaw)*z, .104*cos(a) - sin(yaw)*x + cos(yaw)*z)
}
function bask(skink, dt, time) {
  const { base, spine, limbs, sections, head, height, x, z, cycle, young, from, to } = skink
  skink.clock += dt
  const t = skink.clock % cycle
  const advance = smooth(cycle-1.47,cycle,t)
  const step = (floor(skink.clock/cycle) + advance)*halfSteps
  const phase = PI*step/halfSteps, run = sin(PI*advance)
  const yaw = heading(phase), c = cos(yaw), s = sin(yaw)
  const dx = .226*sin(phase), dz = .104*cos(phase), h = height(x+dx,z+dz)
  base.position.set(x+dx,h,z+dz)
  base.rotation.y = yaw
  const breath = .0018 * sin(4.6*time + x)
  for (let j = 0; j < spine.length; j++) {
    const [a,b] = sections[j]
    const tail = smooth(-.07,-.33,a)
    const wave = run * (.008+.039*tail) * sin(tau*step + 30*a)
    const sway = wave + tail*(.051*sin(1.26*time + 11*a) + .036)
    const rise = height(x+dx+c*a+s*sway,z+dz-s*a+c*sway)-h
    spine[j].position.set(a, b+rise+breath*(1-tail), sway)
  }
  const look = .36 * sin(1.74*time + (young ? .72 : 0)) + .14 * sin(4.8*time)
  head.rotation.set(0,look*(1-run),.04+.19*smooth(.05,.9,sin(time*1.29+x)))
  for (const { paw, knee, i, s: side, d } of limbs) {
    const [a] = sections[i]
    const shift = d === side ? .25 : -.25
    const stride = floor(step+shift)-shift
    const swing = smooth(.25,.75,step-stride)
    contact(from,stride,a,side*.058)
    contact(to,stride+1,a,side*.058)
    const u = lerp(from.x,to.x,swing), v = lerp(from.y,to.y,swing)
    const lift = sin(PI*swing)
    const px = c*(u-dx)-s*(v-dz), pz = s*(u-dx)+c*(v-dz)
    const py = height(x+u,z+v)-h+.005+.019*lift
    paw.position.set(px,py,pz)
    paw.rotation.y = lerp(localHeading(stride,yaw),localHeading(stride+1,yaw),swing)
    knee.position.set(lerp(a,px,.48)-d*.021,lerp(spine[i].position.y,py,.47)+.005+.007*lift,side*.019+pz*.46)
  }
}

export function wildlife({ group, uniforms, simple }) {
  const art = anatomy(simple)
  const birds = [kingfisher(art,false),kingfisher(art,true)]
  const skinks = [skink(art,group,.02,-1.13,false),skink(art,group,2.18,-1.12,true)]
  const dispose = art.finish(group,uniforms)
  let time = 0
  function update(dt) {
    time += dt
    fish(birds[0],false,time)
    fish(birds[1],true,time)
    for (const animal of skinks) bask(animal,dt,time)
  }
  function reset() {
    time = skinks[0].clock = 0
    skinks[1].clock = 3.17
    update(0)
  }
  reset()
  return {
    update, reset, dispose,
    startle() {
      for (const animal of skinks) {
        const rest = animal.cycle - animal.clock % animal.cycle
        if (rest > 2.35) animal.clock += rest - (animal.young ? 1.59 : 1.74)
      }
    },
  }
}
