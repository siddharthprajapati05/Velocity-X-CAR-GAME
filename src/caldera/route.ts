import {createPath} from '../path.ts'
import {HALF_CAR,STEP,type Run} from '../driving.ts'
import type {Lap} from '../trial-route.ts'

const radii=[165,140,113,142,182,166,110,120]
const cut=radii.reduce((sum,r)=>sum+r*(2-Math.PI/2),0)
const south=2270+1450-(10000+cut)/2
export const caldera=createPath([
  [0,1450],[-1280,1450],[-1280,200],[-1850,200],
  [-1850,south],[420,south],[420,-540],[0,-540]
],radii)
caldera.length=10000
export const gate=550,exit=1180
export const launches=[240,1930,3150,4940,6550,7440,8590]
export const bridges=[[1560,2490,23],[4490,5800,35],[6160,8000,26]]
export const slope=.14
export const smooth=(x:number)=>x<0?0:x>1?1:x*x*(3-2*x)
// Both halves use the same race station and height. Spread them out on
// straight sections only, with level lateral travel at jump and touchdown.
export const forks=[
  {start:1600,end:2420,spread:34,ease:220},
  {start:2820,end:3640,spread:38,ease:220},
  {start:4580,end:5700,spread:48,ease:260},
  {start:6260,end:7940,spread:44,ease:240}
]
export const forkAt=(m:number)=>forks.find(f=>m>=f.start && m<f.end)
export function separation(m:number){
  const f=forkAt(m)
  return f?f.spread*smooth(Math.min(m-f.start,f.end-m)/f.ease):0
}
export function forkYaw(m:number,deck:number){
  return deck?Math.atan(deck*(separation(m+.5)-separation(m-.5))):0
}
export function forkPoint(m:number,side:number,deck:number){
  return caldera.circuitPoint(m,side+deck*separation(m))
}

// As in Desert Mirage, steering stays in road coordinates. Pick a side
// at the nose of the divider and release it when exiting either end.
export function followCalderaFork(run:Run,lap:Lap,scrub:boolean){
  const near=caldera.projectOntoTrial(run.x,run.distance)
  const m=near.meters,f=forkAt(m)
  const {tangentX:tx,tangentZ:tz}=caldera.circuitPoint(m)
  const side=(run.x-near.x)*tz-(run.distance-near.z)*tx
  if(!f)lap.deck=0
  else if(!lap.deck)lap.deck=side>0?1:-1
  const inner=f?2.25*smooth(Math.min(m-f.start,f.end-m)/16):0
  const bounded=Math.max(lap.deck===1?inner:-9.3,Math.min(lap.deck===-1?-inner:9.3,side))
  if(bounded===side)return
  lap.barrier=true
  run.x+=(bounded-side)*tz
  run.distance-=(bounded-side)*tx
  const sign=Math.sign(side-bounded)
  const out=sign*(tz*Math.sin(run.heading)-tx*Math.cos(run.heading))*Math.sign(run.speed)
  if(scrub && out>0)run.speed*=Math.exp(-5*out*out*STEP)
  if(sign*run.slide>0)run.slide=0
}
export const cover=(m:number)=>smooth(Math.min(m-gate,exit-m)/24)
export function elevation(m:number){
  let y=0
  for(const [a,b,h] of bridges){
    if(m>a && m<b)y=h*smooth(Math.min(m-a,b-m)/305)
  }
  for(const lip of launches){
    const d=m-lip
    if(Math.abs(d)<26)y+=slope*(26-Math.abs(d))
  }
  return y
}
export const groundAt=(x:number,z:number)=>elevation(caldera.projectOntoTrial(x,z).meters)
export const freshGlass=()=>({age:-1,side:0,speed:0,breaker:undefined as Run|undefined})

// Resolve one pane per physics tick after all car contacts. The gate spans
// the starting straight at z=550. Interpolate to avoid favouring grid order.
export function advanceGlass(glass:ReturnType<typeof freshGlass>,field:readonly {run:Run}[],prior:readonly {oldX:number,oldZ:number}[]){
  if(glass.age>=0){
    glass.age+=STEP
    return
  }
  let first=Infinity
  const line=gate-HALF_CAR
  for(let i=0;i<field.length;i++){
    const {run}=field[i],{oldX,oldZ}=prior[i]
    if(oldZ>=line || run.distance<line)continue
    const fraction=(line-oldZ)/(run.distance-oldZ)
    const side=oldX+(run.x-oldX)*fraction
    if(Math.abs(side)>11.55 || fraction>=first)continue
    first=fraction
    glass.side=side
    glass.breaker=run
  }
  const car=glass.breaker
  if(!car)return
  glass.age=0
  glass.speed=car.speed
  car.speed=Math.max(0,car.speed-5/3.6)
}

export function advanceCaldera(run:Run,lap:Lap,previous:number){
  const m=lap.progress
  const floor=elevation(m)
  const lip=launches.find(a=>previous<a && m>=a)
  if(lip!==undefined && run.speed>16 && !lap.airborne){
    lap.height=elevation(lip)
    lap.airborne=true
    lap.verticalSpeed=run.speed*slope
  }
  if(lap.airborne){
    lap.verticalSpeed-=14*STEP
    lap.height+=lap.verticalSpeed*STEP
    if(lap.height>floor){
      lap.pitch=-Math.atan2(lap.verticalSpeed,Math.max(32,Math.abs(run.speed)))
      return
    }
    lap.airborne=false
    lap.verticalSpeed=0
  }
  lap.height=floor
  const angle=-Math.atan(elevation(m+.5)-elevation(m-.5))
  lap.pitch+=(angle-lap.pitch)*(1-Math.exp(-21*STEP))
}
