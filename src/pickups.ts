import { japan,crossingAt } from './japan/route.ts'
import { caldera,launches,forkAt } from './caldera/route.ts'
import { harbor } from './harbor/route.ts'
import { desert, splits } from './desert/route.ts'
import { NITRO_TICKS, type Run } from './driving.ts'
import { manhattan, forks, bridge } from './nyc/route.ts'
import { alpine } from './trial-route.ts'
import type { Path } from './path.ts'

export const types={
  yellow:{color:0xffd32a,percent:30},
  blue:{color:0x239fff,percent:50},
  red:{color:0xff343d,percent:75}
}
export type Kind=keyof typeof types
type Station=[number,number,Kind]

// Distances follow the same centreline and signed lane offsets as the race.
const layout:Station[]=[
  [50,0,'yellow'],[145,0,'blue'],[470,0,'red'],[610,4.4,'yellow'],
  [835,0,'blue'],[1040,-4.4,'red'],[1320,0,'yellow'],[1610,0,'blue'],
  [1870,4.4,'red'],[2250,0,'yellow'],[2630,0,'blue'],[2850,-4.4,'red'],
  [3180,0,'red'],[3476,0,'yellow'],[3650,4.4,'blue'],[4020,0,'blue'],
  [4220,-4.4,'yellow'],[4515,0,'yellow'],[4750,0,'red'],[5020,4.4,'blue'],
  [5380,0,'yellow'],[5610,0,'red'],[5810,-4.4,'blue']
]

// Give the pack separate lines of charge. Keep the first pickup contested
// and leave divided roads to their own branch layouts.
function withSideLanes(path:Path,stations:Station[]){
  const extras:Station[]=[]
  for(const [metres,lane,kind] of stations){
    if(metres<100 || Math.abs(lane)>4.4 || (path===japan && crossingAt(metres)))continue
    for(const side of [-4.4,4.4]){
      if(Math.sign(lane)!==Math.sign(side))extras.push([metres,side,kind])
    }
  }
  return stations.concat(extras).map(([metres,lane,kind])=>({
    ...path.circuitPoint(metres,lane),metres,lane,kind,...types[kind]
  }))
}
export const pickups=withSideLanes(alpine,layout)

export const japanPickups=withSideLanes(japan,Array.from({length:60},(_,i)=>i).flatMap((i):Station[]=>{
  const metres=i*200+65
  // Leave the merge line open while drivers choose their next lane.
  const lane=crossingAt(metres-150)?4.4:[0,4.4,0,-4.4,0][i%5]
  const kind:Kind=i%5===4?'red':i%2?'blue':'yellow'
  const bridge=crossingAt(metres)
  if(!bridge)return [[metres,lane,kind]]
  if(bridge.end-bridge.start>=400)return [-7.9,-3.7,3.7,7.9].map(x=>[metres,x,kind])
  return [[metres,-5.8,kind],[metres,5.8,kind]]
}))

const pierLayout:Station[]=[
  [50,0,'yellow'],[148,0,'blue'],[445,-4.4,'red'],[555,0,'yellow'],
  [802,4.4,'blue'],[1060,0,'yellow'],[1270,0,'red'],[1440,-4.4,'blue'],
  [1800,0,'red'],[1975,4.4,'blue'],[2160,0,'yellow'],[2340,-4.4,'red'],
  [2650,0,'blue'],[2890,4.4,'yellow'],[3100,0,'blue']
]
export const harborPickups=withSideLanes(harbor,pierLayout)

// Leave the flight and landing zones clear. Red canisters lead into the jumps.
export const calderaPickups=withSideLanes(caldera,Array.from({length:50},(_,i)=>i*200+50)
  .filter(m=>!launches.some(lip=>m>lip-160 && m<lip+245))
  .concat(launches.map(lip=>lip-105)).sort((a,b)=>a-b).flatMap((metres,i)=>{
    const approach=launches.includes(metres+105)
    const lanes=forkAt(metres)?[-5.8,5.8]:[approach?0:[0,4.4,0,-4.4][i%4]]
    const kind:Kind=approach?'red':i%2?'blue':'yellow'
    return lanes.map((lane):Station=>[metres,lane,kind])
  }))

const cityLayout:Station[]=[
  [50,0,'yellow'],[155,0,'blue'],[295,5.8,'yellow'],[1030,0,'blue'],[1270,4,'red'],
  [1480,0,'blue'],[1670,-4,'red'],[1910,0,'blue'],[2180,4,'yellow'],[2400,0,'yellow'],
  [3260,0,'red'],[3570,-4,'blue'],[3830,0,'yellow'],[4070,4,'red'],[4400,0,'blue'],
  [4720,0,'red'],[5030,0,'blue'],[5260,-4,'yellow'],[6150,0,'red'],[6420,4,'blue'],
  [6710,0,'yellow'],[6910,0,'red'],[7250,0,'blue'],[7490,-4,'yellow'],[7750,0,'blue']
]
export const cityPickups=withSideLanes(manhattan,cityLayout).map(p=>({...p,y:0}))
for(const a of forks)for(const d of [110,490])for(const side of [-1,1]){
  const metres=a+d,kind=side===1?'red':'yellow'
  cityPickups.push({...manhattan.circuitPoint(metres,side*5.8),metres,lane:side*5.8,kind,...types[kind],y:side===1?bridge(d).y:0})
}

const dunes:Station[]=[
  [50,0,'yellow'],[154,0,'blue'],[1300,0,'yellow'],[1480,-4.4,'blue'],[1650,0,'red'],
  [1805,0,'blue'],[1980,4.4,'red'],[2190,0,'yellow'],[2390,-4.4,'blue'],[2620,0,'red'],
  [2810,0,'yellow'],[3090,4.4,'red'],[3290,0,'blue'],[3450,-4.4,'yellow'],
  [4620,0,'blue'],[4820,-4.4,'red'],[5010,0,'yellow'],[5270,4.4,'blue'],[5450,0,'red'],
  [5650,0,'blue'],[5910,-4.4,'yellow'],[6150,0,'red'],[6420,4.4,'blue'],[6710,0,'yellow'],
  [6870,-4.4,'red'],[7180,0,'yellow'],[7510,4.4,'red'],[7780,0,'blue']
]
for(const a of splits)for(const side of [-1,1]){
  const lane=side*5.8
  dunes.push([a+115,lane,'blue'],[a+250,lane,'yellow'],[a+385,lane,'yellow'],
    [a+630,lane,'red'],[a+750,lane,'yellow'],[a+875,lane,'blue'])
}
export const desertPickups=withSideLanes(desert,dunes)

// Test the canister against the actual rotated car footprint each physics tick.
export function collectNitro(run:Run,progress:number,taken:Set<number>,pickupsList=pickups) {
  if(run.crash || !run.started || run.result || run.nitroTicks>=NITRO_TICKS)return
  for(let i=0;i<pickupsList.length;i++){
    const p=pickupsList[i]
    if(Math.abs(progress-p.metres)>5 || taken.has(i))continue
    const dx=p.x-run.x,dz=p.z-run.distance
    const sin=Math.sin(run.yaw),cos=Math.cos(run.yaw)
    const side=Math.max(0,Math.abs(dx*cos-dz*sin)-1)
    const end=Math.max(0,Math.abs(dx*sin+dz*cos)-run.halfLength)
    if(side*side+end*end>0.55**2)continue
    const extra=Math.min(NITRO_TICKS-run.nitroTicks,Math.round(NITRO_TICKS*p.percent/100))
    run.nitroTicks+=extra
    taken.add(i)
    return {index:i,percent:100*extra/NITRO_TICKS}
  }
}

