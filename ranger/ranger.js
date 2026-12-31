import {Vector3,Quaternion} from 'three'
import {jointName} from '../src/fighter/pack.js'
import {skeleton as stock} from '../src/fighter/sable/skeleton.js'
import * as base from '../src/anim/sable.js'
import {Animator} from '../src/anim/animator.js'
import { LIGHTNING } from './lightning.js'
import { COVER } from './corner.js'
import {drive,kickTime,stepIn} from './neural/motion.js'
import {bridge,momentum} from './neural/predict.js'
import { FOOTWORK } from './footwork.js'
import { KICKS, prepareKicks } from './kicks.js'
import { REACTIONS, FALLS, fallOf } from './reactions.js'
import { JUMPS } from './jumps.js'
import { lead } from './blow.js'
import {IX,N,Rig} from '../src/anim/rig.js'
import {choose,WALL,UPRIGHT} from '../src/view/driver.js'
import {qmul,qinv,Q0,nlerp,mix3} from '../src/math.js'
import {createTakes} from './runtime/takes.mjs'
import {bind} from './runtime/model.mjs'
import {join} from './runtime/sequence.mjs'
import {moves} from './runtime/moves.mjs'
import weights from './runtime/weights.json' with {type:'json'}

// The calibration includes its 1.05 scale. Fallback poses use the same limb lengths.
const ratio=1.05/stock.size
export const skeleton={...stock,size:1,sole:0,ankle:(stock.ankle-stock.sole)*ratio+.005,
  bones:stock.bones.map(b=>({...b,at:b.at.map(x=>x*ratio)}))}
skeleton.bones[0].at[1]=(stock.bones[0].at[1]-stock.sole)*ratio+.026

// Pose extraction is the inverse of the game's bind transform. All meshes
// still use Last Rites' joints, materials, probe volume and live lighting.
export function boxer(body,root){
  const anim=new Animator(skeleton,{...base,CLIPS:{...base.CLIPS,...FOOTWORK,...KICKS,...REACTIONS,...FALLS,...JUMPS,lightning:LIGHTNING,guard:COVER}})
  drive(prepareKicks(anim,IX))
  const rig=anim.rig, {bones}=skeleton, q=[], pos=new Vector3(), rot=new Quaternion(), scale=new Vector3()
  body.fit.pose({p:bones.map(()=>[0,0,0]),q:bones.map(()=>Q0)},[],q)
  const map=bones.map(({name})=>{
    const n=jointName(name), node=root.getObjectByName(n)
    if(!node)throw Error('Missing joint '+n)
    return {node,back:qinv(q[body.fit.index.get(n)])}
  })
  // createTakes measures variation in the original character's coordinates.
  root.rotation.y=0
  const make=createTakes(root,weights),apply=bind(root,weights)
  root.rotation.y=Math.PI/2
  const guard=make({hand:1,y:1.54,z:.85})
  const normal=anim.play.bind(anim),cut=anim.cut.bind(anim)
  const visible=['root','head','handL','handR','toeL','toeR'].map(n=>rig.ix.get(n))
  // The picture of the contact, asked ahead of time. It touches nothing that is on its way.
  const ahead={rig:new Rig(skeleton),v:new Float32Array(N)}
  anim.peek=def=>{
    const at=def.hits[0].from
    if(def.hand&&current){
      const out={p:[],q:[]}
      apply(current,at)
      for(const {node,back} of map){
        node.matrixWorld.decompose(pos,rot,scale)
        out.p.push(pos.toArray());out.q.push(qmul(rot.toArray(),back))
      }
      return out
    }
    const name=anim.clips[def.motion]?def.motion:'idle'
    const t=name==='frontKick'||name==='roundKick'?kickTime(name,at,def.total,at):at
    anim.clips[name].at(t,ahead.v)
    return ahead.rig.solve(ahead.v,0,0)
  }
  const signature=(pose,x)=>visible.flatMap(i=>[pose[i][0]-x,pose[i][1],pose[i][2]])
  let lastPose=null,oldPose=null,interval=1
  let current=null,last=null,prior=null,age=0,duration=0
  anim.cut=()=>{cut();anim.seen=null;lastPose=oldPose=null;current=last=prior=null;age=duration=0}
  for(const move of Object.values(moves))anim.clips[move.id]={strikes:[],end:move.length}
  anim.start=(info,gap)=>{
    const {hand,serial,entry,linked,compact,at}=info
    const z=Math.max(.805,Math.min(.889,gap-info.span-.16))
    const motion=make({hand,y:hand===4?1.47:1.54,z,entry,seed:(serial*2654435761)>>>0,spread:.016})
    if(linked&&current)join(motion,current,at,compact)
    // Frame skipping must never change the contact tick, including missed transitions.
    if(compact&&motion.impact!==info.impact){
      const sample=motion.sample,impact=motion.impact
      motion.sample=t=>sample(t<=info.impact?t*impact/info.impact:t+impact-info.impact)
      motion.impact=info.impact;motion.length=info.total
    }
    if(motion.impact!==info.impact||motion.length!==info.total)throw Error('Impact out of sync')
    current=motion
    anim.motion=motion
  }
  anim.play=p=>{
    const active=p.name==='idle'||!!p.punch
    if(last!==active){
      if(last!==null){
        prior={p:rig.p.map(v=>v.slice()),q:rig.q.map(v=>v.slice()),x:anim.place}
        age=0;duration=p.punch?4.5:p.name.startsWith('hit')?2.5:p.name.startsWith('float')?3.5:p.name==='squat'?3:11
        cut()
      }
      last=active
    }
    if(active){
      const strike=p.punch&&current
      apply(strike||guard,strike?p.t:0)
      const rise=strike?0:.005*Math.sin(p.t*.078)
      for(const [i,{node,back}] of map.entries()){
        node.matrixWorld.decompose(pos,rot,scale)
        rig.p[i]=[p.x+pos.x,p.y+pos.y+rise*Math.min(1,Math.max(0,pos.y-.14)),pos.z]
        rig.q[i]=qmul(rot.toArray(),back)
      }
      if(strike)stepIn(rig,anim.seen,p.t,p.x)
    }else normal(p)
    if(prior){
      if(prior.speed===undefined){
        prior.speed=lastPose?momentum(oldPose,lastPose,signature(rig.p,p.x),duration,interval):0
      }
      age+=p.df
      const u=Math.min(1,age/duration),t=bridge(u,prior.speed)
      for(let i=0;i<rig.p.length;i++){
        const v=prior.p[i]
        rig.p[i]=mix3([v[0]+p.x-prior.x,v[1],v[2]],rig.p[i],t)
        rig.q[i]=nlerp(prior.q[i],rig.q[i],t)
      }
      if(u===1)prior=null
    }
    if(p.df>0){
      oldPose=lastPose;lastPose=signature(rig.p,p.x);interval=p.df
    }
    anim.place=p.x
    return rig
  }
  return anim
}
export function driver(id,anim,body){
  return {who:"sable",id,clock:0,cycle:0,face:0,mocap:false,anim,body,bone:b=>body.where(b),
    choose(h,f,a,df,foe,freeze=0){
      const dir=f.state==='walk'?f.walkDir:0
      if(dir!==h.stepDir){h.cycle=0;h.stepDir=dir}
      const pose=choose(h,f,a,df)
      // While a blow stands still the body it met already gives way. The
      // borrowed steps are paid back afterwards, so nothing moves twice.
      const hurt=f.state==='hit'||f.state==='guard'||f.state==='float'
      if(h.met!==f.state+f.count){
        h.left=h.now;h.now=f.state
        // Struck again in the air she stays on her back.
        const falls=f.state==='float'
        if(falls){h.again=h.falls;h.fall=h.falls?h.fall:fallOf(f)}
        h.falls=falls
        h.met=f.state+f.count;h.give=0
      }
      if(f.state==='float'){
        pose.name=h.fall
        // The rules say how high she is, and that alone says how far the fall has come.
        const y=f.prevY+(f.y-f.prevY)*a
        pose.t=f.vy>0?50*(1-f.vy/Math.max(f.vy0,.5)):50+50*(1-y/Math.max(f.top,.05))
        if(f.off||f.bounced)pose.t=Math.max(pose.t,46)
        // Off the floor again she lies in the air as she lay on the floor. Told by the height like the first fall, the clip went back to its middle in one step and she sat up on the way.
        if(!f.bounced)h.bounce=0
        else{h.bounce||=f.count;if(h.bounce===f.count){pose.t=100-14*Math.min(1,Math.max(0,f.vy>0?1-f.vy/Math.max(f.vy0,.5):y/Math.max(f.top,.05)));pose.key+='b'}}
        pose.t=Math.min(100,Math.max(0,pose.t))
        if(h.again)pose.t=40+pose.t*.6
        pose.blend=h.again||f.off||f.bounced?5:3
      }else if(f.state==='hit')pose.blend=1.6
      // Against the wall out of the air: from lying to upright takes a moment
      else if(f.state==='wall'&&h.left==='float'){pose.blend=WALL;pose.y=Math.max(0,f.prevY+(f.y-f.prevY)*a-UPRIGHT)}
      // Four steps from the button to the floor: the knees bend with the first of them.
      if(f.state==='squat')pose.t=f.pf+(f.f-f.pf)*a
      if(f.state==='jump'&&h.left==='squat'){pose.blend=3;pose.contact=true}
      // The legs look for the floor once the blow in the air is over.
      const y=f.prevY+(f.y-f.prevY)*a,d=f.def
      if(f.state==='attack'&&d?.air&&y>0&&f.vy<0&&!d.dive&&!d.quake&&pose.t>(d.hits.at(-1)?.to??Infinity)){
        const left=(f.vy+Math.sqrt(f.vy*f.vy+2*f.d.gravity*y))/f.d.gravity*60
        if(left<9)Object.assign(pose,{name:'jumpN',key:'reach'+f.count,t:100-left*3,blend:Math.max(3,Math.min(7,left))})
      }
      // The match lets go three steps after the landing, the knees go on until the fall is over.
      if(f.state==='land'){h.landed=pose.name;h.landing=pose.t}
      // A slow computer: the last picture showed her in the air, the whole landing of the rules fell between two pictures.
      else if(f.state==='idle'&&h.high&&(h.left==='jump'||h.left==='attack')){h.left='land';h.landed=f.hard||f.lag>8?'landHard':'land';h.landing=2}
      if(f.state==='idle'&&h.left==='land'){
        const t=h.landing+Math.max(1,f.pf+(f.f-f.pf)*a)
        if(t<anim.clips[h.landed].end)Object.assign(pose,{name:h.landed,key:'land',t})
      }
      h.high=y>.02
      // The round is hers. h.won: steps since (src/view/world.js)
      // The camera is on her before the match
      if(f.state==='idle'&&h.enter<=anim.clips.enter.end)Object.assign(pose,{name:'enter',key:'enter',t:h.enter,blend:10})
      if(f.state==='idle'&&h.won>0){
        if(h.champion)Object.assign(pose,{name:'champion',key:'champion',t:h.won<92?h.won:115-23*Math.cos((h.won-92)*.034),blend:10})
        else if(h.won<=anim.clips.won.end)Object.assign(pose,{name:'won',key:'won'+f.count,t:h.won,blend:10})
      }
      if(freeze>0&&hurt){
        h.give+=((f.state==='guard'?3:2.6)-h.give)*(1-Math.exp(-freeze*24))
        pose.reactionStep=freeze*36
      }
      if(h.give&&f.state!=='float'&&pose.t<8)pose.t=Math.min(8,pose.t+h.give*(1-Math.min(1,pose.t/8)))
      if(f.state==='attack'&&f.def?.motion){
        pose.name=f.def.motion
        // The close-up before her super (src/cinema/dawn.js) ends with the storm between her hands. The cast goes on from there
        if(h.primed&&pose.name==='lightning')pose.t=Math.max(pose.t,8+pose.t*3/11)
        if(pose.name==='frontKick'||pose.name==='roundKick'){
          pose.t=kickTime(pose.name,f.def.hits[0].from,f.def.total,lead(f.def,pose.t))
        }
      }
      if(f.state==='attack'&&f.def?.hand){
        if(anim.seen!==f.stroke){anim.start(f.stroke,Math.abs(f.x-foe.x));anim.seen=f.stroke}
        pose.t=lead(f.def,pose.t)
        pose.punch=true
      }
      return pose
    }}
}
