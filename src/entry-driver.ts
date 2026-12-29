import * as T from 'three'
import type { entryDoor } from './entry-door.ts'
import { racingFabric } from './driver-fabric.ts'
import { limb,loft,part } from './driver-mesh.ts'
import { driverHead } from './driver-head.ts'
import { boot,glove } from './driver-gear.ts'

const V=T.Vector3
const down=new V(0,-1,0)
const {smoothstep,lerp}=T.MathUtils

function footShadows(root:T.Group){
  const data=new Uint8Array(64*64*4)
  for(let i=0;i<4096;i++){
    const r=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32
    data[4*i+3]=Math.round(255*Math.max(0,1-r*r)**3)
  }
  const map=new T.DataTexture(data,64,64)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const plane=new T.PlaneGeometry(.37,.59).rotateX(-Math.PI/2)
  return {
    make(){
      const shadow=part(root,plane,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
      return (shoe:T.Group)=>{
        shadow.position.copy(shoe.position)
        shadow.position.y=.004
        shadow.position.z+=.048
        shadow.rotation.y=shoe.rotation.y
        shadow.material.opacity=.71*(1-smoothstep(shoe.position.y,.09,.25))
        shadow.visible=shadow.material.opacity>.01 && shoe.position.x>.81
      }
    },
    map
  }
}

export function entryDriver(root:T.Group,face?:T.Texture,profile?:T.Texture){
  const kit=racingFabric()
  const body=new T.Group()
  body.name='Jacket'
  root.add(body)
  const jacket=loft([
    [-.099,.082,.069],[-.08,.144,.104],[-.034,.168,.127],[.025,.172,.13],
    [.064,.166,.12],[.088,.157,.114],[.116,.156,.112],[.165,.15,.113],
    [.22,.149,.113],[.274,.161,.115],[.334,.181,.122],[.397,.195,.129],
    [.435,.21,.123],[.466,.223,.116],[.495,.211,.104],[.518,.157,.092],
    [.541,.108,.083],[.548,.086,.077],[.553,.089,.079],[.593,.083,.074],[.598,.064,.059]
  ],1,'jacket',32)
  // Blend the jacket from pelvis to rib cage. This lets the driver rotate
  // his hips past the pillar without pushing his head into the windshield.
  const waist=new T.Bone(),chest=new T.Bone()
  const indices:number[]=[],weights:number[]=[]
  const p=jacket.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const w=smoothstep(p.getY(i),-.01,.43)
    indices.push(0,1,0,0)
    weights.push(1-w,w,0,0)
  }
  jacket.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  jacket.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const torso=new T.SkinnedMesh(jacket,kit.jacket)
  torso.add(waist,chest)
  torso.bind(new T.Skeleton([waist,chest]))
  torso.frustumCulled=false
  body.add(torso)
  const head=driverHead(body,face,profile)
  const shadows=footShadows(root)
  const limbs=[-1,1].map(side=>({
    side,arm:limb(root,side,true,kit.arm),leg:limb(root,side,false,kit.leg),
    hip:new V(),foot:new V(),
    shoe:boot(root,kit,side),shadow:shadows.make(),...glove(root,kit,side)
  }))
  root.traverse(obj=>{
    if(obj instanceof T.Mesh && !obj.material.transparent){
      obj.castShadow=false
      // The course shadow texels are several centimetres wide.
      obj.receiveShadow=obj.parent!==head
    }
  })

  const hips=new T.Quaternion(),handRotation=new T.Quaternion()
  function pose(time:number,door:ReturnType<typeof entryDoor>,height:number){
    const step=(a:number,b:number)=>smoothstep(time,a,b)
    const reach=step(.19,.72),open=step(.76,1.6),turn=step(1.46,2.27)
    const duck=step(1.7,2.4),sit=step(2.04,2.95),settle=step(2.71,3.32)
    const close=step(3.26,4.02),pull=step(2.35,3.23)-step(3.46,3.98)
    door.move(open-close)
    const {width,rear,lift,center,handleY,handleZ}=door
    const [headY,headZ]=door.headroom??[Math.min(1.09,height-.24),center-.197]
    const recline=door.headroom ? .285 : .12
    const seat=headY-.698*Math.cos(recline)-.02*Math.sin(recline)
    const seatedZ=headZ+.698*Math.sin(recline)-.02*Math.cos(recline)
    const walk=step(0,.68),stoop=reach*(1-open)
    const swing=lift ? .09 : .32
    const drop=Math.max(0,.87-handleY)
    // Weight shifts onto the planted left foot before the right leg crosses
    // the sill. The pelvis settles before the shoulders unfold under the roof.
    const approach=lerp(rear-.739,handleZ-.245,walk)
    const pivot=lerp(approach,rear+.065,open)
    const tuck=step(1.55,2.21)-step(2.59,3.31)
    const pass=step(2.12,2.68)-step(2.7,3.15)
    const clearance=step(1.14,1.41)-step(1.48,1.89)
    const z=lerp(lerp(pivot,center-.43,turn),seatedZ,settle)
      -tuck*(lift ? .184 : .159)+(door.headroom ? .118 : .155)*pass-.064*clearance
    // Lead through the opening with the hips while the chest tips across
    // the seat. Keep the pelvis in front of the rear seam and over the sill.
    const through=step(2.08,2.46)-step(2.65,2.99)
    const shift=Math.max(0,rear+.144-z)*through
    const outside=width+.405+swing*open-(swing+.16)*turn+.031*Math.cos(walk*Math.PI)
    const x=lerp(outside,door.headroom ? .333 : .368,sit)+(door.headroom ? .024 : .056)*pull+.106*pass
    const weight=step(.9,1.31)-step(1.35,1.92)
    const crouch=.214+(door.headroom ? .207 : .045)
    const standing=.924-.034*Math.sin(walk*Math.PI)-(.05+drop*.44)*stoop
    const descent=lerp(standing-crouch*duck-(lift ? .033 : .093)*weight,seat,sit)
    const liftHip=Math.max(0,door.sill+.096-descent)*through
    const yaw=-.125-.36*reach+.485*turn+.59*weight
    const lean=(.34+drop*.74)*stoop+.074*open+(.8+drop*.34)*duck-.277*sit
      -(.597+drop*.34+recline)*settle+.02*pull+.13*weight-.224*pass-.29*shift
    const roll=.085*stoop+.18*duck-.18*settle-(door.headroom ? .014 : .105)*pull-.16*weight+.222*pass+.32*shift+.72*liftHip
    hips.setFromAxisAngle(T.Object3D.DEFAULT_UP,yaw*.68)
    body.position.set(x,descent,z)
    body.rotation.set(lean,yaw,roll,'YZX')
    const pelvis=new V(0,liftHip,shift)
    waist.position.copy(pelvis).applyQuaternion(body.quaternion.clone().invert())
    const glance=1-step(.22,.8)
    head.rotation.set(.075+.12*stoop-.29*duck+(.28+recline)*settle-.085*glance,
      -.12-.39*reach+.51*turn+.34*pull+.53*glance,-roll*.69)
    for(const {side,leg,hip,foot,shoe} of limbs){
      const left=side>0
      const stride=left?step(.69,1.48):step(0,.57)
      const enter=left?step(2.44,3.21):step(1.55,2.48)
      const stance=left?width+.532+swing*.58*stride:width+.278
      const planted=left?rear-.486:rear-.895
      const landing=left?rear-.128:handleZ-.044
      foot.set(stance,.09+.078*Math.sin(Math.PI*stride),lerp(planted,landing,stride))
      foot.lerp(new V(.354+side*.112,.159,center+.433),enter)
      foot.y+=(door.sill+.095)*Math.sin(Math.PI*enter)
      // Ease the toe down before contact. Keep a loaded foot's yaw fixed.
      shoe.rotation.set(.16*Math.sin(Math.PI*stride)-.26*Math.sin(Math.PI*enter),
        lerp(-.14,left?-.49:-.28,stride)*(1-enter),0,'YXZ')
      hip.set(side*.089,0,0).applyQuaternion(hips)
      // Limit pelvis height by the planted leg's reach. Do this before
      // posing either leg so the supporting boot cannot slide or lift.
      if(enter===0){
        const dx=x+hip.x-foot.x,dz=z+hip.z-foot.z
        const rise=Math.sqrt(Math.max(0,(leg.reach-.002)**2-dx*dx-dz*dz))
        body.position.y=Math.min(body.position.y,foot.y+rise)
      }
    }
    for(const {side,hip,foot,leg,arm,hand,flex,shoe,shadow} of limbs){
      const left=side>0
      hip.add(body.position).add(pelvis)
      const pole=new V(side*.19-.27*(1-turn),.74*turn,1)
      shoe.position.copy(leg.bend(hip,foot,pole))
      shadow(shoe)
      const shoulder=new V(side*.193,.458,0).applyQuaternion(body.quaternion).add(body.position)
      const target=shoulder.clone().add(new V(side*.072,-.58,.083+side*.11*Math.sin(walk*Math.PI)))
      const contact=door.grip(left)
      const wrist=contact.clone().addScaledVector(shoulder.clone().sub(contact).normalize(),.086)
      const wheel=new V(.353+side*.154,seat+.318,center+.228)
      const grab=left?step(1.88,2.98):reach
      // Release the outside latch once the door has momentum. Move the
      // hand around its trailing edge before reaching for the wheel.
      const release=left?step(3.62,3.94):step(1.18,1.72)
      if(!left){
        const clear=step(1.17,1.62)-step(1.63,2.43)
        wheel.lerp(new V(x-.22,descent+.05,z+.31),clear)
        wrist.z-=clear*.18
      }
      target.lerp(wrist,grab).lerp(wheel,release)
      const elbow=new V(side*(.38-.31*release),-.67,-.59)
      if(left && lift)elbow.lerp(new V(-.35,-1,-.12),step(3.08,3.52)-step(3.87,4.25))
      hand.position.copy(arm.bend(shoulder,target,elbow))
      wheel.z+=.078
      wheel.y+=.033
      handRotation.setFromUnitVectors(down,contact.lerp(wheel,release).sub(hand.position).normalize())
      hand.quaternion.copy(arm.lower.quaternion).slerp(handRotation,grab)
      flex(left?step(2.83,3.15)-step(3.55,3.75)+step(3.82,4.06):
        step(.59,.77)-step(1.1,1.37)+step(2.21,2.52))
    }
  }
  return {
    pose,
    dispose(){
      const materials=new Set<T.Material>(),geometries=new Set<T.BufferGeometry>()
      root.traverse(mesh=>{
        if(mesh instanceof T.SkinnedMesh)mesh.skeleton.dispose()
        if(mesh instanceof T.Mesh){geometries.add(mesh.geometry);materials.add(mesh.material)}
      })
      for(const geometry of geometries)geometry.dispose()
      for(const material of materials)material.dispose()
      shadows.map.dispose()
      kit.dispose()
    }
  }
}
