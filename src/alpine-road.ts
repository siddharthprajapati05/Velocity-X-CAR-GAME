import { winterPavement } from './winter-pavement.ts'
import * as T from 'three'
import { circuitPoint, roadHeight, TRIAL_LENGTH } from './trial-route.ts'

// Average across each short chord so the outside edges stay smooth on hairpins.
function crossSection(m:number) {
  const {x,z}=circuitPoint(m)
  const a=circuitPoint(m-0.85), b=circuitPoint(m+0.85)
  const yaw=Math.atan2(b.x-a.x,b.z-a.z)
  const dx=Math.cos(yaw), dz=-Math.sin(yaw)
  const y=roadHeight(x,z)
  return {x,z,y,yaw, point:(width:number,lift:number)=>new T.Vector3(x+dx*width,y+lift,z+dz*width)}
}

const samples=Math.ceil(TRIAL_LENGTH)
const rows=Array.from({length:samples+1},(_,i)=>crossSection(i*TRIAL_LENGTH/samples))

// Sweep a cross section along the lap, including both bridge inclines.
function ribbon(profile:number[][],side:number) {
  const vertices:number[]=[], uv:number[]=[], indices:number[]=[]
  for (const [i,row] of rows.entries()) {
    for (const [j,[width,lift]] of profile.entries()) {
      const p=row.point(width*side,lift)
      vertices.push(p.x,p.y,p.z)
      uv.push(width*side,i*TRIAL_LENGTH/samples)
      if (!i || !j) continue
      const d=i*profile.length+j, b=d-profile.length
      if (side>0) indices.push(b-1,d-1,b,b,d-1,d)
      else indices.push(b-1,b,d-1,b,d,d-1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

type Part={at:T.Vector3,size:T.Vector3,rotation:T.Quaternion,color:T.Color}

export function alpineRoad(scene:T.Scene,asphalt?:T.Texture,banner?:T.Texture) {
  const pavement=winterPavement(asphalt)
  const track=new T.Mesh(ribbon([[-12.5,0],[12.5,0]],1),pavement.material)
  track.name='Circuit asphalt'
  track.receiveShadow=true
  scene.add(track)

  const rail=new T.MeshStandardMaterial({color:0x9baabd,roughness:0.47,metalness:0.52,side:T.DoubleSide})
  const parts:Part[]=[]
  function box(at:T.Vector3,w:number,h:number,d:number,color:number,yaw=0,roll=0) {
    parts.push({at,size:new T.Vector3(w,h,d),color:new T.Color(color),
      rotation:new T.Quaternion().setFromEuler(new T.Euler(0,yaw,roll,'YXZ'))})
  }
  const steel=0x384453, enamel=0x192330, orange=0xff4714, ice=0xf4faff
  for (const side of [-1,1]) {
    const barrier=new T.Mesh(ribbon([[11.72,0.22],[11.56,0.35],[11.7,0.51],
      [11.56,0.68],[11.7,0.8],[11.92,0.8]],side),rail)
    barrier.receiveShadow=barrier.castShadow=true
    scene.add(barrier)
    const posts=Math.round(TRIAL_LENGTH/3)
    for (let i=0;i<posts;i++) {
      const row=crossSection(i*TRIAL_LENGTH/posts)
      box(row.point(side*11.87,0.33),0.17,1.02,0.16,steel,row.yaw)
      if (i%3===0) {
        box(row.point(side*11.85,1.02),0.11,0.48,0.11,ice,row.yaw)
        box(row.point(side*11.85,1.27),0.12,0.2,0.12,orange,row.yaw)
      }
    }
  }
  // The sign is on the outside rail. Local +X points left from the driver's seat.
  for (let m=2;m<TRIAL_LENGTH;m+=13) {
    const a=circuitPoint(m-1), b=circuitPoint(m+1)
    const bend=b.tangentX*a.tangentZ-b.tangentZ*a.tangentX
    if (Math.abs(bend)<0.008) continue
    const side=Math.sign(bend)
    const row=crossSection(m)
    const yaw=row.yaw-side*0.99
    const center=row.point(-side*12.12,1.63)
    box(row.point(-side*12.12,0.64),0.13,1.52,0.13,steel,yaw)
    box(center,1.28,1.2,0.1,enamel,yaw)
    for (const direction of [-1,1]) {
      const arrow=center.clone().add(new T.Vector3(-0.07*Math.sin(yaw),0.203*direction,-0.07*Math.cos(yaw)))
      box(arrow,0.72,0.24,0.035,0xffae10,yaw,-direction*side*0.78)
    }
  }
  // Timing arch, light strips and painted finish line.
  for (const side of [-1,1]) {
    box(new T.Vector3(side*12.25,3,0),0.86,6.12,1.18,enamel)
    box(new T.Vector3(side*12.25,3,-0.6),0.45,5.9,0.03,orange)
  }
  box(new T.Vector3(0,6.13,0),25.4,1.76,1.32,enamel)
  box(new T.Vector3(0,7.04,0),25.6,0.10,1.45,ice)
  box(new T.Vector3(0,5.26,-0.68),25.4,0.08,0.04,orange)
  if (banner) {
    const sign=new T.Mesh(new T.PlaneGeometry(24.8,1.55),new T.MeshBasicMaterial({map:banner}))
    sign.position.set(0,6.13,-0.67)
    sign.rotation.y=Math.PI
    scene.add(sign)
  }
  for (let i=0;i<40;i++) for (let j=0;j<2;j++) {
    box(new T.Vector3((i-19.5)*0.5,0.004,(j-0.5)*0.5),0.5,0.008,0.5,(i+j)%2?ice:enamel)
  }
  const props=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:0.67}),parts.length)
  const matrix=new T.Matrix4()
  parts.forEach(({at,size,rotation,color},i)=>{
    props.setMatrixAt(i,matrix.compose(at,rotation,size))
    props.setColorAt(i,color)
  })
  props.castShadow=props.receiveShadow=true
  props.name='Race furniture'
  scene.add(props)
  return pavement.update
}
