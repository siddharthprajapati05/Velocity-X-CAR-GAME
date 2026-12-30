import * as T from 'three'
import type { Run } from './driving.ts'
import type { Wheel } from './wheels.ts'

// Rotate around the centre of mass. The oriented box support distance keeps
// the roof and nose above the road when the vehicle is inverted.
const centre=new T.Vector3(),up=new T.Vector3(0,1,0)
export function poseCrash(rig:T.Group,car:Run,height:number,extra=0){
  const crash=car.crash
  if(!crash)return
  const half=height*.5
  const floor=rig.position.y
  rig.rotateY(crash.spin+crash.spinRate*extra)
  rig.rotateX(crash.pitch+crash.pitchRate*extra)
  rig.rotateZ(crash.roll+crash.rollRate*extra)
  centre.copy(up).applyQuaternion(rig.quaternion)
  const matrix=rig.matrix.makeRotationFromQuaternion(rig.quaternion).elements
  const support=Math.abs(matrix[1])*.97+Math.abs(matrix[5])*half+Math.abs(matrix[9])*car.halfLength
  rig.position.addScaledVector(centre,-half)
  const flight=Math.max(0,crash.lift+crash.vertical*extra)
  rig.position.y+=Math.max(support+flight*.48,half+flight)-crash.compression
  rig.position.y=Math.max(floor-.075,rig.position.y)
}

export function suspension(wheels:readonly Wheel[]|undefined){
  const rest=wheels?.map(w=>w.pivot.position.y)
  return (car?:Run,compression=0,pitch=0)=>{
    if(!rest || !wheels)return
    const crash=car?.crash
    for(let i=0;i<wheels.length;i++){
      const {pivot,front}=wheels[i]
      const bias=crash ? (front?1:-1)*crash.hit.end+Math.sign(pivot.position.x)*crash.hit.side:0
      pivot.position.y=rest[i]+(crash ? crash.compression*(1+.45*bias)-Math.min(.075,crash.lift*.18):compression+pitch*pivot.position.z)
    }
  }
}

type Fragment={
  origin:T.Vector3,velocity:T.Vector3,life:number,age:number,floor:number,size:number,spin:number
}
const direction=new T.Vector3(),point=new T.Vector3(),dummy=new T.Object3D()
const white=new T.Color(0xfff5b5),amber=new T.Color(0xff5706)
const glow=new T.Color()

// Fixed capacities, one draw per material. No per-particle scene nodes.
export function crashEffects(scene:T.Scene){
  let active=false
  function pool(name:string,capacity:number,shape:T.BufferGeometry,material:T.Material){
    const mesh=new T.InstancedMesh(shape,material,capacity)
    mesh.name=name
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.visible=false
    scene.add(mesh)
    const slots:Fragment[]=Array.from({length:capacity},()=>({
      origin:new T.Vector3(),velocity:new T.Vector3(),life:0,age:0,floor:0,size:0,spin:0
    }))
    let cursor=0
    return {mesh,slots,spawn(origin:T.Vector3,floor:number,life:number,size:number){
      active=true
      const f=slots[cursor++%capacity]
      f.origin.copy(origin)
      f.age=0
      f.floor=floor
      f.size=size
      f.life=life
      f.spin=(Math.random()-.5)*32
      return f
    }}
  }
  const sparks=pool('Hot metal',112,new T.BoxGeometry(),new T.MeshBasicMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false
  }))
  const glass=pool('Window fragments',48,new T.TetrahedronGeometry(),new T.MeshStandardMaterial({
    color:0xb7eeff,metalness:.35,roughness:.12,transparent:true,opacity:.72,depthWrite:false
  }))
  const plate=new T.BoxGeometry(1,.06,1,3,1,2)
  const vertices=plate.getAttribute('position')
  for(let i=0;i<vertices.count;i++)vertices.setY(i,vertices.getY(i)+.18*Math.sin(vertices.getX(i)*5)*vertices.getZ(i))
  plate.computeVertexNormals()
  const debris=pool('Torn panels',16,plate,new T.MeshStandardMaterial({color:0x515760,metalness:.74,roughness:.32}))
  const marks=pool('Impact skids',32,new T.PlaneGeometry().rotateX(-Math.PI/2),new T.MeshBasicMaterial({
    color:0x100d0b,transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
  }))
  const smoke=pool('Crash smoke',36,new T.PlaneGeometry(),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 vUv;
      varying float opacity;
      void main(){
        vUv=uv;
        opacity=instanceMatrix[1][1];
        vec4 eye=viewMatrix*instanceMatrix[3];
        eye.xy+=position.xy*instanceMatrix[0][0];
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 vUv;
      varying float opacity;
      void main(){
        vec2 p=vUv-.5;
        float cloud=length(p)+.024*sin(p.x*31.0)*cos(p.y*23.0);
        gl_FragColor=vec4(vec3(.055,.061,.07)+cloud*.25,opacity*(1.0-smoothstep(.04,.49,cloud)));
        #include <colorspace_fragment>
      }`
  }))
  const pools=[sparks,glass,debris,marks,smoke]
  let trail=0
  function burst(rig:T.Group,car:Run,airborne:boolean){
    const floor=rig.position.y
    const hit=car.impact!
    const {side,end,strength}=hit
    direction.set(side,0,end).applyQuaternion(rig.quaternion)
    const forward=point.set(0,0,1).applyQuaternion(rig.quaternion)
    const vx=hit.speed*forward.x+hit.slide*forward.z,vz=hit.speed*forward.z-hit.slide*forward.x
    point.set(side,.56,end*car.halfLength).applyQuaternion(rig.quaternion).add(rig.position)
    for(const batch of car.crash?[sparks,glass,debris]:[sparks]){
      const count=batch===sparks?(car.crash?74:8):batch===glass?38:11
      for(let i=0;i<count;i++){
        const hot=batch===sparks
        const size=hot?.022+Math.random()*.032:batch===glass?.04+Math.random()*.095:.14+Math.random()*.52
        const f=batch.spawn(point,floor,(hot?.22:.75)+Math.random()*.55,size)
        const tangent=(Math.random()-.5)*(hot?32:18)
        const outward=(Math.random()-.34)*(6+strength*10)
        const carry=.28+Math.random()*.72
        f.velocity.set(vx*carry+direction.x*outward+direction.z*tangent,
          Math.random()*(hot?7:5)+.4,vz*carry+direction.z*outward-direction.x*tangent)
        if(batch===glass)f.origin.y+=.44
      }
    }
    if(!car.crash)return
    if(!airborne)for(const side of [-.82,.82]){
      const length=Math.min(4.2,1+Math.abs(hit.speed)*.055)
      point.set(side,.02,-1.25-length*.5).applyQuaternion(rig.quaternion).add(rig.position)
      const f=marks.spawn(point,floor,8,length)
      f.velocity.set(rig.rotation.x,rig.rotation.y,0)
    }
    trail=0
  }
  function plume(rig:T.Group,car:Run,dt:number){
    trail-=dt
    if(trail>0)return
    trail=.035
    const f=smoke.spawn(rig.position,0,1.25,1.25+Math.random())
    f.origin.y+=.55
    if(car.crash!.ticks<56){
      // Secondary sparks trail the sliding edge as it scrapes the tarmac.
      const yaw=rig.rotation.y,s=Math.sin(yaw),c=Math.cos(yaw)
      point.set(Math.sign(car.crash!.spinRate)*.76,.19,-.75).applyQuaternion(rig.quaternion).add(rig.position)
      for(let i=0;i<7;i++){
        const spark=sparks.spawn(point,rig.position.y,.16+Math.random()*.27,.021+Math.random()*.029)
        const side=(Math.random()-.5)*18,along=car.speed*.5-Math.random()*13
        spark.velocity.set(along*s+side*c,Math.random()*5,along*c-side*s)
      }
    }
    f.velocity.set(Math.random()-.5,1.6+Math.random(),Math.random()-.5)
  }
  function draw(dt:number){
    if(!active)return
    active=false
    for(const batch of pools){
      const {mesh,slots}=batch
      let count=0
      for(const f of slots){
        if(f.age>=f.life)continue
        f.age+=dt
        const {origin,velocity,size,age}=f
        const fade=Math.max(0,1-age/f.life)
        dummy.position.copy(origin)
        if(batch===marks){
          dummy.rotation.set(velocity.x,velocity.y,0,'YXZ')
          dummy.scale.set(.24*Math.min(1,fade*6),1,size)
        }else if(batch===smoke){
          dummy.rotation.set(0,0,0)
          dummy.scale.set(size*(.85+age*2),.54*fade,1)
          dummy.position.addScaledVector(velocity,age)
        }else{
          velocity.y-=9.81*dt
          origin.addScaledVector(velocity,dt)
          if(origin.y<f.floor){
            origin.y=f.floor+.01
            velocity.y=Math.abs(velocity.y)*.34
            velocity.x*=.77
            velocity.z*=.77
          }
          dummy.position.copy(origin)
          if(batch===sparks){
            dummy.quaternion.setFromUnitVectors(up,direction.copy(velocity).normalize())
            dummy.scale.set(size,Math.min(.85,velocity.length()*.025),size).multiplyScalar(Math.sqrt(fade))
            mesh.setColorAt(count,glow.copy(amber).lerp(white,fade*fade))
          }else{
            dummy.rotation.set(f.spin*age,age*8,f.spin*age*.65)
            dummy.scale.set(size, size*.4,size*.54).multiplyScalar(Math.min(1,fade*5))
          }
        }
        dummy.updateMatrix()
        mesh.setMatrixAt(count++,dummy.matrix)
      }
      mesh.count=count
      mesh.visible=count>0
      if(count){
        active=true
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      }
    }
  }
  function reset(){
    active=false
    for(const {mesh,slots} of pools){
      mesh.visible=false
      for(const f of slots)f.life=0
    }
  }
  return {burst,plume,draw,reset}
}
