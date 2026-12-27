import * as T from 'three'
import { driftIntensity, STEP, type Run } from './driving.ts'
import { roadHeight } from './trial-route.ts'
import type { Wheel } from './wheels.ts'

// One rolling buffer for both tyre tracks and one for short-lived smoke.
export function driftEffects(scene:T.Scene,surface=roadHeight) {
  const segments=1024
  const rubber=new T.BufferAttribute(new Float32Array(segments*8*3),3).setUsage(T.DynamicDrawUsage)
  const track=new T.BufferGeometry()
  track.setAttribute('position',rubber)
  const indices:number[]=[]
  for(let i=0;i<segments*8;i+=4) indices.push(i,i+1,i+2,i+2,i+1,i+3)
  track.setIndex(indices)
  const marks=new T.Mesh(track,new T.MeshBasicMaterial({
    color:0x0c1014,transparent:true,opacity:0.54,depthWrite:false,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }))
  marks.name='Rear tyre marks'
  marks.frustumCulled=false
  marks.material.forceSinglePass=true

  const count=64
  const origins=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const emissions=new T.BufferAttribute(new Float32Array(count*2),2).setUsage(T.DynamicDrawUsage)
  const particles=new T.BufferGeometry()
  particles.setAttribute('position',origins)
  particles.setAttribute('emission',emissions)
  const clock={value:0}
  const smoke=new T.Points(particles,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock;
      attribute vec2 emission;
      varying float opacity;
      void main(){
        float age=clamp((clock-emission.x)/0.7,0.0,1.0);
        float seed=fract(sin(emission.x*151.7+position.z)*2143.2);
        vec3 puff=position+vec3((seed-0.5)*age,age*(0.7+seed*0.4),0.0);
        gl_Position=projectionMatrix*viewMatrix*vec4(puff,1.0);
        gl_PointSize=clamp((190.0+age*820.0)/max(gl_Position.w,1.0),1.0,220.0);
        opacity=emission.y*0.42*(1.0-age)*smoothstep(0.8,3.0,gl_Position.w);
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        float r=length(gl_PointCoord-0.5);
        gl_FragColor=vec4(0.8,0.84,0.88,opacity*(1.0-smoothstep(0.0,0.5,r)));
        #include <colorspace_fragment>
      }`
  }))
  smoke.name='Tyre smoke'
  smoke.frustumCulled=false
  scene.add(marks,smoke)

  let cursor=0, particle=0, ticks=0, connected=false, lastPuff=-1
  const edges=Array.from({length:4},()=>new T.Vector3())
  let rear:T.Vector3[]=[]
  function reset(wheels?:readonly Wheel[]) {
    rear=wheels?.filter(w=>!w.front).map(w=>w.pivot.position)??[]
    if(rear.length!==2) rear=[new T.Vector3(-0.83,0,-1.35),new T.Vector3(0.83,0,-1.35)]
    cursor=particle=ticks=clock.value=0
    connected=false
    lastPuff=-1
    track.setDrawRange(0,0)
    particles.setDrawRange(0,0)
    smoke.visible=marks.visible=false
  }
  function step(run:Run,airborne=false) {
    clock.value+=STEP
    smoke.visible=clock.value-lastPuff<0.7
    const amount=driftIntensity(run)
    if (amount===0 || airborne) {
      connected=false
      ticks=0
      return
    }
    // Sample at 40 Hz regardless of display refresh rate.
    if (ticks++%3) return
    const sin=Math.sin(run.yaw),cos=Math.cos(run.yaw)
    const offset=(cursor%segments)*8
    for(let tyre=0;tyre<2;tyre++) {
      const wheel=rear[tyre]
      const x=run.x+wheel.x*cos+wheel.z*sin
      const z=run.distance-wheel.x*sin+wheel.z*cos
      const slot=particle++%count
      origins.setXYZ(slot,x,surface(x,z)+0.21,z)
      emissions.setXY(slot,clock.value,amount)
      for(let j=0;j<2;j++) {
        const edge=edges[tyre*2+j]
        const index=offset+tyre*4+j
        if (connected) rubber.setXYZ(index,edge.x,edge.y,edge.z)
        const shift=j===0?-0.12:0.12
        const px=x+cos*shift,pz=z-sin*shift
        edge.set(px,surface(px,pz)+0.014,pz)
        if (connected) rubber.setXYZ(index+2,edge.x,edge.y,edge.z)
      }
    }
    lastPuff=clock.value
    smoke.visible=true
    particles.setDrawRange(0,Math.min(count,particle))
    origins.needsUpdate=emissions.needsUpdate=true
    if (connected) {
      cursor++
      marks.visible=true
      track.setDrawRange(0,Math.min(segments,cursor)*12)
      rubber.addUpdateRange(offset*3,24)
      rubber.needsUpdate=true
    }
    connected=true
  }
  return {reset,step}
}
