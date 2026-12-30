import { STEP, type Input } from './driving.ts'
import { protectedCar } from './impact.ts'
import type { Race } from './race.ts'

export const launchWindow=Math.round(.4/STEP)
export const draftTime=Math.round(1/STEP)
export const burstTime=Math.round(1.1/STEP)
export const finishWindow=.25
export function newRaceSkills(){
  return {
    launch:'waiting' as 'waiting'|'early'|'armed'|'perfect',
    source:-1, charge:0, burst:'' as ''|'Launch'|'Slingshot',
    photo:undefined as {slot:number,delta:number}|undefined
  }
}

export function tapLaunch(race:Race){
  const {skills,countdown}=race
  if(!race.waiting && countdown>0 && skills.launch==='waiting')
    skills.launch=countdown<=launchWindow?'armed':'early'
}

// Measure the wake in road coordinates so the same gap works around
// curves. Cars on separate decks or different laps cannot lend a tow.
type Entry=Race['field'][number]
export function lateral({lap,run}:Entry){
  const line=lap.path.circuitPoint(lap.progress)
  return (run.x-line.x)*line.tangentZ-(run.distance-line.z)*line.tangentX
}

function clearDraft(s:Race['skills']){
  s.source=-1
  s.charge=0
}

export function raceSkills(race:Race,input:Input){
  const {player,skills:s,rivals,field}=race
  const lap=field[0].lap
  const driving=input.throttle && !input.brake && !input.handbrake && !lap.barrier &&
    !lap.airborne && !protectedCar(player) && !player.result
  if(s.launch==='armed'){
    s.launch=driving?'perfect':'waiting'
    if(driving){
      player.burstTicks=burstTime
      s.burst='Launch'
    }
  }
  if(!driving || player.boosting)player.burstTicks=0
  if(!player.burstTicks)s.burst=''
  if(!driving || player.burstTicks || player.boosting || player.speed<22 ||
    Math.abs(player.driftAngle)>.12 || player.impact && player.impact.age<.5){
    clearDraft(s)
    return
  }
  let nearest=36,slot=-1
  const offset=lateral(field[0])
  for(const rival of rivals){
    const {run,lap:other}=rival
    const gap=other.progress-lap.progress
    if(gap<player.halfLength+run.halfLength+.3 || gap>36 || lap.deck!==other.deck ||
      lap.loops!==other.loops || other.airborne || protectedCar(run) || run.result || run.speed<20 ||
      Math.abs(lap.height-other.height)>3 || Math.cos(player.heading-run.heading)<.88 ||
      (lap.actions.blocked.get(run)??0)>player.elapsed)continue
    const side=Math.abs(offset-lateral(rival))
    if(s.source===rival.slot && s.charge===draftTime && side>=1.85){
      player.burstTicks=burstTime
      s.burst='Slingshot'
      clearDraft(s)
      return
    }
    // Retain a full meter through the beginning of the lane change.
    const width=s.source===rival.slot && s.charge===draftTime?1.85:1.12+.012*gap
    if(gap<nearest && side<width){
      slot=rival.slot
      nearest=gap
    }
  }
  if(slot!==s.source)clearDraft(s)
  if(slot===-1)return
  s.source=slot
  s.charge=Math.min(s.charge+1,draftTime)
}

// Wait for actual interpolated crossing times, including rivals that
// finish just after the player. Negative delta means the player won the pair.
export function recordPhoto(race:Race){
  const {player,rivals,skills}=race
  if(!player.result || race.elimination || skills.photo)return
  let pending=Infinity
  let closest:Race['skills']['photo']
  for(const {run,slot} of rivals){
    if(!run.result){
      pending=Math.min(pending,run.elapsed-player.result.time)
      continue
    }
    const delta=player.result.time-run.result.time
    if(Math.abs(delta)<=finishWindow && (!closest || Math.abs(delta)<Math.abs(closest.delta)))
      closest={slot,delta}
  }
  // A third car still approaching the stripe may set a smaller gap.
  if(closest && pending>=Math.abs(closest.delta))skills.photo=closest
}
