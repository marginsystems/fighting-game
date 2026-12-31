import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const { PI, sin, cos } = Math, turn = PI * 2
const cedar = [.68, .46, .29], vermilion = [1.85, .24, .13], flax = [1.48, 1.05, .62]
const paper = [2.25, 2.31, 2.1], brass = [2.42, 1.59, .57], oxide = [.36, 1.13, 1.2]
const tint = (c, a) => c.map(v => v * a)

// Two indexed draws. Keep the scanned grain at the scale of each object,
// with worn edges and small patches of verdigris in the recesses.
export function offerings({ group, simple, stone, rope }) {
  const masonry = [], objects = []
  const sides = simple ? 10 : 18, strands = simple ? 4 : 6
  let station
  function put(g, colour, width, height, parts = objects) {
    const { position: p, normal: n, uv } = g.attributes
    const rgb = new Float32Array(3 * p.count)
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = uv.getY(i), x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const grain = .94 + .06 * sin(41*x + 17*y - 38*z) + .18 * n.getY(i)
      const c = typeof colour === 'function' ? colour(u, v, x, y, z) : colour
      rgb.set(tint(c, grain), i * 3)
      uv.setXY(i, .23 + u * width, .16 + v * height)
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    parts.push(g.rotateY(station.yaw).translate(station.x, station.top, station.z))
  }

  function cord(points, r, colour, steps = points.length * 2) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
    put(new THREE.TubeGeometry(curve, steps, r, strands), colour, .55, .045)
  }
  function ring(x, y, z, radius, r, colour, flat = true) {
    const g = new THREE.TorusGeometry(radius, r, strands, sides)
    if (flat) g.rotateX(PI / 2)
    put(g.translate(x, y, z), colour, 2*radius, 2*radius)
  }
  function bead(x, y, z, r, colour, squash = 1) {
    const g = new THREE.SphereGeometry(r, simple ? 7 : 12, simple ? 4 : 7)
    put(g.scale(1, squash, 1).translate(x, y, z), colour, .076, .062)
  }
  function leaf(x, y, z, length, angle) {
    const g = new THREE.PlaneGeometry(length, .58*length, 4, 2), p = g.attributes.position
    for (let i=0;i<p.count;i++) {
      const t = p.getX(i)/length + .5, rib = .04 + .96*sin(t*PI)
      p.setXYZ(i, t*length, p.getY(i)*rib, length*rib*(i<5 || i>9 ? .02 : .15))
    }
    g.computeVertexNormals()
    put(g.rotateZ(angle).rotateY(.67*sin(13*angle)).translate(x,y,z),[.49,.94,.27],.036,.025)
  }
  function turned(x, y, z, profile, colour, size = 1) {
    const points = profile.map(([r, h]) => new THREE.Vector2(r * size, h * size))
    const g = new THREE.LatheGeometry(points, sides, PI)
    put(g.translate(x, y, z), (u, v, px, py, pz) => {
      const [, , light = 1] = profile[Math.round(v * (points.length - 1))]
      if (colour !== brass) return tint(colour, light)
      const age = .36 + .24 * sin(px * 28 + py * 47) + .19 * sin(67 * pz + py * 19)
      const patina = THREE.MathUtils.smoothstep(age - .32 * light, .08, .49)
      return brass.map((c, i) => light * (c + (oxide[i] - c) * patina))
    }, .23 * size, .14 * size)
  }

  function altar(x, top, z, yaw, width, depth) {
    station = { x, top, z, yaw }
    // A broad chipped cap, recessed apron and a pair of splayed feet
    // sunk into the rock bank. The upper face stays level under the urns.
    const block = (dx, y, w, h, d, shade) => {
      const g = new THREE.BoxGeometry(w, h, d, simple ? 2 : 6, 1, 2)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i), b = p.getY(i), c = p.getZ(i)
        const chip = .006 * sin(18*a + 26*b + 12*c) + .003 * cos(39*a - 73*c)
        p.setXYZ(i, a + chip, b + (y === 0 && b > 0 ? 0 : chip), c - chip)
      }
      g.computeVertexNormals()
      put(g.translate(dx, y - h/2, 0), [shade,shade,shade], w * .56, h * .56, masonry)
    }
    block(0, 0, width, .094, depth, 1.04)
    block(0, -.092, width-.077, .037, depth-.052, .6)
    block(0, -.124, width-.134, .128, depth-.10, .74)
    block(0, -.246, width-.095, .049, depth-.074, .9)
    for (const s of [-1,1]) {
      const dx = s * width * .311
      block(dx, -.288, .197, top-.26, depth-.18, .64)
      block(dx, -.36, .244, .068, depth-.127, .75)
    }
  }

  function incense(x, z, size) {
    turned(x, 0, z, [
      [.104,0,.5],[.108,.022,1.11],[.078,.035,.54],[.07,.061,.67],
      [.142,.094,.74],[.173,.146,.83],[.159,.197,.53],[.14,.214,.93],
      [.152,.222,1.55],[.151,.241,1.31],[.132,.237,.64],[.126,.212,.22],[.001,.212,.44],
    ], brass, size)
    ring(x,.19*size,z,.162*size,.009*size,brass)
    for (const s of [-1,1]) {
      cord([[.14,.114],[.208,.16],[.23,.232],[.204,.256],[.149,.229]]
        .map(([r,h]) => [x + s*r*size,h*size,z]),.014*size,brass)
    }
    for (let i = -2; i <= 2; i++) {
      const lean = .105*i + .035*cos(i*7), length = (.275 + .053*cos(8*i))*size
      const a = x + i*.023*size, b = z + sin(i*13)*.042*size
      const g = new THREE.CylinderGeometry(.0048,.006,length,5).translate(0,length/2,0)
      put(g.rotateZ(-lean).translate(a,.205*size,b), (_, v) => v > .9 ? flax : vermilion, .01,.14)
      if (!simple) bead(a + length*sin(lean),.205*size + length*cos(lean),b,.007,vermilion)
    }
  }

  function harvest(x, z) {
    // Split reeds pass over alternate uprights. Only the rolled rim
    // projects past the weave. Each fruit has its own resting height.
    turned(x,0,z,[[.14,0,.51],[.174,.075,.61],[.199,.134,.73],[.178,.129,.63],[.001,.057,.19]],flax)
    const rows = simple ? 2 : 5
    for (let j = 0; j < rows; j++) {
      const level = (j + .5) / rows, r = .149 + .054*level
      const g = new THREE.TorusGeometry(r,.049/rows,strands,simple ? 16 : 36).rotateX(PI/2)
      const p = g.attributes.position
      for (let i=0; i<p.count; i++) {
        const a = Math.atan2(p.getZ(i),p.getX(i)), bulge = .006*cos(9*a + PI*j)
        p.setX(i,p.getX(i) + bulge*cos(a))
        p.setZ(i,p.getZ(i) + bulge*sin(a))
      }
      g.computeVertexNormals()
      put(g.translate(x,.118*level,z),tint(flax,1.17),.45,.021)
    }
    if (!simple) for (let i=0; i<18; i++) {
      const a = i*turn/18
      const reed = new THREE.BoxGeometry(.012,.132,.011).rotateX(.39).translate(0,.065,.177)
      put(reed.rotateY(a).translate(x,0,z),tint(flax,.81),.03,.1)
    }
    ring(x,.128,z,.199,.015,flax)
    cord([[x-.188,.119,z],[x-.149,.289,z-.043],[x+.028,.341,z-.069],
      [x+.159,.273,z-.041],[x+.187,.121,z]],.011,flax,simple ? 8 : 17)
    for (let i=0; i<7; i++) {
      const a = 1.26*i+.41, d = i<5 ? .117 : .05
      const u = x + d*cos(a), v = z + d*sin(a), y = i<5 ? .136+.009*sin(a*5) : .222
      bead(u,y,v,.059,[3.12+.42*sin(i*8),.84+.28*cos(i*5),.084],.91)
      if (!simple || i>4) bead(u,y+.052,v,.013,[.29,.64,.18],.49)
      if (i>4) leaf(u,y+.054,v,.073,i===6 ? .32 : 3.08)
    }
  }

  function bell(x,y,z,k) {
    const foot = y - .236*k
    turned(x,foot,z,[[.001,.059,.19],[.086,.043,.18],[.099,.002,.48],[.118,0,1.29],[.122,.017,1.44],
      [.098,.049,.72],[.092,.068,.99],[.087,.142,.75],[.075,.162,1.26],
      [.06,.18,.64],[.026,.188,.85],[.018,.207,1.18],[.001,.209,.91]],brass,k)
    ring(x,y-.014*k,z,.023*k,.009*k,brass,false)
    ring(x,foot+.055*k,z,.095*k,.006*k,brass)
    bead(x,foot,z,.027*k,brass,1.44)
    cord([[x,foot,z],[x+.006,foot-.08*k,z+.012],[x+.024,foot-.122*k,z+.014]],.006,vermilion)
    turned(x+.024,foot-.21*k,z+.014,[[.024,0,.85],[.012,.073,.67],[.016,.081,1.11],[.002,.095,.55]],vermilion,k)
  }

  function slip(x,y,z,h,red) {
    const width = h*.31, g = new THREE.PlaneGeometry(width,h,2,8)
    const p = g.attributes.position
    for (let i=0;i<p.count;i++) {
      const t = .5-p.getY(i)/h, edge = p.getX(i)/width
      p.setZ(i,.016*sin(7*t + edge) + t*.055 + .012*(1-Math.abs(edge*2)))
    }
    g.computeVertexNormals()
    put(g.translate(0,-h/2,0).rotateZ(.24*sin(x*31)).translate(x,y,z),
      (u,v) => v===.25 && u===.5 ? vermilion : red ? vermilion : paper, .043,.097)
  }

  altar(-2.17,.77,-2.35,.15,1.28,.58)
  harvest(-.37,.021)
  incense(.084,-.038,1)
  turned(.451,0,.065,[[.071,0,.66],[.12,.1,.79],[.091,.185,.91],
    [.046,.214,.94],[.045,.286,.76],[.063,.304,1.21],[.038,.318,1.18],[.004,.28,.25]],oxide)
  ring(.451,.226,.065,.049,.011,vermilion)
  const sash = u => .015 - .122*(1-u*u)
  cord([-.58,-.29,0,.29,.58].map(x => [x,sash(x/.58),.298]),.014,vermilion)
  for (const x of [-.58,.58]) cord([[x,.006,.06],[x,.012,.249],[x,.015,.298]],.014,vermilion)
  for (const x of [-.46,-.304,.223,.43]) slip(x,sash(x/.58),.312,.144+.052*cos(17*x),false)
  bell(-.05,sash(-.05/.58),.389,.61)
  cord([[-.05,-.101,.292],[-.05,-.092,.35],[-.05,-.106,.393]],.008,flax)

  altar(3.69,.94,-2.43,-.29,.9,.51)
  for (const s of [-1,1]) {
    const x = s*.362
    put(new THREE.BoxGeometry(.081,.885,.081).translate(x,.442,-.12),cedar,.041,.52)
    turned(x,0,-.12,[[.078,0,.62],[.078,.071,.91],[.057,.113,1.2]],brass)
    for (let j=0;j<3;j++) ring(x,.72+.021*j,-.12,.054,.012,j===1 ? flax : vermilion)
  }
  put(new THREE.BoxGeometry(1.028,.081,.095).translate(0,.816,-.104),cedar,.57,.047)
  const drop = x => .779-.112*(1-(x/.39)**2)
  const braid = simple ? 1 : 2
  for (let j=0;j<braid;j++) {
    const path = Array.from({length:25}, (_,i) => {
      const x = (i-12)*.032, a = i*1.57+j*PI
      return [x,drop(x)+.009*cos(a),-.043+.009*sin(a)]
    })
    cord(path,.012,j ? cedar : flax,simple ? 12 : 32)
  }
  for (const [x,k] of [[-.241,.65],[.012,1.08],[.275,.61]]) bell(x,drop(x),-.043,k)
  for (const [x,h] of [[-.15,.202],[.156,.278],[.221,.165]]) slip(x,drop(x),-.018,h,x>0)
  // Ivy follows the outer post and curls around the lashed crosspiece.
  const ivy = Array.from({length:14}, (_,i) => [.424+.045*cos(i),.026+i*.064,-.083+.06*sin(i)])
  cord(ivy,.008,cedar,23)
  ivy.forEach(([x,y,z],i) => leaf(x,y,z,.106+.032*cos(i*5),i%2 ? 3.32+sin(i) : -.21+.72*cos(i*7)))
  incense(-.246,.121,.59)
  turned(.153,0,.107,[[.087,0,.74],[.097,.044,.65],[.138,.094,1.18],[.123,.104,.73],[.001,.051,.38]],brass)

  for (const [parts, material, name] of [[masonry,stone,'Votive tables'],[objects,rope,'Offerings and prayer bells']]) {
    const mesh = new THREE.Mesh(mergeGeometries(parts),material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    for (const g of parts) g.dispose()
  }
}
