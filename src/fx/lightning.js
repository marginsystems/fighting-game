import * as THREE from 'three'
import { CORE, FAN } from './flash.js'
import { lerp } from '../math.js'

// All six channels of each discharge share a single mesh. The halo is linear
// HDR colour, so the floor reflection, bloom and lens use the actual filament.
const profile = [
  [-1,0,0,0],[-.42,.01,.065,.28],[-.17,.055,.35,1.55],
  [0,2.7,5.6,9],[.17,.055,.35,1.55],[.42,.01,.065,.28],[1,0,0,0]
]
const blue = [.135,.5,1], bounce = [.17,.36,.61]
const width = profile.length, capacity = 768
export function createLightning(group, light, flash) {
  const geom = new THREE.BufferGeometry()
  const attr = name => {
    const b = new THREE.BufferAttribute(new Float32Array(capacity*width*3),3)
    geom.setAttribute(name,b.setUsage(THREE.DynamicDrawUsage))
    return b
  }
  const p = attr('position'), c = attr('color'), indices = []
  for (let i=1;i<capacity;++i) for (let j=1;j<width;++j) {
    const k = i*width+j
    indices.push(k-width-1,k-width,k,k,k-1,k-width-1)
  }
  geom.setIndex(indices)
  const mat = new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,fog:false})
  mat.forceSinglePass = true
  const mesh = new THREE.Mesh(geom,mat)
  mesh.name='Ranger • fork lightning'
  mesh.visible=false
  mesh.frustumCulled=false
  mesh.renderOrder=54
  group.add(mesh)

  // Index one invisible row at each end to join independent strips with
  // zero-emission triangles. Quantize noise to ticks to avoid shimmer at 120Hz.
  let used=0
  function arc(x,y,z,dx,dy,dz,steps,thick,wobble,seed,power) {
    if (used+(steps+1)*width>p.count) return
    const length=Math.hypot(dx,dy)||1, nx=-dy/length, ny=dx/length
    for(let i=0;i<=steps;++i) {
      const t=i/steps, u=1-t, edge=i===0||i===steps
      const n=Math.sin(i*2.73+seed*.77)*Math.sin(i*9.17+seed*7.13)
      const j=edge?0:wobble*(.76*n+.24*Math.sin(t*11+seed))
      const centreX=x+dx*t+nx*j, centreY=y+dy*t+ny*j
      const centreZ=z+dz*t+j*.32
      const w=thick*(.49+.51*u)
      const gain=edge?0:power*(.34+.66*u)
      for (const [offset,r,g,b] of profile) {
        p.setXYZ(used,centreX+offset*w*nx,centreY+offset*w*ny,centreZ)
        c.setXYZ(used++,r*gain,g*gain,b*gain)
      }
    }
  }
  function cast(x,y,z,side,power) {
    light(x,y,z+.16,blue,power,3.2,32,{key:1410+side})
    // A softer return from the lit floor, following the same envelope.
    light(x,.13,z+.08,bounce,.18*power,1.85,32,{key:1420+side})
  }

  // Dawn's segmented seal turns in the plane of the palms, tipped toward
  // the fight camera so both seats see the gold rim and the blue counterturn.
  function seal(x,y,z,dir,radius,phase,gain) {
    for(let layer=0;layer<2;layer++) for(let n=0;n<4;n++) {
      const steps=12
      if (used+(steps+1)*width>p.count) return
      const start=n*Math.PI/2+(layer?-phase:phase)
      for(let i=0;i<=steps;i++) {
        const a=start+i*1.38/steps, s=Math.sin(a), u=Math.cos(a)
        const k=i===0||i===steps?0:gain
        for(const [offset,r,g,b] of profile){
          const d=radius*(layer ? .76 : 1)+offset*.025
          p.setXYZ(used,x-dir*.36*u*d,y+s*d,z+.93*u*d)
          if(layer) c.setXYZ(used++,r*k*.32,g*k*.35,b*k*.45)
          else c.setXYZ(used++,b*k*.68,g*k*.42,r*k*.16)
        }
      }
    }
  }

  // Ball lightning: a white-hot knot in a soft blue glow, fine threads that feel their way to a shell and crawl along it, and now and then one that finds the steel below
  const spots=Array.from({length:13},(_,i)=>{const y=1-2*(i+.5)/13,a=i*2.399963,c=Math.sqrt(1-y*y);return [c*Math.cos(a),y,c*Math.sin(a)]}), glow=[-1,-1]
  function ball(s,x,y,z,now,alpha) {
    const age=s.t+alpha,grown=Math.min(1,.35+age/14),r=s.r*grown,beat=.86+.14*Math.sin(age*.55),end=Math.min(1,Math.max(0,(s.life*60-age)/16)),k=beat*end
    cast(x,y,z,s.side,4.4*k)
    if(glow[s.side]!==s.t) { glow[s.side]=s.t; const a=s.t*2.4; flash.add(CORE,x,y,z-.02,Math.cos(a),Math.sin(a),0,.05,r*1.15,r*1.35,.62*k,.30,.62,1); flash.add(CORE,x,y,z+.02,Math.cos(a),Math.sin(a),0,.05,r*.42,r*.5,1.5*k,.72,.88,1) }
    for(let i=0;i<4;i++) { const a=now*1.9+i*.81,u=Math.cos(a)*r*.30,v=Math.sin(a)*r*.30; arc(x-u,y-v,z,2*u,2*v,.03,7,.070*grown,.035,now+i,1.35*k) }
    for(let i=0;i<spots.length;i++) {
      const q=spots[i],turn=age*.021+i,u=q[0]*Math.cos(turn)-q[2]*Math.sin(turn),w=q[0]*Math.sin(turn)+q[2]*Math.cos(turn),far=r*(.94+.10*Math.sin(now*3.1+i*5)),near=(.5+.4*w)*k
      if((now+i)%4===0) continue          // never all of them at once
      arc(x+u*r*.10,y+q[1]*r*.10,z,u*far,q[1]*far,w*far*.7,9,.024,.042,now+i*3,near)
      // where it ends it crawls on along the shell
      const s2=(i+now)%2?1:-1; arc(x+u*(far+r*.10),y+q[1]*(far+r*.10),z+w*far*.7,-q[1]*r*.42*s2,u*r*.42*s2,0,6,.015,.026,now+i*7,near*.6)
    }
    if(now%5<2) { const a=Math.sin(now*4.3),to=a*.34; arc(x+a*r*.4,y-r*.85,z,to,-(y-r*.85),.10*a,14,.032,.10,now,.8*k); light(x+a*r*.4+to,.08,z+.1,blue,.9*k,1.2,32,{key:1430+s.side}) }
  }

  function charge(side,l,r,k,dir,signature) {
    if (k<.12) return
    const seed=Math.floor(k*10)+side*7
    const x=(l[0]+r[0])/2+dir*.035, y=(l[1]+r[1])/2, z=(l[2]+r[2])/2
    cast(x,y,z,side,(signature?1.65:.94)*k*k)
    seal(x+dir*.085,y,z,dir,(signature ? .305 : .202)*(.32+.68*k),k*1.78,k)
    for(const hand of [l,r]) for(const sign of [-1,1]) {
      arc(hand[0],hand[1],hand[2],x-hand[0]+dir*.06,y-hand[1]+sign*.052*k,z-hand[2],
        8,.031,.044*k,seed+sign+hand[2],.75*k)
    }
    arc(x,y-.11*k,z,dir*.064,.22*k,.03,8,.048,.055*k,seed,k)
  }

  // Her fists and boots carry the charge. What is left of it runs over the
  // body it met while both stand still. Real seconds, so it never freezes.
  const met=[]
  function strike(x,y,z,dir,force) {
    const d=Math.sign(dir)||1
    if(met.length>3) met.shift()
    met.push({x,y,z:z+.08,d,force,t:0,life:.10+.15*force,seed:met.length*3+Math.round(x*50)})
    flash.add(FAN,x-d*.03,y,z+.12,-d*.8,.25,0,.05+.03*force,.10+.10*force,.55*force,.7,.16,.59,1,.5)
    light(x-d*.12,y,z+.4,blue,1.1+1.5*force,2.6,16)
  }
  function crackle({x,y,z,d,force,t,life,seed}) {
    const k=1-t/life, now=seed+Math.floor(t*30)*5, far=(.13+.17*force)*(.7+.6*t/life)
    // over the body, away from the fist
    for(const [ax,ay] of [[.55,.84],[.93,.24],[.62,-.78]]) {
      const turn=.35*Math.sin(now*1.7+ay*9), c=Math.cos(turn), n=Math.sin(turn)
      arc(x,y,z,d*far*(ax*c-ay*n),far*(ax*n+ay*c),.05,8,.026+.012*force,.05+.03*force,now+ay*4,(.55+.5*force)*k)
    }
    // and a short one back along the arm
    arc(x-d*.03,y,z,-d*far*.9,.03*Math.sin(now),.02,7,.020,.05,now+2,.6*k)
  }

  // Whom the ball has caught stands under current: threads run from joint to joint and leap across, less and less, as long as the ball holds them
  const parts=['head','neck','chest','root','armR','foreR','handR','armL','foreL','handL','thighR','shinR','footR','thighL','shinL','footL']
  const ways=[[0,2],[2,3],[4,5],[5,6],[7,8],[8,9],[10,11],[11,12],[13,14],[14,15],[6,0],[9,2],[5,10],[8,13],[2,11],[3,14]]
  const held=[0,1].map(()=>({t:9,life:1,seed:0,at:parts.map(()=>[0,-9,0])}))
  function shock(side,seconds) { const h=held[side]; if(h) { h.t=0; h.life=seconds; h.seed+=7; for(const p of h.at) p[1]=-9 } }
  function follow(side,where) { const h=held[side]; if(h.t<h.life) parts.forEach((n,i)=>{ const p=where(n); if(p) for(let k=0;k<3;k++) h.at[i][k]=p[k] }) }
  function current(h,side) {
    const k=1-(h.t/h.life)**2, now=h.seed+Math.floor(h.t*30), n=Math.round(2+5*k)
    for(let i=0;i<n;i++) {
      const [a,b]=ways[(now*5+i*7)%ways.length].map(j=>h.at[j]); if(a[1]<-1||b[1]<-1) continue
      const u=.09*Math.sin(now*2.3+i*4), v=.09*Math.sin(now*1.7+i*6)
      arc(a[0]+u,a[1]+v,a[2]+.13,b[0]-a[0]-v,b[1]-a[1]+u,b[2]-a[2],12,.030,.075,now*3+i*5,(.55+.55*k)*(i%3?1:1.3))
    }
    const c=h.at[2]; if(c[1]>-1) { light(c[0],c[1],c[2]+.5,blue,(1.4+.9*Math.sin(now*2.1))*k,2.6,32,{key:1440+side}); light(c[0],.13,c[2]+.1,bounce,.4*k,1.8,32,{key:1450+side}) }
  }

  function draw(shots,alpha=1) {
    for(const m of met) crackle(m)
    held.forEach((h,side)=>{ if(h.t<h.life) current(h,side) })
    for(const s of shots) {
      if(s.look!=='lightning')continue
      const x=lerp(s.prevX??s.x,s.x,alpha), y=s.y, d=s.dir
      const span=Math.min(1.38,.18+s.v*Math.max(0,s.t-1+alpha)/60)
      const seed=Math.floor((s.t+alpha)/2)+s.id*5
      if(s.ball) { ball(s,x,y,.12,seed,alpha); continue }
      cast(x,y,.12,s.side,s.signature?3.3:2.4)
      if(s.signature) seal(x-d*.035,y,.09,d,s.r,(s.t+alpha)*.16,.92)
      arc(x+d*.12,y,.11,-d*span,0,-.06,18,.095,.098,seed,1.2)
      for (const sign of [-1,1]) {
        arc(x+d*.09,y,.11,-d*span*.79,sign*.14,.032,13,.048,.13,seed+sign,.84)
        arc(x,y,.1,-d*span*.49,sign*.26,.051,9,.031,.109,seed+sign*3,.7)
      }
      arc(x,y-.095,.12,-d*.04,.19,0,7,.085,.043,seed+2,1.36)
    }
    mesh.visible=!!used
    if(used) {
      p.needsUpdate=c.needsUpdate=true
      geom.setDrawRange(0,(used/width-1)*(width-1)*6)
    }
    used=0
  }

  // At a confirmed hook, two blue slivers run back towards the casting
  // hand during hit stop. The warm strike itself stays visible between them.
  function ready(x,y,dir) {
    const d=Math.sign(dir)||1
    for(const sign of [-1,1]) {
      flash.add(FAN,x-d*.15,y,.24,-d,sign*.43,0,.18,.16,.66,.86,.1,.57,1)
    }
    light(x-d*.24,y,.38,blue,2.8,3.1,12)
    light(x-d*.24,.14,.06,bounce,.5,2.1,12)
  }

  function discharge({x,y,dir=1},force=1) {
    const d=Math.sign(dir)||1
    flash.add(CORE,x,y,.23,d,0,0,.095,.31,.66,1.35*force,.45,.88,1)
    for(const sign of [-1,1])
      flash.add(FAN,x,y,.17,-d*.63,sign*.77,0,.12,.44,.94,force,.16,.59,1)
    if(force>1) flash.add(FAN,x,y,.17,d*.13,1,0,.15,.24,.96,force,1,.58,.12)
    light(x-d*.15,y,.44,blue,3.8*force,4.5,14)
    light(x,.16,.06,bounce,.7*force,2.8,14)
  }

  function pass(seconds) {
    for(const h of held) h.t+=seconds
    for(let i=met.length-1;i>=0;i--) if((met[i].t+=seconds)>=met[i].life) met.splice(i,1)
  }

  return { charge, draw, discharge, ready, strike, pass, shock, follow,
    clear(){mesh.visible=false;used=0;met.length=0;for(const h of held) h.t=9},
    dispose(){mesh.removeFromParent();geom.dispose();mat.dispose()} }
}
