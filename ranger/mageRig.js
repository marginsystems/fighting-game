// Map the solver's pose to the actual Dawn Mage armature. Calibration
// transforms supply motion only. The whole figure uses her own armature.
import {Group,Bone,Vector3 as V,Quaternion as Q} from 'three'
import {fitPack,jointName} from '../src/fighter/pack.js'
import {boxer,driver} from './ranger.js'
import {skeleton} from './skeleton.js'
import {createMageMotion} from './mageMotion.js'
import calibration from './runtime/calibration.json' with {type:'json'}
import {Ground} from '../src/fighter/actor/ground.js'
import {jointOf} from '../src/anim/mocap/joints.js'
import {Balls} from '../src/anim/mocap/apart.js'
import {Weight,Jolt,mark,lead,punchOf,kickOf} from './blow.js'

const axis=new V(0,1,0), forward=new Q().setFromAxisAngle(axis,Math.PI/2)
const lateral=new V(0,0,1)
const HEAD=.86
// metres: how much shorter than its full stretch a blow may land before the bodies make room (a few centimetres already bend the elbow a lot), and the air between the knuckles and the other one
const BENT=.025,AIR=.022
const soft=(x,most)=>most*Math.tanh(x/most)
const unit=t=>Math.max(0,Math.min(1,t))
const ease=t=>t*t*(3-2*t)
const sub=(p,q)=>p.clone().sub(q)
function reference(){
  const root=new Group(), joints=[]
  function put(parent,r,up){
    const bone=new Bone()
    bone.name=r.name
    if(r.matrix)bone.matrix.fromArray(r.matrix).decompose(bone.position,bone.quaternion,bone.scale)
    if(r.rotation)bone.quaternion.fromArray(r.rotation)
    if(r.translation)bone.position.fromArray(r.translation)
    if(r.scale)bone.scale.fromArray(r.scale)
    parent.add(bone)
    const i=joints.push({name:r.name,parent:up,p:bone.getWorldPosition(new V()).toArray(),q:bone.getWorldQuaternion(new Q()).toArray()})-1
    for(const c of r.children||[])put(bone,c,i)
  }
  for(const r of calibration)put(root,r,-1)
  const fit=fitPack(skeleton,joints)
  return {fit,anim:boxer({fit},root)}
}

export function mageRig({scene,bones}){
  const {fit,anim}=reference(), group=new Group()
  group.add(scene)
  const scale=1.24
  scene.scale.setScalar(scale)
  scene.quaternion.copy(forward)
  group.updateMatrixWorld(true)
  const nodes={}, side=['L','R'], fingers=['index','middle','ring','pinky','thumb']
  const v=new V(),quat=new Q(),back=forward.clone().invert()
  const base=scene.getObjectByName('rig')
  if(!base)throw Error('Missing native rig')
  for(const [name,b] of bones) {
    const p=b.getWorldPosition(new V()),q=b.getWorldQuaternion(new Q())
    nodes[name.slice(4)]={b,p,q,at:p.clone(),turn:q.clone(),delta:new Q()}
  }
  // Head, face and hair a size smaller, around the joint on top of the neck, so she
  // stands beside the others with their proportions. Before the hair learns its lengths.
  const skull=nodes.spine006,strands=Object.keys(nodes).filter(k=>k.startsWith('hair')&&nodes[k].b.parent===base)
  const nape=base.worldToLocal(skull.p.clone())
  for(const k of strands)nodes[k].b.position.sub(nape).multiplyScalar(HEAD).add(nape)
  for(const k of ['spine006',...strands])nodes[k].b.scale.setScalar(HEAD)
  group.updateMatrixWorld(true)
  const motion=createMageMotion(scene),P=[]
  const mapping={},byName=new Map()
  for(const {name} of skeleton.bones){
    const index=fit.index.get(jointName(name))
    mapping[name]={index,rest:new V().fromArray(fit.rest[index].p),inv:new Q().fromArray(fit.rest[index].q).invert(),at:new V(),delta:new Q()}
    byName.set(jointOf(name),index)
  }
  const shadow=new Ground({group,P,actor:{index:byName}})
  const actor=driver('ranger',anim,{where:n=>mapping[n]?.at.toArray()})
  const frame=nodes.spine
  const named=(s,n,i)=> (n==='thumb'?'':'f_')+n+'0'+i+s
  // Bind-relative rotations. Split bones get a midpoint on the same
  // segment and the same twist. This keeps the fabric and skin together.
  function set(key,p,d){
    const o=nodes[key],parent=o.b.parent
    o.at.copy(p);o.delta.copy(d);o.turn.multiplyQuaternions(o.delta,o.q)
    const up=parent===base?null:nodes[parent.name.substring(4)]
    const inv=up?quat.copy(up.turn).invert():back
    o.b.position.copy(p)
    if(up)o.b.position.sub(up.at)
    o.b.position.applyQuaternion(inv).multiplyScalar(1/scale)
    o.b.quaternion.multiplyQuaternions(inv,o.turn).normalize()
  }
  const follow=(key,piece,d=piece.delta)=>{
    const p=sub(nodes[key].p,piece.p).applyQuaternion(piece.delta).add(piece.at)
    set(key,p,d)
  }
  const distance=(a,b)=>nodes[a].p.distanceTo(nodes[b].p)
  const chains=side.flatMap(s=>[
    {s,arm:true,n:['upper_arm','forearm','hand'],ref:['arm','fore','hand']},
    {s,arm:false,n:['thigh','shin','foot'],ref:['thigh','shin','foot']}
  ])
  for(const c of chains){
    c.n=c.n.map(k=>k+c.s)
    c.ref=c.ref.map(k=>mapping[k+c.s])
    const [a,b,e]=c.n
    c.end=c.arm?named(c.s,'middle',1):'toe'+c.s
    c.tip=c.arm?1.2:1
    // goal: where the end of the limb is at contact on its own path, home: when the blow began. to: how far beside it the mark is, off: how far beside it the limb is now, slip: what is left of an older blow
    for(const k of ['goal','home','to','off','slip'])c[k]=new V()
    c.count=c.last=-1
    c.a=distance(a,b);c.b=distance(b,e)
    c.dir=[sub(nodes[b].p,nodes[a].p).normalize(),sub(nodes[e].p,nodes[b].p).normalize()]
    c.corr=c.dir.map((d,i)=>new Q().setFromUnitVectors(d,sub(c.ref[i+1].rest,c.ref[i].rest).normalize()))
    if(c.arm){
      const index=named(c.s,'middle',1)
      c.palm=new Q().setFromUnitVectors(sub(nodes[index].p,nodes[e].p).normalize(),sub(mapping['middle1'+c.s].rest,c.ref[2].rest).normalize())
    }
  }
  // Let the weight transfer under the guard while the shoe targets stay put.
  // Hands trail the trunk by a fraction of a beat. Fade the whole layer away
  // before the first active frame, even for a compact return jab.
  let ready=1, shift=0, lane=0, aim=null, weight=null, peak=-1
  function stance(dt){
    // this driver is what fighter.js returns, so it is her entry in the cast, where src/view/roam.js keeps how she walks
    if(actor.roams)return
    ready=unit(ready+dt*(actor.clip==='idle'?5:-16))
    if(!ready)return
    const w=ease(ready),m=mapping,t=actor.clock/60
    const breath=Math.sin(t*2.16),beat=t*5.08+.28*breath
    const rock=Math.sin(beat),turn=Math.sin(beat-.36),lift=Math.sin(beat*2-.78)
    const dx=w*(.017*rock+.004*breath),dy=w*(.007*lift+.004*breath),dz=w*-.009*turn
    m.root.at.x+=dx;m.root.at.y+=dy;m.root.at.z+=dz
    m.root.delta.premultiply(quat.setFromAxisAngle(axis,-.021*w*turn))
    m.waist.delta.premultiply(quat.setFromAxisAngle(lateral,-.018*w*rock))
    m.spine.delta.premultiply(quat.setFromAxisAngle(lateral,-.024*w*turn))
    m.chest.delta.premultiply(quat.setFromAxisAngle(axis,.040*w*turn))
    m.chest.delta.premultiply(quat.setFromAxisAngle(lateral,.018*w*breath))
    m.head.delta.premultiply(quat.setFromAxisAngle(lateral,-.022*w*Math.sin(beat-.55)))
    for(const s of side){
      const lead=s==='L',hand=m['hand'+s].at
      hand.x+=dx+w*(lead ? .022 : .007)*Math.sin(beat-.7)
      hand.y+=dy+w*(lead ? .011 : -.006)*Math.sin(beat*2-1.22)
      hand.z+=dz
      for(const k of ['arm','fore']){
        const p=m[k+s].at
        p.x+=dx;p.y+=dy;p.z+=dz
      }
    }
  }
  // The match moves the body back. The back foot leaves first and lands
  // first, with the lead foot pushing off and catching up before release.
  function retreat(t,distance){
    if(t<0||t>=13)return
    const u=unit(t/13),air=4*u*(1-u)
    const lift=.041*air*air
    for(const k of ['root','armL','armR','handL','handR','foreL','foreR'])mapping[k].at.y+=lift
    for(const s of side){
      const rear=s==='R', phase=unit((t-(rear?0:2))/11)
      const x=distance*(ease(u)-ease(phase)),y=(rear ? .063 : .052)*4*phase*(1-phase)
      for(const k of ['foot','toe']){
        const p=mapping[k+s].at
        p.x+=x;p.y+=y
      }
    }
  }
  // Turn and lean the trunk above the hips. The arms go with it, the feet stay where they stand.
  const turned=new Q(),part=new Q(),pivot=new V()
  const twist=(q,yaw,lean,roll)=>q.setFromAxisAngle(axis,yaw*Math.PI/180)
    .multiply(quat.setFromAxisAngle(lateral,-lean*Math.PI/180))
    .multiply(quat.setFromAxisAngle(ahead,roll*Math.PI/180))
  const ahead=new V(1,0,0)
  const TRUNK=[['root',.22],['waist',.5],['spine',.75],['chest',1],['collarL',1],['collarR',1],['neck',.85]]
  const swing=new Q(),free=new V()
  function bend({yaw=0,lean=0,roll=0,x=0,y=0,...hands},head){
    const m=mapping
    if(!yaw&&!lean&&!roll&&!x&&!y&&!head)return
    for(const [k,w] of TRUNK)m[k].delta.premultiply(twist(part,yaw*w,lean*w,roll*w))
    const [hy,hl,hr]=head||[yaw*.25,lean*.35,roll*.35]
    m.head.delta.premultiply(twist(part,hy,hl,hr))
    pivot.copy(m.waist.at);m.root.at.x+=x;m.root.at.y+=y
    twist(turned,yaw,lean,roll)
    for(const s of side)for(const k of ['arm','fore','hand']){
      const o=m[k+s],own=k==='hand'&&hands['own'+s]||0
      free.copy(o.at);swing.identity()
      // The striking hand has its own way to go. After the blow it swings on, around her and with the wrist.
      if(own){
        swing.setFromAxisAngle(axis,(hands['sweep'+s]||0)*Math.PI/180)
        free.sub(pivot).applyQuaternion(swing).add(pivot);free.x+=x;free.y+=hands['rise'+s]||0
      }
      o.at.sub(pivot).applyQuaternion(turned).add(pivot);o.at.x+=x;o.at.y+=y
      if(own){
        // The elbow comes along, so the arm keeps its bend and never folds over to the other side.
        const a=m['arm'+s].at,e=m['fore'+s].at,was=sub(o.at,a).normalize()
        o.at.lerp(free,own)
        e.sub(a).applyQuaternion(part.setFromUnitVectors(was,sub(o.at,a).normalize())).add(a)
      }
      if(k==='hand'){
        const q=part.copy(turned).slerp(swing,own)
        o.delta.premultiply(q)
        for(const n of fingers)for(const i of [1,2,3])m[n+i+s]?.delta.premultiply(q)
      }
    }
  }
  // Two-link solve in the measured bend plane, respecting the new limb lengths.
  function solve(c){
    const {s,arm,n:[a,b,e],ref:[A,B,E]}=c
    const landing=aim?.c===c?aim:null
    const start=new V(),goal=E.at.clone(),endTurn=E.delta.clone(),tip=new V(),middle=new V(),end=new V()
    let upper,lower
    if(arm){
      const shoulder=nodes['shoulder'+s]
      start.copy(nodes[a].p).sub(shoulder.p).applyQuaternion(shoulder.delta).add(shoulder.at)
      start.lerp(A.at,.44)
      endTurn.multiply(c.palm)
      goal.addScaledVector(sub(E.at,B.at).normalize(),.021)
      // The learned take brings the wrist up to the line. The body and the
      // whole length of the arm carry it through.
      const stretch=weight?.[s]||0
      if(stretch>0){
        const ray=sub(goal,start),far=ray.length(),full=(c.a+c.b)*Math.min(.985,stretch)
        if(full>far)goal.addScaledVector(ray.normalize(),(full-far)*unit(stretch*2-.6))
      }
    }else{
      start.copy(nodes[a].p).sub(frame.p).applyQuaternion(frame.delta).add(frame.at)
      // Lock the ball of the shoe to the game's toe. The Mage ankle sits
      // closer to the ball than the bare reference foot.
      goal.copy(mapping['toe'+s].at).sub(sub(nodes['toe'+s].p,nodes[e].p).applyQuaternion(endTurn))
      goal.y=Math.max(goal.y,.068)
      if(E.at.y>.16)goal.lerp(E.at,.65)
    }
    const free=goal.clone(),turn0=endTurn.clone(),along=arm?Math.max(unit(weight?.[s]||0),landing?.along||0):0
    // Turning the wrist moves the knuckles: twice is close enough.
    for(let pass=landing?0:1;pass<2;pass++){
      if(landing){
        tip.copy(nodes[c.end].p).sub(nodes[e].p).applyQuaternion(endTurn).multiplyScalar(c.tip)
        goal.copy(landing.at).sub(tip)
        // The shoulder gives the last bit.
        const ray=sub(goal,start),more=ray.length()-(c.a+c.b-.004)
        if(arm&&more>0)start.addScaledVector(ray.normalize(),Math.min(more,pass?.02:.035))
      }
      const dir=sub(goal,start), dist=dir.length()
      dir.normalize()
      const length=Math.min(c.a+c.b-.00035,Math.max(Math.abs(c.a-c.b)+.001,dist))
      const x=(c.a*c.a-c.b*c.b+length*length)/(2*length)
      // The knee points where the reference has it, seen from the line of its own leg. A leg that is almost straight has no say: there it points ahead.
      const line=sub(E.at,A.at).normalize(),pole=sub(B.at,A.at).projectOnPlane(line)
      const vague=1-unit(pole.length()/.05)
      if(vague>0)pole.addScaledVector(v.set(arm?-.5:1,arm?-1:.5,s==='L'?-.2:.2).projectOnPlane(line).normalize(),.05*vague)
      pole.applyQuaternion(part.setFromUnitVectors(line,dir))
      middle.copy(start).addScaledVector(dir,x).addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,c.a*c.a-x*x)))
      end.copy(start).addScaledVector(dir,length)
      const orient=(i,source,from,to)=>{
        const q=source.delta.clone().multiply(c.corr[i])
        return q.premultiply(new Q().setFromUnitVectors(c.dir[i].clone().applyQuaternion(q),sub(to,from).normalize()))
      }
      upper=orient(0,A,start,middle);lower=orient(1,B,middle,end)
      // The wrist stays in line with the forearm, wherever that points now.
      if(arm&&along)endTurn.copy(turn0).premultiply(new Q().slerp(lower.clone().multiply(part.copy(B.delta).multiply(c.corr[1]).invert()),.85*along))
    }
    set(a,start,upper);set(a+'001',v.lerpVectors(start,middle,.5),upper)
    set(b,middle,lower);set(b+'001',v.lerpVectors(middle,end,.5),lower)
    set(e,end,endTurn)
    if(!arm){
      follow('toe'+s,nodes[e],mapping['toe'+s].delta)
      return
    }
    const fold=quat.copy(endTurn).multiply(part.copy(turn0).invert()).clone()
    for(const name of fingers){
      let prior=nodes[e]
      for(let i=1;i<=3;i++){
        const k=named(s,name,i)
        if(!nodes[k])continue
        follow(k,prior,mapping[name+i+s].delta.clone().premultiply(fold).multiply(c.palm))
        prior=nodes[k]
      }
    }
  }
  // One solved pose of the reference body becomes hers. w: the weight behind a punch, jolt: what the last blow does to her
  function dress(rig,w,shaken,extra){
    const p=[],q=[]
    fit.pose(rig,p,q)
    for(const r of Object.values(mapping)){
      r.at.fromArray(p[r.index])
      r.delta.fromArray(q[r.index]).multiply(r.inv).normalize()
    }
    const m=mapping
    extra?.()
    weight=w
    if(w)bend(w,null)
    if(shaken){
      const j=shaken.at
      bend({yaw:j.yaw,lean:j.lean,roll:j.roll,x:j.x,y:j.y},[j.yaw*.4+j.headYaw,j.lean*.4+j.headLean,j.headRoll])
      for(const s of side){
        const h=m['hand'+s].at,out=s==='L'?-1:1
        h.y+=j.hands;h.x-=Math.abs(j.hands)*.45;h.z+=out*j.open
      }
    }
    set('spine',m.root.at,m.root.delta)
    for(const [i,k] of ['waist','spine','chest','neck','neck','head'].entries()){
      follow('spine00'+(i+1),i?nodes['spine00'+i]:frame,m[k].delta)
    }
    for(const s of side){
      follow('shoulder'+s,nodes.spine003,m['collar'+s].delta)
      follow('pelvis'+s,frame)
      follow('breast'+s,nodes.spine003)
      follow('breast'+s+'001',nodes.spine003)
    }
    for(const k of strands)set(k,sub(nodes[k].p,skull.p).multiplyScalar(HEAD).applyQuaternion(skull.delta).add(skull.at),skull.delta)
    for(const c of chains)solve(c)
    return p
  }
  // Her body as the contact code sees it: places seen from where she stands, under the names it knows.
  const HER=[['Hips','spine'],['Spine1','spine002'],['Neck','spine004'],['Head','spine006'],
    ...side.flatMap(s=>{const l=s==='L'?'Left':'Right';return [
      [l+'Shoulder','shoulder'+s],[l+'Arm','upper_arm'+s],[l+'ForeArm','forearm'+s],[l+'Hand','hand'+s],
      [l+'HandMiddle2',named(s,'middle',1)],[l+'UpLeg','thigh'+s],[l+'Leg','shin'+s],[l+'Foot','foot'+s],[l+'ToeBase','toe'+s]]})]
  const index=new Map(HER.map(([n],i)=>[n,i]));index.set('HeadTop_End',HER.length)
  const outline=()=>[...HER.map(()=>[0,0,0]),[0,0,0]]
  function trace(out,x0){
    HER.forEach(([,k],i)=>{const p=nodes[k].at;out[i][0]=p.x-x0;out[i][1]=p.y;out[i][2]=p.z+lane})
    const up=new V(0,.19*HEAD,0).applyQuaternion(nodes.spine006.delta),h=out[index.get('Head')],t=out[HER.length]
    t[0]=h[0]+up.x;t[1]=h[1]+up.y;t[2]=h[2]+up.z
    return out
  }
  const balls=new Balls({index,P:outline()},.95), ghost=new Balls({index,P:outline()},.95)
  for(const b of [balls,ghost])for(const l of b.list)if(l[4]==='Head')l[3]*=HEAD
  const effort=new Weight(),jolt=new Jolt()
  let stroke=-1
  const calm=()=>{for(const c of chains){c.off.set(0,0,0);c.slip.set(0,0,0);c.to.set(0,0,0);c.count=c.last=-1}}
  // First half of a picture: the pose, without the other body. dt: slowed seconds, frozen: true seconds a blow stands still
  function pose(f,facing,a,dt,df,frozen,scene){
    if(replayed){replayed=false;motion.reset();effort.clear();jolt.clear();calm()}
    if(group.scale.x!==facing){
      group.scale.x=facing
      group.updateMatrixWorld(true)
      motion.reset()
      effort.clear()
      calm()
    }
    const t=f.pf+(f.f-f.pf)*a-1,x0=actor.place*facing
    motion.restore()
    aim=null
    if(scene){effort.clear();jolt.clear();calm()}
    // Where the fist or the boot will be at contact, asked once for every move.
    const blow=!scene&&f.state==='attack'&&f.def.hits.length?f.count:-1
    if(blow!==stroke){
      stroke=blow
      if(blow>=0){dress(anim.peek(f.def),effort.peak(f),null);trace(ghost.p.P,0);for(const c of chains)c.goal.copy(nodes[c.end].at);peak=f.count}
    }
    jolt.step(frozen||dt)
    P.length=0
    P.push(...dress(anim.rig,scene?null:effort.step(f,punchOf(f)?lead(f.def,t):t,df,frozen),jolt.alive?jolt:null,()=>{
      stance(dt)
      if(f.id==='bS'&&f.def?.signature)retreat(t,f.def.retreat)
    }))
    trace(balls.p.P,x0)
  }
  // The aim is taken while she winds up, for the place where the other body will be. It is part of the blow itself: the further the limb is
  // out, the more of it counts, so the fist arrives on its mark, and what was added is gone again when the hand is back. From the contact on nobody asks where the other one is.
  // B: the other body at contact, x: her place then, n: steps until then. Returns how many metres she stands too close for it
  function meet(f,B,dir,{x,n,guarded}){
    const c=striking(f)
    if(!c||f.y>0||f.hitDone||peak!==f.count)return 0
    const p=c.goal,y=p.y,z=p.z+lane,at=mark(B,dir,f,y,z,guarded)
    if(!at)return 0
    // Only a nudge: a long arm that swings freely looks stronger than a fist on the very spot, and a finger's breadth of air better than a fist inside.
    const way=v.set((at[0]-x)*group.scale.x-p.x-AIR,at[1]-y,at[2]-z),short=-way.x-BENT
    const bent=c.arm&&!punchOf(f).reach?.45:1
    way.set(soft(way.x,way.x<0?BENT*1.4:.03),soft(way.y,.12*bent),soft(way.z,.10*bent))
    if(c.count!==f.count){c.count=f.count;c.home.copy(nodes[c.end].at);c.home.x-=actor.place*group.scale.x;c.to.copy(way).multiplyScalar(unit(n/3))}
    else c.to.lerp(way,.5)
    return Math.max(0,short)
  }
  const striking=f=>{const p=punchOf(f),k=p?null:kickOf(f),s=p?p.side:k;return s?chains.find(c=>c.arm===!!p&&c.s===s):null}
  const from=new V(),span=new V()
  // Second half: she stands at her place, and every limb goes where its aim has it.
  function land(f,df){
    const now=striking(f),x0=actor.place*group.scale.x
    let moved=false
    for(const c of chains){
      const live=c===now&&c.count===f.count,at=nodes[c.end].at
      let out=0
      if(live){
        from.copy(at).sub(c.home);from.x-=x0
        span.copy(c.goal).sub(c.home)
        out=unit(from.dot(span)/Math.max(.01,span.lengthSq()))
      }
      // Another blow begins, or this one is cut short: what is left of the old aim melts, nothing jumps.
      const id=live?c.count:-1
      if(id!==c.last){c.last=id;c.slip.copy(c.off).addScaledVector(c.to,-out)}
      c.slip.multiplyScalar(Math.exp(-.3*df))
      c.off.copy(c.slip).addScaledVector(c.to,out)
      if(c.off.lengthSq()<1e-7)continue
      aim={c,at:at.clone().add(c.off),along:out*unit(c.off.length()/.05)}
      solve(c);moved=true
    }
    if(moved)trace(balls.p.P,x0)
  }
  // A picture of the fight that is kept for the replay: every joint as it was drawn, hair and cloth too, and a few places for the camera that looks for its view.
  const joints=[];scene.traverse(o=>{if(o.isBone||o===base)joints.push(o)})
  const names=new Map(index);names.set('Spine2',HER.length+1)
  const seen=[...HER,['HeadTop_End','spine006'],['Spine2','spine003']]
  let replayed=false,showing=false
  const tape={
    index:names,
    slot:()=>({L:new Float32Array(joints.length*7),S:new Float32Array(fit.rest.length*3),P:new Float32Array(seen.length*3),D:new Float32Array(seen.length*4),shift:0}),
    keep(o){
      joints.forEach((b,i)=>{b.position.toArray(o.L,i*7);b.quaternion.toArray(o.L,i*7+3)})
      P.forEach((p,i)=>o.S.set(p,i*3))
      seen.forEach(([,k],i)=>{const n=nodes[k],x0=actor.place*group.scale.x;o.P[i*3]=n.at.x-x0;o.P[i*3+1]=n.at.y;o.P[i*3+2]=n.at.z+lane;n.delta.toArray(o.D,i*4)})
      o.shift=shift;o.x=actor.place+shift;o.y=0
    },
    // between two kept pictures. w: how far from a to b
    show([a,b,w],face){
      if(group.scale.x!==face)group.scale.x=face
      joints.forEach((j,i)=>{
        i*=7
        j.position.fromArray(a.L,i).lerp(v.fromArray(b.L,i),w)
        j.quaternion.fromArray(a.L,i+3).slerp(quat.fromArray(b.L,i+3),w)
      })
      P.length=0
      for(let i=0;i<a.S.length;i+=3)P.push([0,1,2].map(k=>a.S[i+k]+(b.S[i+k]-a.S[i+k])*w))
      shift=a.shift+(b.shift-a.shift)*w
      const x0=(a.x+(b.x-a.x)*w-shift)*face,mix=(o,i)=>a[o][i]+(b[o][i]-a[o][i])*w
      seen.forEach(([,k],i)=>{nodes[k].at.set(mix('P',i*3)+x0,mix('P',i*3+1),mix('P',i*3+2)-lane)})
      replayed=showing=true
    }
  }
  function finish(dt,elapsed){
    if(showing){
      showing=false
      scene.updateMatrixWorld(true)
      shadow.update()
      return
    }
    scene.updateMatrixWorld(true)
    motion.update(dt>0?dt:elapsed*.55)
    // fitPack aliases the animator's pose. Give contact shadows separate
    // positions so the new foot plants cannot feed back into its next blend.
    for(const s of side)for(const k of ['toe','foot','shin'])P[mapping[k+s].index]=nodes[k+s].at.toArray()
    shadow.update()
  }
  // x: where her middle stands in the ring
  function put(x){if(!showing)shift=x-actor.place;group.position.x=shift;group.position.z=lane}
  // Every name of the free bodies has its joint of hers. The rest comes from the reference figure.
  const HERS={root:'spine',waist:'spine001',spine:'spine002',chest:'spine003',neck:'spine004',head:'spine006',
    ...Object.fromEntries(side.flatMap(s=>[['arm'+s,'upper_arm'+s],['fore'+s,'forearm'+s],['middle1'+s,named(s,'middle',1)],['index1'+s,named(s,'index',1)]]))}
  const where=k=>{
    const p=(nodes[HERS[k]||k]||mapping[k])?.at
    if(!p)return p
    const h=group.rotation.y,x=p.x*group.scale.x
    if(!h&&!actor.roams)return [x+shift,p.y,p.z+lane]
    // in the hall she stands anywhere and turns any way (src/view/roam.js)
    const c=Math.cos(h),s=Math.sin(h),g=group.position
    return [x*c+p.z*s+g.x,p.y+g.y,p.z*c-x*s+g.z]
  }
  const reset=()=>{replayed=showing=false;ready=1;shift=0;stroke=peak=-1;calm();aim=weight=null;group.position.x=0;effort.clear();jolt.clear();motion.reset();actor.stepDir=0;actor.walkX=null}
  const setLane=z=>{lane=z}
  return {group,actor,where,pose,meet,land,finish,put,reset,jolt,balls,ghost,setLane,tape}
}
