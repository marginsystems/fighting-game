import { cam, go, ease, wide } from '../src/cinema/shots.js'
import { FOOTWORK } from './footwork.js'
const guard=FOOTWORK.walkF.keys[0][1]
const cover={...guard,root:[-.132,-.142,-.006],turn:[24,6,0],neck:[-13,0,2],head:[3,14,-1],
  aL:[.48,14,6,18],aR:[.53,14,5,12]}
export const COVER={flow:'none',keys:[[0,cover],[3,{...cover,root:[-.157,-.165,-.006],chest:[4,2,-2]}],[10,cover]]}

// The lead shoulder drops into a small slip before a single shadow jab.
export function enter_ranger(s){
  return {len:112,stay:true,enter:0,leave:.56,melt:0,
    a:{keys:[
      [0,{...guard,turn:[30,2,0],head:[7,22,0],aL:[.77,-51,15,30],aR:[.69,-42,30,24]}],
      [19,{head:[4,7,-2],aL:[.63,-12,8,25],aR:[.58,-6,10,23]},'io'],
      [33,guard,'io'],[43,{...cover,turn:[23,8,6],root:[-.136,-.166,.05]},'in'],
      [52,{...guard,root:[-.09,-.133,-.012],turn:[25,6,0]},'out'],
      [60,{...guard,root:[-.025,-.106,-.005],turn:[36,3,1],chest:[14,2,0],
        aL:[.996,7,-4,14],hL:['fist',25,0,0],pR:[-.304,.269,37,0,23,3]},'whip'],
      [64,{aL:[.91,6,0,21]},'in'],[77,guard,'out'],
      [92,{...guard,root:[-.13,-.132,.008],head:[2,14,0]}],[112,guard,'io']]},
    shots:[[0,({u})=>go(cam([1.4,1.22,1.62],[.02,1.35,0],31),cam([1.24,1.54,.93],[.08,1.47,0],30),ease(u))],
      [46,({u})=>go(cam([1.52,.98,2.62],[.16,1.12,0],34),cam([.6,1.14,3.1],[.15,1,0],38),ease(u))]]
  }
}

// Let the breath out, nod to the other corner and lift the rear fist.
export function win_ranger(s){
  const stand={...guard,root:[-.085,-.055,0],turn:[15,2,0],waist:[0,1,0],chest:[-8,1,0],
    neck:[0,0,0],head:[10,1,0],aL:[.88,-66,12,18],aR:[.72,-28,11,35]}
  const high={...stand,turn:[12,0,-3],aR:[.94,76,15,16],hR:['fist',36,0,0],head:[-5,-4,0]}
  const shift=.43*s.face*wide(s)
  return {len:250,stay:true,enter:.75,melt:10,
    a:{breath:1,keys:[[0,guard],[34,{...stand,head:[7,17,0]},'io'],[61,stand,'io'],
      [79,{...stand,aR:[.56,17,12,25],head:[0,5,1]},'io'],[100,high,'out'],
      [145,{...high,head:[-6,0,1]}],[179,{...stand,aR:[.59,5,9,17],head:[-2,9,0]},'io'],
      [208,{...stand,head:[-3,2,0]},'io'],[250,{...stand,head:[-2,4,0]},'io']]},
    shots:[[0,({u})=>go(cam([1.82,1.04,2.45],[.1,1.17,0],38),cam([1.46,.95,2.12],[.07,1.37,0],40),ease(u))],
      [152,({u})=>go(cam([1.37-shift,1.16,1.4],[.12-shift,1.39,0],36),cam([1.06-shift,1.46,1.16],[.12-shift,1.47,0],36),ease(u))]]
  }
}
