import { NITRO_TICKS, STEP, driftIntensity, type Run } from './driving.ts'
import { caldera, launches, elevation } from './caldera/route.ts'
import { desert, ramps, profile } from './desert/route.ts'
import { manhattan, forks, ground } from './nyc/route.ts'
import { japan, crossings, heightAt, pitchAt } from './japan/route.ts'
import { harbor } from './harbor/route.ts'
import type { Lap } from './trial-route.ts'
import type { Path } from './path.ts'

type Trick='Barrel roll'|'Flat 360'
export const rampLength=16, rampHeight=2.35, rampWidth=4.8
type PropKind='crate'|'barricade'|'cone'
export type Prop={kind:PropKind,m:number,lane:number,x:number,z:number}
type Layout={pads:{m:number,lane:number}[],lips:number[],props:Prop[]}
const layouts=new WeakMap<Path,Layout>()

// Distances are in race coordinates. Keep temporary ramps off divided roads,
// away from gantries and out of the normal line through the middle of a turn.
export function actionLayout(path:Path){
  const cached=layouts.get(path)
  if(cached)return cached
  const stations=path===caldera || path===manhattan?[]:
    path===desert?[82,3260]:
    path===japan?[130,1000,1616,2160,3320,3752,4930,6500,6940,7470,8996,10840,11200,11748]:
    path===harbor?[115,1330,1910,2200]:[115,2710,3270,4805,5680]
  const pads=stations.map((m,i)=>({m,lane:(i%2?-1:1)*(path===desert?8.55:7.9)}))
  const lips=path===caldera?launches:path===manhattan?forks.map(m=>m+316):
    [...stations,...(path===desert?ramps:[])]
  const clusters=path===caldera?[85,495,827,1260,2680,3800,4120,4350,6000,8150,9050,9490,9780]:
    path===manhattan?[95,258,1120,1365,1590,1810,2050,2340,3190,3490,3770,3970,4300,4650,4860,5160,6280,6490,6820,7260,7540,7810]:
    path===desert?[75,207,1385,1585,1890,2110,2290,2520,2700,2880,3090,3480,4670,4950,5160,5400,5570,6040,6520,6780,7010,7320,7550,7800]:
    Array.from({length:Math.floor(path.length/231)},(_,i)=>75+i*231)
  const props:Prop[]=[]
  function add(kind:PropKind,m:number,lane:number){
    const p=path.circuitPoint(m,lane)
    props.push({kind,m,lane,x:p.x,z:p.z})
  }
  for(const [i,m] of clusters.entries()){
    if(path===japan && crossings.some(f=>m>=f.start-15 && m<=f.end+15))continue
    if(lips.some(lip=>m>=lip-32 && m<lip+108))continue
    const side=i%2?1:-1
    const lane=side*(path===manhattan?6.7:7.3)
    add(i%2?'crate':'barricade',m,lane)
    add('cone',m-3.4,lane-side*1.35)
    add(i%2?'crate':'cone',m+1.6,lane+side*.98)
  }
  props.sort((a,b)=>a.m-b.m)
  const layout={pads,lips,props}
  layouts.set(path,layout)
  return layout
}

export function newActions(path:Path){
  return {
    layout:actionLayout(path),
    broken:new Map<Prop,{speed:number,side:number,time:number}>(),
    pending:null as Trick|null,queuedLip:undefined as number|undefined,buffer:0,flight:0,clean:true,
    trick:null as Trick|null,rotation:0,duration:0,sign:1,
    padLift:0,padFlight:false,landing:0,
    driftMetres:0,driftPaid:0,
    notice:'',gain:0,noticeTicks:0,
    blocked:new WeakMap<object,number>(),
    passes:new Map<object,{close:boolean,time:number}>()
  }
}

export function award(run:Run,lap:Lap,name:string,percent:number){
  if(run.rival || run.crash || run.result)return
  const state=lap.actions
  const delta=Math.min(NITRO_TICKS-run.nitroTicks,Math.round(NITRO_TICKS*percent/100))
  run.nitroTicks+=delta
  if(state.notice===name && state.noticeTicks>60)state.gain+=delta
  else state.gain=delta
  state.notice=name
  state.noticeTicks=156
}

export function queueTrick(run:Run,lap:Lap,trick:Trick){
  if(!run.started || run.result || run.crash || lap.actions.trick || run.speed<12)return
  const lip=nextLip(lap)
  if(!lap.airborne && lip===undefined)return
  lap.actions.pending=trick
  lap.actions.queuedLip=lip
  lap.actions.buffer=lap.airborne?2:Math.round(9/STEP)
}

export function nextLip(lap:Lap){
  return lap.actions.layout.lips.find(m=>m>=lap.progress && m-lap.progress<125 &&
    (lap.path!==manhattan || lap.deck===1))
}

// Supplemental ramps use a separate flight so the original bridge, hill
// and jump solvers can continue sampling the road underneath the car.
export function padStep(run:Run,lap:Lap,previous:number,oldHeight:number){
  const state=lap.actions
  if(state.padFlight){
    lap.verticalSpeed-=12*STEP
    const y=oldHeight+lap.verticalSpeed*STEP
    if(y>lap.height){
      lap.height=y
      lap.pitch=-Math.atan2(lap.verticalSpeed,Math.max(26,run.speed))
      lap.airborne=true
      return
    }
    state.padFlight=false
    lap.verticalSpeed=0
  }
  if(lap.airborne || run.crash)return
  for(const {m,lane} of state.layout.pads){
    if(lap.progress<m-rampLength || previous>m)continue
    const p=lap.path.circuitPoint(lap.progress)
    const offset=(run.x-p.x)*p.tangentZ-(run.distance-p.z)*p.tangentX-lane
    if(Math.abs(offset)>rampWidth/2)continue
    const rise=rampHeight*Math.min(1,1+(lap.progress-m)/rampLength)
    state.padLift=Math.min(rise,state.padLift+.14)
    lap.height+=state.padLift
    const grade=lap.path===japan?-Math.tan(pitchAt(m)):0
    lap.pitch=-Math.atan(rampHeight/rampLength+grade)
    if(lap.progress>m){
      lap.airborne=state.padFlight=true
      lap.verticalSpeed=run.speed>16?Math.min(9,4.25+run.speed*.07)+run.speed*grade:0
      state.padLift=0
    }
    return
  }
  if(state.padLift>.05){
    lap.height+=state.padLift
    lap.verticalSpeed=0
    lap.airborne=state.padFlight=true
  }
  state.padLift=0
}

function flightRemaining(run:Run,lap:Lap){
  const g=lap.actions.padFlight?12:lap.path===caldera?14:lap.path===manhattan?13:12.5
  // Predict the first crossing of the actual landing grade. A downhill
  // landing allows more time for rotation than a jump up a ridge.
  for(let t=.05;t<2.6;t+=.025){
    const m=lap.progress+run.speed*t
    const y=lap.height+t*(lap.verticalSpeed-.5*g*t)
    const floor=lap.path===caldera?elevation(m):lap.path===desert?profile(m,lap.deck).height:
      lap.path===manhattan?ground(m,lap.deck):lap.path===japan?heightAt(m):0
    if(y<=floor)return t
  }
  return 2.6
}

export function rotationProgress(t:number){
  return t-.69*Math.sin(2*Math.PI*t)/(2*Math.PI)
}

export function actionStep(run:Run,lap:Lap,wasAirborne:boolean,delta:number){
  const a=lap.actions
  if(a.noticeTicks>0)a.noticeTicks--
  if(a.landing>0)a.landing--
  if(run.crash || run.result){
    a.pending=a.trick=null
    a.flight=a.rotation=a.driftMetres=a.driftPaid=a.noticeTicks=0
    a.passes.clear()
    return
  }
  if(a.pending && (--a.buffer<=0 || !lap.airborne && a.queuedLip!==nextLip(lap)))a.pending=null
  if(lap.airborne){
    if(!wasAirborne)a.clean=true
    a.flight++
    if(lap.barrier || run.impact && run.impact.age<STEP || run.protection)a.clean=false
    if(a.pending && !a.trick && a.clean){
      const remaining=flightRemaining(run,lap)
      if(remaining>=.57){
        a.trick=a.pending
        a.sign=run.steer<-.1?-1:1
        a.duration=Math.min(.95,remaining*.86)
      }
      a.pending=null
    }
    if(a.trick)a.rotation=Math.min(1,a.rotation+STEP/a.duration)
  }else if(wasAirborne){
    const p=lap.path.circuitPoint(lap.progress)
    const aligned=Math.sin(run.heading)*p.tangentX+Math.cos(run.heading)*p.tangentZ
    if(a.clean && !lap.barrier && a.flight>=36 && run.speed>16 && aligned>.96 && Math.abs(run.slide)<3 && Math.abs(run.driftAngle)<.15){
      if(a.trick && a.rotation>=1)award(run,lap,a.trick+' + perfect landing',a.trick==='Barrel roll'?30:25)
      else if(!a.trick)award(run,lap,'Perfect landing',10)
    }else if(a.clean && !lap.barrier && a.trick && a.rotation>=1){
      award(run,lap,a.trick,a.trick==='Barrel roll'?20:15)
    }
    a.landing=42
    a.flight=a.rotation=a.buffer=0
    a.trick=a.pending=null
  }
  if(driftIntensity(run)>.32 && !lap.barrier && !lap.airborne && delta>0){
    a.driftMetres+=delta
    if(a.driftPaid<4 && a.driftMetres>=25*(a.driftPaid+1)){
      a.driftPaid++
      award(run,lap,'Long drift',5)
    }
  }else a.driftMetres=a.driftPaid=0
  if(lap.traffic)for(const car of lap.traffic.cars){
    if(Math.abs(car.x-run.x)>16 || Math.abs(car.distance-run.distance)>16)continue
    if(!lap.deck || lap.deck===car.deck)checkPass(run,lap,car,car.y)
  }
}

// A pass starts at the nose and pays only after the rear bumper clears.
// Separated roads, hits, drafting and lingering beside a car do not count.
export function checkPass(run:Run,lap:Lap,other:Pick<Run,'x'|'distance'|'speed'|'halfLength'>,height:number){
  const a=lap.actions
  const dx=other.x-run.x,dz=other.distance-run.distance
  const s=Math.sin(run.heading),c=Math.cos(run.heading)
  const gap=dx*s+dz*c,side=Math.abs(dx*c-dz*s)
  const clear=run.halfLength+other.halfLength
  const pass=a.passes.get(other)
  if((a.blocked.get(other)??0)>run.elapsed || run.crash || run.protection || run.speed<22 || lap.airborne || run.impact && run.impact.age<.45 ||
    Math.abs(height-lap.height)>1.1 || side>4 || Math.abs(gap)>12 || run.speed-other.speed<3){
    a.passes.delete(other)
  }else if(gap>clear){
    if(!pass || pass.close || run.elapsed-pass.time>=2)a.passes.set(other,{close:false,time:run.elapsed})
  }else if(pass && run.elapsed-pass.time<2){
    if(side<2){a.passes.delete(other);return}
    if(Math.abs(gap)<1 && side<2.85)pass.close=true
    if(gap< -clear){
      if(pass.close)award(run,lap,'Near miss',5)
      a.passes.delete(other)
    }
  }
}

export function breakProps(run:Run,lap:Lap){
  if(run.result || run.crash || lap.airborne || run.speed<3)return
  const {props}=lap.actions.layout
  const sin=Math.sin(run.yaw),cos=Math.cos(run.yaw)
  for(const prop of props){
    if(prop.m>lap.progress+6)break
    if(prop.m<lap.progress-6 || lap.actions.broken.has(prop))continue
    const dx=prop.x-run.x,dz=prop.z-run.distance
    const side=dx*cos-dz*sin,along=dx*sin+dz*cos
    const radius=prop.kind==='cone'?.32:prop.kind==='crate'?.63:1.04
    const width=radius+(run.shockTicks>0?2.2:0)
    if(Math.hypot(Math.max(0,Math.abs(side)-1),Math.max(0,Math.abs(along)-run.halfLength))>width)continue
    lap.actions.broken.set(prop,{speed:run.speed,side:Math.sign(side || prop.lane),time:run.elapsed})
    award(run,lap,'Smash',3)
  }
}
