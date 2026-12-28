import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, pi, random, solid } from '../nyc/kit.ts'
import { harbor } from './route.ts'

export const containerColors=[0xc74930,0x508fa4,0x285474,0xe1a148,0x328679,0x953936,0xd4d1bd]

// Normalized freight box, long axis X. A single corrugated skin replaces
// separately drawn ribs. Recesses and end frames stay visible at a distance.
function freightBox(){
  const skin=new T.BoxGeometry(1,1,1,80,1,1)
  const p=skin.attributes.position
  const rgb:number[]=[]
  for(let i=0;i<p.count;i++){
    const rib=Math.round((p.getX(i)+.5)*80)
    const recessed=rib%4===1 || rib%4===2
    if(recessed)p.setZ(i,p.getZ(i)*.95)
    const value=recessed?.61:1
    rgb.push(value,value,value)
  }
  skin.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  skin.computeVertexNormals()
  const parts=[skin]
  function trim(x:number,y:number,z:number,w:number,h:number,d:number,light:number){
    const g=new T.BoxGeometry(w,h,d).translate(x,y,z)
    const values=new Float32Array(g.attributes.position.count*3).fill(light)
    g.setAttribute('color',new T.BufferAttribute(values,3))
    parts.push(g)
  }
  for(const side of [-1,1]){
    for(const y of [-.47,.47])trim(0,y,side*.5,1,.055,.027,.77)
    for(const z of [-.39,-.1,.1,.39])trim(side*.502,0,z,.007,.94,.028,1.6)
    trim(side*.501,0,0,.005,.97,.017,.28)
    trim(-.4,.29,side*.504,.085,.12,.012,2.3)
  }
  return mergeGeometries(parts)
}
export const container=freightBox()
const coating=new T.MeshStandardMaterial({roughness:.79,vertexColors:true})
coating.name='Freight containers'

export function containerYard(m:number,side:number){
  const yard=new T.LOD()
  yard.name='Container yard'
  const anchor=harbor.circuitPoint(m,38*side)
  yard.position.set(anchor.x,0,anchor.z)
  yard.rotation.y=Math.atan2(anchor.tangentX,anchor.tangentZ)
  const poses:T.Matrix4[]=[],colors:T.Color[]=[]
  const rand=random(m)
  // Leave working lanes on either side of the crane legs.
  for(const x of [18,29,43,57]){
    for(let d=-39;d<=39;d+=13){
      if(x!==18 && Math.abs(d)<13)continue
      const levels=1+Math.floor(rand()*(x===18?3:5))
      for(let i=0;i<levels;i++){
        const color=containerColors[Math.floor(rand()*containerColors.length)]
        const pose=new T.Matrix4().makeRotationY(pi/2).scale(new T.Vector3(12.18,2.59,2.44))
        poses.push(pose.setPosition((x-38)*side,1.3+2.61*i,d))
        colors.push(new T.Color(color))
      }
    }
  }
  // Share the same placements at both distances. Only the close mesh needs ribs.
  const detailed=new T.InstancedMesh(container,coating,poses.length)
  const distant=new T.InstancedMesh(box,solid,poses.length)
  for(const [i,pose] of poses.entries()){
    detailed.setMatrixAt(i,pose)
    detailed.setColorAt(i,colors[i])
  }
  distant.instanceMatrix=detailed.instanceMatrix
  distant.instanceColor=detailed.instanceColor
  detailed.receiveShadow=distant.receiveShadow=true
  yard.addLevel(detailed,0)
  yard.addLevel(distant,158,.1)
  return yard
}
