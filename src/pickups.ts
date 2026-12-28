import { japan } from './japan/route.ts'
import { caldera,launches,forkAt } from './caldera/route.ts'
import { harbor } from './harbor/route.ts'
import { desert, splits } from './desert/route.ts'
import { HALF_CAR, NITRO_TICKS, type Run } from './driving.ts'
import { manhattan, forks, bridge } from './nyc/route.ts'
import { circuitPoint } from './trial-route.ts'

export const types={
  yellow:{color:0xffd32a,percent:30},
  blue:{color:0x239fff,percent:50},
  red:{color:0xff343d,percent:75}
}
export type Kind=keyof typeof types

// Distances follow the same centreline and signed lane offsets as the race.
const layout:[number,number,Kind][]=[
  [50,0,'yellow'],[145,0,'blue'],[470,0,'red'],[610,4.4,'yellow'],
  [835,0,'blue'],[1040,-4.4,'red'],[1320,0,'yellow'],[1610,0,'blue'],
  [1870,4.4,'red'],[2250,0,'yellow'],[2630,0,'blue'],[2850,-4.4,'red'],
  [3180,0,'red'],[3476,0,'yellow'],[3650,4.4,'blue'],[4020,0,'blue'],
  [4220,-4.4,'yellow'],[4515,0,'yellow'],[4750,0,'red'],[5020,4.4,'blue'],
  [5380,0,'yellow'],[5610,0,'red'],[5810,-4.4,'blue']
]
export const pickups=layout.map(([metres,lane,kind])=>({
  ...circuitPoint(metres,lane),metres,lane,kind,...types[kind]
}))

export const japanPickups=Array.from({length:60},(_,i)=>{
  const metres=i*200+65
  const lane=[0,4.4,0,-4.4,0][i%5]
  const kind:Kind=i%5===4?'red':i%2?'blue':'yellow'
  return {...japan.circuitPoint(metres,lane),metres,lane,kind,...types[kind]}
})

const pierLayout:[number,number,Kind][]=[
  [50,0,'yellow'],[148,0,'blue'],[445,-4.4,'red'],[555,0,'yellow'],
  [802,4.4,'blue'],[1060,0,'yellow'],[1270,0,'red'],[1440,-4.4,'blue'],
  [1800,0,'red'],[1975,4.4,'blue'],[2160,0,'yellow'],[2340,-4.4,'red'],
  [2650,0,'blue'],[2890,4.4,'yellow'],[3100,0,'blue']
]
export const harborPickups=pierLayout.map(([metres,lane,kind])=>({
  ...harbor.circuitPoint(metres,lane),metres,lane,kind,...types[kind]
}))

// Leave the flight and landing zones clear. Red canisters lead into the jumps.
export const calderaPickups=Array.from({length:50},(_,i)=>i*200+50)
  .filter(m=>!launches.some(lip=>m>lip-160 && m<lip+245))
  .concat(launches.map(lip=>lip-105)).sort((a,b)=>a-b).flatMap((metres,i)=>{
    const approach=launches.includes(metres+105)
    const lanes=forkAt(metres)?[-5.8,5.8]:[approach?0:[0,4.4,0,-4.4][i%4]]
    const kind:Kind=approach?'red':i%2?'blue':'yellow'
    return lanes.map(lane=>({...caldera.circuitPoint(metres,lane),metres,lane,kind,...types[kind]}))
  })

const cityLayout:[number,number,Kind][]=[
  [50,0,'yellow'],[155,0,'blue'],[295,5.8,'yellow'],[1030,0,'blue'],[1270,4,'red'],
  [1480,0,'blue'],[1670,-4,'red'],[1910,0,'blue'],[2180,4,'yellow'],[2400,0,'yellow'],
  [3260,0,'red'],[3570,-4,'blue'],[3830,0,'yellow'],[4070,4,'red'],[4400,0,'blue'],
  [4720,0,'red'],[5030,0,'blue'],[5260,-4,'yellow'],[6150,0,'red'],[6420,4,'blue'],
  [6710,0,'yellow'],[6910,0,'red'],[7250,0,'blue'],[7490,-4,'yellow'],[7750,0,'blue']
]
export const cityPickups=cityLayout.map(([metres,lane,kind])=>({
  ...manhattan.circuitPoint(metres,lane),metres,lane,kind,...types[kind],y:0
}))
for(const a of forks)for(const side of [-1,1]){
  const metres=a+110,kind=side===1?'red':'yellow'
  cityPickups.push({...manhattan.circuitPoint(metres,side*5.8),metres,lane:side*5.8,kind,...types[kind],y:side===1?bridge(110).y:0})
}

const dunes:[number,number,Kind][]=[
  [50,0,'yellow'],[154,0,'blue'],[1300,0,'yellow'],[1480,-4.4,'blue'],[1650,0,'red'],
  [1805,0,'blue'],[1980,4.4,'red'],[2190,0,'yellow'],[2390,-4.4,'blue'],[2620,0,'red'],
  [2810,0,'yellow'],[3090,4.4,'red'],[3290,0,'blue'],[3450,-4.4,'yellow'],
  [4620,0,'blue'],[4820,-4.4,'red'],[5010,0,'yellow'],[5270,4.4,'blue'],[5450,0,'red'],
  [5650,0,'blue'],[5910,-4.4,'yellow'],[6150,0,'red'],[6420,4.4,'blue'],[6710,0,'yellow'],
  [6870,-4.4,'red'],[7180,0,'yellow'],[7510,4.4,'red'],[7780,0,'blue']
]
for(const a of splits)for(const side of [-1,1]){
  dunes.push([a+115,side*5.8,'blue'],[a+385,side*5.8,'yellow'],[a+630,side*5.8,'red'],[a+875,side*5.8,'blue'])
}
export const desertPickups=dunes.map(([metres,lane,kind])=>({
  ...desert.circuitPoint(metres,lane),metres,lane,kind,...types[kind]
}))

// Test the canister against the actual rotated car footprint each physics tick.
export function collectNitro(run:Run,progress:number,taken:Set<number>,pickupsList=pickups) {
  if(!run.started || run.result || run.nitroTicks>=NITRO_TICKS)return
  for(let i=0;i<pickupsList.length;i++){
    const p=pickupsList[i]
    if(Math.abs(progress-p.metres)>5 || taken.has(i))continue
    const dx=p.x-run.x,dz=p.z-run.distance
    const sin=Math.sin(run.yaw),cos=Math.cos(run.yaw)
    const side=Math.max(0,Math.abs(dx*cos-dz*sin)-1)
    const end=Math.max(0,Math.abs(dx*sin+dz*cos)-HALF_CAR)
    if(side*side+end*end>0.55**2)continue
    const extra=Math.min(NITRO_TICKS-run.nitroTicks,Math.round(NITRO_TICKS*p.percent/100))
    run.nitroTicks+=extra
    taken.add(i)
    return {index:i,percent:100*extra/NITRO_TICKS}
  }
}

