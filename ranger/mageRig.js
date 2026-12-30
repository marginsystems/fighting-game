// Map the solver's pose to the actual Dawn Mage armature. Calibration
// transforms supply motion only. The whole figure uses her own armature.
import {Group,Bone,Vector3 as V,Quaternion as Q} from 'three'
import {fitPack,jointName} from '../src/fighter/pack.js'
import {boxer,skeleton,driver} from './ranger.js'
import {createMageMotion} from './mageMotion.js'
import calibration from './runtime/calibration.json' with {type:'json'}
import {Ground} from '../src/fighter/actor/ground.js'
import {jointOf} from '../src/anim/mocap/joints.js'

const axis=new V(0,1,0), forward=new Q().setFromAxisAngle(axis,Math.PI/2)
const lateral=new V(0,0,1)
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
  const motion=createMageMotion(scene),P=[],Qworld=[]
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
  let ready=1, poseValid=false, surface=Infinity
  function stance(dt){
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
  // Two-link solve in the measured bend plane, respecting the new limb lengths.
  function solve(c,f,t){
    const {s,arm,n:[a,b,e],ref:[A,B,E]}=c
    let start,goal=E.at.clone(),endTurn=E.delta.clone()
    if(arm){
      const shoulder=nodes['shoulder'+s]
      start=sub(nodes[a].p,shoulder.p).applyQuaternion(shoulder.delta).add(shoulder.at)
      start.lerp(A.at,.44)
      endTurn.multiply(c.palm)
      goal.addScaledVector(sub(E.at,B.at).normalize(),.021)
      const hand=f.state==='attack'&&f.def?.hand
      if(hand&&hand!==5&&s===(hand<0?'R':'L')){
        const impact=f.def.hits[0].from
        const engage=ease(unit(1-Math.abs(t-impact)/4))
        const straight=Math.abs(hand)===1||hand===4
        // The learned take drives the wrist. Place the pad at the knuckles
        // and let the shoulder give a little, keeping a soft elbow at reach.
        goal.x-=Math.min(.042,Math.max(0,goal.x-surface+(straight?.083:.088)))*engage
        if(straight&&engage){
          const ray=sub(goal,start).normalize()
          const slack=c.a+c.b-.0038-start.distanceTo(goal)
          start.addScaledVector(ray,-Math.min(.04,Math.max(slack,0))*engage)
        }
      }
    }else{
      start=sub(nodes[a].p,frame.p).applyQuaternion(frame.delta).add(frame.at)
      // Lock the ball of the shoe to the game's toe. The Mage ankle sits
      // closer to the ball than the bare reference foot.
      goal.copy(mapping['toe'+s].at).sub(sub(nodes['toe'+s].p,nodes[e].p).applyQuaternion(endTurn))
      goal.y=Math.max(goal.y,.068)
      if(E.at.y>.16)goal.lerp(E.at,.65)
      // Fold the knee at short range so the toe box stops at the opponent.
      const toe=sub(nodes['toe'+s].p,nodes[e].p).applyQuaternion(endTurn)
      if(goal.y>.33)goal.x=Math.min(goal.x,surface-Math.max(.035,toe.x+.035))
    }
    const dir=sub(goal,start), dist=dir.length()
    dir.normalize()
    const length=Math.min(c.a+c.b-.00035,Math.max(Math.abs(c.a-c.b)+.001,dist))
    const x=(c.a*c.a-c.b*c.b+length*length)/(2*length)
    const bend=sub(B.at,A.at).projectOnPlane(dir)
    if(bend.lengthSq()<.000001)bend.set(arm?-.5:1,arm?-1:.5,s==='L'?-.2:.2).projectOnPlane(dir)
    const middle=start.clone().addScaledVector(dir,x).addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,c.a*c.a-x*x)))
    const end=start.clone().addScaledVector(dir,length)
    const orient=(i,source,from,to)=>{
      const q=source.delta.clone().multiply(c.corr[i])
      return q.premultiply(new Q().setFromUnitVectors(c.dir[i].clone().applyQuaternion(q),sub(to,from).normalize()))
    }
    const upper=orient(0,A,start,middle),lower=orient(1,B,middle,end)
    set(a,start,upper);set(a+'001',v.lerpVectors(start,middle,.5),upper)
    set(b,middle,lower);set(b+'001',v.lerpVectors(middle,end,.5),lower)
    set(e,end,endTurn)
    if(!arm){
      follow('toe'+s,nodes[e],mapping['toe'+s].delta)
      return
    }
    for(const name of fingers){
      let prior=nodes[e]
      for(let i=1;i<=3;i++){
        const k=named(s,name,i)
        if(!nodes[k])continue
        follow(k,prior,mapping[name+i+s].delta.clone().multiply(c.palm))
        prior=nodes[k]
      }
    }
  }
  function apply(dt,f,a){
    motion.restore()
    fit.pose(anim.rig,P,Qworld)
    for(const r of Object.values(mapping)){
      r.at.fromArray(P[r.index])
      r.delta.fromArray(Qworld[r.index]).multiply(r.inv).normalize()
    }
    const m=mapping
    stance(dt)
    if(f.id==='bS'&&f.def?.signature)retreat(f.pf+(f.f-f.pf)*a-1,f.def.retreat)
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
    for(const k of strands)follow(k,nodes.spine006)
    for(const c of chains)solve(c,f,f.pf+(f.f-f.pf)*a-1)
    scene.updateMatrixWorld(true)
    motion.update(dt)
    // fitPack aliases the animator's pose. Give contact shadows separate
    // positions so the new foot plants cannot feed back into its next blend.
    for(const s of side)for(const k of ['toe','foot','shin'])P[m[k+s].index]=nodes[k+s].at.toArray()
    shadow.update()
  }
  const strands=Object.keys(nodes).filter(k=>k.startsWith('hair')&&nodes[k].b.parent===base)
  function pose(f, facing, a, dt, elapsed, opponentX) {
    if(group.scale.x!==facing){
      group.scale.x=facing
      group.updateMatrixWorld(true)
      poseValid=false
      motion.reset()
    }
    if(poseValid && dt===0) {
      if(elapsed>0){motion.restore();motion.update(elapsed*.55)}
      return
    }
    // Match coordinates, reflected once into the solver's local +X frame.
    // Limit the correction to close contact. Never drag a missed kick back
    // through the stance if a jumping opponent changes sides.
    const gap=opponentX*facing-actor.place*facing
    surface=gap>.38?opponentX*facing-.1:Infinity
    apply(dt,f,a)
    poseValid=true
  }
  const where=k=>{
    const id=k.replace(/^fore([LR])$/,'forearm$1').replace(/^head$/,'spine006')
    const p=(nodes[id]||mapping[k])?.at
    return p && [p.x*group.scale.x,p.y,p.z]
  }
  const reset=()=>{ready=1;poseValid=false;motion.reset();actor.stepDir=0;actor.walkX=null}
  return {group,actor,where,pose,reset}
}
