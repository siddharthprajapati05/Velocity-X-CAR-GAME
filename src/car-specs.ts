import { MAX_KMH, NITRO_TICKS, STEP, corneringGrip, newRun, updateSpeed } from './driving.ts'
import { cylinders, forwardGears } from './engine.ts'

const gas={throttle:true,brake:false,handbrake:false,steer:0}
const brake={...gas,throttle:false,brake:true}
const hundred=100/3.6

// Run the same physics as a straight, level road without bends or pickups.
export function carSpecs(id:string){
  const run=newRun(id)
  let sprint=0
  for(let tick=1;tick<=120/STEP;tick++){
    const before=run.speed
    updateSpeed(run,gas,false)
    if(before<hundred && run.speed>=hundred)sprint=tick*STEP
    if(run.speed-before<1e-7)break
  }
  const topSpeed=Math.min(MAX_KMH,run.speed*3.6)

  run.speed=hundred
  let stoppingDistance=0
  while(run.speed>0){
    updateSpeed(run,brake,false)
    stoppingDistance+=run.speed*STEP
  }
  return {
    topSpeed,sprint,stoppingDistance,grip:corneringGrip(run)/9.80665,
    nitroSpeed:MAX_KMH,nitroSeconds:NITRO_TICKS*STEP,
    cylinders:cylinders[id],gears:forwardGears
  }
}
