import { createPath } from '../path.ts'
import { STEP,type Run } from '../driving.ts'
import type { Lap } from '../trial-route.ts'
import type { Deck } from '../nyc/route.ts'

export const splits=[250,3550]
export const tunnelStart=1730,tunnelEnd=2730,span=1000
export const ramps=[5730,6250]
export const smooth=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
export const shade=(m:number)=>smooth(Math.min(m-tunnelStart+8,tunnelEnd-m+8)/32)
export function split(m:number){return splits.find(a=>m>=a && m<a+span)}
const radii=[170,132,164,90,76,100]
const south=1520-(8000+radii.reduce((n,a)=>n+a*(2-Math.PI/2),0))/2+1875
function loop(north:number,west:number){
  return createPath([[0,north],[west,north],[west,south],[305,south],[305,-352],[0,-352]],radii)
}
// The simulation uses an unfolded centreline. Project each metre onto the
// terrain, accounting for vertical and transverse travel on curved branches.
export const desert=loop(1520,-1570)
desert.length=8000
const length=1000
type Profile=(t:number)=>[number,number]
function integrate(profile:Profile,scale:number){
  const x=new Float64Array(length+1),y=x.slice(),z=x.slice()
  for(let i=0;i<=length;i++){
    const [offset,height]=profile(i/length)
    x[i]=offset*scale
    y[i]=height
    if(i)z[i]=z[i-1]+Math.sqrt(1-(x[i]-x[i-1])**2-(y[i]-y[i-1])**2)
  }
  return {x,y,z}
}
// Equal lengths and equal longitudinal advance give both choices identical
// endpoints. Opposite straights also have matching advance to close the lap.
function fit(profile:Profile,loss:number){
  let lo=0,hi=150
  for(let i=0;i<40;i++){
    const mid=(lo+hi)/2
    if(integrate(profile,mid).z[length]>length-loss)lo=mid
    else hi=mid
  }
  return integrate(profile,lo)
}
const wave=(t:number)=>Math.sin(Math.PI*t)**2
const terrace=(t:number)=>smooth(Math.min(t,1-t)/.32)
const loss=13
const bridge=fit(t=>[wave(t)*Math.cos(2*Math.PI*t),38*terrace(t)],loss)
const gorge=fit(t=>[-Math.sin(3*Math.PI*t)*terrace(t),-13*terrace(t)],loss)
const ridge=fit(t=>[terrace(t)*(1+.15*Math.sin(4*Math.PI*t)),35*terrace(t)],loss)
const village=fit(t=>[-terrace(t),-3*terrace(t)],loss)
const hills=integrate(t=>[0,29*wave(t)+ramps.reduce((h,m)=>h+Math.max(0,2.16-Math.abs(t*1000+5480-m)*.09),0)],0)
const hillLoss=length-hills.z[length]
const tunnel=fit(t=>[wave(t),0],hillLoss)
const planar=loop(1520-loss,-1570+hillLoss)
const zones=[
  {a:splits[0],left:bridge,right:gorge,loss},
  {a:tunnelStart,left:tunnel,right:tunnel,loss:hillLoss},
  {a:splits[1],left:ridge,right:village,loss},
  {a:5480,left:hills,right:hills,loss:hillLoss}
]
const mix=(a:Float64Array,d:number)=>{const i=Math.min(999,Math.floor(d));return a[i]+(d-i)*(a[i+1]-a[i])}
export function profile(m:number,deck:Deck=0){
  let along=m
  for(const zone of zones){
    if(m<zone.a)break
    const d=m-zone.a
    if(d<=length){
      const p=deck===-1?zone.right:zone.left
      return {along:along-d+mix(p.z,d),shift:mix(p.x,d),height:mix(p.y,d)}
    }
    along-=zone.loss
  }
  return {along,shift:0,height:0}
}
export function roadPoint(m:number,side=0,deck:Deck=0){
  const {along,shift,height}=profile(m,deck)
  const p=planar.circuitPoint(along,side+shift)
  return {...p,y:height}
}
export function frame(m:number,deck:Deck=0){
  const a=roadPoint(m-.3,0,deck),b=roadPoint(m+.3,0,deck)
  const p=desert.circuitPoint(m)
  const dx=b.x-a.x,dz=b.z-a.z
  const yaw=Math.atan2(dx*p.tangentZ-dz*p.tangentX,dx*p.tangentX+dz*p.tangentZ)
  return {yaw,pitch:-Math.atan2(b.y-a.y,Math.hypot(dx,dz))}
}
export function sideOf(x:number,z:number,m:number){
  const p=desert.circuitPoint(m)
  return (x-p.x)*p.tangentZ-(z-p.z)*p.tangentX
}
export function groundStation(x:number,z:number,deck:Deck=0){
  const p=planar.projectOntoTrial(x,z)
  let m=p.meters
  for(const zone of zones){
    if(m<zone.a)break
    if(m>=zone.a+length-zone.loss){m+=zone.loss;continue}
    const table=(deck===-1?zone.right:zone.left).z
    const d=m-zone.a
    let i=Math.min(999,Math.floor(d))
    while(i<999 && table[i+1]<d)i++
    m=zone.a+i+(d-table[i])/(table[i+1]-table[i])
    break
  }
  const line=planar.circuitPoint(p.meters)
  const side=(x-line.x)*line.tangentZ-(z-line.z)*line.tangentX
  return {m,side}
}

export function constrainDesert(run:Run,lap:Lap,scrub:boolean){
  const near=desert.projectOntoTrial(run.x,run.distance)
  const m=near.meters
  const side=sideOf(run.x,run.distance,m)
  const a=split(m)
  if(a===undefined)lap.deck=0
  else if(!lap.deck)lap.deck=side>0?1:-1
  const median=a===undefined?0:1.9*smooth(Math.min(m-a,a+span-m)/18)
  const clamped=Math.min(lap.deck===-1?-median:9.45,Math.max(lap.deck===1?median:-9.45,side))
  if(clamped===side)return
  lap.barrier=true
  const p=desert.circuitPoint(m,clamped)
  run.x=p.x
  run.distance=p.z
  const sign=Math.sign(side-clamped)
  const out=sign*(p.tangentZ*Math.sin(run.heading)-p.tangentX*Math.cos(run.heading))*Math.sign(run.speed)
  if(scrub && out>0)run.speed*=Math.exp(-5*out*out*STEP)
  if(sign*run.slide>0)run.slide=0
}
export function altitude(run:Run,lap:Lap,prev:number){
  const m=lap.progress
  const y=profile(m,lap.deck).height
  if(ramps.some(r=>prev<=r && m>r) && run.speed>16){
    lap.airborne=true
    lap.verticalSpeed=run.speed*Math.max(.055,-Math.tan(frame(prev-.5).pitch))
  }
  if(lap.airborne){
    lap.verticalSpeed-=12.5*STEP
    lap.height+=lap.verticalSpeed*STEP
    if(lap.height>y){
      lap.pitch=-Math.atan2(lap.verticalSpeed,Math.max(20,run.speed))
      return
    }
    lap.airborne=false
  }
  lap.height=y
  lap.pitch=frame(m,lap.deck).pitch
}
