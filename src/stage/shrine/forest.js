import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createGuardian } from './guardian.js'

const { sin, cos, PI, abs } = Math, turn = PI * 2
export const height = z => -.45 * THREE.MathUtils.smoothstep(-z, 3.95, 4.69)

// Broken soil terraces rise about half a metre at the sides. The same profile
// positions every tuft and the exposed roots. Leave the spring approach open.
export function bank(x,z) {
  const ramp = THREE.MathUtils.smoothstep
  const pad = ramp(-z,1.21,2.55) * (1-ramp(-z,2.85,3.67))
  const flank = ramp(abs(x+.18*sin(z*4)),.18,1.82)
  return pad * (.13+flank*(.36+.071*sin(x*3.2-z)+.07*cos(7*z+x*2.3)+.038*sin(x*10+z*15)))
}

function batch(group, material, name) {
  const parts = []
  return {
    add(g, x, y, z, tint, yaw = 0, roll = 0) {
      const p = g.attributes.position
      const c = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3)
      for (let i = 0; i < p.count; i++) c.setXYZ(i, ...tint)
      g.setAttribute('color', c)
      parts.push(g.rotateZ(roll).rotateY(yaw).translate(x, y, z))
    },
    finish() {
      if (!parts.length) return
      const mesh = new THREE.Mesh(mergeGeometries(parts), material)
      mesh.name = name
      group.add(mesh)
      for (const g of parts) g.dispose()
      parts.length = 0
    },
  }
}

// Sweep fluted, tapering trunks along crooked spines. The first few rings
// follow the buttresses at ground level, the upper rings follow the grain.
function limb(points, radii, sides, seed) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const rows = (points.length - 1) * 2, frame = curve.computeFrenetFrames(rows, false)
  const uv = [], v = [], index = [], r0 = radii[0], length = curve.getLength()
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, p = curve.getPointAt(t)
    const r = THREE.MathUtils.lerp(radii[j >> 1], radii[(j + 1) >> 1], (j % 2) * .5)
    for (let i = 0; i <= sides; i++) {
      const u = i / sides, a = u * turn + .23 * sin(t * 3 + seed)
      const flutes = sin(a * 5 + seed + .8 * t) + .38 * sin(a * 11 - 2 * t)
      const d = r * (1 + (.07 + .12 * (1 - t) ** 8) * flutes)
      const q = p.clone().addScaledVector(frame.normals[j], cos(a) * d).addScaledVector(frame.binormals[j], sin(a) * d)
      v.push(q.x, q.y, q.z)
      uv.push(u * Math.max(.09, 2.2 * r0), t * length / 2.15)
      if (j && i) {
        const a = v.length / 3 - 1
        index.push(a - sides - 2, a - sides - 1, a, a - sides - 2, a, a - 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function boundary(group, side, bark, stone, rope) {
  const wall = new THREE.Group()
  wall.name = side < 0 ? 'barrier_l' : 'barrier_r'
  wall.position.x = side * 5.3
  group.add(wall)
  const post = batch(wall, bark, 'Split cedar'), base = batch(wall, stone, 'Socket'), cord = batch(wall, rope, 'Bindings')
  for (const z of [-1.14, -.34, .44, 1.17]) {
    const h = 1.86 + .24 * sin(18 * z)
    base.add(new THREE.BoxGeometry(.62, .51, .67), 0, .23, z, [.67,.64,.6], .06 * z)
    post.add(limb([[0,0,0],[.05,1,0],[.08,h,0]],[.265,.23,.21],13,z), 0,.19,z,[.62,.46,.34])
    post.add(new THREE.CylinderGeometry(.204,.205,.046,13),.08,h+.19,z,[1.03,.78,.56],.14,.06)
    for (const y of [.55,1.53]) {
      for (let j = 0; j < 4; j++) cord.add(new THREE.TorusGeometry(.29,.022,5,19).rotateX(PI / 2), 0,y+.04*j,z,[.97,.66,.43],.11,.05)
    }
  }
  for (const y of [.79,1.37]) {
    post.add(limb([[0,0,-1.6],[0,.03,0],[0,0,1.6]],[.14,.15,.12],11,y), -.145*side,y,0,[.77,.55,.37])
  }
  post.finish()
  base.finish()
  cord.finish()
  return { wall, side, angle: 0, speed: 0 }
}

function scatter(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647
}

export function forest({ group, simple, rock, boulder: cliffRock, cliff, stone, bark, moss, rope, litter, leaves }) {
  // Each layer has a fixed layout in the light bake. Changing distant
  // coverage or adding a chip must not move the trees and steps in the ring.
  const rand = scatter(711), reverse = scatter(43831), rubble = scatter(9283)
  const mask = new THREE.Group()
  group.add(mask)
  mask.add(createGuardian({ simple, stone, bark, moss }))
  const wood = batch(group, bark, 'Ash forest'), old = batch(mask, bark, 'Mother tree')
  const stones = batch(group, stone, 'Tumbled walls'), green = batch(group, moss, 'Moss beds')
  const crowns = batch(group, leaves, 'Canopy'), fallen = batch(group, litter, 'Leaf litter')
  const outcrops = batch(group, cliff, 'Lichen outcrops')

  function boulder(x, z, w, h, d, y = -.15 * h, mossy = false, random = rand) {
    // Keep the two offering surfaces clear even when the rubble shifts.
    if (abs(z+2.4)<.84 && (abs(x+2.17)<.91 || abs(x-3.69)<.9)) h = Math.min(h,.71-y)
    const g = rock.clone().scale(w, h, d)
    const { position: p, uv } = g.attributes
    for (let i = 0; i < p.count; i++) uv.setXY(i, (x + p.getX(i) + p.getY(i) * .36) / 1.85, (p.getY(i) - p.getZ(i) + z) / 1.85)
    const k = .54 + .38 * random()
    ;(mossy ? green : stones).add(g, x, y + height(z), z, [k,k,k], turn * random(), (random() - .5) * .12)
  }

  function tree(x, z, r, main = false, random = rand) {
    const y = height(z), near = z > -14 && Math.hypot(x,z) < 16, rich = near && !simple
    const woodwork = main ? old : wood, dx = random() * 2 - 1, dz = random() - .5
    const c = near ? .5 + random() * .31 : .32 + random() * .29
    const tone = [c*.84,c*.84,c*.81]
    woodwork.add(limb([[0,-.4,0],[0,.34,0],[dx*.25,2,dz],[dx,5.1,dz-.4],[dx*.6,8.4,dz],[dx*2,16,1]],
      [1.73*r,1.44*r,r,.86*r,.63*r,.43*r], main ? 28 : rich ? 16 : near ? 10 : 6, z), x,y,z,tone)
    if (near) {
      for (let j = 0; j < (main ? 13 : 6); j++) {
        const a = j * 2.4, w = r * (.2 + .28 * random()), l = r * (2 + random() * 1.8)
        woodwork.add(limb([[0,1.5,0],[r*.99,.43,.16],[1.65*r,.19,-.12],[l,.09,.15],[l+.65,-.12,.36]],
          [w,.92*w,.78*w,.32*w,.01], simple ? 5 : 9, j), x,y,z,tone,a)
      }
    }
    for (let j = 0; j < (near ? 5 : 2); j++) {
      const a = j * 2.39 + x, l = 1.75 + 2.6 * random(), b = r * .48, h = 3.3 + j * 1.19 + random()
      if (near) woodwork.add(limb([[0,0,0],[l*.35,.78,-.21],[l*.8,1.23,.25],[l,2.57,0]],[b,.64*b,.41*b,.03],rich ? 8 : 5, x+j), x+dx*.67,y+h,z+dz,tone,a)
      const tx = x + dx * .67 + l * cos(a), tz = z - l * sin(a)
      const size = 1.89 + random() * 1.24
      for (let i = 0; i < (rich ? 4 : 2); i++) {
        const w = .49 + .45 * random()
        crowns.add(new THREE.PlaneGeometry(size * 1.28,size).rotateX((i % 2 ? -.98 : -.24)), tx + i * .22,h + .88 + i * .36,tz, [w,w,w], i*1.05+a*.1, i*1.6+x)
      }
    }
  }
  tree(-3.67,-7.75,1.39,true)
  for (const p of [[-6.3,-4.6,.8],[5.86,-4.82,.9],[7.57,-7.5,.92],[-8.2,-9,1.57],[-5.86,-11,.57],[.57,-13.6,.72],[5.24,-14.2,1.06],[-1.57,-12.68,.36]]) tree(...p)
  for (let i = 0; i < (simple ? 76 : 144); i++) {
    const x = (rand() - .5) * 55, z = -15 - rand() * 36
    tree(x,z,.17 + rand() * .78)
  }
  // Continue the wood around the reverse angles used by supers. The main
  // camera can retreat above the swept path without passing through a trunk.
  for (let i=0;i<(simple ? 52 : 112);i++) {
    const a = turn * (i*.61803398875), d = 12.8 + 19*reverse()
    const x = Math.cos(a)*d, z = Math.sin(a)*d
    if (z < -14 || (z<0 && abs(x)<9)) continue
    tree(x,z,.21+reverse()*.87,false,reverse)
  }
  // Weighted ivy follows older boughs. Individual shoots taper toward the
  // floor, with their youngest leaves catching the low backlight.
  for (const [x,y,z,l] of [[-4.6,5.8,-4.1,2.65], [-1.73,5.6,-5.8,1.7],
      [4.35,6.6,-5,4.5], [5.82,6.3,-3.8,4.6], [-.44,6.7,-7,2.8],
      [1.2,6.74,-7.8,2.55], [-6.2,6,-5.4,3.88]]) {
    for (let i=0;i<(simple ? 2 : 5);i++) {
      const a = x + (i-2)*.105, b = z + rand()*.42, len = l*(.57+.49*rand())
      const point = t => [a+.16*sin(3*t+x)-.14*t,y-t*len,b+.08*sin(6*t+x)]
      wood.add(limb([point(0),point(.33),point(.67),point(1)],[.022,.016,.012,.005],5,i),0,0,0,[.28,.38,.19])
      for (let j=0; j<8;j++) {
        const t = (j+rand())/8, pos = point(t), w = .18 + .23*(1-t)
        crowns.add(new THREE.PlaneGeometry(w,w),...pos,[.5,.63,.41],rand()-.5,2.4*(j%2 ? 1:-1))
      }
    }
  }
  wood.finish()
  old.finish()
  // Root each spray at its stem. Trailing shoots break the hard outline
  // where the canopy crosses the head and along the stamp house eaves.
  const trail = scatter(7941)
  for (const [x,y,z,length] of [
    [-3.62,3.76,-4.47,.64],[-3.34,3.69,-4.43,.81],[-3.02,3.83,-4.47,.72],
    [-1.85,3.62,-4.97,.69],[-1.33,3.84,-5.02,.68],[-.97,3.97,-5.91,.56],
    [1.65,4.91,-6.96,1.7],[2.44,4.89,-6.88,1.92],[2.88,4.79,-6.79,.94],
    [3.97,4.81,-6.69,2.5],[4.52,4.95,-6.86,1.72],[5.18,4.64,-6.76,2.92],
    [-.42,3.9,-10.48,.75],[.55,3.82,-10.41,.97],
    [-.95,4.15,-10.73,1.75],[.65,3.88,-10.87,1.39],[1.05,3.24,-10.35,1.22],
  ]) {
    const point = t => [x+.18*sin(3.8*t+x),y-t*length,z+.16*sin(2.9*t)]
    wood.add(limb([point(0),point(.28),point(.64),point(1)],[.035,.017,.011,.004],5,x),0,0,0,[.43,.54,.23])
    for (let i=0; i<(simple ? 6 : 11); i++) {
      const t = (trail()+i)/(simple ? 6 : 11), size = (.29+.45*trail())*(1-.4*t)
      const g = new THREE.PlaneGeometry(size,size).translate(0,size*.46,0)
      crowns.add(g,...point(t),[.61,.77,.56],(trail()-.5)*1.8,(i%2?1:-1)*(1.07+1.83*trail()))
    }
  }
  wood.finish()
  crowns.finish()
  for (const side of [-1,1]) {
    for (let j = 0; j < 9; j++) {
      const x = (4.4 + rand()*1.2)*side, z = -1.4-rand()*1.8
      wood.add(limb([[0,.42,0],[.48,.29,.2],[1.28,.14,0],[1.88,.09,.29],[2.63,-.08,.51]],
        [.26,.24,.13,.071,.012],simple ? 6 : 10,j), x,0,z,[.66,.58,.53],side < 0 ? -.15 : 3.36)
    }
    for (let i = 0; i < 9; i++) boulder((3.45+rand()*2)*side,-2-rand()*1.32,1.6,.44+rand(),1.45,-.26,i%4===0)
  }
  wood.finish()
  const soil = new THREE.PlaneGeometry(16,2.64,simple ? 92 : 174,simple ? 17 : 32)
  soil.rotateX(-PI/2).translate(0,0,-2.45)
  const soilPoint = soil.attributes.position
  for (let i=0;i<soilPoint.count;i++) {
    const x = soilPoint.getX(i), z = soilPoint.getZ(i)
    soilPoint.setY(i,bank(x,z)-.013)
    soil.attributes.uv.setXY(i,x*.56,-z*.56)
  }
  soil.computeVertexNormals()
  green.add(soil,0,0,0,[.92,.92,.9])
  // A low line of broken masonry leaves a sight line to the mill.
  for (let i = 0; i < 32; i++) {
    const x = (rand() - .5) * 8.6
    boulder(x,-2.28-rand()*.76,.5+rand(),.16+rand()*(abs(x)<1.85 ? .28 : .61),.44+rand(),-.13,i%3===0)
  }
  for (let i = 0; i < (simple ? 35 : 96); i++) {
    const d = .05+rand()**3*.55, z = (.87 + rand() * 1.83) * (rand()<.62 ? -1 : 1)
    boulder((rand()-.5)*11,z,d,d*.38,d*.8,-d*.104,i%4===0)
  }

  // Stone chips anchor the plants. Add a second course behind them, with
  // a break along the line of the water.
  for (let j=0;j<(simple ? 50 : 110);j++) {
    const x = (rubble()-.5)*10.9, z = -1.42-rubble()*1.8, d = .07+rubble()**3*.31
    boulder(x,z,d*1.36,.72*d,d,bank(x,z)-.34*d,j%3!==0,rubble)
  }
  for (let j=0;j<17;j++) {
    const x = (j-8)*.57
    if (abs(x)<.76) continue
    boulder(x,-3.31,.91,.55+rubble()*.53,1,.016,j%3===0,rubble)
  }

  // Angular faces on the planted bank break up the low rubble. Place them
  // partly underground and turn the long side into the bank at either end.
  if (cliffRock) {
    for (const [x,z,scale,angle,y] of [
      [1.36,-2.96,.82,-1.18,.31], [2.46,-3.79,1.17,.18,.26], [4.13,-2.87,.91,2.31,.28],
      [-1.59,-3.13,.93,.94,.23], [-3.67,-2.71,.77,-2.9,.28], [-.81,-2.17,.44,1.68,.29],
      [.72,-2.08,.48,.26,.22], [2.01,-1.69,.48,1.44,.15], [-2.3,-1.93,.43,.39,.16],
    ]) outcrops.add(cliffRock.clone().scale(scale,scale*.82,scale),x,y,z,[.87,.93,.8],angle,.08*sin(3*x))
    outcrops.finish()
  }

  // Half-buried, rain-polished steps flank the swept strip. An occasional
  // broken corner and a worn lip catch glints along the edges.
  for (const side of [-1,1]) for (let j=-7;j<8;j++) {
    const x = j*.73 + (side+1)*.16, z = side*(1.18+.3*rand())
    const h = .019 + .037*rand(), w = .58+.32*rand()
    const g = new THREE.CylinderGeometry(.68,.78,.116,7,1).scale(w,1,.56)
    const p = g.attributes.position, uv = g.attributes.uv
    for (let i=0;i<p.count;i++) {
      const a = p.getX(i), b = p.getZ(i)
      p.setY(i,p.getY(i)+a*.024+.028*b+.009*sin(31*a+19*b+j))
      uv.setXY(i,(a+x)*.47,(b+z)*.47)
    }
    stones.add(g,x,h-.058,z,[.63,.72,.74],.27*sin(j*6.3+z*5))
  }
  // A scatter of curled copper, ochre and olive leaves off the swept lane.
  for (let i=0; i<(simple?190:540); i++) {
    const x = (rand()-.5)*11, z = (.19+rand()**.62*2.58)*(rand()<.62?-1:1), w=.019+rand()*.038
    const g = new THREE.PlaneGeometry(2*w,3.8*w,2,3).rotateX(-PI/2), p = g.attributes.position
    for (let j=0;j<p.count;j++) {
      p.setX(j,p.getX(j)*(abs(p.getZ(j))>w ? .09 : 1))
      p.setY(j,.002+abs(p.getX(j))*.14+Math.max(0,p.getZ(j))*.22)
    }
    g.computeVertexNormals()
    fallen.add(g,x,0,z,[.85+rand()*.93,.31+rand()*.51,.06+.29*rand()],turn*rand())
  }
  stones.finish()
  green.finish()
  fallen.finish()
  return { mask, walls: [-1,1].map(s => boundary(group,s,bark,stone,rope)) }
}
