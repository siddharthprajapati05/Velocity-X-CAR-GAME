import { japan, heightAt, pitchAt } from './japan/route.ts'
import { advanceCaldera,advanceGlass,caldera,followCalderaFork,freshGlass } from './caldera/route.ts'
import { altitude, constrainDesert, desert } from './desert/route.ts'
import { scoreRush, type Rush } from './rush.ts'
import { createPath, type Path } from './path.ts'
import { advanceTraffic, newTraffic, trafficContact } from './nyc/traffic.ts'
import { manhattan, followFork, updateAltitude, type Deck } from './nyc/route.ts'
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
  return {progress,path,glass,loops:0,traffic,barrier:false,rush:undefined as Rush|undefined,deck:0 as Deck,height:0,pitch:0,verticalSpeed:0,airborne:false}
}
export type Lap=ReturnType<typeof newTrialRun>

export function advanceTrial(run: Run, trialRun: ReturnType<typeof newTrialRun>, input: Input) {
  const previous = moveTrial(run,trialRun,input)
  if(trialRun.traffic && (run.started || run.speed!==0)){
    advanceTraffic(trialRun.traffic,[{run,lap:trialRun}])
    if(trafficContact(run,trialRun))constrainToTrack(run,false,trialRun)
  }
  finishTrialStep(run,trialRun,previous)
  if(trialRun.glass)advanceGlass(trialRun.glass,[{run}],[previous])
}

// Race contacts are resolved after every car moves but before timing the step.
export function moveTrial(run: Run, trialRun: ReturnType<typeof newTrialRun>, input: Input, finishRunout = 0) {
  const {path:{length,assistedSpeed,cornerRate}}=trialRun
  trialRun.barrier=false
  const before = run.speed
  const oldX = run.x
  const oldZ = run.distance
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
  run.roll += (lean - run.roll) * (1 - Math.exp(-13 * STEP))
  const sin = Math.sin(run.heading), cos = Math.cos(run.heading)
  run.x += (sin*run.speed + cos*run.slide)*STEP
  run.distance += (cos*run.speed - sin*run.slide)*STEP
  // Tyre grip settles a sideways impact without steering the chase camera.
  run.slide *= Math.exp(-5*STEP)
  constrainToTrack(run,true,trialRun,true)
  return {before,oldX,oldZ}
}

export function constrainToTrack(run: Run, scrub = false, lap?:Lap, moving=false) {
  if(lap?.path===caldera)return followCalderaFork(run,lap,scrub)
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
  if(trialRun.path===japan){
    trialRun.height=heightAt(trialRun.progress)
    trialRun.pitch=pitchAt(trialRun.progress)
  }else if(trialRun.path===caldera)advanceCaldera(run,trialRun,previousProgress)
  else if(trialRun.path===desert)altitude(run,trialRun,previousProgress)
  else if(trialRun.path===manhattan)updateAltitude(run,trialRun,previousProgress)
  if (run.result) return
  let base=0
  if (delta>0 && nearest.distanceSquared<(roadLimit-2.3)**2) {
    const travelled=Math.hypot(run.x-oldX,run.distance-oldZ)
    base=10*driftIntensity(run)*Math.min(delta,travelled)
  }
  if(trialRun.rush){
    scoreRush(trialRun.rush,trialRun.airborne?0:base,trialRun.barrier)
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
    run.result = {time: run.elapsed, kmh: run.speed * 3.6}
  } else {
    run.elapsed += STEP
  }
}
