import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const V=T.Vector3
const grain=[1.04,.96,.9], iron=[.82,.81,.79], oxide=[2.76,.73,.31], ochre=[4.6,3.3,1.1]
const zinc=[2.1,2.25,2.52],pitch=[.28,.26,.24]
const mix=(t,g)=>t.map(x=>x*g)

export function createFreight({wood,metal,low}) {
  const group=new T.Group(),walls=[]
  group.name='Cinder Line • flat wagon'
  const boards=new T.MeshStandardMaterial({...wood,name:'Worn oak',vertexColors:true,roughness:.87})
  const steel=new T.MeshStandardMaterial({...metal,name:'Ironwork',vertexColors:true,roughness:.77,metalness:.42})
  const deck=boards.clone()
  deck.name='Deck'
  const parts=new Map()
  let seed=191
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  function add(mat,g,col) {
    const paint=new Float32Array(g.attributes.position.count*3)
    for(let k=0;k<paint.length;k+=3)paint.set(col,k)
    g.setAttribute('color',new T.BufferAttribute(paint,3))
    if(!parts.has(mat))parts.set(mat,[])
    parts.get(mat).push(g)
  }
  function flush(parent) {
    for(const [mat,pieces] of parts){
      const g=mergeGeometries(pieces)
      const o=new T.Mesh(g,mat)
      o.name=parent.name+' • '+mat.name
      o.castShadow=o.receiveShadow=true
      parent.add(o)
    }
    parts.clear()
  }
  // Grain follows the longest axis of each timber, in metres, including end grain.
  function box(x,y,z,w,h,d,c,m=steel,roll=0) {
    const g=new T.BoxGeometry(w,h,d)
    const {position:p,normal:n,uv}=g.attributes
    const off=rand(),shift=rand(),tile=m===steel?1.96:1.52
    for(let i=0;i<p.count;i++){
      const u=n.getX(i)?p.getZ(i):p.getX(i),v=n.getY(i)?p.getZ(i):p.getY(i)
      const along=(n.getX(i)?d:w)>(n.getY(i)?d:h)
      uv.setXY(i,off+(along?v:-u)/tile,shift+(along?u:v)/tile)
    }
    add(m,g.rotateZ(roll).translate(x,y,z),c)
  }
  function rod(a,b,r,c,m=steel,sides=low?5:9){
    const dir=new V().subVectors(b,a)
    const g=new T.CylinderGeometry(r,r,dir.length(),sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),dir.normalize()))
    add(m,g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2),c)
  }
  function pin(x,y,z,r=.026){
    rod(new V(x,y,z-.017),new V(x,y,z+.018),r,zinc,steel,6)
  }
  const w=.23
  for(let j=0;j<16;j++){
    const z=(j-7.5)*w, end=-4+rand()*8
    for(const [l,r] of [[-8,end],[end,8]]){
      box((l+r)/2,-.064,z,r-l-.005,.128,w-.004,mix(grain,.72+.46*rand()),deck)
      if(!low)for(const x of [l+.052,r-.052])for(const d of [-.054,.054])
        rod(new V(x,-.006,z+d),new V(x,.003,z+d),.013,iron,steel,6)
    }
  }
  box(0,-.21,0,16,.18,3.67,pitch)
  for(const side of [-1,1]) {
    box(0,-.146,side*1.86,16,.29,.079,oxide)
    box(0,-.032,side*1.83,16,.058,.18,iron)
    box(0,-.294,side*1.84,16,.053,.136,iron)
    for(let j=-6;j<=6;j++){
      const x=1.16*j
      box(x,-.15,side*1.902,.195,.27,.04,iron)
      for(const y of [-.08,-.214])pin(x,y,side*1.926)
      box(x+.58,-.147,side*1.901,.36,.075,.009,j%2?ochre:oxide)
    }
  }
  // Recessed splice plates. No rail or upright in front of the fighters.
  for(const x of [-4.48,-1.25,2.35,4.52]){
    box(x,-.011,0,.122,.032,3.57,iron)
    for(let j=-4;j<=4;j++)rod(new V(x,0,j*.4),new V(x,.009,j*.4),.019,zinc,steel,6)
  }
  for(let i=-3;i<=3;i++){
    const x=i*1.56,y=i%2?.39:.32
    box(x,.15,-1.79,.084,y+.35,.09,oxide)
    box(x,y+.006,-1.79,.093,.062,.099,ochre)
    pin(x,y-.054,-1.743)
    if(i===3)break
    const point=t=>new V(x+t*1.56,y-.068+(i%2?-.07:.07)*t-.145*Math.sin(Math.PI*t),-1.79)
    if(low)for(let k=0;k<8;k++)rod(point(k/8),point((k+1)/8),.012,iron)
    else for(let k=0;k<32;k++){
      const p=point(k/32),q=point((k+1)/32),a=p.lerp(q,.5)
      const link=new T.TorusGeometry(.017,.0045,4,9).scale(2.05,1,1)
      add(steel,link.rotateX(k%2?1.2:-.32).rotateZ(Math.atan2(q.y-a.y,q.x-a.x)).translate(a.x,a.y,a.z),zinc)
    }
  }
  flush(group)
  for(const side of [-1,1]){
    const wall=new T.Group()
    wall.name=side<0?'West cargo':'East cargo'
    wall.position.x=side*5.14
    function caseOf(x,y,z,width,height,depth,colour){
      const count=Math.ceil(height/.21)
      const b=height/count
      for(let k=0;k<count;k++){
        box(x,y+b*(k+.5),z,width,b-.006,depth,mix(colour,.86+.24*rand()),boards)
      }
      for(const s of [-1,1]){
        const xp=x+s*(width/2-.074)
        box(xp,y+height/2,z,.13,height,depth+.083,grain,boards)
        box(x+s*(width*.5+.013),y+height/2,z,.029,height,depth*.27,iron)
        for(const k of [-1,1]){
          const t=y+height/2+k*(height/2-.066)
          box(xp,t,z,.145,.106,depth+.118,oxide)
          pin(xp,t,z+depth/2+.059)
        }
        box(x,y+height/2+s*(height/2-.059),z,width+.02,.105,depth+.073,grain,boards)
      }
      const a=width-.26,c=height-.22
      box(x,y+height*.5,z+depth*.5+.017,Math.hypot(a,c),.088,.035,grain,boards,side*Math.atan2(c,a))
    }
    caseOf(side*.91,0,-.92,1.72,1.11,1.51,[1.5,1.43,1.28])
    caseOf(side*.81,1.11,-.95,1.43,.93,1.36,[.75,.9,.88])
    caseOf(side*1.19,0,.67,1.59,1.09,1.51,[.84,.9,.94])
    for(const z of [-1.58,-.25,1.6]){
      box(side*.027,.68,z,.132,1.78,.129,oxide)
      for(let j=0;j<5;j++){
        const y=.15+j*.293
        box(0,y,z,.197,.096,.17,j===4?ochre:iron)
        pin(0,y,z+.088)
      }
    }
    for(let j=0;j<5;j++)box(side*.103,.143+j*.293,.01,.082,.26,3.36,mix(grain,.62+rand()*.29),boards)
    for(const z of [-1.36,-.55]){
      rod(new V(-side*.066,1.26,z),new V(side*.25,2.076,z),.028,ochre)
      rod(new V(side*.25,2.076,z),new V(side*1.5,2.076,z),.028,ochre)
    }
    flush(wall)
    group.add(wall)
    walls.push({wall,side,angle:0,velocity:0})
  }
  return {group,walls,deck}
}
