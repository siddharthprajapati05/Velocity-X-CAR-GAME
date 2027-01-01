import { actionStep, award, breakProps, newActions, padStep, rotationProgress } from './actions.ts'
import { advanceImpact, landingImpact, railImpact, wreckTicks } from './impact.ts'
import { harbor } from './harbor/route.ts'
import { japan, crossingAt, heightAt, pitchAt } from './japan/route.ts'
import { advanceCaldera,advanceGlass,caldera,forkAt,freshGlass } from './caldera/route.ts'
import { altitude, constrainDesert, desert } from './desert/route.ts'
import { scoreRush, type Rush } from './rush.ts'
import { createPath, type Path } from './path.ts'
import { advanceTraffic, newTraffic, trafficContact } from './nyc/traffic.ts'
import { manhattan, laneCenter, followFork, updateAltitude, type Deck } from './nyc/route.ts'
import { STEP, driftIntensity, updateDrift, updateSpeed, type Input, type Run } from './driving.ts'

export const TRIAL_LENGTH=6000
export const TRIAL_START_Z=-4
const roadLimit=11.55

// The return leg swings east after the reservoir. A quarter circle
// replaces two straight lengths of radius r with an arc of length πr/2.
const radii=[130,96,112,140,100,155,120,105,132,96]
const width=850, top=360, inset=440, elbow=-1100, east=315
const cut=radii.reduce((sum,r)=>sum+r*(2-Math.PI/2),0)
export const BRIDGE_Z=top-((TRIAL_LENGTH+cut)/2-width-east)
export const BRIDGE_CENTER_X=-width/2
export const BRIDGE_HALF_LENGTH=80
export const BRIDGE_HEIGHT=4.8
const corners=[[0,top],[-inset,top],[-inset,elbow],[-width,elbow],[-width,BRIDGE_Z],[0,BRIDGE_Z],
  [0,-1160],[east,-1160],[east,-515],[0,-515]]

export const alpine=createPath(corners,radii)
export const {circuitPoint,projectOntoTrial,assistedSpeed}=alpine
export const FIRST_BEND=alpine.bends[0]

// Place both portals on the straight between bends two and three.
export const TUNNEL_START=940
export const TUNNEL_LENGTH=1000
export const {x:TUNNEL_X,z:TUNNEL_ENTRY_Z}=circuitPoint(TUNNEL_START)
export const TUNNEL_EXIT_Z=TUNNEL_ENTRY_Z-TUNNEL_LENGTH

export function roadHeight(x:number,z:number) {
  if (Math.abs(z-BRIDGE_Z)>15) return 0
  const t=Math.max(0,Math.min(1,(BRIDGE_HALF_LENGTH-Math.abs(x-BRIDGE_CENTER_X))/48))
  return BRIDGE_HEIGHT*t*t*(3-2*t)
}

export function newTrialRun(progress=TRIAL_START_Z,path:Path=alpine,traffic=path===manhattan?newTraffic():undefined,glass=path===caldera?freshGlass():undefined) {
  return {progress,path,glass,actions:newActions(path),loops:0,traffic,barrier:false,rush:undefined as Rush|undefined,deck:0 as Deck,height:0,pitch:0,verticalSpeed:0,rollRate:0,airborne:false}
}
export type Lap=ReturnType<typeof newTrialRun>

export function advanceTrial(run: Run, trialRun: ReturnType<typeof newTrialRun>, input: Input) {
  const previous = moveTrial(run,trialRun,input)
  if(trialRun.traffic && (run.started || run.speed!==0)){
    advanceTraffic(trialRun.traffic,[{run,lap:trialRun}])
    if(trafficContact(run,trialRun))constrainToTrack(run,false,trialRun)
  }
  finishTrialStep(run,trialRun,previous)
  if(trialRun.glass){
    advanceGlass(trialRun.glass,[{run}],[previous])
    if(trialRun.glass.age===0 && trialRun.glass.breaker===run)award(run,trialRun,'Glass gate',3)
  }
}

// Race contacts are resolved after every car moves but before timing the step.
export function moveTrial(run: Run, trialRun: ReturnType<typeof newTrialRun>, input: Input, finishRunout = 0) {
  const {path:{length,assistedSpeed,cornerRate}}=trialRun
  trialRun.barrier=false
  const before = run.speed
  const oldX = run.x
  const oldZ = run.distance
  advanceImpact(run)
  if(run.crash){
    // Keep the translational velocity independent of the tumbling chassis.
    const sin=Math.sin(run.heading), cos=Math.cos(run.heading)
    run.x+=(sin*run.speed+cos*run.slide)*STEP
    run.distance+=(cos*run.speed-sin*run.slide)*STEP
    constrainToTrack(run,false,trialRun,true)
    return {before,oldX,oldZ}
  }
  const previousSlip=run.driftAngle
  const drifting=updateDrift(run,input)
  // Sample before updateSpeed spends the final tick of nitro.
  const limit = assistedSpeed(trialRun.progress,run)
  if (run.result && trialRun.progress < length + finishRunout) {
    // Clear the timing line before parking on the straight after a race.
    run.speed = Math.max(Math.min(before,10),before-3.2*STEP)
  } else {
    updateSpeed(run, input, drifting)
  }
  if (!run.result && run.speed > limit) {
    run.speed = Math.min(run.speed, Math.max(limit, before - run.braking*0.8*STEP))
  }
  // Include computer drivers, corner assist and the automatic finish stop.
  run.brakingNow=(input.brake && run.speed>=0) || input.handbrake ||
    (before>0 && run.speed<before-4*STEP) || (before<0 && input.throttle)
  // Steering controls rotation speed, so a sustained press drives an arc.
  const command = run.result ? 0 : input.steer
  const response = command === 0 ? 29 : 23
  run.steer += (command - run.steer) * (1 - Math.exp(-response * STEP))
  const speed = Math.abs(run.speed)
  const grip = Math.min(1, speed / 6)
  // Give tighter turns at cornering speeds while tapering the response on straights.
  const turnRate = run.steer * grip * (0.85 + 0.15 * run.handling) * 2.02 / Math.hypot(1, speed / 17)
  const freeRate=drifting ? run.steer*Math.min(1.35,speed/60) : turnRate*Math.sign(run.speed)
  const targetYawRate=cornerRate(run,trialRun.progress,freeRate)
  run.yawRate += (targetYawRate - run.yawRate) * (1 - Math.exp(-26 * STEP))
  run.yaw += run.yawRate*STEP + run.driftAngle-previousSlip
  const traction = 22-12*driftIntensity(run)
  run.heading += (run.yaw-run.driftAngle-run.heading)*(1-Math.exp(-traction*STEP))
  const lean = 0.025 * Math.tanh(run.speed * run.yawRate / 18)
  if(!trialRun.airborne)run.roll += (lean - run.roll) * (1 - Math.exp(-13 * STEP))
  else run.roll+=trialRun.rollRate*STEP
  const sin = Math.sin(run.heading), cos = Math.cos(run.heading)
  run.x += (sin*run.speed + cos*run.slide)*STEP
  run.distance += (cos*run.speed - sin*run.slide)*STEP
  // Tyre grip settles a sideways impact without steering the chase camera.
  run.slide *= Math.exp(-5*STEP)
  const x=run.x,z=run.distance,approach=run.speed,slide=run.slide
  constrainToTrack(run,true,trialRun,true)
  if(trialRun.barrier && !run.rival){
    // Use the local road normal even on an inside divider or a shifting deck.
    const p=trialRun.path.circuitPoint(trialRun.progress)
    const sign=Math.sign((x-run.x)*p.tangentZ-(z-run.distance)*p.tangentX)
    const normal={nx:sign*p.tangentZ,nz:-sign*p.tangentX}
    const closing=railImpact(run,normal,approach,slide)
    if(trialRun.airborne && !run.protection && closing>6){
      trialRun.rollRate=sign*Math.min(6,closing*.34)
    }
  }
  return {before,oldX,oldZ}
}

// As in Desert Mirage, steering stays in road coordinates. Pick a side
// at the nose of the divider and release it when exiting either end.
function followDividedRoad(run:Run,lap:Lap,scrub:boolean){
  const near=lap.path.projectOntoTrial(run.x,run.distance)
  const m=near.meters,f=lap.path===japan?crossingAt(m):forkAt(m)
  const {tangentX:tx,tangentZ:tz}=lap.path.circuitPoint(m)
  const side=(run.x-near.x)*tz-(run.distance-near.z)*tx
  if(!f)lap.deck=0
  else if(!lap.deck)lap.deck=side>0?1:-1
  const t=f?Math.min(1,(m-f.start)/16,(f.end-m)/16):0
  const inner=2.25*t*t*(3-2*t)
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
export function constrainToTrack(run: Run, scrub = false, lap?:Lap, moving=false) {
  if(lap?.path===caldera || lap?.path===japan)return followDividedRoad(run,lap,scrub)
  if(lap?.path===desert)return constrainDesert(run,lap,scrub)
  if(lap?.path===manhattan) {
    followFork(run,lap,moving,scrub)
    return
  }
  const nearest = (lap?.path??alpine).projectOntoTrial(run.x, run.distance)
  const fromRoad = Math.sqrt(nearest.distanceSquared)
  if (fromRoad > roadLimit - 2.25) {
    if(lap)lap.barrier=true
    const nx = (run.x-nearest.x)/fromRoad, nz = (run.distance-nearest.z)/fromRoad
    run.x = nearest.x + nx*(roadLimit-2.25)
    run.distance = nearest.z + nz*(roadLimit-2.25)
    // A shove into a rail should not repeatedly apply the driving penalty.
    const outward=(nx*Math.sin(run.heading)+nz*Math.cos(run.heading))*Math.sign(run.speed)
    if (scrub && outward>0) {
      run.speed *= Math.exp(-5*outward*outward*STEP)
    }
    if ((nx*Math.cos(run.heading)-nz*Math.sin(run.heading))*run.slide>0) run.slide=0
  }
}

export function finishTrialStep(run: Run, trialRun: ReturnType<typeof newTrialRun>, previous: ReturnType<typeof moveTrial>, looping=false) {
  const {path:{length,lapMeters,projectOntoTrial}}=trialRun
  const {before,oldX,oldZ} = previous
  const nearest = projectOntoTrial(run.x,run.distance)
  run.acceleration += ((run.speed - before) / STEP - run.acceleration) * (1 - Math.exp(-9 * STEP))
  run.wheelTravel += (run.x-oldX)*Math.sin(run.heading)+(run.distance-oldZ)*Math.cos(run.heading)

  const localProgress = lapMeters(trialRun.progress)
  let delta = nearest.meters - localProgress
  if (delta < -length / 2) delta += length
  if (delta > length / 2) delta -= length
  const previousProgress = trialRun.progress
  trialRun.progress += delta
  const wasAirborne=trialRun.airborne, fallSpeed=-trialRun.verticalSpeed
  const oldHeight=trialRun.height
  if(trialRun.actions.padFlight)trialRun.airborne=false
  if(trialRun.path===alpine || trialRun.path===harbor){
    trialRun.height=trialRun.pitch=0
  }
  if(trialRun.path===japan){
    trialRun.height=heightAt(trialRun.progress)
    trialRun.pitch=pitchAt(trialRun.progress)
  }else if(trialRun.path===caldera)advanceCaldera(run,trialRun,previousProgress)
  else if(trialRun.path===desert)altitude(run,trialRun,previousProgress)
  else if(trialRun.path===manhattan)updateAltitude(run,trialRun,previousProgress)
  padStep(run,trialRun,previousProgress,oldHeight)
  if(wasAirborne && !trialRun.airborne){
    const {trick,rotation,sign}=trialRun.actions
    if(trick==='Barrel roll' && rotation<1)run.roll+=sign*2*Math.PI*rotationProgress(rotation)
    const gradeSpeed=trialRun.path===japan?(heightAt(trialRun.progress)-heightAt(previousProgress))/STEP:0
    landingImpact(run,fallSpeed+gradeSpeed)
    trialRun.rollRate=0
    run.roll=0
  }
  if(!run.rival)actionStep(run,trialRun,wasAirborne,delta)
  breakProps(run,trialRun)
  if(run.crash && run.crash.ticks>=(run.crash.kind==='wreck'?wreckTicks:Math.round(1.65/STEP))){
    recover(run,trialRun)
  }
  if (run.result) return
  let base=0
  if (delta>0 && nearest.distanceSquared<(roadLimit-2.3)**2) {
    const travelled=Math.hypot(run.x-oldX,run.distance-oldZ)
    base=10*driftIntensity(run)*Math.min(delta,travelled)
  }
  if(trialRun.rush){
    scoreRush(trialRun.rush,trialRun.airborne?0:base,trialRun.barrier || !!run.crash)
    run.driftScore=trialRun.rush.score
  }else run.driftScore+=base
  if (run.speed !== 0) run.started = true
  if (!run.started) return
  if(looping){
    // Keep the local road coordinate for forks and scenery and count full
    // laps separately. Allow negative metres on the starting grid.
    if(trialRun.progress>=length){
      trialRun.progress-=length
      trialRun.loops++
    }else if(trialRun.progress< -20){
      trialRun.progress+=length
      trialRun.loops--
    }
    run.elapsed+=STEP
  }else if (trialRun.progress >= length && delta > 0) {
    run.elapsed += STEP * (length - previousProgress) / delta
    run.boosting=false
    run.shockTicks=0
    run.result = {time: run.elapsed, kmh: run.speed * 3.6}
  } else {
    run.elapsed += STEP
  }
}

// Preserve the projected station, lap and chosen branch. Move only as far
// across the carriageway as needed for clearance from the rail or divider.
export function recoveryPoint(run:Run,lap:Lap){
  const {path,deck,progress}=lap
  const p=path.circuitPoint(progress)
  const center=path===manhattan?laneCenter(path.lapMeters(progress),deck):deck*5.8
  const side=(run.x-p.x)*p.tangentZ-(run.distance-p.z)*p.tangentX
  const width=deck?2.1:6.4
  return path.circuitPoint(progress,center+Math.max(-width,Math.min(width,side-center)))
}

function recover(run:Run,lap:Lap){
  const p=recoveryPoint(run,lap)
  const yaw=Math.atan2(p.tangentX,p.tangentZ)
  Object.assign(run,{x:p.x,distance:p.z,heading:yaw,yaw,slide:0,speed:0,acceleration:0,
    steer:0,yawRate:0,roll:0,driftAngle:0,reverseDelay:0,brakingNow:false,boosting:false,
    crash:undefined,impact:undefined,protection:Math.round(1.5/STEP)})
  lap.airborne=lap.barrier=lap.actions.padFlight=false
  lap.actions.padLift=0
  if(lap.path===alpine || lap.path===harbor)lap.height=lap.pitch=0
  lap.rollRate=lap.verticalSpeed=0
  if(lap.path===desert)altitude(run,lap,lap.progress)
  if(lap.path===caldera)advanceCaldera(run,lap,lap.progress)
  if(lap.path===manhattan)updateAltitude(run,lap,lap.progress)
}
