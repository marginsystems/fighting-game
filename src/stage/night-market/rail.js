import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function makeRails(group,materials) {
  const rails=[]
  for(const sign of [-1,1]) {
    const rail=new THREE.Group()
    rail.name=sign<0?'barrier_l':'barrier_r'
    rail.position.x=sign*5.24
    const wood=[],metal=[]
    function add(g,tone,parts=wood) {
      const c=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
      for (let i=0;i<c.count;i++) c.setXYZ(i,...tone)
      g.setAttribute('color',c)
      parts.push(g)
    }
    const red=[1.9,.5,.36],gold=[.9,.68,.25]
    for (let i=-2;i<=2;i++) {
      const z=i*.95
      add(new THREE.BoxGeometry(.155,1.06,.155).translate(0,.515,z),red)
      for (const y of [.1,.93,1.048]) add(new THREE.BoxGeometry(.17,.057,.17).translate(0,y,z),gold,metal)
      add(new THREE.SphereGeometry(.085,12,8).scale(1,1.38,1).translate(0,1.14,z),gold,metal)
    }
    for (let i=-9;i<=9;i++) if(i%5) add(new THREE.BoxGeometry(.047,.48,.052).translate(0,.483,i*.19),red)
    for(const y of [.21,.69,.875]) add(new THREE.BoxGeometry(.108,.086,3.96).translate(0,y,0),red)
    rail.add(new THREE.Mesh(mergeGeometries(wood),materials.wood),new THREE.Mesh(mergeGeometries(metal),materials.metal))
    group.add(rail)
    rails.push({rail,sign,angle:0,speed:0})
  }
  return rails
}
