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
import { REACTIONS } from './reactions.js'
import {IX} from '../src/anim/rig.js'
import {choose} from '../src/view/driver.js'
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
  const anim=new Animator(skeleton,{...base,CLIPS:{...base.CLIPS,...FOOTWORK,...KICKS,...REACTIONS,lightning:LIGHTNING,guard:COVER}})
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
        age=0;duration=p.punch?4.5:p.name.startsWith('hit')?2.5:7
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
    choose(h,f,a,df,foe){
      const dir=f.state==='walk'?f.walkDir:0
      if(dir!==h.stepDir){h.cycle=0;h.stepDir=dir}
      const pose=choose(h,f,a,df)
      if(f.state==='attack'&&f.def?.motion){
        pose.name=f.def.motion
        if(pose.name==='frontKick'||pose.name==='roundKick'){
          pose.t=kickTime(pose.name,f.def.hits[0].from,f.def.total,pose.t)
        }
      }
      if(f.state==='attack'&&f.def?.hand){
        if(anim.seen!==f.stroke){anim.start(f.stroke,Math.abs(f.x-foe.x));anim.seen=f.stroke}
        pose.punch=true
      }
      return pose
    }}
}
