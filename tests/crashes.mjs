import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { activateNitro, newRun, STEP } from '../src/driving.ts'
import { knockdownTicks, wreckTicks, slowMotion } from '../src/impact.ts'
import { advanceRace, newRace } from '../src/race.ts'
import { advanceTrial, alpine, newTrialRun } from '../src/trial-route.ts'
import { manhattan, laneCenter, ground } from '../src/nyc/route.ts'
import { desert, profile } from '../src/desert/route.ts'
import { caldera, elevation } from '../src/caldera/route.ts'
import { japan, heightAt } from '../src/japan/route.ts'
import { harbor } from '../src/harbor/route.ts'
import { safeEye } from '../src/crash-camera.ts'
import { poseCrash } from '../src/crash-effects.ts'
import cars from '../src/cars.json' with {type:'json'}

const coast={steer:0,handbrake:false,throttle:false,brake:false}
const gas={...coast,throttle:true}
function grid(id=cars[0].id,path=alpine){
  const player=newRun(id),lap=newTrialRun(-4,path)
  const race=newRace(player,lap,id)
  race.waiting=false
  race.countdown=0
  const rival=race.rivals[0],other=rival.run
  player.distance=lap.progress=100
  other.distance=rival.lap.progress=100+player.halfLength+other.halfLength+.01
  other.x=0
  return {player,lap,race,other,rival}
}

test('a high closing speed knocks down a rival across all cars and maps',()=>{
  for(const {id} of cars)for(const path of [alpine,manhattan,desert,caldera,japan,harbor]){
    const {player,race,other}=grid(id,path)
    player.speed=60
    other.speed=30
    advanceRace(race,gas)
    assert.equal(other.crash?.kind,'knockdown',id)
    assert.ok(other.impact.force>200000 && other.impact.end<-.9)
    assert.ok(!player.crash && player.speed>50)
    const shot=other.crash
    for(let i=0;i<knockdownTicks;i++)advanceRace(race,gas)
    assert.equal(shot,other.crash)
    assert.ok(shot.lift>.6 && Math.abs(shot.spin)>1)
    assert.ok(Math.abs(shot.ticks*STEP/slowMotion-1.2)<.02)
    for(let i=0;i<180;i++)advanceRace(race,gas)
    assert.ok(!other.crash && other.protection>0 && other.speed>0)
    assert.ok(shot.bounces>0)
  }
})

test('a closing nitro strike triggers at lower speed while rubbing and separating do not',()=>{
  for(const boost of [false,true]){
    const {player,race,other}=grid()
    player.speed=31
    other.speed=26
    player.started=true
    player.nitroTicks=40
    if(boost)activateNitro(player)
    advanceRace(race,gas)
    assert.equal(!!other.crash,boost)
    if(!boost)assert.ok(player.impact && !player.crash)
    else assert.ok(player.boosting)
  }
  const {player,race,other}=grid()
  player.speed=50
  other.speed=53
  other.distance-=.12
  advanceRace(race,gas)
  assert.ok(!player.impact && !other.impact)
})

test('opposite side hits reverse roll, with isolation across decks and elevation',()=>{
  for(const sign of [-1,1])for(const separation of ['height','branch','none']){
    const {player,lap,race,other,rival}=grid()
    player.speed=other.speed=34
    player.slide=sign*13
    other.x=sign*2.02
    other.distance=rival.lap.progress=100
    if(separation==='height')lap.height=5
    if(separation==='branch'){lap.deck=1;rival.lap.deck=-1}
    advanceRace(race,gas)
    if(separation==='none')assert.equal(Math.sign(other.crash.rollRate),-sign)
    else assert.ok(!other.impact && !player.impact)
  }
})

test('head-on and high-energy incoming hits disable controls, then grant finite collision immunity',()=>{
  for(const headOn of [true,false]){
    const {race,player,other,rival}=grid()
    player.speed=22
    other.speed=75
    if(headOn)other.heading=other.yaw=Math.PI
    else other.distance=rival.lap.progress=95.55
    advanceRace(race,gas)
    const shot=player.crash
    assert.equal(shot?.kind,'wreck')
    player.nitroTicks=70
    activateNitro(player)
    assert.ok(!player.boosting)
    for(let i=1;i<wreckTicks;i++){
      advanceRace(race,{...gas,steer:1,handbrake:true})
      assert.equal(player.crash,shot)
      assert.equal(player.steer,0)
      assert.equal(player.nitroTicks,70)
    }
    advanceRace(race,gas)
    assert.ok(!player.crash && !player.impact)
    assert.equal(player.speed,0)
    assert.equal(player.protection,180)
    other.x=player.x
    other.distance=rival.lap.progress=player.distance+3
    other.speed=40
    other.heading=other.yaw=Math.PI
    advanceRace(race,gas)
    assert.ok(!player.impact && player.speed>0)
    for(let i=1;i<180;i++)advanceRace(race,gas)
    assert.equal(player.protection,0)
  }
})

test('rail wrecks recover on the correct branch, grade and tangent without changing the lap',()=>{
  for(const [path,m,deck,floor] of [
    [alpine,320,0,()=>0],[harbor,120,0,()=>0],[japan,3200,0,heightAt],
    [japan,3000,1,heightAt],[japan,10120,-1,heightAt],
    [desert,685,1,m=>profile(m,1).height],[desert,4050,-1,m=>profile(m,-1).height],
    [manhattan,602,1,m=>ground(m,1)],[manhattan,605,-1,()=>0],
    [caldera,2250,1,elevation],[caldera,5100,-1,elevation]
  ]){
    const player=newRun('porsche-911-gt3-rs'),lap=newTrialRun(m,path)
    lap.deck=deck
    lap.height=floor(m)
    if(lap.traffic)lap.traffic.cars=[]
    const center=path===manhattan?laneCenter(m,deck):deck*5.8
    const sign=deck || 1
    const p=path.circuitPoint(m,center+sign*(deck?3.64:9.29))
    player.x=p.x
    player.distance=p.z
    player.yaw=player.heading=Math.atan2(p.tangentX,p.tangentZ)+sign*Math.PI/2
    player.speed=52
    advanceTrial(player,lap,gas)
    assert.equal(player.crash?.kind,'wreck',String(m))
    for(let i=0;i<wreckTicks;i++)advanceTrial(player,lap,gas)
    assert.ok(!player.crash && player.protection>0)
    assert.ok(Math.abs(lap.progress-m)<1)
    assert.equal(lap.deck,deck)
    assert.ok(Math.abs(lap.height-floor(lap.progress))<.001)
    const line=path.circuitPoint(lap.progress)
    assert.equal(player.heading,Math.atan2(line.tangentX,line.tangentZ))
    assert.equal(player.heading,player.yaw)
    advanceTrial(player,lap,gas)
    assert.ok(!lap.barrier && player.speed>0)
  }
})

test('an inverted landing wrecks, an upright one lands normally, and the roof clears the road',()=>{
  for(const roll of [0,Math.PI]){
    const car=newRun(cars[0].id),lap=newTrialRun(100,caldera)
    car.distance=100
    car.speed=32
    car.roll=roll
    lap.height=.01
    lap.airborne=true
    lap.verticalSpeed=-8
    advanceTrial(car,lap,coast)
    assert.equal(!!car.crash,!!roll)
    if(!roll)continue
    const rig=new T.Group()
    for(let i=0;i<wreckTicks-1;i++){
      rig.position.set(0,0,0)
      rig.rotation.set(0,0,0)
      poseCrash(rig,car,1.35)
      for(const x of [-.97,.97])for(const y of [0,1.35])for(const z of [-2.2,2.2]){
        const p=new T.Vector3(x,y,z).applyQuaternion(rig.quaternion).add(rig.position)
        assert.ok(p.y>-.09)
      }
      advanceTrial(car,lap,coast)
    }
  }
})

test('cinematic lens stays between tunnel walls and on the selected overpass',()=>{
  for(const [m,deck] of [[1650,0],[640,1],[640,-1]]){
    const lap=newTrialRun(m,manhattan)
    lap.deck=deck
    const center=laneCenter(m,deck)
    for(const side of [-1,1]){
      const p=manhattan.circuitPoint(m,center+side*16)
      const eye=new T.Vector3(p.x,side*100,p.z)
      safeEye(eye,lap)
      const c=manhattan.circuitPoint(m,center)
      assert.ok(Math.hypot(eye.x-c.x,eye.z-c.z)<(deck?5:10.5))
      const y=eye.y-ground(m,deck)
      assert.ok(y>=.47 && y<5)
    }
  }
})

test('boost does not prevent a head-on wreck with city traffic',()=>{
  const run=newRun('audi-r8'),lap=newTrialRun(0,manhattan)
  const car=lap.traffic.cars[1]
  run.x=car.x
  lap.progress=run.distance=car.m+4.55
  run.heading=run.yaw=Math.PI
  run.started=true
  run.speed=38
  run.nitroTicks=120
  activateNitro(run)
  advanceTrial(run,lap,gas)
  assert.equal(run.crash?.kind,'wreck')
  assert.ok(!run.boosting)
})
