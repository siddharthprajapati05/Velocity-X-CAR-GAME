import { japan } from './japan/route.ts'
import { advanceGlass,caldera,forks } from './caldera/route.ts'
import { harbor } from './harbor/route.ts'
import { desert } from './desert/route.ts'
import { advanceTraffic, passingLine, trafficContact } from './nyc/traffic.ts'
import { japanPickups, calderaPickups, cityPickups, desertPickups, harborPickups, collectNitro, pickups } from './pickups.ts'
import { activateNitro, bounce, contact, NITRO_TICKS, STEP, newRun, type Input, type Run } from './driving.ts'
import { laneCenter, manhattan } from './nyc/route.ts'
import { constrainToTrack, finishTrialStep, moveTrial, newTrialRun } from './trial-route.ts'
import cars from './cars.json' with { type:'json' }

const pool = ['koenigsegg-jesko','toyota-supra','bugatti-chiron','audi-r8','mclaren-p1','bmw-m3']
const lanes = [-4.4, 0, 4.4]
const grid = [
  {lane:0, progress:-4, pace:0.94, kmh:288, changeDuration:1.15},
  {lane:2, progress:-4, pace:0.965, kmh:300, changeDuration:1.05},
  {lane:0, progress:-10, pace:0.92, kmh:279, changeDuration:1.3},
  {lane:2, progress:-10, pace:0.95, kmh:294, changeDuration:1.2},
  {lane:0, progress:-16, pace:0.90, kmh:272, changeDuration:1.35}
]
const idle:Input = {throttle:false,brake:false,handbrake:false,steer:0}

export function newRace(player:Run, playerLap:ReturnType<typeof newTrialRun>, id:string,interval?:number) {
  playerLap.progress = -16
  player.distance = playerLap.progress
  const entrants = pool.filter(name=>name!==id)
  const rivals = grid.map(({lane,progress,pace,kmh,changeDuration},i)=>{
    const index = cars.findIndex(car=>car.id===entrants[i])
    const run = newRun(entrants[i])
    run.power = player.power*pace
    // Keep cornering grip competitive across the different player car presets.
    run.handling = Math.max(player.handling*0.97,Math.min(player.handling*1.03,run.handling))
    run.x = lanes[lane]
    run.distance = progress
    return {slot:i,index,run,lap:newTrialRun(progress,playerLap.path,playerLap.traffic,playerLap.glass),lane,pace,delay:0.08+0.03*i,
      topSpeed:kmh/3.6,changeDuration,avoidance:0,fromOffset:lanes[lane],changeAt:-changeDuration,thinkAt:3.8+0.13*i}
  })
  const field = [{run:player,lap:playerLap},...rivals]
  const bottles=playerLap.path===japan?japanPickups:playerLap.path===caldera?calderaPickups:playerLap.path===harbor?harborPickups:playerLap.path===desert?desertPickups:playerLap.path===manhattan?cityPickups:pickups
  const ticks=interval?Math.round(interval/STEP):0
  const elimination=ticks?{ticks,remaining:ticks,lastOut:'',elapsed:0}:undefined
  const refills=new Map<number,{ticks:number,lap:typeof playerLap}>()
  return {player,rivals,field,elimination,bottles,taken:new Set<number>(),refills,restocked:new Set<number>(),
    countdown:Math.round(3/STEP),waiting:true,place:field.length}
}

export type Race = ReturnType<typeof newRace>
type Entrant = Race['field'][number]

function distance({lap}:Entrant){
  return lap.loops*lap.path.length+lap.progress
}

// Keep the original grid slots for rendering and retries. Only survivors
// participate in subsequent AI decisions, collisions and pickup claims.
function eliminationStep(race:Race){
  const {elimination:timer,field,player,rivals}=race
  if(!timer)return
  timer.elapsed++
  const standings=[...field].sort((a,b)=>distance(b)-distance(a))
  race.place=1+standings.indexOf(field[0])
  if(--timer.remaining>0)return
  const last=standings.at(-1)!
  if(last.run!==player){
    const i=rivals.findIndex(r=>r.run===last.run)
    timer.lastOut=cars[rivals[i].index].name
    rivals.splice(i,1)
    field.splice(i+1,1)
  }
  if(last.run===player || !rivals.length){
    player.result={time:timer.elapsed*STEP,kmh:player.speed*3.6}
    player.boosting=false
  }else timer.remaining=timer.ticks
}

function lateral(entrant:Entrant) {
  const line = entrant.lap.path.circuitPoint(entrant.lap.progress)
  const {run} = entrant
  return (run.x-line.x)*line.tangentZ-(run.distance-line.z)*line.tangentX
}

type Rival=Race['rivals'][number]

function laneOffset(rival:Rival){
  const t=Math.min(1,Math.max(0,(rival.run.elapsed-rival.changeAt)/rival.changeDuration))
  return rival.fromOffset+(lanes[rival.lane]-rival.fromOffset)*t*t*(3-2*t)
}

// Check the entire merge window, including a faster car approaching from behind.
// A driver already moving into the lane reserves space before reaching it.
function clearLane(rival:Rival,offset:number,field:Entrant[]){
  for(const other of field){
    if(other===rival || Math.abs(other.lap.height-rival.lap.height)>2)continue
    const gap=distance(other)-distance(rival)
    const future=gap+(other.run.speed-rival.run.speed)*(rival.changeDuration+.25)
    if(Math.min(gap,future)>11 || Math.max(gap,future)<-8)continue
    if(Math.abs(lateral(other)-offset)<2.8)return false
    if('lane' in other && lanes[other.lane]===offset)return false
  }
  return true
}

function chooseLane(rival:Rival,race:Race,ahead:Entrant|undefined){
  const {lap,run,lane}=rival
  // Stagger decisions and commit to a move instead of hunting between lanes.
  if(run.elapsed<rival.thinkAt || lap.deck)return
  rival.thinkAt=run.elapsed+.22+rival.delay
  const m=lap.progress
  const bend=lap.path.bends.find(b=>b.start+b.size>m)
  if(bend && m>=bend.start)return
  const passing=ahead && run.speed>ahead.run.speed-.5
  const traffic=passingLine(lap,lanes[lane])!==lanes[lane]
  const choices:number[]=[]
  if(passing || traffic)choices.push(lane+1,lane-1)
  if(run.nitroTicks<NITRO_TICKS*.85){
    let nearest=Math.max(120,run.speed*2.8)
    let goal=-1
    for(let i=0;i<race.bottles.length;i++){
      const p=race.bottles[i],distance=p.metres-m
      if(distance<0 || distance>nearest || race.taken.has(i))continue
      // For a row of bottles, favour the closest lane.
      const next=1+Math.sign(p.lane)
      if(goal>=0 && distance===nearest && Math.abs(next-lane)>=Math.abs(goal-lane))continue
      nearest=distance
      goal=next
    }
    if(goal>=0 && goal!==lane && nearest>run.speed*rival.changeDuration*.85)choices.push(lane+Math.sign(goal-lane))
    if(goal===lane && nearest<run.speed*2.3 && !passing && !traffic)return
  }
  // Set up on the outside before turning in.
  if(bend && bend.start-m<run.speed*2.4 && bend.start-m>run.speed*rival.changeDuration){
    const outside=1-bend.turn
    if(outside!==lane)choices.push(lane+Math.sign(outside-lane))
  }
  for(const next of choices){
    if(next<0 || next>=lanes.length || !clearLane(rival,lanes[next],race.field))continue
    if(passingLine(lap,lanes[next])!==lanes[next])continue
    rival.fromOffset=lanes[lane]
    rival.lane=next
    rival.changeAt=run.elapsed
    rival.thinkAt=run.elapsed+rival.changeDuration+.45
    break
  }
}

function driver(rival:Rival,race:Race):Input {
  const {run,lap} = rival
  if (run.elapsed < rival.delay || run.result) return idle
  const {field}=race
  const deficit = distance(field[0])-distance(rival)
  const chase = Math.max(0,Math.min(1,(deficit-6)/42))
  const side = lateral(rival)
  let ahead:Entrant|undefined
  for(const other of field){
    const gap=distance(other)-distance(rival)
    if(other===rival || gap<=0 || gap>Math.max(25,run.speed*.85) || Math.abs(other.lap.height-lap.height)>2)continue
    if(Math.abs(lateral(other)-side)<2.45 && (!ahead || distance(other)<distance(ahead)))ahead=other
  }
  chooseLane(rival,race,ahead)
  // The curb lane on the lower road belongs to ambient traffic.
  const lane=laneOffset(rival)
  const spacing=lap.deck===-1 && lap.path===manhattan ? .26 : .30
  const center=lap.path===desert || lap.path===caldera?lap.deck*5.8:laneCenter(lap.progress,lap.deck)
  let offset=lap.deck ? center+lane*spacing : lane
  if(lap.path===caldera && !lap.deck && forks.some(f=>f.start>lap.progress && f.start-lap.progress<95)){
    const side=Math.abs(lane)>1?Math.sign(lane):rival.slot%2?1:-1
    offset=side*5.8+lane*spacing
  }
  // Blend around moving city traffic without snapping the steering target.
  const correction=passingLine(lap,offset)-offset
  rival.avoidance+=Math.max(-8*STEP,Math.min(8*STEP,correction-rival.avoidance))
  const target=lap.path.circuitPoint(lap.progress+Math.max(4.7,run.speed*.31),offset+rival.avoidance)
  const turn=Math.atan2(target.x-run.x,target.z-run.distance)-run.heading
  const error=Math.atan2(Math.sin(turn),Math.cos(turn))
  const steer=Math.max(-1,Math.min(1,error*3.1))

  // A chasing driver can carry a collected boost through a bend just like
  // the player. Once back in contention, save charge for open straights.
  const limit=lap.path.assistedSpeed(lap.progress+2,run,false)
  const clear=!ahead && !lap.barrier && Math.abs(rival.avoidance-correction)<2
  const pursuit=Math.max(0,Math.min(1,(deficit-55)/120))
  const attack=pursuit>0 && clear
  const cruise=Math.min(rival.topSpeed+12*pursuit,limit*Math.min(1,rival.pace+.05*chase))
  const straight=Math.abs(steer)<.4 && limit>64
  const accelerate=straight && deficit> -42 && cruise-run.speed>12
  if(!clear || (!attack && (!straight || run.speed>=cruise-.3)))run.boosting=false
  else if(run.speed>25 && !lap.airborne && (attack || accelerate))activateNitro(run)
  let speed=run.boosting && attack ? lap.path.assistedSpeed(lap.progress,run) : cruise
  if(ahead){
    const gap=distance(ahead)-distance(rival)
    speed=Math.min(speed,Math.max(0,ahead.run.speed+(gap-5.2)*1.3))
  }
  // Spend power to close a gap, then conserve charge when comfortably ahead.
  const lead=Math.max(0,Math.min(1,(-deficit-12)/60))
  const launch=race.player.power*(rival.pace+.25*chase+.6*pursuit-.1*lead)
  const highGear=Math.max(0,Math.min(1,(run.speed-47)/16))
  run.power=launch+(20*rival.pace+3*chase+12*pursuit-launch)*highGear*(1-.55*lead)

  return {...idle,steer,throttle:run.speed<speed,brake:!attack && run.speed>speed+.75}
}

function resolveContact({run:a,lap:la}:Entrant,{run:b,lap:lb}:Entrant) {
  if(Math.abs(la.height-lb.height)>1.65)return false
  const hit=contact(a,b)
  if (!hit) return false
  const {depth,nx,nz}=hit
  const separation=depth*0.5+0.0001
  a.x-=nx*separation
  a.distance-=nz*separation
  b.x+=nx*separation
  b.distance+=nz*separation

  bounce(a,a.heading,b,b.heading,hit)
  constrainToTrack(a,false,la)
  constrainToTrack(b,false,lb)
  return true
}

// Restock once for the trailing pack. A car parked on the pickup must
// clear it first. The shared taken set also drives the road and GPS markers.
function raceNitro({refills,restocked,taken,bottles,field,player}:Race){
  for(const [index,refill] of refills){
    if(--refill.ticks>0)continue
    if(Math.abs(refill.lap.progress-bottles[index].metres)<=5 && field.some(e=>e.lap===refill.lap))continue
    refills.delete(index)
    taken.delete(index)
    restocked.add(index)
  }
  let hit
  for(const {run,lap} of field){
    const pickup=collectNitro(run,lap.progress,taken,bottles)
    if(!pickup)continue
    if(run===player)hit=pickup
    if(!restocked.has(pickup.index))refills.set(pickup.index,{ticks:Math.round(1.5/STEP),lap})
  }
  return hit
}

export function advanceRace(race:Race,input:Input) {
  if(race.elimination && race.player.result)return
  if (race.waiting) {
    if (!input.throttle) return
    race.waiting=false
  }
  if (race.countdown>0) {
    race.countdown--
    return
  }
  const {player,field,rivals} = race
  const traffic=field[0].lap.traffic
  if(traffic)advanceTraffic(traffic,field)
  const controls = [input,...rivals.map(rival=>driver(rival,race))]
  const prior=field.map(({run,lap},i)=>{
    run.started=true
    return moveTrial(run,lap,controls[i],17)
  })
  // Recheck contacts when a third car or a guardrail limits separation.
  for (let pass=0;pass<8;pass++) {
    let touched=false
    for (let i=0;i<field.length;i++) {
      for (let j=i+1;j<field.length;j++) {
        if (resolveContact(field[i],field[j])) touched=true
      }
    }
    if(traffic)for(const {run,lap} of field){
      if(trafficContact(run,lap)){
        constrainToTrack(run,false,lap)
        touched=true
      }
    }
    if (!touched) break
  }
  field.forEach(({run,lap},i)=>finishTrialStep(run,lap,prior[i],!!race.elimination))
  const glass=field[0].lap.glass
  if(glass)advanceGlass(glass,field,prior)
  const hit=raceNitro(race)
  if(race.elimination)eliminationStep(race)
  else race.place = 1+rivals.filter(({run,lap})=>player.result
    ? run.result && run.result.time<player.result.time
    : run.result || lap.progress>field[0].lap.progress).length
  return hit
}
