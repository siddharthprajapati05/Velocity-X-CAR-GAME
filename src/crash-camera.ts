import * as T from 'three'
import { alpine, roadHeight, type Lap } from './trial-route.ts'
import { desert, groundStation, profile, roadPoint, split, frame } from './desert/route.ts'
import { caldera, elevation, separation, forkYaw } from './caldera/route.ts'
import { deckYaw, ground, laneCenter, manhattan } from './nyc/route.ts'
import { japan, heightAt, separation as fujiSpread, forkYaw as fujiYaw } from './japan/route.ts'
import { knockdownTicks, wreckTicks, type Crash } from './impact.ts'
import { STEP } from './driving.ts'

const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep
const aim=new T.Vector3(),eye=new T.Vector3(),look=new T.Object3D()

// Keep the lens on the correct side of a divider, above the deck, and
// below tunnel lights. Desert roads have their own unfolded station.
export function safeEye(position:T.Vector3,lap:Lap){
  const {path,deck}=lap
  const {x,z}=position
  let floor=0
  if(path===desert){
    const {m,side}=groundStation(x,z,deck)
    const branch=split(m)===undefined?0:deck
    const {shift,height}=profile(m,branch)
    const width=branch?4.85:10.35
    const center=branch*5.8
    const p=roadPoint(m,center+clamp(side-shift-center,-width,width),branch)
    position.x=p.x
    position.z=p.z
    floor=height
  }else{
    const m=path.projectOntoTrial(x,z).meters
    const offset=path===manhattan?laneCenter(m,deck):path===japan?deck*(5.8+fujiSpread(m)):path===caldera?deck*(5.8+separation(m)):0
    const line=path.circuitPoint(m,offset)
    const width=deck?4.8:10.25
    const side=(x-line.x)*line.tangentZ-(z-line.z)*line.tangentX
    const correction=clamp(side,-width,width)-side
    position.x+=correction*line.tangentZ
    position.z-=correction*line.tangentX
    if(path===manhattan)floor=ground(m,deck)
    if(path===japan)floor=heightAt(m)
    if(path===caldera)floor=elevation(m)
    if(path===alpine)floor=roadHeight(position.x,position.z)
  }
  position.y=clamp(position.y,floor+.48,floor+Math.max(4.9,lap.height-floor+2.1))
}

export function roadYaw(lap:Lap){
  const {path,progress:m,deck}=lap
  const p=path.circuitPoint(m)
  const turn=path===desert?frame(m,deck).yaw:path===japan?fujiYaw(m,deck):path===caldera?forkYaw(m,deck):path===manhattan?deckYaw(lap):0
  return Math.atan2(p.tangentX,p.tangentZ)+turn
}

export function crashCamera(){
  let previous:Crash|undefined,side=1
  return (camera:T.PerspectiveCamera,rig:T.Group,height:number,lap:Lap,crash:Crash,fraction:number)=>{
    const wreck=crash.kind==='wreck'
    const t=(crash.ticks+fraction)/(wreck?wreckTicks:knockdownTicks)
    const weight=smooth(t,0,.19)*(1-smooth(t,.72,1))
    const yaw=roadYaw(lap)
    const sin=Math.sin(yaw),cos=Math.cos(yaw)
    aim.set(0,height*.5,0).applyQuaternion(rig.quaternion).add(rig.position)
    if(previous!==crash){
      previous=crash
      // Face the hit from the side with enough room for the orbit.
      const center=lap.path===manhattan?laneCenter(lap.progress,lap.deck):lap.deck*5.8
      const p=lap.path===desert?roadPoint(lap.progress,center,lap.deck):
        lap.path.circuitPoint(lap.progress,center+(lap.path===japan?lap.deck*fujiSpread(lap.progress):lap.path===caldera?lap.deck*separation(lap.progress):0))
      const offset=(aim.x-p.x)*cos-(aim.z-p.z)*sin
      side=Math.abs(offset)>1?-Math.sign(offset):Math.sign(crash.hit.side || crash.spinRate)
    }
    // On a narrow deck stay aft of the side rail. Otherwise the closest
    // legal eye can jump from behind to ahead at the midpoint of the orbit.
    const sweep=lap.deck?(wreck?.06+1.4*t:.62+.87*t):(wreck?.08+2.43*t:.72+1.05*t)
    const angle=side*sweep
    const radius=(wreck?7.25:6.9)+Math.max(0,1.32-camera.aspect)*2.7
    const floor=lap.path===alpine?roadHeight(aim.x,aim.z):lap.height
    eye.set(aim.x+radius*Math.sin(angle-yaw),floor+.74+(wreck?1.7*t:.42*t)+.25*crash.lift,
      aim.z-radius*Math.cos(angle-yaw))
    // Raise the lens over the player while crossing to the rival's side.
    const startRadius=Math.hypot(camera.position.x-aim.x,camera.position.z-aim.z)
    camera.position.lerp(eye,weight)
    camera.position.y+=Math.sin(Math.PI*weight)*(wreck?.85:1.65)
    const dx=camera.position.x-aim.x,dz=camera.position.z-aim.z
    // Maintain clearance during the return arc without a sudden camera cut.
    const gap=Math.hypot(dx,dz)
    const clearance=Math.min(5.4,startRadius)*(1-weight)+radius*weight
    if(gap<clearance){
      const theta=Math.atan2(dx,-dz)
      camera.position.x=aim.x+Math.sin(theta)*clearance
      camera.position.z=aim.z-Math.cos(theta)*clearance
    }
    safeEye(camera.position,lap)
    const inside=Math.hypot(camera.position.x-aim.x,camera.position.z-aim.z)
    const pull=Math.sqrt(Math.max(0,clearance*clearance-inside*inside))
    if(pull>0 && inside<clearance-.02){
      const back=(aim.x-camera.position.x)*sin+(aim.z-camera.position.z)*cos
      const adjust=Math.sqrt(back*back+pull*pull)-Math.abs(back)
      camera.position.x-=sin*adjust*(back<0?-1:1)
      camera.position.z-=cos*adjust*(back<0?-1:1)
      safeEye(camera.position,lap)
    }
    look.position.copy(camera.position)
    look.lookAt(aim)
    look.rotateY(Math.PI)
    camera.quaternion.slerp(look.quaternion,weight)
    const age=(crash.ticks+fraction)*STEP
    const kick=(.55+.45*crash.hit.strength)*Math.exp(-13*age)
    camera.rotateX(kick*.032*Math.cos(133*age))
    camera.rotateZ(side*(.035*weight+kick*.048*Math.sin(213*age)))
    camera.fov+=(55+8*kick-camera.fov)*weight
    camera.updateProjectionMatrix()
    return {t,weight,kick,side}
  }
}

// Screen-space shutter streaks around the focus region. Copy the colour
// buffer only during a shot, with no extra world or shadow passes.
export function shutter(){
  const size=new T.Vector2(),scene=new T.Scene(),camera=new T.Camera()
  const frame={value:null as T.FramebufferTexture|null},motion={value:new T.Vector2()}
  const material=new T.ShaderMaterial({
    uniforms:{frame,motion},depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 tex;
      void main(){tex=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 tex;
      uniform sampler2D frame;
      uniform vec2 motion;
      void main(){
        vec2 d=tex-.5;
        float mask=smoothstep(.15,.63,length(d));
        vec2 shift=(motion.x*d+vec2(motion.y,0.))*mask;
        vec4 color=texture2D(frame,tex);
        for(int i=1;i<=6;i++)color+=texture2D(frame,tex-shift*float(i)/6.);
        gl_FragColor=color/7.;
      }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  quad.frustumCulled=false
  scene.add(quad)
  return {
    draw(renderer:T.WebGLRenderer,shot:{weight:number,kick:number,side:number}){
      if(!renderer.copyFramebufferToTexture)return
      renderer.getDrawingBufferSize(size)
      if(!frame.value || frame.value.image.width!==size.x || frame.value.image.height!==size.y){
        frame.value?.dispose()
        frame.value=new T.FramebufferTexture(size.x,size.y)
        frame.value.minFilter=frame.value.magFilter=T.LinearFilter
      }
      motion.value.set(.09*shot.kick+.019*shot.weight,.012*shot.weight*shot.side)
      renderer.copyFramebufferToTexture(frame.value)
      renderer.render(scene,camera)
    },
    reset(){frame.value?.dispose();frame.value=null}
  }
}
