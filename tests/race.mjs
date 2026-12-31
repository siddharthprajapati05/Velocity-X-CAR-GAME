import { tapLaunch, launchWindow, burstTime, raceSkills, recordPhoto } from '../src/race-skills.ts'
import { japan } from '../src/japan/route.ts'
import { caldera } from '../src/caldera/route.ts'
import { harbor } from '../src/harbor/route.ts'
import { desert } from '../src/desert/route.ts'
import { harborPickups } from '../src/pickups.ts'

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activateNitro, newRun, NITRO_TICKS, STEP } from '../src/driving.ts'
import { advanceRace, newRace } from '../src/race.ts'
import { FIRST_BEND, BRIDGE_HEIGHT, TRIAL_LENGTH, alpine, newTrialRun, roadHeight } from '../src/trial-route.ts'
import { manhattan, laneCenter } from '../src/nyc/route.ts'
import cars from '../src/cars.json' with {type:'json'}

const gas={throttle:true,brake:false,handbrake:false,steer:0}
const coast={...gas,throttle:false}
function steering(run,lap,lookaheadSeconds=.28) {
  const offset=lap.path===manhattan?laneCenter(lap.progress,lap.deck):lap.deck*5.8
  const target=lap.path.circuitPoint(lap.progress+Math.max(4.2,run.speed*lookaheadSeconds),offset)
  const angle=Math.atan2(target.x-run.x,target.z-run.distance)-run.heading
  const error=Math.atan2(Math.sin(angle),Math.cos(angle))
  return Math.max(-1,Math.min(1,error*3.3))
}

test('every car can win with road nitro against five different Alpine opponents',()=>{
  for(const car of cars) {
    const player=newRun(car.id)
    const lap=newTrialRun()
    const race=newRace(player,lap,car.id)
    assert.equal(new Set([car.id,...race.rivals.map(r=>cars[r.index].id)]).size,6)
    let highest=0
    for(let i=0;i<195/STEP;i++){
      const steer=steering(player,lap,.30)
      if(Math.abs(steer)<.23 && lap.path.assistedSpeed(lap.progress,player)>62)activateNitro(player)
      advanceRace(race,{...gas,steer})
      highest=Math.max(highest,roadHeight(player.x,player.distance))
    }
    assert.equal(highest,BRIDGE_HEIGHT,car.name)
    assert.equal(race.place,1,car.name)
    assert.ok(race.field.every(({run,lap})=>run.result && run.speed===0 && lap.progress>TRIAL_LENGTH+16))
    assert.ok(race.rivals.every(r=>r.run.result.time>player.result.time))
  }
})

test('a nitro run keeps a rival within ten seconds on every circuit',()=>{
  for(const [name,path] of Object.entries({alpine,manhattan,desert,harbor,caldera,japan})){
    const id='bmw-m3',player=newRun(id),lap=newTrialRun(-4,path)
    const race=newRace(player,lap,id)
    for(let i=0;i<260/STEP && !race.field.every(e=>e.run.result);i++){
      const steer=steering(player,lap)
      if(Math.abs(steer)<.23 && path.assistedSpeed(lap.progress,player)>62)activateNitro(player)
      advanceRace(race,{...gas,steer})
    }
    assert.ok(race.field.every(e=>e.run.result),name)
    const fastest=Math.min(...race.rivals.map(r=>r.run.result.time))
    const gap=fastest-player.result.time
    assert.ok(Math.abs(gap)<10,name+' fastest rival gap '+gap)
  }
})

test('rivals stay close after an overtake and can retake the lead on both tracks',()=>{
  for(const path of [alpine,manhattan]){
    const id='bmw-m3'
    const player=newRun(id)
    const lap=newTrialRun(-4,path)
    const race=newRace(player,lap,id)
    let leading=false,passed=false
    for(let i=0;i<150/STEP && lap.progress<4500;i++){
      if(lap.progress>=150 && lap.progress<151)activateNitro(player)
      const gap=lap.progress-Math.max(...race.rivals.map(r=>r.lap.progress))
      if(lap.progress>600 && gap>0 && gap<50 && !player.boosting)leading=true
      advanceRace(race,{...gas,throttle:!leading,steer:steering(player,lap)})
      if(leading && race.place>1){passed=true;break}
    }
    assert.ok(passed,'a rival should pass when the leader lifts off')
  }
})

test('the three second countdown holds the grid and records reaction time',()=>{
  const player=newRun(cars[1].id)
  const race=newRace(player,newTrialRun(),cars[1].id)
  const startingPosition=player.distance
  for(let i=0;i<360;i++) advanceRace(race,gas)
  assert.equal(player.distance,startingPosition)
  assert.ok(race.field.every(({run})=>run.elapsed===0))
  for(let i=0;i<120;i++) advanceRace(race,coast)
  assert.equal(player.distance,startingPosition)
  assert.ok(Math.abs(player.elapsed-1)<1e-8)
  assert.ok(race.rivals.every(({run})=>run.speed>0))
})

function contactRace() {
  const player=newRun(cars[0].id)
  const race=newRace(player,newTrialRun(),cars[0].id)
  race.waiting=false
  race.countdown=0
  function place(i,x,z,speed) {
    const {run,lap}=race.field[i]
    run.x=x
    lap.progress=run.distance=z
    run.speed=speed
    return run
  }
  return {race,place}
}

test('a rival collects the real first bottle, spends its charge and leaves nothing to double-collect',()=>{
  const {race,place}=contactRace()
  const player=place(0,0,26,36)
  const bot=place(1,0,47.7,36)
  race.rivals[0].lane=1
  bot.elapsed=1
  assert.equal(advanceRace(race,gas),undefined)
  assert.deepEqual([...race.taken],[0])
  assert.equal(bot.nitroTicks,NITRO_TICKS*.30)
  advanceRace(race,gas)
  assert.ok(bot.boosting)
  assert.equal(bot.nitroTicks,NITRO_TICKS*.30-1)
  for(let tick=0;tick<100;tick++)advanceRace(race,gas)
  assert.ok(race.field[0].lap.progress>55)
  assert.equal(player.nitroTicks,0)
  assert.equal(race.rivals[1].run.nitroTicks,0)
  assert.equal(newRace(newRun(cars[0].id),newTrialRun(),cars[0].id).taken.size,0)
})

test('a race canister returns once after 1.5 seconds for a trailing driver',()=>{
  const {race,place}=contactRace()
  const leader=place(1,0,48,36)
  race.rivals[0].lane=1
  leader.elapsed=1
  advanceRace(race,coast)
  for(let i=1;i<1.5/STEP;i++)advanceRace(race,coast)
  assert.ok(race.taken.has(0))
  advanceRace(race,coast)
  assert.ok(!race.taken.has(0))
  const player=place(0,0,48,36)
  assert.deepEqual(advanceRace(race,gas),{index:0,percent:30})
  assert.equal(player.nitroTicks,NITRO_TICKS*.3)
  for(let i=0;i<2/STEP;i++)advanceRace(race,gas)
  assert.ok(race.taken.has(0))
})

test('a parked collector must clear the pickup, but an eliminated one cannot block it',()=>{
  for(const eliminate of [false,true]){
    const {race,place}=contactRace()
    // Leave the last rival stationary on the first pickup.
    for(let i=0;i<5;i++)place(i,0,90+i*10,25)
    place(5,0,50,0)
    race.rivals[4].delay=5
    if(eliminate)race.elimination={ticks:1800,remaining:1,lastOut:'',elapsed:0}
    advanceRace(race,gas)
    assert.ok(race.taken.has(0))
    for(let i=0;i<1.5/STEP;i++)advanceRace(race,gas)
    assert.equal(race.taken.has(0),!eliminate)
    if(!eliminate){
      place(5,0,60,0)
      advanceRace(race,gas)
      assert.ok(!race.taken.has(0))
    }
  }
})

test('rivals wait for a safe gap before moving out to pass',()=>{
  for(const blocked of [false,true]){
    const {race,place}=contactRace()
    place(0,-4.4,105,33)
    const bot=place(1,-4.4,80,45)
    place(2,blocked?0:4.4,62,61)
    bot.elapsed=5
    advanceRace(race,gas)
    assert.equal(race.rivals[0].lane,blocked?0:1)
    assert.ok(Math.abs(bot.x+4.4)<.01)
    if(!blocked){
      for(let tick=0;tick<100;tick++)advanceRace(race,gas)
      assert.ok(bot.x>-4 && bot.x<0)
    }
  }
})

test('both tracks support high-speed straights, lane changes and earned bot boosts',()=>{
  for(const path of [alpine,manhattan]){
    const id='bmw-m3',player=newRun(id),lap=newTrialRun(-4,path)
    const race=newRace(player,lap,id)
    const stats=race.rivals.map(r=>({peak:0,lane:r.lane,moves:0,charged:false,boosted:false}))
    for(let i=0;i<210/STEP && !player.result;i++){
      advanceRace(race,{...gas,steer:steering(player,lap)})
      for(const [j,r] of race.rivals.entries()){
        const s=stats[j]
        s.peak=Math.max(s.peak,r.run.speed*3.6)
        if(r.lane!==s.lane){
          assert.equal(Math.abs(s.lane-r.lane),1)
          s.lane=r.lane
          s.moves++
        }
        if(r.run.boosting){
          assert.ok(s.charged)
          s.boosted=true
        }
        if(r.run.nitroTicks>0)s.charged=true
      }
    }
    assert.ok(player.result)
    assert.ok(stats.every(s=>s.moves>=2))
    assert.ok(stats.filter(s=>s.boosted).length>=3)
    assert.ok(stats.filter(s=>s.peak>=270 && s.peak<302).length>=4)
  }
})

test('bumper hits transfer speed and both cars keep moving',()=>{
  for (const frontSpeed of [0,14,21]) {
    const {race,place}=contactRace()
    const rear=place(0,0,6,22)
    const front=place(1,0,10.405,frontSpeed)
    advanceRace(race,gas)
    assert.ok(rear.speed>7 && rear.speed<22)
    assert.ok(front.speed>frontSpeed && front.speed>rear.speed)
    assert.ok(front.distance-rear.distance>=4.4)
    assert.ok(rear.distance>6 && front.distance>10.405)
    for(const {run,lap} of race.field.slice(0,2)) {
      assert.ok(Math.abs(lap.progress-run.distance)<1e-8)
      assert.ok(run.wheelTravel>0)
      assert.equal(run.elapsed,STEP)
    }
    for(let i=0;i<60;i++) advanceRace(race,gas)
    assert.ok(rear.distance>10 && front.distance>15)
  }
})

test('glancing contact bounces cars apart without killing forward speed',()=>{
  for(const side of [-1,1]) {
    const {race,place}=contactRace()
    const player=place(0,-side*2.22,7,19)
    const other=place(1,0,7,19)
    player.yaw=player.heading=side*0.1
    advanceRace(race,gas)
    assert.ok(side*player.slide<-1 && side*other.slide>1)
    const gap=Math.abs(player.x-other.x)
    for(let i=0;i<8;i++) advanceRace(race,gas)
    assert.ok(Math.abs(player.x-other.x)>gap+0.05)
    assert.ok(player.speed>18 && other.speed>18)
    assert.ok(player.distance>8 && other.distance>8)
  }
})

test('three cars rubbing along a rail keep rolling inside the road',()=>{
  const {race,place}=contactRace()
  const inside=place(0,5.29,6,18)
  const middle=place(1,7.3,6,18)
  const outside=place(2,9.3,6,18)
  inside.slide=4
  for(let i=0;i<10;i++){
    advanceRace(race,gas)
    assert.ok(outside.x<=9.301)
    assert.ok(middle.x-inside.x>1.995 && outside.x-middle.x>1.995)
    assert.ok([inside,middle,outside].every(car=>car.speed>17.5))
  }
})

test('a collision at the line uses the final positions for race timing',()=>{
  const {race,place}=contactRace()
  const player=place(0,0,-0.14,20)
  place(1,0,4.27,0)
  race.field[0].lap.progress+=TRIAL_LENGTH
  advanceRace(race,gas)
  assert.ok(player.distance<0 && race.field[0].lap.progress<TRIAL_LENGTH)
  assert.equal(player.result,null)
  advanceRace(race,gas)
  assert.ok(player.result.time>STEP && player.result.time<=2*STEP)
})

test('player can hold a drift with five opponents on the track',()=>{
  const {race,place}=contactRace()
  const player=place(0,0,FIRST_BEND.start,42)
  for(let i=0;i<180;i++) advanceRace(race,{...gas,steer:-1,handbrake:true})
  assert.ok(player.driftScore>400 && player.speed>35)
  assert.ok(race.rivals.every(({run})=>run.driftScore===0))
})

test('Elimination ignores staging time, removes last place on the exact tick and freezes the result',()=>{
  for(const path of [harbor,alpine,manhattan,desert,caldera,japan]){
    const player=newRun('bmw-m3')
    const race=newRace(player,newTrialRun(-4,path),'bmw-m3',15)
    for(let i=0;i<120;i++)advanceRace(race,coast)
    for(let i=0;i<3/STEP;i++)advanceRace(race,gas)
    assert.equal(race.elimination.remaining,15/STEP)
    for(let i=1;i<15/STEP;i++)advanceRace(race,coast)
    assert.equal(player.result,null)
    assert.equal(race.elimination.remaining,1)
    advanceRace(race,coast)
    assert.equal(player.result.time,15)
    assert.equal(race.place,6)
    advanceRace(race,gas)
    assert.equal(race.elimination.remaining,0)
    assert.equal(player.speed,0)
  }
})

test('Neon Harbor Quick Play finishes at the first lap line with all five rivals',()=>{
  const id='bmw-m3',player=newRun(id),lap=newTrialRun(-4,harbor)
  const race=newRace(player,lap,id)
  assert.equal(race.elimination,undefined)
  for(let i=0;i<120/STEP && !player.result;i++){
    advanceRace(race,{...gas,steer:steering(player,lap)})
  }
  assert.ok(player.result)
  assert.ok(lap.progress>=harbor.length && lap.progress<harbor.length+1)
  assert.equal(lap.loops,0)
  assert.equal(race.rivals.length,5)
})

test('Neon Harbor loops through five timed rounds and retires one distinct rival per round',()=>{
  assert.ok(Math.abs(harbor.length-3200)<1e-6)
  assert.equal(harbor.bends.length,8)
  for(let m=0;m<3200;m+=2){
    const {x,z}=harbor.circuitPoint(m,9.3)
    const near=harbor.projectOntoTrial(x,z)
    assert.ok(Math.abs(near.meters-m)<1e-6)
    assert.ok(Math.abs(near.distanceSquared-9.3**2)<1e-6)
  }
  for(const interval of [15,20,25,30]){
    const player=newRun('bmw-m3'),lap=newTrialRun(-4,harbor)
    const race=newRace(player,lap,'bmw-m3',interval)
    assert.equal(race.bottles,harborPickups)
    const removed=new Set()
    for(let i=0;i<3/STEP;i++)advanceRace(race,gas)
    for(let round=1;round<=5;round++){
      const field=[...race.rivals]
      for(let tick=0;tick<interval/STEP;tick++){
        const steer=steering(player,lap,.31)
        if(Math.abs(steer)<.23 && harbor.assistedSpeed(lap.progress,player)>62)activateNitro(player)
        advanceRace(race,{...gas,steer})
      }
      assert.equal(race.field.length,6-round)
      assert.equal(race.rivals.length,5-round)
      assert.deepEqual(race.field.slice(1),race.rivals)
      const retired=field.find(r=>!race.rivals.includes(r))
      assert.ok(retired && !removed.has(retired.slot))
      removed.add(retired.slot)
      assert.equal(race.elimination.lastOut,cars[retired.index].name)
      if(round<5)assert.equal(player.result,null)
    }
    assert.ok(lap.loops>=1)
    assert.equal(player.result.time,interval*5)
    assert.equal(race.place,1)
  }
})

test('perfect start needs a single timed tap and throttle at GO, with no charge cost',()=>{
  for(const ticks of [launchWindow+1,launchWindow,1]){
    for(const input of [gas,coast]){
      const {race}=contactRace()
      race.countdown=ticks
      tapLaunch(race)
      for(let i=0;i<ticks;i++){
        advanceRace(race,gas)
        if(i===0)tapLaunch(race)
      }
      assert.equal(race.player.speed,0)
      advanceRace(race,input)
      const perfect=ticks<=launchWindow && input.throttle
      assert.equal(race.player.burstTicks,perfect?burstTime-1:0)
      assert.equal(race.player.nitroTicks,0)
      if(perfect)assert.ok(race.player.speed>race.player.power*STEP)
      advanceRace(race,{...gas,brake:true})
      assert.equal(race.player.burstTicks,0)
    }
  }
})

test('a sustained tow followed by a lane change releases one slingshot without consuming nitro',()=>{
  const {race,place}=contactRace()
  const player=place(0,0,5,32)
  place(1,0,24,32)
  race.rivals[0].lane=1
  player.nitroTicks=108
  for(let i=0;i<121;i++)advanceRace(race,gas)
  assert.equal(race.skills.charge,120)
  assert.equal(player.burstTicks,0)
  assert.equal(race.skills.source,0)
  player.x=2.1
  const before=player.speed
  advanceRace(race,gas)
  assert.ok(player.speed-before>10*STEP)
  assert.equal(player.nitroTicks,108)
  assert.equal(race.skills.burst,'Slingshot')
  assert.equal(race.skills.charge,0)
  assert.ok(player.burstTicks>0)
  activateNitro(player)
  advanceRace(race,gas)
  assert.equal(player.burstTicks,0)
  assert.equal(player.nitroTicks,107)
})

test('slipstream cannot be banked across contact, jumps, slow traffic, decks or laps',()=>{
  for(const block of ['deck','air','laps','speed','barrier','protection','hit','distance']){
    const {race,place}=contactRace()
    const player=place(0,0,70,43)
    const lead=place(1,0,90,42)
    const lap=race.field[0].lap
    for(let i=0;i<120;i++)raceSkills(race,gas)
    assert.equal(race.skills.charge,120)
    if(block==='deck')lap.deck=-1
    if(block==='air')lap.airborne=true
    if(block==='laps')lap.loops=1
    if(block==='speed')lead.speed=15
    if(block==='barrier')lap.barrier=true
    if(block==='protection')lead.protection=12
    if(block==='hit')lap.actions.blocked.set(lead,player.elapsed+3)
    if(block==='distance')place(1,0,121,42)
    player.x=3
    raceSkills(race,gas)
    assert.equal(race.skills.charge,0,block)
    assert.equal(player.burstTicks,0,block)
  }
})

test('rivals choose the clearer exit and anticipate a player cutting across their lane',()=>{
  for(const blocked of [false,true]){
    const {race,place}=contactRace()
    place(0,0,102,38)
    const bot=place(1,0,80,45)
    place(2,4.4,135,blocked?25:45)
    bot.elapsed=5
    race.rivals[0].lane=1
    advanceRace(race,gas)
    assert.equal(race.rivals[0].lane,blocked?0:2)
  }
  for(const cut of [false,true]){
    const {race,place}=contactRace()
    const player=place(0,3.8,91,28)
    player.heading=player.yaw=cut?-.23:0
    const bot=place(1,0,80,46)
    bot.elapsed=1
    race.rivals[0].lane=1
    advanceRace(race,gas)
    assert.equal(bot.brakingNow,cut)
  }
})

test('photo finish compares interpolated crossing times in either order and omits distant rivals',()=>{
  for(const gap of [-2,2,15]){
    const {race,place}=contactRace()
    for(let i=2;i<6;i++)place(i,-4.4,-50-10*i,38)
    place(0,0,-18,42)
    place(1,4.4,-18+gap,42)
    race.rivals[0].lane=2
    for(const {lap} of race.field.slice(0,2))lap.progress+=TRIAL_LENGTH
    for(let i=0;i<75;i++)advanceRace(race,gas)
    const delta=race.player.result.time-race.rivals[0].run.result.time
    if(gap===15)assert.equal(race.skills.photo,undefined)
    else assert.deepEqual(race.skills.photo,{slot:0,delta})
    assert.equal(race.place,gap<0?1:2)
  }
})

test('a three-car photo waits for the closest rival before choosing the camera target',()=>{
  const {race}=contactRace()
  for(const {run} of race.field)run.elapsed=90.01
  race.player.result={time:90,kmh:202}
  race.rivals[0].run.result={time:89.85,kmh:211}
  recordPhoto(race)
  assert.equal(race.skills.photo,undefined)
  for(const {run} of race.field)run.elapsed=90.1
  race.rivals[2].run.result={time:90.07,kmh:242}
  recordPhoto(race)
  assert.equal(race.skills.photo.slot,2)
  assert.ok(Math.abs(race.skills.photo.delta+.07)<1e-8)
})
