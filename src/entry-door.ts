import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mountSupraDoor } from './supra.ts'
import { mountAudiDoor } from './audi-r8.ts'
import { lengthScale } from './driving.ts'

// Dimensions on the fitted models, in car-local metres (+X left, +Z forward).
// Front and rear seams, sill, glass base, roof, outer skin, handle (Y, Z) and hinge style.
const doors:Record<string,[number,number,number,number,number,number,number,number,'lift'?]>={
  'lamborghini-aventador':[.76,-.39,.22,.65,1,.81,.62,-.18,'lift'],
  'bugatti-chiron':[.89,-.27,.23,.77,1.09,.84,.59,-.08],
  'mclaren-p1':[.78,-.41,.23,.73,1.14,.86,.67,-.21,'lift'],
  'ferrari-laferrari':[.72,-.36,.18,.68,1.02,.79,.65,-.21,'lift'],
  'porsche-911-gt3-rs':[.68,-.53,.29,.99,1.38,.84,.77,-.35],
  'nissan-gt-r-r35':[.61,-.57,.26,.98,1.35,.84,.84,-.51],
  'bmw-m3':[.68,-.24,.28,.96,1.44,.83,.85,-.07],
  'koenigsegg-jesko':[.76,-.39,.23,.73,1.08,.89,.72,-.22,'lift'],
  'toyota-supra':[.607,-.645,.314,.86,1.24,.84,.756,-.463],
  'ford-mustang':[.65,-.58,.24,.94,1.32,.84,.77,-.41],
  'audi-r8':[.76,-.48,.23,.86,1.26,.88,.68,-.35],
  'pagani-huayra':[.75,-.36,.22,.74,1.13,.86,.69,-.28,'lift']
}

// Seated head centers (Y, Z) measured inside the low roofs. Some fitted
// cars have thick headliners or raised seat backs, independent of roof height.
const headroom:Record<string,[number,number]>={
  'lamborghini-aventador':[.83,.064],
  'toyota-supra':[.982,-.188],
  'bugatti-chiron':[.968,.122],
  'mclaren-p1':[.92,.04],
  'ferrari-laferrari':[.89,-.022],
  'koenigsegg-jesko':[.959,.01],
  'pagani-huayra':[.98,.018]
}

// A single body mesh can include the entire car. Reject triangles wholly
// outside any one plane, keeping every triangle crossing a seam for the GPU
// to clip exactly. Only the small index buffer is new. Its vertex attributes
// are owned by the original car and remain valid across retries.
const panels=new WeakMap<T.Mesh,T.BufferGeometry|null>()
function doorSurface(mesh:T.Mesh,local:T.Matrix4,planes:T.Plane[]){
  const cached=panels.get(mesh)
  if(cached!==undefined)return cached
  const source=mesh.geometry as T.BufferGeometry
  const pos=source.attributes.position
  const flags=new Uint8Array(pos.count)
  const v=new T.Vector3()
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(local)
    let mask=0
    for(let j=0;j<planes.length;j++){
      if(planes[j].distanceToPoint(v)<-.00001)mask|=1<<j
    }
    flags[i]=mask
  }
  const idx=source.index?.array
  const selected:number[]=[]
  const count=idx?.length??pos.count
  for(let i=0;i<count;i+=3){
    const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2
    if(!(flags[a]&flags[b]&flags[c]))selected.push(a,b,c)
  }
  let surface:T.BufferGeometry|null=null
  if(selected.length===count)surface=source
  else if(selected.length){
    surface=new T.BufferGeometry().setIndex(selected)
    for(const [key,attr] of Object.entries(source.attributes))surface.setAttribute(key,attr)
    if(!source.boundingSphere)source.computeBoundingSphere()
    surface.boundingSphere=source.boundingSphere
  }
  panels.set(mesh,surface)
  function release(){
    source.removeEventListener('dispose',release)
    panels.delete(mesh)
    if(surface!==source)surface?.dispose()
  }
  source.addEventListener('dispose',release)
  return surface
}

export function entryDoor(rig:T.Group,car:T.Group,id:string){
  const [frontZ,rearZ,sill,belt,roof,width,handleY,gripZ,style]=doors[id]
  const scale=lengthScale(id)
  const front=frontZ*scale,rear=rearZ*scale,handleZ=gripZ*scale
  const lift=style==='lift'
  // Keep the interior pull within arm's reach when the door is fully open.
  const swing=id==='porsche-911-gt3-rs' || id==='bugatti-chiron'
    ? Math.asin(Math.sin(.99)/scale)
    : id==='audi-r8' ? .86 : id==='bmw-m3' ? 1.1 : .99
  const hinge=new T.Group(), panel=new T.Group()
  hinge.name='Driver door'
  hinge.position.set(width-.04,lift?belt-.06:sill,front)
  panel.position.copy(hinge.position).negate()
  hinge.add(panel)
  rig.add(hinge)

  rig.updateWorldMatrix(true,true)
  const inverse=rig.matrixWorld.clone().invert()
  const center=(rear+front)/2
  const door=id==='audi-r8'
    ? mountAudiDoor(car,panel,inverse,scale)
    : id==='toyota-supra' ? mountSupraDoor(rig,car,panel,inverse)
    : mountClippedDoor(car,panel,inverse,front,rear,sill,belt,roof,width,scale)
  const outerGrip=new T.Vector3(width+.025,handleY,handleZ)
  const panelWorld=new T.Matrix4()
  return {
    hinge,lift,width,sill,rear,center,handleY,handleZ,headroom:headroom[id],
    move(amount:number){
      hinge.rotation.set(lift?amount*1.21:0,-amount*(lift ? .25 : swing),0,'YXZ')
      hinge.updateMatrix()
      panel.updateMatrix()
      panelWorld.multiplyMatrices(hinge.matrix,panel.matrix)
      door.clip?.(rig.matrixWorld,panelWorld)
    },
    grip(inner:boolean){
      return (inner?door.innerGrip:outerGrip).clone().applyMatrix4(panelWorld)
    },
    dispose(){
      hinge.removeFromParent()
      door.dispose()
    }
  }
}

function mountClippedDoor(car:T.Group,panel:T.Group,inverse:T.Matrix4,
  front:number,rear:number,sill:number,belt:number,roof:number,width:number,scale:number){
  // Most source models merge the two doors, glass and bodywork by material.
  // Clip the shell and its moving panel along complementary planes.
  const slope=(front-.09*scale)/(roof-belt)
  const planes=[
    new T.Plane(new T.Vector3(1,.23,0),-width+.27-.23*belt),
    new T.Plane(new T.Vector3(0,1,0),-sill),
    new T.Plane(new T.Vector3(0,-1,0),roof),
    new T.Plane(new T.Vector3(0,0,-1),front),
    new T.Plane(new T.Vector3(0,0,1),-rear),
    new T.Plane(new T.Vector3(0,-slope,-1),front+slope*belt)
  ].map(p=>p.normalize())
  const inside=planes.map(p=>p.clone()), outside=planes.map(p=>p.clone())
  const materials=new Map<T.Material,{body:T.Material,door:T.Material}>()
  const originals=new Map<T.Mesh,T.Material>()
  const box=new T.Box3(), vertex=new T.Vector3()
  car.traverseVisible(mesh=>{
    if(!(mesh instanceof T.Mesh) || Array.isArray(mesh.material))return
    const geometry=mesh.geometry as T.BufferGeometry
    const local=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    box.copy(geometry.boundingBox!).applyMatrix4(local)
    if(planes.some(p=>!box.intersectsPlane(p) && p.distanceToPoint(box.getCenter(vertex))<0))return
    const surface=doorSurface(mesh,local,planes)
    if(!surface)return
    let pair=materials.get(mesh.material)
    if(!pair){
      const body=mesh.material.clone(),door=mesh.material.clone()
      body.clippingPlanes=outside
      body.clipIntersection=true
      door.clippingPlanes=inside
      pair={body,door}
      materials.set(mesh.material,pair)
    }
    originals.set(mesh,mesh.material)
    mesh.material=pair.body
    const part=new T.Mesh(surface,pair.door)
    part.matrixAutoUpdate=false
    part.matrix.copy(local)
    panel.add(part)
  })

  // Back the open shell with trim, an armrest and a recessed pull.
  const trim=new T.Group()
  panel.add(trim)
  function pad(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,.035),new T.MeshStandardMaterial({color,roughness:.65}))
    mesh.position.set(x,y,z)
    trim.add(mesh)
  }
  const center=(rear+front)/2
  pad(width-.15,(belt+sill)/2-.018,center,.092,belt-sill-.054,front-rear-.086,0x161a23)
  pad(width-.21,belt-.17,center,.06,.08,front-rear-.25,0x30343c)
  pad(width-.239,belt-.12,center,.036,.027,.26,0xa7adb5)
  const world=new T.Matrix4()
  return {
    innerGrip:new T.Vector3(width-.25,belt-.12,center-.023),
    clip(rigWorld:T.Matrix4,panelWorld:T.Matrix4){
      world.multiplyMatrices(rigWorld,panelWorld)
      planes.forEach((plane,i)=>{
        inside[i].copy(plane).applyMatrix4(world)
        outside[i].copy(plane).negate().applyMatrix4(rigWorld)
      })
    },
    dispose(){
      for(const [mesh,original] of originals)mesh.material=original
      for(const {body,door} of materials.values()){body.dispose();door.dispose()}
      trim.traverse(mesh=>{
        if(mesh instanceof T.Mesh){mesh.geometry.dispose();mesh.material.dispose()}
      })
    }
  }
}
