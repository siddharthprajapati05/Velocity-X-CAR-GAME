import { createPath } from '../path.ts'
import { STEP, type Run } from '../driving.ts'
import type { Lap } from '../trial-route.ts'

const radii=[154,116,95,86,178,132,92,74,116,110]
const north=1150,west=-1150,east=380
const cut=radii.reduce((s,r)=>s+r*(2-Math.PI/2),0)
// The two stepped blocks each add a pair of transverse streets.
const south=north-(8000+cut)/2+(east-west)+340
export const manhattan=createPath([
  [0,north],[west,north],[west,-240],[west+340,-240],[west+340,-620],
  [west,-620],[west,south],[east,south],[east,-490],[0,-490]
],radii)

export const forks=[350,2500,5400]
export const span=600
export const tunnels=[[1440,1820],[6650,7000]]
export type Deck=-1|0|1
const smooth=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function forkAt(m:number) {
  return forks.find(start=>m>=start && m<=start+span)
}
export function cover(m:number,deck:Deck) {
  for(const [a,b] of tunnels)if(m>a-10 && m<b+10)return smooth((Math.min(m-a,b-m)+10)/26)
  const start=forkAt(m)
  return start!==undefined && deck===-1 ? 0.66*smooth((100-Math.abs(m-start-300))/60) : 0
}
// Each bridge rises in the left half of the avenue, then sweeps across
// the lower carriageway once there is clearance for the tallest camera.
export function bridge(d:number) {
  const end=Math.min(d,span-d)
  const shift=-11.6*smooth((end-124)/124)
  const base=12*smooth(end/162)
  const ramp=Math.max(0,Math.min((d-298)*.07,(330-d)*.09))
  return {shift,base,ramp,y:base+ramp}
}
// The simulation carries the change in lane centre through each crossover.
// Rotate the model and chase camera into that same tangent.
export function deckYaw(lap:Lap){
  if(lap.deck!==1)return 0
  const m=manhattan.lapMeters(lap.progress)
  const a=forkAt(m)
  return a===undefined?0:Math.atan((bridge(m-a+1).shift-bridge(m-a-1).shift)/2)
}
export function ground(m:number,deck:Deck) {
  const a=forkAt(manhattan.lapMeters(m))
  return deck===1 && a!==undefined ? bridge(manhattan.lapMeters(m)-a).y : 0
}
export function laneCenter(m:number,deck:Deck) {
  const start=forkAt(m)
  if(!deck || start===undefined)return 0
  return deck===1 ? 5.8+bridge(m-start).shift : -5.8
}
export function followFork(run:Run,lap:Lap,moving:boolean,scrub:boolean) {
  const near=manhattan.projectOntoTrial(run.x,run.distance)
  const m=near.meters
  const {tangentX:tx,tangentZ:tz}=manhattan.circuitPoint(m)
  const side=(run.x-near.x)*tz-(run.distance-near.z)*tx
  const a=forkAt(m)
  let target=side,limit=9.3,center=0
  if(a===undefined)lap.deck=0
  else {
    if(!lap.deck)lap.deck=side>0?1:-1
    const d=m-a
    center=laneCenter(m,lap.deck)
    limit=3.65
    if(moving && lap.deck===1) {
      // Carry the lane offset through the overpass bends. Charge the
      // extra length of the climb and crossover against forward motion.
      const before=bridge(manhattan.lapMeters(lap.progress)-a),now=bridge(d)
      target+=now.shift-before.shift
      const step=m-manhattan.lapMeters(lap.progress)
      if(Math.abs(step)>1e-6) {
        const loss=step*(1-Math.abs(step)/Math.hypot(step,now.shift-before.shift,now.base-before.base))
        run.x-=tx*loss
        run.distance-=tz*loss
      }
    }
    // Taper the median to a point at both mouths.
    const margin=2.15*(1-smooth(Math.min(d,span-d)/14))
    center-=lap.deck*margin/2
    limit+=margin/2
  }
  // The right-hand curb lane carries non-racing traffic at street level.
  const min=lap.deck===1 ? center-limit : Math.max(-7.54,center-limit)
  const bounded=Math.max(min,Math.min(center+limit,target))
  run.x+=(bounded-side)*tz
  run.distance-=(bounded-side)*tx
  if(bounded!==target){
    lap.barrier=true
    const out=Math.sign(target-bounded)
    const speed=out*(tz*Math.sin(run.heading)-tx*Math.cos(run.heading))*Math.sign(run.speed)
    if(scrub && speed>0)run.speed*=Math.exp(-5*speed*speed*STEP)
    if(out*run.slide>0)run.slide=0
  }
}

export function updateAltitude(run:Run,lap:Lap,previous:number) {
  const m=manhattan.lapMeters(lap.progress),a=forkAt(m)
  const floor=ground(m,lap.deck)
  if(lap.deck===1 && a!==undefined && manhattan.lapMeters(previous)<=a+316 && m>a+316) {
    lap.airborne=true
    lap.verticalSpeed=run.speed*0.07
    lap.height=13.26
  }
  if(lap.airborne){
    lap.verticalSpeed-=13*STEP
    lap.height+=lap.verticalSpeed*STEP
    if(lap.height>floor){
      lap.pitch=-Math.atan2(lap.verticalSpeed,Math.max(30,Math.abs(run.speed)))
      return
    }
    lap.airborne=false
  }
  lap.height=floor
  lap.pitch=lap.deck===1 && a!==undefined && m>=a+298 && m<=a+316 ?
    -Math.atan(0.07) : -Math.atan((ground(m+0.5,lap.deck)-ground(m-0.5,lap.deck)))
}
