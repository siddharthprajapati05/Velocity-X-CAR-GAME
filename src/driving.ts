import type { Crash, Impact } from './impact.ts'
// Distances are metres, speed is signed m/s, angles are radians.
// The circuit uses +Z as the starting direction.
export const HALF_CAR = 2.2
export function lengthScale(id?:string) {
  if (id==='porsche-911-gt3-rs') return 1.2
  if (id==='audi-r8') return 1.15
  if (id==='bmw-m3') return 1.155
  if (id==='ford-mustang' || id==='nissan-gt-r-r35') return 1.05
  if (id==='bugatti-chiron') return 1.03
  return 1
}
export const STEP = 1 / 120
export const MAX_KMH = 350
// Integer physics ticks keep charge and burn time exact across frame rates.
export const NITRO_TICKS = Math.round(6 / STEP)

// Arcade launch acceleration, braking and steering response. These are tuning
// values for a standing start, not manufacturer performance figures.
const profiles: Record<string, [number, number, number]> = {
  'lamborghini-aventador': [10.1, 14.0, 1.04],
  'bugatti-chiron': [11.6, 13.6, 0.91],
  'mclaren-p1': [10.6, 14.3, 1.09],
  'ferrari-laferrari': [10.5, 14.6, 1.08],
  'porsche-911-gt3-rs': [9.4, 15.4, 1.15],
  'nissan-gt-r-r35': [9.8, 13.7, 0.99],
  'bmw-m3': [8.2, 13.5, 1.01],
  'koenigsegg-jesko': [11.1, 14.2, 0.98],
  'toyota-supra': [6.1, 12.1, 1.06],
  'ford-mustang': [7.1, 12.4, 0.95],
  'audi-r8': [8.9, 13.8, 1.02],
  'pagani-huayra': [10, 13.9, 1.01]
}

export interface Input {
  throttle: boolean
  brake: boolean
  steer: number
  handbrake: boolean
}

export function newRun(id:string) {
  const [power, braking, handling] = profiles[id]
  return {
    crash:undefined as Crash|undefined, impact:undefined as Impact|undefined,
    protection:0, knockdownLock:0, rival:false,
    power, braking, handling, halfLength:HALF_CAR*lengthScale(id),
    speed:0, slide:0, x:0, distance:0, acceleration:0, wheelTravel:0,
    steer:0, yaw:0, yawRate:0, heading:0, roll:0,
    driftAngle:0, driftScore:0,
    nitroTicks:0, boosting:false, boostAge:0, shockTicks:0, burstTicks:0, brakingNow:false, reverseDelay:0,
    elapsed:0, started:false, result:null as null | {time:number, kmh:number}
  }
}

export type Run = ReturnType<typeof newRun>

// Lateral acceleration used by the automatic corner speed limit, in m/s².
export function corneringGrip(run:Run) {
  return 15.6*run.handling
}

export function frontWheelAngle(run:Run) {
  const steer=run.steer * 0.48 / Math.hypot(1, run.speed / 14.5)
  // Countersteer into the slide as the rear tyres break loose.
  return Math.max(-0.48,Math.min(0.48,steer-1.22*run.driftAngle))
}

export function driftIntensity(run:Run) {
  if (run.result || run.speed<5.5) return 0
  return Math.min(1,Math.max(0,(Math.abs(run.driftAngle)-0.08)/0.36))
}

export function updateDrift(run:Run,input:Input) {
  const angle=run.driftAngle
  const moving=run.speed>=(Math.abs(angle)>0.08 ? 5.5 : 30/3.6)
  const drifting=!run.result && moving && input.handbrake && !input.brake && input.steer!==0
  const target=drifting ? input.steer*Math.min(0.46,run.speed*0.033) : 0
  // Limit the rate of rotation when flicking from one side to the other.
  const delta=(target-angle)*(1-Math.exp(-STEP*(drifting?8:10)))
  run.driftAngle=angle+Math.max(-2.6*STEP,Math.min(2.6*STEP,delta))
  if (!drifting && Math.abs(run.driftAngle)<0.0001) run.driftAngle=0
  return drifting
}

function slow(speed:number, amount:number) {
  const remaining=Math.abs(speed)-amount
  return remaining>0 ? Math.sign(speed)*remaining : 0
}

export const perfectStart=36, perfectEnd=84, shockDuration=192

export function activateNitro(run:Run) {
  if(!run.boosting && !run.crash && run.started && !run.result && run.speed>=0 && run.nitroTicks>0){
    run.boosting=true
    run.boostAge=0
  }
}

// Only a fresh key press can hit the timing window. AI throttle requests
// and keyboard auto-repeat must never promote an ordinary boost.
export function tapNitro(run:Run){
  if(!run.boosting){activateNitro(run);return}
  if(run.crash || run.result || run.shockTicks || run.boostAge>perfectEnd)return
  if(run.boostAge>=perfectStart)run.shockTicks=shockDuration
  run.boostAge=perfectEnd+1
}

export function updateSpeed(run:Run, input:Input, drifting:boolean) {
  const dt = STEP
  const before = run.speed
  if(input.brake || input.handbrake || run.result || before<0) run.boosting=false
  if(!run.boosting)run.shockTicks=0
  if(!input.brake)run.reverseDelay=0
  if (run.result) {
    // Bring the car to a stop after the finish.
    run.speed = slow(before, 25*dt)
  } else if (drifting) {
    // Throttle sustains wheelspin through a corner. Lifting bleeds speed gently.
    const drive=input.throttle ? run.power*0.48/(1+(before/55)**2) : 0
    run.speed=before+(drive-1.2-0.00055*before*before)*dt
  } else if ((input.handbrake && (!input.throttle || before<=0)) || (input.throttle && input.brake)) {
    run.speed = slow(before, 17*dt)
  } else if (input.brake) {
    // Give the pedal more bite at speed. Hold at zero briefly before a
    // continuous brake press becomes reverse. A fresh press reverses at once.
    if(before>0){
      run.speed=slow(before,run.braking*(1+0.2*Math.min(before/45,1))*dt)
      if(run.speed===0)run.reverseDelay=0.18
    }else if(run.reverseDelay>0)run.reverseDelay=Math.max(0,run.reverseDelay-dt)
    else run.speed=Math.max(-9,before-5*dt)
  } else if (input.throttle || run.boosting) {
    const drive = run.power / (1 + (before/46)**2)
    const boost=run.shockTicks?28:run.boosting?11.5:run.burstTicks?9:0
    if(run.burstTicks)run.burstTicks--
    run.speed = before < 0 ? slow(before,run.braking*dt) : before + (drive + boost - 0.0005*before*before)*dt
    if(run.boosting){
      run.boostAge++
      run.nitroTicks=Math.max(0,run.nitroTicks-(run.shockTicks?2:1))
      if(run.shockTicks)run.shockTicks--
      if(!run.nitroTicks){run.boosting=false;run.shockTicks=0}
    }
  } else {
    run.speed = slow(before, (1.1 + 0.0014*before*before)*dt)
  }
}

// Test the longitudinal and lateral axes of both oriented car bodies.
// The shallowest overlap gives the direction from the first car to the second.
type Body=Pick<Run,'x'|'distance'|'yaw'|'halfLength'>
export function contact(a:Body,b:Body) {
  const dx=b.x-a.x, dz=b.distance-a.distance
  const la=a.halfLength, lb=b.halfLength
  // Bound the sum of both corner radii without taking square roots.
  if (dx*dx+dz*dz>=2*(la*la+lb*lb+2)) return
  const ax=Math.sin(a.yaw), az=Math.cos(a.yaw)
  const bx=Math.sin(b.yaw), bz=Math.cos(b.yaw)
  const cosine=Math.abs(ax*bx+az*bz)
  const sine=Math.abs(ax*bz-az*bx)
  let depth=Infinity, nx=0, nz=0
  for (const [x,z,span] of [
    [ax,az,la+lb*cosine+sine],[az,-ax,1+cosine+lb*sine],
    [bx,bz,lb+la*cosine+sine],[bz,-bx,1+cosine+la*sine]
  ]) {
    const distance=dx*x+dz*z
    const overlap=span-Math.abs(distance)
    if (overlap<=0) return
    if (overlap<depth) {
      depth=overlap
      const sign=distance<0?-1:1
      nx=x*sign
      nz=z*sign
    }
  }
  return {depth,nx,nz}
}

// Exchange velocity only along the contact normal, preserving forward
// momentum on side swipes. Lighter traffic takes more of a bumper hit.
type Motion=Pick<Run,'speed'|'slide'>
export function bounce(a:Motion,headingA:number,b:Motion,headingB:number,
  hit:{nx:number,nz:number},bumperShare=0.5) {
  const {nx,nz}=hit
  const aForward=nx*Math.sin(headingA)+nz*Math.cos(headingA)
  const aSide=nx*Math.cos(headingA)-nz*Math.sin(headingA)
  const bForward=nx*Math.sin(headingB)+nz*Math.cos(headingB)
  const bSide=nx*Math.cos(headingB)-nz*Math.sin(headingB)
  const closing=a.speed*aForward+a.slide*aSide-b.speed*bForward-b.slide*bSide
  if(closing<=0)return 0
  const sideways=Math.abs(aSide*bSide)
  const restitution=closing<0.4?0:0.28+0.48*sideways
  const impulse=closing*(1+restitution)
  const share=bumperShare+(0.5-bumperShare)*sideways
  a.speed-=impulse*share*aForward
  a.slide-=impulse*share*aSide
  b.speed+=impulse*(1-share)*bForward
  b.slide+=impulse*(1-share)*bSide
  return closing
}

