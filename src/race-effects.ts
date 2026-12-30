import { setClass, setHidden, setText } from './hud.ts'
import * as T from 'three'
import { burstTime, draftTime, launchWindow } from './race-skills.ts'
import { STEP } from './driving.ts'
import type { Race } from './race.ts'
import { roadYaw, safeEye } from './crash-camera.ts'
import cars from './catalog.ts'

const el=(id:string)=>document.getElementById(id)!

// Two tapered streams from the lead car's rear corners to the player's
// flanks. Reuse a single strip mesh and animate the airflow in the shader.
function wake(scene:T.Scene){
  const position:number[]=[],uv:number[]=[],index:number[]=[]
  const segments=24
  for(const sign of [-1,1]){
    for(let i=0;i<=segments;i++){
      const t=i/segments,base=position.length/3
      for(const edge of [-1,1]){
        position.push(sign*(1.72-.9*t+.39*edge),.38+.19*Math.sin(t*Math.PI)+edge*.16,t)
        uv.push(edge,t)
      }
      if(i<segments)index.push(base,base+1,base+2,base+2,base+1,base+3)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  const time={value:0},level={value:0}
  const mat=new T.ShaderMaterial({
    uniforms:{time,level},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;
      uniform float time,level;
      void main(){
        float x=st.x+.105*sin(st.y*18.+time*6.);
        float pulse=pow(fract(st.y*3.6+time*2.2),4.);
        float core=exp(-x*x*96.);
        float echo=exp(-pow(abs(x-.52),2.)*170.);
        float falloff=smoothstep(0.,.17,st.y)*(1.-smoothstep(.86,1.,st.y));
        float glow=(core*.76+exp(-x*x*4.)*.34+echo*pulse)*(.68+pulse*.7);
        vec3 tint=mix(vec3(.02,.73,1.),vec3(.06,1.,.63),step(.999,level));
        gl_FragColor=vec4(tint+core*pulse*.85,glow*falloff*min(1.,level*7.));
      }`
  })
  mat.forceSinglePass=true
  const stream=new T.Mesh(g,mat)
  stream.name='Slipstream wake'
  stream.visible=false
  stream.frustumCulled=false
  scene.add(stream)
  const target=new T.Vector3()
  return (race:Race|undefined,rig:T.Group,lead:T.Group|undefined)=>{
    stream.visible=false
    if(!race || !lead || !lead.visible || !race.skills.charge || race.player.crash || race.player.result)return
    target.set(0,0,-2.15).applyQuaternion(lead.quaternion).add(lead.position)
    stream.position.copy(rig.position)
    stream.lookAt(target)
    stream.scale.z=target.distanceTo(stream.position)
    stream.visible=true
    level.value=race.skills.charge/draftTime
    time.value=race.player.elapsed
  }
}

export function raceEffects(scene:T.Scene){
  const drawWake=wake(scene)
  const meter=el('towMeter'),title=el('towTitle'),detail=el('towDetail'),fill=el('towFill')
  const rail=el('launchRail'),marker=el('launchMarker'),photo=el('photoFinish')
  const eye=new T.Vector3(),focus=new T.Vector3(),look=new T.Object3D()
  let shotTime=0,side=1
  function reset(){
    shotTime=0
    rail.hidden=meter.hidden=photo.hidden=el('eventPhoto').hidden=true
    el('message').className=''
  }
  function draw(race:Race|undefined,rig:T.Group,grid:{rig:T.Group}[],hidden:boolean){
    const s=race?.skills
    drawWake(hidden?undefined:race,rig,grid[s?.source??-1]?.rig)
    setHidden(meter,hidden || !race || !!race.player.result || !!race.player.crash ||
      (!race.player.burstTicks && race.skills.charge<6))
    if(!meter.hidden && race && s){
      const firing=race.player.burstTicks>0
      const ready=s.charge===draftTime
      const level=firing?race.player.burstTicks/burstTime:s.charge/draftTime
      setClass(meter,firing?'burst':ready?'ready':'')
      setText(title,firing?(s.burst==='Launch'?'Perfect start':'Slingshot'):'Slipstream')
      setText(detail,firing?'BOOST':ready?'PULL OUT':Math.floor(100*level)+'%')
      fill.style.transform='scaleX('+level+')'
    }
  }
  function staging(race:Race|undefined){
    setHidden(rail,!race || race.waiting || !race.countdown)
    setClass(el('message'),rail.hidden?'':'staging')
    if(!race || rail.hidden)return ''
    const state=race.skills.launch
    const ready=race.countdown<=launchWindow
    setClass(rail,state==='early'?'miss':ready?'ready':'')
    marker.style.left=100*(1-race.countdown*STEP/3)+'%'
    return state==='early'?'Too early  ·  Hold W to start':state==='armed'?'Locked in  ·  Hold throttle':
      ready?'TAP N NOW':'Hold throttle  ·  Tap N on green'
  }
  function finish(camera:T.PerspectiveCamera,race:Race|undefined,grid:{rig:T.Group}[],rig:T.Group,dt:number,career:boolean){
    const pair=race?.skills.photo
    setHidden(photo,!pair || career)
    if(!pair || !race)return
    if(!shotTime){
      const delta=Math.abs(pair.delta)
      const margin=delta===0?'Dead heat':(pair.delta<0?'Ahead by ':'Behind by ')+(delta<.001?'<0.001':delta.toFixed(3))+' s'
      const rival=cars[race.rivals[pair.slot].index].name
      if(career){
        el('eventPhoto').hidden=false
        el('eventPhoto').textContent='Photo finish  ·  '+margin+' vs '+rival
      }else{
        el('photoGap').textContent=margin
        el('photoRival').textContent=rival
      }
    }
    const first=shotTime===0
    shotTime+=dt
    if(career)return
    // Follow both cars after timing has settled. Stay on the road and
    // blend back to the selected camera as the pair separates.
    const weight=T.MathUtils.smoothstep(shotTime,0,.42)*(1-T.MathUtils.smoothstep(shotTime,1.65,2.35))
    if(!weight)return
    const other=grid[pair.slot].rig.position
    const lap=race.field[0].lap,yaw=roadYaw(lap)
    const sin=Math.sin(yaw),cos=Math.cos(yaw)
    if(first)side=Math.sign((rig.position.x-other.x)*cos-(rig.position.z-other.z)*sin) || 1
    const distance=Math.min(16,rig.position.distanceTo(other))
    focus.copy(rig.position).lerp(other,.5)
    focus.y+=.72
    const back=6+.58*distance,across=side*(5.8+shotTime)
    eye.set(focus.x+cos*across-sin*back,focus.y+2.5,focus.z-sin*across-cos*back)
    camera.position.lerp(eye,weight)
    safeEye(camera.position,lap)
    look.position.copy(camera.position)
    look.lookAt(focus)
    look.rotateY(Math.PI)
    camera.quaternion.slerp(look.quaternion,weight)
    camera.fov+=(59-camera.fov)*weight
    camera.updateProjectionMatrix()
  }
  return {reset,draw,staging,finish}
}
