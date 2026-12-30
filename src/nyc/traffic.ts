import { trafficImpact, protectedCar } from '../impact.ts'
import { bounce, contact, HALF_CAR, STEP, type Run } from '../driving.ts'
import type { Lap } from '../trial-route.ts'
import { bridge, deckYaw, forkAt, forks, ground, laneCenter, manhattan, span } from './route.ts'

type Racer={run:Run,lap:Lap}
const lanes=[2.15,-5.55,-2.15,5.55,-2.15,2.15,5.55,-5.55]
const changes=[[-350,210],[1220,1650],[1910,2320],[3220,3490],[4560,4920],[6120,6420],[6620,7060]]
const gap=(m:number,from:number)=>manhattan.lapMeters(m-from+4000)-4000

// Stagger traffic across four driveable lanes. Start clear of the race grid.
export function newTraffic(){
  const cars=Array.from({length:80},(_,i)=>{
    const lane=lanes[i%lanes.length]
    const car={
      id:i,lane,deck:Math.sign(lane),halfLength:HALF_CAR,
      m:i*100+55+14*Math.sin(i*7),speed:17,offset:lane,
      x:0,distance:0,y:0,pitch:0,yaw:0,slide:0,displacement:0
    }
    place(car)
    return car
  })
  return {cars,time:0}
}
export type Traffic=ReturnType<typeof newTraffic>
type Car=Traffic['cars'][number]

// Filter into the inside lane of each branch before reaching the median.
// Leave enough space to overtake along the middle of either deck.
function line(car:Car,m:number){
  for(const a of forks){
    const d=m-a
    if(d< -64 || d>span+64)continue
    const t=Math.min(1,(64+Math.min(d,span-d))/64)
    return car.lane+(car.deck*3.15-car.lane)*t*t*(3-2*t)+(car.deck===1?bridge(d).shift:0)
  }
  // Cross the centre line only on broad avenues. The first taxi returns
  // to its lane ahead of the grid as the player accelerates toward it.
  if(car.id%4===0){
    const at=manhattan.lapMeters(m+350)-350
    for(const [start,end] of changes){
      const d=Math.min(at-start,end-at)
      if(d<=0)continue
      const t=Math.min(1,d/100)
      return car.lane*(1-2*t*t*(3-2*t))
    }
  }
  return car.lane
}

function place(car:Car){
  const a=forkAt(car.m)
  const d=a===undefined?0:car.m-a
  const upper=a!==undefined && car.deck===1
  car.offset=line(car,car.m)+car.displacement
  const p=manhattan.circuitPoint(car.m,car.offset)
  car.x=p.x
  car.distance=p.z
  car.y=upper?ground(car.m,1):0
  car.pitch=upper?-Math.atan((bridge(d+1).y-bridge(d-1).y)/2):0
  car.yaw=Math.atan2(p.tangentX,p.tangentZ)+Math.atan((line(car,car.m+1)-line(car,car.m-1))/2)
}

function sameRoad(car:Car,lap:Lap){
  return !lap.deck || forkAt(car.m)===undefined || car.deck===lap.deck
}

export function advanceTraffic(traffic:Traffic,field:Racer[]){
  traffic.time+=STEP
  const {cars}=traffic
  for(const car of cars){
    // After a hit, coast back to cruising speed and settle into the lane.
    const cruise=17+1.7*Math.sin(traffic.time*.24+car.id*2.1)
    let speed=Math.max(cruise,car.speed-12*STEP)
    car.displacement=Math.max(-1,Math.min(1,car.displacement+car.slide*STEP))
    car.slide-=(7*car.slide+12*car.displacement)*STEP
    // Queue behind a stopped racer or another vehicle in this lane.
    for(const {run,lap} of field){
      const ahead=gap(lap.progress,car.m)
      if(ahead<=0 || ahead>38 || !sameRoad(car,lap))continue
      const p=manhattan.circuitPoint(lap.progress)
      const side=(run.x-p.x)*p.tangentZ-(run.distance-p.z)*p.tangentX
      if(Math.abs(side-line(car,lap.progress)-car.displacement)<2.5)
        speed=Math.min(speed,Math.max(0,run.speed)+(ahead-6)*.72)
    }
    // Keep a gap through lane changes even when traffic backs up.
    const next=cars[(car.id+1)%cars.length]
    const ahead=manhattan.lapMeters(next.m-car.m)
    if(ahead<38)speed=Math.min(speed,next.speed+(ahead-7)*.72)
    car.speed=Math.max(0,Math.min(speed,car.speed+3*STEP))
    car.m=manhattan.lapMeters(car.m+car.speed*STEP)
    place(car)
  }
}

// Traffic follows a fixed route, so clear the overlap on the racer side.
// The rebound moves both cars on subsequent steps.
export function trafficContact(run:Run,lap:Lap){
  if(!lap.traffic || run.result || protectedCar(run))return false
  for(const car of lap.traffic.cars){
    if(Math.abs(car.x-run.x)>6 || Math.abs(car.distance-run.distance)>6 ||
      !sameRoad(car,lap) || Math.abs(car.y-lap.height)>1.65)continue
    const turn=deckYaw(lap)
    const hit=contact({x:run.x,distance:run.distance,yaw:run.yaw+turn,halfLength:run.halfLength},car)
    if(!hit)continue
    if(!run.rival)lap.actions.blocked.set(car,run.elapsed+3)
    const {nx,nz,depth}=hit
    run.x-=nx*(depth+.001)
    run.distance-=nz*(depth+.001)
    const closing=bounce(run,run.heading+turn,car,car.yaw,hit,0.1)
    const sin=Math.sin(car.yaw),cos=Math.cos(car.yaw)
    const normal={nx:nx*Math.cos(turn)-nz*Math.sin(turn),nz:nz*Math.cos(turn)+nx*Math.sin(turn)}
    trafficImpact(run,normal,closing,nx*sin+nz*cos<-.55)
    if(run.crash)return true
    // A square rear hit would otherwise pin the racer behind slowing
    // traffic. Glance off toward the nearer side, or open road if centred.
    if(closing>4 && nx*sin+nz*cos>0.9){
      const offset=(run.x-car.x)*cos-(run.distance-car.distance)*sin
      const center=laneCenter(car.m,lap.deck)
      const side=Math.abs(offset)>0.1?Math.sign(offset):Math.sign(center-car.offset)
      const kick=side*Math.min(13,closing*0.6)
      run.slide+=kick
      car.slide-=kick*0.4
    }
    return true
  }
  return false
}

export function passingLine(lap:Lap,offset:number){
  if(!lap.traffic)return offset
  const start=forkAt(lap.progress)
  const shift=lap.deck===1 && start!==undefined?bridge(lap.progress-start).shift:0
  for(const car of lap.traffic.cars){
    const ahead=gap(car.m,lap.progress)
    if(ahead< -7 || ahead>66 || !sameRoad(car,lap))continue
    const lane=line(car,lap.progress)+car.displacement
    if(Math.abs(lane-offset)>=2.65)continue
    if(lap.deck===-1)return -6.2
    if(lap.deck===1)return shift+6.7
    return Math.max(-6.2,Math.min(7.7,offset+(lane>offset?-3.5:3.5)))
  }
  return offset
}
