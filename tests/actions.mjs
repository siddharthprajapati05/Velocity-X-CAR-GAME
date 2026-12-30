import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newRun, STEP, NITRO_TICKS, tapNitro, updateSpeed, shockDuration} from '../src/driving.ts'
import {actionLayout, actionStep, breakProps, checkPass, queueTrick} from '../src/actions.ts'
import {advanceTrial, alpine, newTrialRun} from '../src/trial-route.ts'
import {newRace,advanceRace} from '../src/race.ts'
import {japan} from '../src/japan/route.ts'
import {harbor} from '../src/harbor/route.ts'
import {manhattan,laneCenter} from '../src/nyc/route.ts'
import {caldera,forkAt,gate} from '../src/caldera/route.ts'
import {desert} from '../src/desert/route.ts'
import cars from '../src/cars.json' with {type:'json'}

const tracks=[alpine,harbor,manhattan,desert,caldera,japan]
const gas={throttle:true,handbrake:false,brake:false,steer:0}
const id=cars[0].id
function drive(path,m,lane=0,car=id){
  const run=newRun(car),lap=newTrialRun(m,path)
  const p=path.circuitPoint(m,lane)
  run.x=p.x
  run.distance=p.z
  run.heading=run.yaw=Math.atan2(p.tangentX,p.tangentZ)
  run.speed=55
  run.started=true
  if(lap.traffic)lap.traffic.cars=[]
  return {run,lap}
}

test('second tap has one timing window, doubles the burn and returns to ordinary boost',()=>{
  for(const ticks of [0,35,36,60,84,85,180]){
    const {run}=drive(alpine,0)
    run.nitroTicks=NITRO_TICKS
    tapNitro(run)
    for(let i=0;i<ticks;i++)updateSpeed(run,gas,false)
    tapNitro(run)
    const perfect=ticks>=36 && ticks<=84
    assert.equal(run.shockTicks,perfect?shockDuration:0)
    const speed=run.speed
    updateSpeed(run,gas,false)
    assert.equal(run.nitroTicks,NITRO_TICKS-ticks-(perfect?2:1))
    assert.equal(run.speed-speed>20*STEP,perfect)
    for(let i=1;i<shockDuration;i++)updateSpeed(run,gas,false)
    assert.ok(run.boosting && !run.shockTicks)
    tapNitro(run)
    assert.equal(run.shockTicks,0)
  }
})

test('shockwave stops on brakes or depletion, including an odd last tick',()=>{
  for(const brake of [true,false]){
    const {run}=drive(alpine,0)
    run.nitroTicks=41
    tapNitro(run)
    for(let i=0;i<36;i++)updateSpeed(run,gas,false)
    tapNitro(run)
    assert.ok(run.shockTicks)
    for(let i=0;i<3;i++)updateSpeed(run,{...gas,brake},false)
    assert.ok(!run.boosting && !run.shockTicks)
    assert.equal(run.nitroTicks,brake?5:0)
  }
})

test('shockwave converts a light attacking shunt into one rewarded knockdown',()=>{
  for(const shock of [true,false]){
    const {run,lap}=drive(alpine,0)
    const race=newRace(run,lap,id),rival=race.rivals[0]
    race.waiting=false
    race.countdown=0
    lap.progress=run.distance=40
    run.speed=46
    run.boosting=true
    run.shockTicks=shock?120:0
    run.nitroTicks=240
    rival.lap.progress=rival.run.distance=44.405
    rival.run.x=0
    rival.run.speed=45
    for(let i=0;i<8;i++)advanceRace(race,gas)
    assert.equal(!!rival.run.crash,shock)
    assert.equal(run.nitroTicks,shock?240-16+180:240-8)
    if(shock)assert.equal(lap.actions.notice,'Knockdown')
  }
})

test('all 12 cars can complete either stunt and land on every launch station',()=>{
  for(const path of tracks)for(const lip of actionLayout(path).lips){
    const pad=actionLayout(path).pads.find(p=>p.m===lip)
    const lane=pad?.lane??(path===manhattan?laneCenter(lip,1):path===caldera && forkAt(lip)?5.8:0)
    for(const car of cars)for(const trick of ['Barrel roll','Flat 360']){
      const {run,lap}=drive(path,lip-23,lane,car.id)
      if(path===manhattan)lap.deck=1
      queueTrick(run,lap,trick)
      let peak=0
      for(let tick=0;tick<370;tick++){
        advanceTrial(run,lap,gas)
        peak=Math.max(peak,lap.actions.rotation)
        if(peak && !lap.airborne)break
      }
      const label=car.id+' '+lip+' '+trick
      assert.equal(peak,1,label)
      assert.ok(!lap.airborne && !run.crash && lap.actions.trick===null,label)
      assert.ok(run.nitroTicks>=(trick==='Barrel roll'?216:180),label)
      assert.equal(lap.actions.landing,42)
    }
  }
})

test('missing a ramp clears the request, late inputs cannot fake a stunt, and an inverted landing wrecks',()=>{
  const miss=drive(alpine,75)
  queueTrick(miss.run,miss.lap,'Flat 360')
  for(let i=0;i<125;i++)advanceTrial(miss.run,miss.lap,gas)
  assert.equal(miss.lap.actions.pending,null)
  assert.equal(miss.run.nitroTicks,0)
  for(const inverted of [true,false]){
    const {run,lap}=drive(alpine,128,7.9)
    lap.airborne=lap.actions.padFlight=true
    lap.actions.flight=63
    lap.height=.02
    lap.verticalSpeed=-5
    if(inverted){
      lap.actions.trick='Barrel roll'
      lap.actions.rotation=.5
    }else queueTrick(run,lap,'Barrel roll')
    advanceTrial(run,lap,gas)
    assert.equal(!!run.crash,inverted)
    assert.equal(run.nitroTicks,inverted?0:72)
    assert.equal(lap.actions.trick,null)
  }
})

test('one shared prop break per race, no midair smashes, retry restores each course',()=>{
  for(const path of tracks){
    const prop=actionLayout(path).props[0]
    const {run,lap}=drive(path,prop.m,prop.lane)
    const race=newRace(run,lap,id)
    run.distance=prop.z
    lap.progress=prop.m
    lap.airborne=true
    breakProps(run,lap)
    assert.equal(run.nitroTicks,0)
    lap.airborne=false
    for(let i=0;i<10;i++)breakProps(run,lap)
    assert.equal(run.nitroTicks,22)
    assert.ok(race.rivals.every(r=>r.lap.actions.broken.has(prop)))
    assert.equal(newTrialRun(0,path).actions.broken.size,0)
  }
})

test('a near miss pays on clearance, not on contact or separated decks',()=>{
  for(const mode of ['clean','contact','height','wide']){
    const {run,lap}=drive(alpine,100)
    const other={speed:18,halfLength:2.2,x:mode==='wide'?3.5:2.42,distance:107}
    if(mode==='contact')lap.actions.blocked.set(other,3)
    for(const gap of [7,2,.4,-1,-4]){
      other.distance=run.distance+gap
      checkPass(run,lap,other,mode==='height'?5:0)
      assert.equal(run.nitroTicks,0)
    }
    other.distance=94
    for(let i=0;i<5;i++)checkPass(run,lap,other,mode==='height'?5:0)
    assert.equal(run.nitroTicks,mode==='clean'?36:0)
  }
})

test('continuous drifts cap at 20%, charge caps at full, and glass pays only once',()=>{
  const {run,lap}=drive(alpine,100)
  run.driftAngle=.38
  for(let i=0;i<400;i++)actionStep(run,lap,false,.5)
  assert.equal(run.nitroTicks,144)
  lap.barrier=true
  actionStep(run,lap,false,.5)
  lap.barrier=false
  run.nitroTicks=715
  for(let i=0;i<60;i++)actionStep(run,lap,false,.5)
  assert.equal(run.nitroTicks,NITRO_TICKS)
  const pane=drive(caldera,gate-3)
  for(let i=0;i<16;i++)advanceTrial(pane.run,pane.lap,gas)
  assert.equal(pane.run.nitroTicks,22)
})
