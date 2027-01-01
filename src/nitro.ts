import { setClass, setHidden, setText } from './hud.ts'
import { forkPoint as fujiPoint, heightAt, pitchAt } from './japan/route.ts'
import { elevation,forkPoint } from './caldera/route.ts'
import { roadPoint,split } from './desert/route.ts'
import type { Track } from './tracks.ts'
import { exhaustFlames } from './exhaust-flames.ts'
import * as T from 'three'
import { NITRO_TICKS, STEP, perfectStart, perfectEnd, type Run } from './driving.ts'
import { japanPickups, calderaPickups, cityPickups, collectNitro, pickups, harborPickups, desertPickups, types, type Kind } from './pickups.ts'
import { roadHeight } from './trial-route.ts'
import { reflectionLayer } from './winter-pavement.ts'

export { cityPickups, collectNitro, pickups } from './pickups.ts'

function glowMap() {
  const size=64
  const data=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const r=Math.hypot(x-31.5,y-31.5)/32
    data.set([255,255,255,255*Math.max(0,1-r)**2],(y*size+x)*4)
  }
  const texture=new T.DataTexture(data,size,size)
  texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

function canister(kind:Kind,glow:T.Texture) {
  const group=new T.Group()
  const color=types[kind].color
  const bright=new T.MeshBasicMaterial({color})
  const dark=new T.MeshStandardMaterial({color:0x172233,metalness:0.65,roughness:0.3})
  const white=new T.MeshBasicMaterial({color:0xffffff})
  function band(y:number,top:number,bottom:number,height:number,material:T.Material){
    const mesh=new T.Mesh(new T.CylinderGeometry(top,bottom,height,12),material)
    mesh.position.y=y
    group.add(mesh)
  }
  band(0,0.43,0.43,1.04,bright)
  band(0.61,0.21,0.43,0.18,dark)
  band(0.75,0.21,0.21,0.11,bright)
  band(0.84,0.24,0.24,0.08,dark)
  band(-0.58,0.45,0.36,0.16,dark)
  for(const s of [-1,1])band(s*0.48,0.45,0.45,0.05,white)
  const bolt=new T.ShapeGeometry(new T.Shape([
    new T.Vector2(0.15,0.39),new T.Vector2(-0.21,-0.04),new T.Vector2(-0.02,-0.04),
    new T.Vector2(-0.14,-0.39),new T.Vector2(0.22,0.05),new T.Vector2(0.03,0.05)
  ]))
  for(const s of [-1,1]){
    const mark=new T.Mesh(bolt,new T.MeshBasicMaterial({color:0x081528}))
    mark.position.z=s*0.44
    mark.rotation.y=s===1?0:Math.PI
    group.add(mark)
  }
  const halo=new T.Sprite(new T.SpriteMaterial({color,map:glow,depthWrite:false,blending:T.AdditiveBlending}))
  halo.scale.set(3.4,3.8,1)
  group.add(halo)
  group.traverse(object=>object.layers.enable(reflectionLayer))
  return group
}

export function nitroEffects(scene:T.Scene,track:Track) {
  const itemsLayout=track==='japan'?japanPickups:track==='caldera'?calderaPickups:track==='harbor'?harborPickups:track==='desert'?desertPickups:track==='new-york'?cityPickups:pickups
  const glow=glowMap()
  const models={yellow:canister('yellow',glow),blue:canister('blue',glow),red:canister('red',glow)}
  const ring=new T.RingGeometry(0.85,0.96,40).rotateX(-Math.PI/2)
  const items=itemsLayout.map((p,i)=>{
    const group=new T.Group()
    group.name='Nitro '+p.kind+' '+p.metres+'m'
    if(track==='japan'){
      const point=fujiPoint(p.metres,p.lane,Math.sign(p.lane))
      group.position.set(point.x,heightAt(p.metres)+.01,point.z)
      group.rotation.order='YXZ'
      group.rotation.x=pitchAt(p.metres)
    }else if(track==='desert'){
      const deck=split(p.metres)===undefined?0:p.lane>0?1:-1
      const point=roadPoint(p.metres,p.lane,deck)
      group.position.set(point.x,point.y+.015,point.z)
    }else if(track==='caldera'){
      const point=forkPoint(p.metres,p.lane,Math.sign(p.lane))
      group.position.set(point.x,elevation(p.metres)+.015,point.z)
    }else group.position.set(p.x,track==='new-york'?cityPickups[i].y:track==='harbor'?0:roadHeight(p.x,p.z),p.z)
    group.rotation.y=Math.atan2(p.tangentX,p.tangentZ)
    const marker=new T.Mesh(ring,new T.MeshBasicMaterial({color:p.color}))
    marker.position.y=0.03
    const bottle=models[p.kind].clone()
    group.add(marker,bottle)
    scene.add(group)
    return {group,bottle}
  })
  const flames=exhaustFlames(scene,glow)
  const rivalFlames:ReturnType<typeof exhaustFlames>[]=[]
  let taken=new Set<number>()
  let clock=0, intensity=0, flashUntil=0
  const meter=document.getElementById('nitro')!
  const fill=document.getElementById('nitroFill')!
  const number=document.getElementById('nitroPercent')!
  const gain=document.getElementById('nitroGain')!
  const status=document.getElementById('nitroStatus')!
  const timing=document.getElementById('boostTiming')!
  const tick=document.getElementById('boostTick')!
  const pulse=document.getElementById('boostPrompt')!
  function reset(id:string,shared?:Set<number>,rivals:string[]=[]){
    taken=shared??new Set<number>()
    for(const fire of rivalFlames)fire.hide()
    rivals.forEach((car,i)=>{
      rivalFlames[i]??=exhaustFlames(scene,glow,false)
      rivalFlames[i].reset(car)
    })
    clock=intensity=flashUntil=0
    flames.reset(id)
    meter.style.color=''
  }
  function step(run:Run,hit:ReturnType<typeof collectNitro>){
    clock+=STEP
    intensity+=((run.boosting?1:run.burstTicks?.76:0)-intensity)*(1-Math.exp(-12*STEP))
    if(hit){
      meter.style.color='#'+itemsLayout[hit.index].color.toString(16).padStart(6,'0')
      gain.textContent=hit.percent<1?'+<1%':'+'+Math.round(hit.percent)+'%'
      flashUntil=clock+1.15
    }
  }
  function hud(run:Run){
    const fraction=run.nitroTicks/NITRO_TICKS
    fill.style.transform='scaleX('+fraction+')'
    const percent=fraction===1?100:Math.min(99,Math.ceil(100*run.nitroTicks/NITRO_TICKS))
    setText(number,percent+'%')
    setHidden(timing,!run.boosting || run.boostAge>perfectEnd)
    const ready=run.boostAge>=perfectStart
    if(!timing.hidden){
      setClass(timing,ready?'ready':'')
      tick.style.left=100*run.boostAge/120+'%'
      setText(pulse,ready?'TAP N NOW':'SHOCKWAVE')
    }
    setClass(meter,run.shockTicks?'boosting wave':run.boosting?'boosting':'')
    setText(status,run.shockTicks?'SHOCKWAVE':run.boosting?'BOOST':fraction===1?'FULL':'NITRO')
    setHidden(gain,clock>=flashUntil || run.shockTicks>0)
  }
  function draw(run:Run,rig:T.Group,rear:boolean){
    for(const [i,{group,bottle}] of items.entries()){
      group.visible=!taken.has(i) && Math.hypot(group.position.x-rig.position.x,group.position.z-rig.position.z)<260
      if(!group.visible)continue
      bottle.position.y=1.29+0.13*Math.sin(clock*3+i)
      bottle.rotation.y=0.58*Math.sin(clock*2+i)
    }
    const burn=run.boosting ? Math.min(intensity,run.nitroTicks*STEP/0.14) : Math.min(intensity,run.burstTicks*STEP/.14)
    flames.draw(rig,clock,run.speed,burn,rear,run.shockTicks>0)
    return 6*intensity
  }
  function drawRival(index:number,run:Run,rig:T.Group){
    const burn=run.boosting?Math.min(1,run.nitroTicks*STEP/.14):0
    rivalFlames[index].draw(rig,clock,run.speed,burn,false)
  }
  function hideRival(index:number){rivalFlames[index].hide()}
  function soloStep(run:Run,progress:number){
    step(run,collectNitro(run,progress,taken,itemsLayout))
  }
  const markers=items.map(({group},i)=>({position:group.position,color:itemsLayout[i].color}))
  return {reset,step,hud,draw,drawRival,hideRival,soloStep,markers,get taken(){return taken}}
}
