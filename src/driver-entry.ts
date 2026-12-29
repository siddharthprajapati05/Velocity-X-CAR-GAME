import * as T from 'three'
import { entryDoor } from './entry-door.ts'
import { entryDriver } from './entry-driver.ts'

export const entryDuration=4.85

export function driverEntry(rig:T.Group,car:T.Group,id:string,height:number,face?:T.Texture,profile?:T.Texture){
  const actor=new T.Group()
  actor.name='Starting driver'
  rig.add(actor)
  const driver=entryDriver(actor,face,profile)
  const door=entryDoor(rig,car,id)
  const eye=new T.Vector3(),aim=new T.Vector3()
  const shot=new T.PerspectiveCamera()
  const {smoothstep,lerp}=T.MathUtils
  return {
    // The normal driving camera is already placed. Blend back to its exact
    // position, rotation and lens, including track-specific elevation.
    frame(time:number,camera:T.PerspectiveCamera,loading=false){
      rig.updateWorldMatrix(true,false)
      driver.pose(time,door,height)
      // Keep the chase view while the grid loads so the arriving cars'
      // buffers and materials reach the GPU before the camera moves.
      if(loading)return
      const arc=smoothstep(time,0,3.5)
      const seated=smoothstep(time,1.85,3.46)
      const follow=smoothstep(time,3.68,entryDuration)
      const angle=lerp(.93,-.49,smoothstep(time+.24,0,2.98))+.08*seated-.79*follow
      const radius=3.85+.41*arc-.81*seated+1.8*Math.max(0,1.4/camera.aspect-1)+1.87*follow
      eye.set(radius*Math.cos(angle),1.23+.37*arc+.68*follow,radius*Math.sin(angle)-.45)
      aim.set(1.07-.48*seated,.95-.24*seated,-.56+.48*arc)
      // Start at eye level, then widen to show the hand meeting the latch.
      const portrait=1-smoothstep(time,.08,.96)
      eye.y+=.39*portrait
      aim.y+=.53*portrait
      aim.z-=.39*portrait
      shot.position.copy(eye.applyMatrix4(rig.matrixWorld))
      shot.lookAt(aim.applyMatrix4(rig.matrixWorld))
      camera.position.lerp(shot.position,1-follow)
      camera.quaternion.slerp(shot.quaternion,1-follow)
      camera.fov=lerp(43+2*arc-28*portrait,camera.fov,follow)
      camera.updateProjectionMatrix()
    },
    dispose(){
      actor.removeFromParent()
      driver.dispose()
      door.dispose()
    }
  }
}
