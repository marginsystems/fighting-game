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
// The ball: white in its heart, gold like the seal of her palms, and nothing of it left where it ends. Share of the radius, then the light
const sun = [[0,8.2,7.6,6.4],[.26,5.6,4.6,3.2],[.46,1.9,1.15,.50],[.72,.80,.36,.10],[.96,.46,.19,.05],[1.12,.07,.05,.045],[2.2,0,0,0]]
const dawn = [1,.70,.36], RISE = 15, BORN = 1.25          // steps until it has its full size, and how high it leaves her hands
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

  // A round light. Its rim is never the same twice, so it boils instead of standing there like a lamp
  function globe(x,y,z,radius,seed,power) {
    const steps=26
    if (used+(steps+3)*width>p.count) return
    for(let i=-1;i<=steps+1;++i) {
      const a=Math.max(0,Math.min(steps,i))/steps*Math.PI*2, s=Math.sin(a), u=Math.cos(a)
      const k=i<0||i>steps?0:power, n=1+.07*Math.sin(a*3+seed*1.9)+.05*Math.sin(a*7-seed*3.1)
      for(const [share,r,g,b] of sun) {
        const d=radius*share*(share>.4&&share<1.2?n:1)
        p.setXYZ(used,x+u*d,y+s*d,z)
        c.setXYZ(used++,r*k,g*k,b*k)
      }
    }
  }
  // A filament that crawls over the ball, on a circle that lies as the seed wants it. What runs over the far side is behind the light
  const crawl=(x,y,z,radius,seed,from,long,thick,power)=>hoop(x,y,z,radius,seed*2.399,Math.sin(seed*5.7)*1.2,from,long,thick,power,.10*Math.sin(seed*3.7+2),false)
  function hoop(x,y,z,radius,tip,lean,from,long,thick,power,rough,gold) {
    const steps=12
    if (used+(steps+1)*width>p.count) return
    const ct=Math.cos(tip), st=Math.sin(tip), cl=Math.cos(lean), sl=Math.sin(lean)
    let bx=0, by=0
    for(let i=0;i<=steps;++i) {
      const a=from+long*i/steps, edge=i===0||i===steps, w=radius*(1+rough*Math.sin(i*2.73+tip)*Math.sin(i*9.17+tip*3))
      const u=Math.cos(a)*w, v=Math.sin(a)*w*sl, deep=Math.sin(a)*w*cl
      const px=u*ct-v*st, py=u*st+v*ct
      const dx=i?px-bx:-st, dy=i?py-by:ct, l=Math.hypot(dx,dy)||1, gain=edge?0:power*(deep>0?1:.28)
      bx=px; by=py
      for(const [offset,r,g,b] of profile) {
        p.setXYZ(used,x-dy/l*offset*thick+px,y+dx/l*offset*thick+py,z+deep)
        if(gold) c.setXYZ(used++,b*.70*gain,g*.62*gain,r*.55*gain)
        else c.setXYZ(used++,r*.55*gain,g*1.05*gain,b*.62*gain)
      }
    }
  }
  // The ball of lightning in one picture. ring: hoops of gold like her seal, as long as she can still strike it and send it off
  function ball(x,y,z,radius,dir,now,power,ring) {
    const seed=Math.floor(now/3), slow=Math.floor(now/7)
    globe(x,y,z,radius,seed,power)
    for(let i=0;i<6;i++) crawl(x,y,z+.02,radius*(.92+.05*(i%3)),(i%2?seed:slow)*1.31+i*4.1,now*(.045+.012*i)+i*1.7,1.5+.5*(i%3),radius*.105,power*(i%2?.95:.7))
    // it reaches for what is near, never down: there is nothing under it
    for(let i=0;i<4;i++) {
      const a=(i-1.5)*.95+Math.sin(seed*3.3+i*8.1)*.42, s=Math.cos(a), u=Math.sin(a), far=radius*(.55+.75*Math.abs(Math.sin(seed*1.7+i*2.9)))
      arc(x+u*radius*.88,y+s*radius*.88,z,u*far,s*far*.8,.03,7,radius*.10,radius*.22,seed+i*3,.62*power)
    }
    if(ring) for(let n=0;n<6;n++) hoop(x,y,z,radius*(n<3?1.38:1.26),n<3?.35:-.55,n<3?.62:-.80,(n<3?now:-now)*.05*dir+n*2.094,1.45,radius*.15,power*.95,.015,true)
  }
  function shine(x,y,side,power) {
    light(x,y+.12,1.05,dawn,power*5.6,5.5,32,{key:1430+side})
    light(x,.42,.5,dawn,1.5*power,2.6,32,{key:1440+side})
  }

  // It bursts: what held it together runs out to all sides. Real seconds, like the blows
  const burst=[]
  function pop(x,y,radius,force) {
    if(burst.length>3) burst.shift()
    burst.push({x,y,radius,force,t:0,life:.13+.09*force,seed:burst.length*5+Math.round(x*40)})
    flash.add(CORE,x,y,.2,0,1,0,.09,radius*.9,radius*2.5*force,1.5*force,1,.80,.46)
    light(x,y,.5,dawn,4.6*force,5,13)
    light(x,.16,.1,dawn,.9*force,3,13)
  }
  // the ball that was there last: how big it was, and how many seconds it still had
  const last=[0,1].map(()=>({x:99,y:0,r:0,left:0}))
  const near=(x,y)=>last.find((q)=>Math.abs(q.x-x)<.4&&Math.abs(q.y-y)<.4)
  // it leaves her hands without a bang: the light of the palms goes with it
  function leave(x,dir,radius) {
    flash.add(CORE,x,BORN,.2,dir,.3,0,.08,radius*.8,radius*1.7,.8,1,.80,.46)
    light(x,BORN,.5,dawn,2.4,4,12)
  }
  function scatter({x,y,radius,force,t,life,seed}) {
    const k=1-t/life, far=radius*(1.1+1.4*(1-k*k))*force, now=seed+Math.floor(t*30)*3, white=1-t/.10
    if(white>0) globe(x,y,.16,radius*(1.25-.35*white)*(.6+.4*force),now,white*1.15*Math.min(1,force+.2))
    for(let i=0;i<9;i++) {
      const a=i*.698+seed+.5*Math.sin(seed*3+i*5.1), long=far*(.38+.62*Math.abs(Math.sin(seed+i*2.3))), u=Math.cos(a), s=Math.sin(a), at=radius*(.04+.18*(1-k))
      arc(x+u*at,y+s*at,.14,u*long,s*long,.06*Math.sin(i*3),9,(.034+.026*force)*(.35+.65*k),.10*force,now+i*4,(.5+.8*force)*k)
    }
  }

  function charge(side,l,r,k,dir,signature,round=0,from=0) {
    if (k<.12) return
    if (round) {
      // the ball comes to be between the palms, and both hands feed it. from: so far the bolt was wound up before it became one
      const x=(l[0]+r[0])/2+dir*.05, y=(l[1]+r[1])/2+.02, z=(l[2]+r[2])/2, g=Math.max(0,(k-from)/(1-from)), size=round*(.10+.72*(from?g:k*k))
      shine(x,y,side,2.4*k*k)
      seal(x+dir*.06,y,z,dir,round*(1.5-.45*k),k*2.4,.35+.75*k)
      globe(x,y,z,size,Math.floor(k*14),.35+.65*k)
      for(let i=0;i<4;i++) crawl(x,y,z,size*1.02,Math.floor(k*12)*1.3+i*4.1,k*3+i*1.7,1.7,size*.12,k)
      for(const hand of [l,r]) for(const sign of [-1,1])
        arc(hand[0],hand[1],hand[2],x-hand[0],y-hand[1]+sign*size*.6,z-hand[2],8,.026,.05*k,Math.floor(k*11)+sign+hand[2],.8*k)
      return
    }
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
  function crackle({x,y,z,d,force,t,life,seed,back}) {
    const k=1-t/life, now=seed+Math.floor(t*30)*5, far=(.13+.17*force)*(.7+.6*t/life)
    if(back) {          // the storm is ready: two arcs run from the fist down the arm to the shoulder, one after the other
      const sx=-d*.52, sy=Math.max(-.55,Math.min(.55,1.34-y)), u=Math.min(t/life*1.5,.72)
      for(const sign of [-1,1]) { const a=sign*.045+.03*Math.sin(now*1.3+sign), p=Math.max(u-(sign>0?.18:0),0); arc(x+sx*p,y+sy*p+a,z,sx*.42,sy*.42-a*1.6,.03,10,.036,.055,now+sign*3,1.2*Math.sqrt(k)) }
      return
    }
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
    for(const q of last) q.x=99
    held.forEach((h,side)=>{ if(h.t<h.life) current(h,side) })
    for(const b of burst) scatter(b)
    for(const s of shots) {
      if(s.look!=='lightning')continue
      const x=lerp(s.prevX??s.x,s.x,alpha), y=s.y, d=s.dir
      if(s.ball) {
        const t=s.t-1+alpha, born=Math.min(1,.62+t/RISE*.38), left=s.life-t/60, k=Math.min(1,left*2.5), at=y+.012*Math.sin(t*.11), q=last[s.side]
        q.x=x; q.y=y; q.r=s.r; q.left=left
        shine(x,at,s.side,3.1*k)
        ball(x,at,.10,s.r*1.1*born*(.6+.4*k),d,t+s.id*11,k,!!s.sent)
        continue
      }
      const span=Math.min(1.38,.18+s.v*Math.max(0,s.t-1+alpha)/60)
      const seed=Math.floor((s.t+alpha)/2)+s.id*5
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
    if(met.length>3) met.shift()
    met.push({x,y,z:.24,d,force:1,t:0,life:.30,seed:met.length*3+Math.round(x*50),back:true})
    light(x-d*.24,y,.38,blue,2.8,3.1,12)
    light(x-d*.24,.14,.06,bounce,.5,2.1,12)
  }

  function discharge({x,y,dir=1},force=1) {
    const d=Math.sign(dir)||1
    flash.add(CORE,x,y,.23,d,0,0,.075,.20,.34,1.35*force,.45,.80,1)
    // one fan, back the way it came. Several of them around one point are a star
    flash.add(FAN,x,y,.17,-d*.95,.30,0,.09,.36,.72,force,.16,.59,1)
    light(x-d*.15,y,.44,blue,3.8*force,4.5,14)
    light(x,.16,.06,bounce,.7*force,2.8,14)
  }

  function pass(seconds) {
    for(const h of held) h.t+=seconds
    for(let i=burst.length-1;i>=0;i--) if((burst[i].t+=seconds)>=burst[i].life) burst.splice(i,1)
    for(let i=met.length-1;i>=0;i--) if((met[i].t+=seconds)>=met[i].life) met.splice(i,1)
  }

  return { charge, draw, discharge, ready, strike, pass, shock, follow, pop, leave, near,
    clear(){mesh.visible=false;used=0;met.length=burst.length=0;for(const h of held) h.t=9},
    dispose(){mesh.removeFromParent();geom.dispose();mat.dispose()} }
}
