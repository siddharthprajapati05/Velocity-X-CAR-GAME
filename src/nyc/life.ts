import * as T from 'three'
import { ball, bearing, box, drum, metal, pi, pos, random, solid } from './kit.ts'
import type { Traffic } from './traffic.ts'
import { manhattan } from './route.ts'
import { crossing, underground } from './streets.ts'

const cabin=new T.CylinderGeometry(.5,.68,1,4,1,false,pi/4)
const skin=[0xae7854,0xdba684,0x704432,0xb78864,0xe4b897]
const clothes=[0x232933,0x394f65,0xbd7a57,0xe5dcc8,0x375d4f,0x5e4354,0x8c3231]
const paint=[0xffac08,0x28374a,0xdcd8cc,0x8f2721,0x222731,0x748390]
const dark=0x18191b
export function life(scene:T.Scene) {
  const rand=random(771)
  const people=Array.from({length:1600},(_,i)=>({
    m:5*i+rand()*3,side:rand()>.5?1:-1,dir:rand()>.5?1:-1,
    shirt:clothes[Math.floor(rand()*clothes.length)],face:skin[Math.floor(rand()*skin.length)],
    scale:.93+rand()*.13,speed:1+rand()*.58,offset:15.64+rand()*1.14
  }))
  // Jitter the spacing and vary speed slightly without letting cars stack up.
  // With 33 m slots, 16 m jitter and ±3 m travel, centres stay 11 m apart.
  const fleet=Array.from({length:240},(_,i)=>({
    m:i*manhattan.length/240+8+rand()*16,phase:rand()*2*pi,
    color:i%3===0?paint[0]:paint[1+Math.floor(rand()*5)],
    suv:rand()<.32
  }))
  // Reuse a small visible set of articulated parts, even on a full lap.
  function pool(geometry:T.BufferGeometry,capacity:number,material:T.Material=solid){
    const mesh=new T.InstancedMesh(geometry,material,capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.count=0
    mesh.frustumCulled=false
    mesh.castShadow=mesh.receiveShadow=true
    mesh.layers.enable(2)
    scene.add(mesh)
    return mesh
  }
  // A long stop can queue the whole field. Upload only the active instances.
  const maxVehicles=80+17+5
  const body=pool(ball,700),limbs=pool(drum,8*maxVehicles+900)
  const trim=pool(box,28*maxVehicles,metal),glass=pool(cabin,maxVehicles,metal)
  glass.name='NYC · Traffic cabins'
  const pools=[body,limbs,trim,glass]
  const root=new T.Object3D(),part=new T.Object3D(),matrix=new T.Matrix4(),color=new T.Color()
  function piece(mesh:T.InstancedMesh,x:number,y:number,z:number,w:number,h:number,d:number,tint:number,pitch=0,roll=0){
    part.position.set(x,y,z)
    part.rotation.set(pitch,0,roll)
    part.scale.set(w,h,d)
    part.updateMatrix()
    mesh.setMatrixAt(mesh.count,matrix.multiplyMatrices(root.matrix,part.matrix))
    mesh.setColorAt(mesh.count++,color.setHex(tint))
  }
  function vehicle(pose:number|T.Group|Traffic['cars'][number],tint:number,suv=false){
    if(pose instanceof T.Group){
      root.position.copy(pose.position)
      root.quaternion.copy(pose.quaternion)
      root.scale.set(1.04,.86,1)
    }else if(typeof pose!=='number'){
      root.position.set(pose.x,pose.y+.012,pose.distance)
      root.rotation.set(pose.pitch,pose.yaw,0,'YXZ')
      root.scale.setScalar(1)
    }else{
      root.position.copy(pos(pose,-10,.012))
      root.rotation.set(0,bearing(pose),0)
      root.scale.setScalar(1)
    }
    root.updateMatrix()
    piece(trim,0,.59,0,1.81,.57,4.43,tint)
    piece(trim,0,.87,0,1.79,.13,4.22,tint)
    const roof=suv?1.76:1.5
    piece(glass,0,(roof+.84)/2,-.21,1.81,roof-.84,suv?3.95:3.16,0x283841)
    piece(trim,0,roof,-.21,1.31,.073,suv?2.8:2.25,tint)
    if(suv)for(const side of [-1,1]){
      piece(trim,side*.56,roof+.07,-.21,.066,.08,2.58,dark)
      piece(trim,side*.76,1.25,-1.39,.12,.85,.14,tint)
    }
    if(tint===paint[0]){
      piece(trim,0,roof+.16,0,.79,.25,.33,0xffce55)
      for(const s of [-1,1])piece(trim,s*.913,.77,0,.024,.12,3.37,dark)
    }
    for(const s of [-1,1]){
      piece(trim,s*.63,.72,-2.22,.48,.16,.05,0xff291b)
      piece(trim,s*.61,.72,2.22,.49,.17,.05,0xfff2bf)
      piece(trim,s*.974,1.03,.8,.22,.13,.18,tint)
      piece(trim,s*.784,(roof+.84)/2,-.15,.11,roof-.84,.1,dark)
      for(const j of [-1,1]){
        piece(limbs,s*.81,.327,j*1.42,.652,.27,.652,dark,0,pi/2)
        piece(limbs,s*.946,.327,j*1.42,.418,.03,.418,0x87939a,0,pi/2)
      }
    }
    piece(trim,0,.62,-2.23,.44,.19,.04,0xf0b427)
    piece(trim,0,.43,-2.22,1.71,.11,.1,dark)
    piece(trim,0,.735,-2.222,.7,.023,.032,0xb2b5af)
    piece(trim,0,.48,2.216,1.27,.23,.056,dark)
    for(const j of [-1,1]){
      piece(trim,0,.9,j*1.921,1.73,.11,.54,tint,j*.12)
      piece(trim,j*.53,.73,-2.25,.21,.047,.04,0xff9d77)
    }
  }
  function walk(p:typeof people[number],m:number,t:number){
    const corner=Math.round((m-60)/120)*120+60
    const curb=crossing(corner) && Math.abs(m-corner)<7.6?-.05:.16
    root.position.copy(pos(m,p.offset*p.side,curb))
    root.rotation.set(0,bearing(m)+(p.dir<0?pi:0),0)
    root.scale.setScalar(p.scale)
    root.updateMatrix()
    const swing=Math.sin(t*5.9*p.speed+p.m)*.39,bob=.033*Math.abs(swing/.39)
    const pants=p.shirt===clothes[0]?0x545961:0x202839
    piece(body,0,1.18+bob,0,.452,.697,.292,p.shirt)
    piece(limbs,0,1.49+bob,0,.119,.138,.12,p.face)
    piece(body,0,1.655+bob,.022,.22,.285,.24,p.face)
    piece(body,0,1.743+bob,-.016,.239,.158,.246,dark)
    for(const s of [-1,1]){
      const z=s*swing,knee=.46+bob,foot=.08+Math.max(0,-s*Math.cos(t*5.9*p.speed+p.m))*.095
      piece(limbs,s*.098,.694+bob,.211*z,.177,.51,.19,pants,-z)
      piece(limbs,s*.098,knee*.5+foot*.5,.62*z-.038,.127,.46,.14,pants,-z+.2)
      piece(body,s*.098,foot,.809*z,.155,.137,.28,dark)
      piece(limbs,s*.216,1.239+bob,-.16*z,.132,.37,.132,p.shirt,z)
      piece(limbs,s*.218, .948+bob,-.5*z+.046,.099,.32,.105,p.shirt,z-.31)
      piece(body,s*.218,.781+bob,-.63*z+.108,.091,.166,.114,p.face)
    }
  }
  return (m:number,time:number,rigs:T.Group[]=[],traffic?:Traffic)=>{
    for(const mesh of pools)mesh.count=0
    const distance=(d:number)=>Math.abs(manhattan.lapMeters(d-m+4000)-4000)
    for(const v of fleet){
      const at=manhattan.lapMeters(v.m+time*12+3*Math.sin(time*.55+v.phase))
      if(distance(at)<256)vehicle(at,v.color,v.suv)
    }
    if(traffic)for(const car of traffic.cars){
      if(distance(car.m)<256)vehicle(car,paint[car.id%paint.length],car.id%4===2)
    }
    // Full GLBs at racing distance. Distant rivals reuse the shared
    // traffic meshes, so drawing a speck on the skyline costs no new calls.
    for(let i=1;i<rigs.length;i++){
      const rig=rigs[i]
      const d=rig.position.distanceToSquared(rigs[0].position)
      rig.visible=d<88**2
      if(!rig.visible && d<300**2)vehicle(rig,paint[i])
    }
    for(const p of people){
      const at=manhattan.lapMeters(p.m+p.dir*time*p.speed)
      if(distance(at)>112 || underground(at))continue
      if(body.count+9>body.instanceMatrix.count || limbs.count+9>limbs.instanceMatrix.count)break
      walk(p,at,time)
    }
    for(const mesh of pools){
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
        if(!attr || !mesh.count)continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,mesh.count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
  }
}
