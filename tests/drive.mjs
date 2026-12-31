import { test } from 'node:test'
import { carSpecs } from '../src/car-specs.ts'
import { transmission } from '../src/engine.ts'
import assert from 'node:assert/strict'
import { activateNitro, contact, frontWheelAngle, newRun, STEP } from '../src/driving.ts'
import { advanceTrial, alpine, assistedSpeed, FIRST_BEND, circuitPoint, newTrialRun, projectOntoTrial, TRIAL_LENGTH } from '../src/trial-route.ts'
import { manhattan } from '../src/nyc/route.ts'
import cars from '../src/cars.json' with {type:'json'}

const coast={throttle:false,brake:false,handbrake:false,steer:0}
const gas={...coast,throttle:true}
const brake={...coast,brake:true}

test('garage specs match each car on the starting straight and first bend',()=>{
  for(const {id} of cars){
    const specs=carSpecs(id)
    const run=newRun(id),lap=newTrialRun(0)
    while(run.speed<100/3.6 && run.elapsed<10)advanceTrial(run,lap,gas)
    assert.ok(Math.abs(run.elapsed-specs.sprint)<1e-8,id)
    assert.ok(specs.sprint>0 && specs.sprint<10,id)

    run.speed=100/3.6
    const start=lap.progress
    while(run.speed>0 && run.elapsed<20)advanceTrial(run,lap,brake)
    assert.ok(Math.abs(lap.progress-start-specs.stoppingDistance)<1e-6,id)
    const bendSpeed=assistedSpeed(FIRST_BEND.start+1,run)
    assert.ok(Math.abs(bendSpeed**2/FIRST_BEND.radius-specs.grip*9.80665)<1e-6,id)
    assert.ok(specs.cylinders>=6 && specs.cylinders<=16,id)
    assert.equal(specs.gears,transmission(specs.nitroSpeed/3.6,1,true).gear)
    assert.equal(specs.nitroSpeed,assistedSpeed(0,run,true)*3.6)
    assert.equal(specs.nitroSeconds,6)
    assert.ok(specs.topSpeed>200 && specs.topSpeed<specs.nitroSpeed,id)
  }
  assert.ok(carSpecs('bugatti-chiron').topSpeed>carSpecs('toyota-supra').topSpeed)
})

test('Porsche and BMW bumpers touch at 5.181 metres',()=>{
  const porsche=newRun('porsche-911-gt3-rs'),bmw=newRun('bmw-m3')
  bmw.distance=5.171
  assert.ok(Math.abs(contact(porsche,bmw).depth-.01)<1e-8)
  bmw.distance=5.191
  assert.equal(contact(porsche,bmw),undefined)
})

test('BMW bumpers touch a standard car at 4.741 metres in either order',()=>{
  const bmw=newRun('bmw-m3'),other=newRun('toyota-supra')
  other.distance=4.721
  for(const [a,b] of [[bmw,other],[other,bmw]])assert.ok(Math.abs(contact(a,b).depth-.02)<1e-8)
  other.distance=4.751
  assert.equal(contact(bmw,other),undefined)
  bmw.yaw=Math.PI/2
  other.distance=3.19
  assert.ok(Math.abs(contact(bmw,other).depth-.01)<1e-8)
})

test('Audi R8 bumpers touch a standard car at 4.73 metres',()=>{
  const audi=newRun('audi-r8'),other=newRun('toyota-supra')
  other.distance=4.72
  assert.ok(Math.abs(contact(audi,other).depth-.01)<1e-8)
  other.distance=4.74
  assert.equal(contact(audi,other),undefined)
})

function createRun(id='bmw-m3') {
  const run=newRun(id)
  const lap=newTrialRun()
  run.distance=lap.progress
  return {run,lap}
}

function hold({run,lap},input,seconds) {
  for(let i=0;i<Math.round(seconds/STEP);i++) advanceTrial(run,lap,input)
}

test('circuit time trials record one lap for each car and brake after the finish',()=>{
  for(const {id} of cars) {
    const {run,lap}=createRun(id)
    hold({run,lap},coast,0.25)
    assert.equal(run.elapsed,0)
    while(!run.result && run.elapsed<175) {
      const target=circuitPoint(lap.progress+Math.max(4.2,run.speed*0.28))
      const error=Math.atan2(target.x-run.x,target.z-run.distance)-run.heading
      const steer=Math.max(-1,Math.min(1,3.3*Math.atan2(Math.sin(error),Math.cos(error))))
      advanceTrial(run,lap,{...gas,steer})
    }
    assert.ok(run.result && run.result.time>90 && run.result.time<160,id)
    assert.ok(lap.progress>=TRIAL_LENGTH,id)
    const finish=run.result
    hold({run,lap},gas,4)
    assert.equal(run.speed,0)
    assert.equal(run.result,finish)
  }
})

test('braking, reversing and handbrake affect the wheels as well as speed',()=>{
  const session=createRun()
  const {run}=session
  hold(session,gas,1.4)
  const speed=run.speed
  hold(session,coast,.3)
  assert.ok(run.speed>0 && run.speed<speed)
  hold(session,brake,.3)
  assert.ok(run.speed>0 && run.speed<speed*.75)
  hold(session,brake,1.1)
  assert.ok(run.speed<0)
  const travel=run.wheelTravel
  hold(session,brake,.25)
  assert.ok(run.wheelTravel<travel)
  hold(session,{...gas,handbrake:true},1)
  assert.equal(run.speed,0)
})

test('contact with either road edge scrubs speed and leaves reverse available',()=>{
  for(const sign of [-1,1]) {
    const session=createRun()
    const {run,lap}=session
    run.x=sign*9
    run.speed=10
    run.yaw=run.heading=sign*Math.PI/2
    hold(session,gas,0.7)
    assert.ok(run.speed<8)
    assert.ok(projectOntoTrial(run.x,run.distance).distanceSquared<9.31**2)
    hold(session,brake,1.5)
    assert.ok(sign*run.x<8)
  }
})

test('steering while parked turns the wheels while keeping car position steady',()=>{
  const session=createRun()
  hold(session,{...coast,steer:1},0.25)
  assert.ok(frontWheelAngle(session.run)>0.4)
  assert.equal(session.run.yaw,0)
  assert.equal(session.run.x,0)
  assert.equal(session.run.wheelTravel,0)
  hold(session,coast,0.3)
  assert.ok(Math.abs(frontWheelAngle(session.run))<0.001)
})

test('a brief steering tap makes a shallow correction in either direction',()=>{
  for(const sign of [-1,1]) {
    const session=createRun()
    session.run.speed=50/3.6
    hold(session,{...coast,steer:sign},0.1)
    assert.ok(sign*session.run.yaw>0.055 && sign*session.run.yaw<0.07)
    hold(session,coast,0.5)
    assert.ok(sign*session.run.yaw>0.10 && sign*session.run.yaw<0.17)
    assert.ok(Math.abs(session.run.yawRate)<0.001)
  }
})

test('a brief reverse turn rolls the wheels backwards and steers the rear out',()=>{
  const session=createRun()
  hold(session,{...brake,steer:1},0.7)
  const {run}=session
  assert.ok(run.wheelTravel<0)
  assert.ok(run.yaw<0)
  assert.ok(frontWheelAngle(run)>0)
})

test('all twelve cars can drift the first right bend and recover on the straight',()=>{
  for (const {id} of cars) {
    const session=createRun(id)
    const {run,lap}=session
    run.distance=lap.progress=FIRST_BEND.start
    run.speed=assistedSpeed(lap.progress,run)
    const drift={...gas,handbrake:true,steer:-1}
    for(let i=0;i<7/STEP && lap.progress<FIRST_BEND.start+FIRST_BEND.size;i++){
      advanceTrial(run,lap,drift)
      assert.ok(projectOntoTrial(run.x,run.distance).distanceSquared<4,id)
    }
    assert.ok(run.yaw-run.heading < -0.4 && run.yaw-run.heading > -0.6,id)
    assert.ok(frontWheelAngle(run)>0,id)
    assert.ok(run.driftScore>1500 && run.speed>35,id)
    hold(session,gas,0.55)
    assert.ok(Math.abs(run.yaw-run.heading)<0.01,id)
    assert.ok(Math.abs(run.heading+Math.PI/2)<0.07,id)
    const score=run.driftScore
    hold(session,gas,0.5)
    assert.equal(run.driftScore,score)
  }
})

test('drifts require forward speed and steering, and can switch sides',()=>{
  const session=createRun()
  const {run}=session
  const drift={...gas,handbrake:true}
  hold(session,gas,0.3)
  hold(session,{...drift,steer:1},0.15)
  assert.equal(run.driftAngle,0)
  hold(session,drift,1.15)
  assert.ok(run.speed>9)
  assert.equal(run.driftScore,0)
  hold(session,{...drift,steer:1},0.4)
  assert.ok(run.driftAngle>0.3 && frontWheelAngle(run)<0)
  const points=run.driftScore
  assert.ok(points>0)
  hold(session,{...drift,steer:-1},0.55)
  assert.ok(run.driftAngle< -0.3 && run.driftScore>points)
  const reverse=createRun()
  hold(reverse,brake,2)
  hold(reverse,{...coast,steer:-1,handbrake:true},0.6)
  assert.equal(reverse.run.driftScore,0)
  assert.equal(reverse.run.speed,0)
})

test('digital steering follows all ten bends at speed, with and without drift',()=>{
  for (const {id} of cars) for (const handbrake of [false,true]) {
    const {run,lap}=createRun(id)
    let turns=0,previous=0
    while (!run.result && run.elapsed<185) {
      const a=circuitPoint(lap.progress),b=circuitPoint(lap.progress+0.02)
      const change=b.tangentX*a.tangentZ-b.tangentZ*a.tangentX
      const steer=Math.abs(change)>0.00001?Math.sign(change):0
      if (steer && !previous) turns++
      previous=steer
      advanceTrial(run,lap,{...gas,steer,handbrake:handbrake && steer!==0})
      assert.ok(projectOntoTrial(run.x,run.distance).distanceSquared<9**2,id)
      if (steer) assert.ok(run.speed*3.6>110,id)
    }
    assert.equal(turns,10)
    assert.ok(run.result,id)
  }
})

test('nitro accelerates through turns until the last tick, then corner braking resumes',()=>{
  for(const path of [alpine,manhattan])for(const bend of path.bends){
    const run=newRun('lamborghini-aventador')
    const lap=newTrialRun(bend.start,path)
    // Isolate corner assist from traffic collisions.
    lap.traffic=undefined
    const p=path.circuitPoint(lap.progress)
    run.x=p.x
    run.distance=p.z
    run.heading=run.yaw=Math.atan2(p.tangentX,p.tangentZ)
    const entry=run.speed=path.assistedSpeed(lap.progress,run)
    run.started=true
    run.nitroTicks=1/STEP
    activateNitro(run)
    const turn={...gas,steer:bend.turn}
    for(let i=0;i<1/STEP;i++){
      const before=run.speed
      advanceTrial(run,lap,turn)
      assert.ok(run.speed>before && !run.brakingNow)
    }
    assert.ok(run.speed>entry+10)
    assert.ok(path.projectOntoTrial(run.x,run.distance).distanceSquared<4**2)
    assert.equal(run.boosting,false)
    advanceTrial(run,lap,turn)
    assert.ok(run.brakingNow)
  }
})

test('braking is stronger at speed and briefly holds at zero before reverse',()=>{
  const session=createRun()
  const {run}=session
  run.speed=48
  hold(session,brake,0.1)
  assert.ok(run.brakingNow && 48-run.speed>run.braking*0.115)
  run.speed=0.025
  hold(session,brake,0.15)
  assert.equal(run.speed,0)
  hold(session,brake,0.1)
  assert.ok(run.speed<0 && !run.brakingNow)
  run.distance=FIRST_BEND.start
  session.lap.progress=FIRST_BEND.start
  run.speed=60
  hold(session,gas,STEP)
  assert.equal(run.brakingNow,true)
})
