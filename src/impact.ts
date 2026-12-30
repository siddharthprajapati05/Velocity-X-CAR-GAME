import { STEP, type Run } from './driving.ts'

export const slowMotion=.30
export const wreckTicks=Math.round(2*slowMotion/STEP)
export const knockdownTicks=Math.round(1.2*slowMotion/STEP)

type Normal={nx:number,nz:number}
export type Impact=Normal & {
  closing:number, force:number, strength:number, side:number, end:number,
  age:number, speed:number, slide:number
}
export type Crash={
  kind:'wreck'|'knockdown', ticks:number, hit:Impact,
  spin:number, pitch:number, roll:number, spinRate:number, pitchRate:number, rollRate:number,
  lift:number, vertical:number, compression:number, springSpeed:number, bounces:number
}

// Effective arcade masses in kg. The fitted cars have a common width.
const mass=(car:Run)=>1450*car.halfLength/2.2
function normalSpeed(car:Run,{nx,nz}:Normal,heading=car.heading){
  const s=Math.sin(heading),c=Math.cos(heading)
  return car.speed*(nx*s+nz*c)+car.slide*(nx*c-nz*s)
}

// Normal points from the damaged car towards the point of contact.
// Estimate mean force from normal momentum lost over a 90 ms crush interval.
function impact(car:Run,normal:Normal,closing:number,reducedMass:number):Impact{
  const {nx,nz}=normal,s=Math.sin(car.yaw),c=Math.cos(car.yaw)
  const side=nx*c-nz*s,end=nx*s+nz*c
  const force=reducedMass*closing*(1.22+.28*side*side)/.09
  return {nx,nz,closing,force,strength:Math.min(1,force/420000),side,end,
    speed:car.speed,slide:car.slide,age:0}
}

function scrape(car:Run,hit:Impact){
  if(hit.closing<1.35 || car.impact && car.impact.age<.35)return
  car.impact=hit
  car.yawRate-=hit.side*Math.min(.32,hit.closing*.018)
  car.roll+=hit.side*Math.min(.045,hit.closing*.003)
}

function topple(car:Run,hit:Impact,kind:Crash['kind'],offset=0){
  const {strength,side,end}=hit
  const twist=Math.sign(Math.abs(offset)>.08?offset:side || Math.sin(car.distance+car.x) || 1)
  const lateral=Math.abs(side)>.55
  const rate=4.4+strength*4.6
  car.impact=hit
  car.crash={
    kind,ticks:0,hit,spin:0,pitch:0,roll:car.roll,
    spinRate:twist*(2.1+2.7*strength+Math.min(2,Math.abs(offset))),
    pitchRate:end*rate*(lateral?.23:.78),
    rollRate:lateral?Math.sign(side)*rate:twist*rate*(.38+.23*Math.abs(Math.sin(car.distance))),
    lift:0,vertical:2.8+strength*2.1,compression:0,springSpeed:1.85,bounces:0
  }
  car.burstTicks=car.shockTicks=0
  car.boosting=car.brakingNow=false
  car.steer=car.yawRate=car.driftAngle=car.roll=car.acceleration=0
}

export function protectedCar(car:Run){
  return !!car.crash || car.protection>0
}

// Called once, before the contact solver changes either velocity.
export function racerImpact(player:Run,other:Run,normal:Normal){
  if(player.result || other.result || protectedCar(player) || protectedCar(other))return
  const a=normalSpeed(player,normal), b=normalSpeed(other,normal)
  const closing=a-b
  const shock=player.shockTicks>0 && player.speed>=14
  if(closing<(shock?.25:1.35))return
  const {nx,nz}=normal
  const reduced=mass(player)*mass(other)/(mass(player)+mass(other))
  const front=impact(player,normal,closing,reduced)
  const back=impact(other,{nx:-nx,nz:-nz},closing,reduced)
  const offset=(other.x-player.x)*nz-(other.distance-player.distance)*nx
  const headOn=front.end>.54 && back.end>.54 && a>0 && b<0
  const attacking=a>0 && a>=-b && player.speed>0
  const sideHit=Math.abs(front.side)>.65 && front.force>108000
  const nitro=player.boosting && closing>=3 && player.speed>=14
  // Cars already rolling away absorb more of a rear shunt through acceleration.
  const severe=front.force>=(front.end<-.8 && player.speed>20?450000:245000)
  if(headOn && closing>=23 || !attacking && severe){
    topple(player,front,'wreck',offset)
  }else if(attacking && !player.knockdownLock &&
      (shock || nitro || sideHit || player.speed>=36 && front.force>=94000)){
    if(shock)back.strength=Math.min(1,back.strength+.6)
    topple(other,back,'knockdown',offset)
    player.knockdownLock=Math.round(1.35/STEP)
    return
  }else scrape(player,front)
  scrape(other,back)
}

// The track constraint can remove all lateral velocity. Retain the incoming
// motion for both the impulse and the outgoing debris.
export function railImpact(car:Run,normal:Normal,speed:number,slide:number){
  const s=Math.sin(car.heading),c=Math.cos(car.heading)
  const forward=s*normal.nx+c*normal.nz,right=c*normal.nx-s*normal.nz
  const closing=speed*forward+slide*right
  if(car.result || protectedCar(car) || closing<1.35)return 0
  const hit=impact(car,normal,closing,mass(car))
  hit.speed=speed
  hit.slide=slide
  if(hit.force>(Math.abs(hit.end)>.68?340000:490000)){
    car.speed=speed-1.16*closing*forward
    car.slide=slide-1.16*closing*right
    topple(car,hit,'wreck')
  }else scrape(car,hit)
  return closing
}

export function trafficImpact(car:Run,normal:Normal,closing:number,oncoming:boolean){
  if(car.result || protectedCar(car) || closing<1.35)return
  const hit=impact(car,normal,closing,mass(car)*.35)
  // A yielding taxi can be pushed aside with nitro. Driving into the
  // front of an oncoming vehicle still wrecks a boosted car.
  const headOn=oncoming && hit.end>.55 && closing>=23
  if(!car.rival && (headOn || !car.boosting && hit.force>360000))topple(car,hit,'wreck')
  else scrape(car,hit)
}

export function landingImpact(car:Run,fallSpeed:number){
  if(car.rival || car.result || protectedCar(car))return
  if(Math.cos(car.roll)>0 && fallSpeed<24)return
  const hit=impact(car,{nx:Math.sin(car.yaw),nz:Math.cos(car.yaw)},Math.max(12,fallSpeed),mass(car))
  topple(car,hit,'wreck')
  car.crash!.vertical=Math.min(3,fallSpeed*.16)
  car.speed*=.6
}

export function advanceImpact(car:Run){
  if(car.protection>0)car.protection--
  if(car.knockdownLock>0)car.knockdownLock--
  if(car.impact)car.impact.age+=STEP
  const crash=car.crash
  if(!crash)return
  crash.ticks++
  crash.vertical-=9.81*STEP
  crash.lift+=crash.vertical*STEP
  if(crash.lift<=0){
    crash.lift=0
    if(crash.vertical< -1){
      crash.springSpeed=Math.min(3,-crash.vertical*.56)
      crash.vertical*=-.24
      crash.bounces++
    }else crash.vertical=0
  }
  crash.springSpeed-=(270*crash.compression+16*crash.springSpeed)*STEP
  crash.compression+=crash.springSpeed*STEP
  const drag=Math.exp(-STEP*(crash.lift>0?.28:5))
  crash.spin+=crash.spinRate*STEP
  crash.pitch+=crash.pitchRate*STEP
  crash.roll+=crash.rollRate*STEP
  crash.spinRate*=drag
  crash.pitchRate*=drag
  crash.rollRate*=drag
  const friction=Math.exp(-STEP*(crash.lift>0?.94:6))
  car.speed*=friction
  car.slide*=friction
}
