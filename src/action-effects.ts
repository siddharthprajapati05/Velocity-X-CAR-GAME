import { rotationProgress } from './actions.ts'
import * as T from 'three'
import { STEP, shockDuration, type Run } from './driving.ts'
import type { Lap } from './trial-route.ts'

const pivot=new T.Vector3()
export function poseStunt(rig:T.Group,lap:Lap,height:number,springs:(car:Run,compression:number,pitch:number)=>void,car:Run){
  const {trick,rotation,sign,landing}=lap.actions
  if(landing){
    const t=(42-landing)*STEP
    const compression=.104*Math.exp(-9*t)*Math.sin(27*t)
    const pitch=.03*Math.exp(-10*t)*Math.sin(25*t)
    rig.position.y-=compression
    rig.rotateX(pitch)
    springs(car,compression,pitch)
  }
  if(!trick || rotation>=1)return
  // Leave the driving heading and follow camera stable while the body
  // rotates about its mass centre. Ease the angular velocity at each end.
  const radians=sign*2*Math.PI*rotationProgress(rotation)
  pivot.set(0,height*.5,0).applyQuaternion(rig.quaternion)
  rig.position.add(pivot)
  if(trick==='Barrel roll')rig.rotateZ(radians)
  else rig.rotateY(radians)
  pivot.set(0,height*.5,0).applyQuaternion(rig.quaternion)
  rig.position.sub(pivot)
}

const uvVertex=`varying vec2 st;
void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`

// The ribbons follow actual rear corner positions, so they twist into a
// helix on a roll and arc out sideways through a flat spin.
function ribbons(scene:T.Scene){
  const count=34
  const points=new T.BufferAttribute(new Float32Array(count*4*3),3).setUsage(T.DynamicDrawUsage)
  const uv=new T.BufferAttribute(new Float32Array(count*4*2),2).setUsage(T.DynamicDrawUsage)
  const geometry=new T.BufferGeometry()
  const indices:number[]=[]
  for(let i=4;i<count*4;i+=2)indices.push(i-4,i,i+1,i+1,i-3,i-4)
  geometry.setIndex(indices)
  geometry.setAttribute('position',points)
  geometry.setAttribute('uv',uv)
  const purple={value:0}
  const material=new T.ShaderMaterial({
    uniforms:{purple},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:uvVertex,
    fragmentShader:`
      varying vec2 st;
      uniform float purple;
      void main(){
        float d=abs(st.x);
        float beam=exp(-d*d*12.)+.52*exp(-d*d*165.);
        vec3 col=mix(vec3(.035,.69,1.),vec3(.57,.055,1.),purple);
        col=mix(col,vec3(.98,.43,1.),exp(-d*15.));
        gl_FragColor=vec4(col,beam*pow(max(0.,1.-st.y),1.5));
      }`
  })
  material.forceSinglePass=true
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Stunt light ribbons'
  mesh.frustumCulled=mesh.visible=false
  mesh.renderOrder=4
  scene.add(mesh)
  const frames=Array.from({length:count},()=>({age:1,origin:new T.Vector3(),q:new T.Quaternion()}))
  const p=new T.Vector3()
  function reset(){
    for(const f of frames)f.age=1
    mesh.visible=false
  }
  function draw(rig:T.Group,run:Run,lap:Lap,dt:number){
    if(run.crash || run.result){reset();return}
    const lit=run.shockTicks || run.burstTicks || lap.actions.trick
    if(!lit && !mesh.visible)return
    if(dt>0){
      for(const f of frames)f.age+=dt
      if(lit){
        const f=frames.pop()!
        f.age=0
        f.origin.copy(rig.position)
        f.q.copy(rig.quaternion)
        frames.unshift(f)
        purple.value=run.shockTicks?1:0
      }
    }
    let n=0
    for(const f of frames){
      if(f.age>.29)break
      const age=f.age/.29
      for(let j=0;j<4;j++){
        const side=j<2?-1:1,edge=j%2?1:-1
        p.set(side*(.77+.24*edge),.45+.18*edge,-run.halfLength+.16)
          .applyQuaternion(f.q).add(f.origin)
        points.setXYZ(n,p.x,p.y,p.z)
        uv.setXY(n++,edge,age)
      }
    }
    mesh.visible=n>0
    geometry.setDrawRange(0,Math.max(0,n-4)*3)
    points.needsUpdate=uv.needsUpdate=true
  }
  return {draw,reset}
}

export function actionEffects(scene:T.Scene){
  const trails=ribbons(scene)
  const clock={value:0},intensity={value:0},burst={value:0}
  // Screen-space lines are confined to the outer lens. They need no
  // framebuffer capture and leave the road and braking points readable.
  const speed=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,uniforms:{clock,intensity,burst},
    vertexShader:`varying vec2 st;
      void main(){st=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform float clock,intensity,burst;
      float hash(float v){return fract(sin(v*91.71)*1521.13);}
      void main(){
        vec2 d=st-vec2(0.,.13);
        float angle=atan(d.y,d.x)*46.;
        float band=floor(angle);
        float seed=hash(band);
        float r=length(d);
        float line=1.-smoothstep(.015,.11,abs(fract(angle)-.5));
        float pulse=fract(r*.85-clock*(1.6+seed*1.8)+seed*13.);
        float streak=line*smoothstep(.26,.98,pulse)*step(.6,seed);
        float rim=pow(max(abs(st.x),abs(st.y)),4.);
        float alpha=rim*(.34+burst*.42)+streak*smoothstep(.48,1.07,r)*.92;
        vec3 col=mix(vec3(.27,.018,.67),vec3(.94,.23,1.),streak+burst*.23);
        gl_FragColor=vec4(col,alpha*intensity);
      }`
  }))
  speed.name='Shockwave lens streaks'
  speed.renderOrder=20
  speed.frustumCulled=speed.visible=false
  const phase={value:0},shock={value:0}
  const ring=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{phase,shock},transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.AdditiveBlending,vertexShader:uvVertex,
    fragmentShader:`
      varying vec2 st;
      uniform float phase,shock;
      void main(){
        vec2 d=st-.5;
        float r=length(d);
        float a=atan(d.y,d.x);
        float wave=r+.006*sin(15.*a+phase*8.)+.004*cos(49.*a);
        float flare=exp(-abs(wave-.438)*80.)+.5*exp(-abs(wave-.4)*190.);
        float aura=exp(-abs(wave-.405)*18.);
        vec3 tint=mix(vec3(.06,.78,1.),vec3(.64,.04,1.),shock);
        gl_FragColor=vec4(tint+flare*.47,(flare+.36*aura)*(1.-phase));
      }`
  }))
  ring.name='Pressure wave'
  ring.renderOrder=2
  ring.visible=false
  scene.add(speed,ring)
  let previous=0
  function reset(){
    trails.reset()
    speed.visible=ring.visible=false
    previous=clock.value=intensity.value=0
  }
  function draw(rig:T.Group,run:Run,lap:Lap,dt:number,cinematic:boolean){
    const firing=run.shockTicks>0 && !run.result
    const start=firing && !previous
    previous=run.shockTicks
    clock.value+=dt
    intensity.value+=((firing?1:0)-intensity.value)*(1-Math.exp(-18*dt))
    burst.value=firing?Math.exp(-8*(shockDuration-run.shockTicks)*STEP):0
    speed.visible=intensity.value>.02 && !cinematic && !run.result
    const t=firing?(shockDuration-run.shockTicks)*STEP/.46:1-lap.actions.landing/42
    ring.visible=!run.crash && !lap.airborne && !run.result && t>=0 && t<1
    if(ring.visible){
      phase.value=t
      shock.value=firing?1:0
      ring.position.copy(rig.position)
      ring.position.y+=.13
      ring.rotation.set(lap.pitch,rig.rotation.y,0,'YXZ')
      ring.scale.setScalar(2+(firing?19:10)*(1-(1-t)**2))
    }
    trails.draw(rig,run,lap,dt)
    return {start,widen:6*intensity.value+3*burst.value}
  }
  return {draw,reset}
}
