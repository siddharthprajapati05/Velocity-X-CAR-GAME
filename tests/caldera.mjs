import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {caldera,gate,exit,launches,bridges,elevation,advanceGlass} from '../src/caldera/route.ts'
import {buildCaldera} from '../src/caldera/scene.ts'
import {newRun,HALF_CAR,STEP,activateNitro} from '../src/driving.ts'
import {newTrialRun,advanceTrial} from '../src/trial-route.ts'
import {newRace,advanceRace} from '../src/race.ts'
import {calderaPickups} from '../src/pickups.ts'
import {placeDrivingCamera} from '../src/test-drive.ts'

const id='bmw-m4'
const gas={throttle:true,brake:false,handbrake:false,steer:0}

function testTrack(){
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
  return buildCaldera(new T.Texture(),new T.Texture())
}

test('volcano slopes clear the full road width throughout Caldera Run',()=>{
  const {scene}=testTrack()
  scene.updateMatrixWorld(true)
  const cones=scene.children.filter(mesh=>mesh.name==='Active volcano')
  assert.ok(cones.length)
  // Enclose each two-metre asphalt strip and the space above it. Test entire
  // faces because a ridge can cross a lane even when its vertices miss it.
  const strips=[],roadBounds=new T.Box3()
  for(const mesh of scene.children.filter(mesh=>mesh.name==='Caldera asphalt')){
    const {position,uv}=mesh.geometry.attributes
    for(let i=0;i+3<position.count;i+=2){
      const box=new T.Box3()
      for(let j=i;j<i+4;j++){
        box.expandByPoint(new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(mesh.matrixWorld))
      }
      box.max.y+=8
      roadBounds.union(box)
      strips.push({box,metres:uv.getY(i)})
    }
  }
  assert.equal(strips.length*2,caldera.length)
  const face=new T.Triangle(),bounds=new T.Box3()
  for(const cone of cones){
    const geo=cone.geometry
    geo.computeBoundingBox()
    const area=geo.boundingBox.clone().applyMatrix4(cone.matrixWorld)
    const nearby=strips.filter(({box})=>box.intersectsBox(area))
    for(let i=0;i<geo.index.count;i+=3){
      face.setFromAttributeAndIndices(geo.attributes.position,...geo.index.array.subarray(i,i+3))
      for(const p of [face.a,face.b,face.c])p.applyMatrix4(cone.matrixWorld)
      bounds.setFromPoints([face.a,face.b,face.c])
      if(!roadBounds.intersectsBox(bounds))continue
      for(const {box,metres} of nearby){
        if(box.intersectsBox(bounds) && box.intersectsTriangle(face))
          assert.fail('Volcano overlaps the road at '+metres+' m')
      }
    }
  }
})

test('front bumper breaks glass once, loses only 5 km/h, keeps boost and resets with the run',()=>{
  for(const kmh of [3,27,100,228,350]){
    const run=newRun(id),lap=newTrialRun(gate-HALF_CAR-.05,caldera)
    run.speed=kmh/3.6
    run.boosting=true
    run.nitroTicks=260
    run.x=4.2
    run.distance=lap.progress
    const prior=[{oldX:run.x,oldZ:run.distance-.5}]
    advanceGlass(lap.glass,[{run}],prior)
    assert.equal(lap.glass.age,-1)
    prior[0].oldZ=run.distance
    run.distance+=.12
    advanceGlass(lap.glass,[{run}],prior)
    assert.equal(lap.glass.age,0)
    assert.equal(lap.glass.side,run.x)
    assert.ok(Math.abs(run.speed*3.6-Math.max(0,kmh-5))<1e-8)
    assert.ok(run.boosting && run.nitroTicks===260)
    const speed=run.speed
    advanceGlass(lap.glass,[{run}],prior)
    assert.equal(run.speed,speed)
    assert.ok(lap.glass.age>0)
    assert.equal(newTrialRun(-4,caldera).glass.age,-1)
  }
})

test('every ramp launches a boosted car and lands it before the next obstacle',()=>{
  assert.equal(caldera.length,10000)
  assert.equal(caldera.bends.length,8)
  assert.equal(launches.length,7)
  assert.equal(bridges.length,3)
  assert.ok(Math.hypot(caldera.circuitPoint(10000).x,caldera.circuitPoint(10000).z)<1e-7)
  for(const lip of launches){
    const run=newRun(id),lap=newTrialRun(lip-32,caldera)
    const p=caldera.circuitPoint(lap.progress)
    run.x=p.x
    run.distance=p.z
    run.heading=run.yaw=Math.atan2(p.tangentX,p.tangentZ)
    run.speed=350/3.6
    run.nitroTicks=700
    activateNitro(run)
    let peak=0
    for(let i=0;i<3/STEP;i++){
      advanceTrial(run,lap,gas)
      peak=Math.max(peak,lap.height-elevation(lap.progress))
      if(peak>0 && !lap.airborne)break
    }
    assert.ok(peak>8,'peak above deck at '+lip)
    assert.ok(!lap.airborne && lap.progress<lip+235)
    assert.equal(lap.height,elevation(lap.progress))
  }
})

test('only the earliest bumper in a tick breaks the shared pane in either race mode',()=>{
  for(const interval of [undefined,15])for(const rivalFirst of [true,false]){
    const player=newRun(id),lap=newTrialRun(-4,caldera)
    const race=newRace(player,lap,id,interval)
    assert.ok(race.field.every(car=>car.lap.glass===lap.glass))
    race.countdown=0
    const rival=race.rivals[0]
    for(const car of [race.field[0],rival]){
      const first=(car===rival)===rivalFirst
      car.run.distance=car.lap.progress=gate-HALF_CAR-(first?.08:.34)
      car.run.speed=60
    }
    advanceRace(race,gas)
    const winner=rivalFirst?rival.run:player
    const follower=rivalFirst?player:rival.run
    assert.equal(lap.glass.breaker,winner)
    assert.equal(lap.glass.age,0)
    assert.ok(Math.abs((lap.glass.speed-winner.speed)*3.6-5)<1e-8)
    assert.ok(follower.speed>59.5)
    advanceRace(race,gas)
    assert.equal(lap.glass.age,STEP)
    assert.equal(lap.glass.breaker,winner)
  }
})

test('six-car race reaches the finish with one glass impact',()=>{
  const run=newRun(id),lap=newTrialRun(-4,caldera)
  const race=newRace(run,lap,id)
  assert.equal(race.bottles,calderaPickups)
  let hits=0
  const jumps=new Set()
  for(let i=0;i<260/STEP;i++){
    const p=caldera.circuitPoint(lap.progress+Math.max(5,run.speed*.31))
    const a=Math.atan2(p.x-run.x,p.z-run.distance)-run.heading
    const steer=Math.max(-1,Math.min(1,Math.atan2(Math.sin(a),Math.cos(a))*3.1))
    advanceRace(race,{...gas,steer})
    if(lap.glass.age===0){
      assert.ok(Math.abs((lap.glass.speed-lap.glass.breaker.speed)*3.6-5)<1e-8)
      hits++
    }
    if(lap.airborne)jumps.add(launches.findLast(m=>m<=lap.progress))
    if(race.field.every(c=>c.run.result))break
  }
  assert.equal(hits,1)
  assert.deepEqual([...jumps],launches)
  assert.ok(race.field.every(c=>c.run.result && c.lap.progress>=10000))
})

test('rendered tunnel opens on impact and all camera positions follow road elevation',()=>{
  const track=testTrack()
  const pane=track.scene.getObjectByName('Glass gate')
  const shards=track.scene.getObjectByName('Glass fragments')
  const rig=new T.Group(),eye=new T.PerspectiveCamera()
  const player=newRun(id),lap=newTrialRun(-4,caldera)
  const race=newRace(player,lap,id)
  const prepare=()=>track.prepare({},eye,[rig],lap)
  prepare()
  assert.ok(pane.visible && !shards.visible)
  const leader=race.rivals[2]
  leader.run.distance=leader.lap.progress=gate-HALF_CAR-.1
  leader.run.speed=60
  race.countdown=0
  advanceRace(race,gas)
  assert.equal(lap.glass.breaker,leader.run)
  assert.ok(lap.progress<0)
  prepare()
  assert.ok(!pane.visible && shards.visible)
  for(let i=0;i<2/STEP;i++)advanceRace(race,gas)
  prepare()
  assert.ok(!pane.visible && !shards.visible)
  player.distance=lap.progress=gate-HALF_CAR-.1
  player.speed=60
  advanceRace(race,gas)
  prepare()
  assert.ok(player.speed>59.5 && !pane.visible && !shards.visible)
  assert.equal(lap.glass.breaker,leader.run)
  track.prepare({},eye,[rig],newTrialRun(-4,caldera))
  assert.ok(pane.visible && !shards.visible)
  assert.ok(track.scene.getObjectByName('Eruption spray'))
  assert.ok(track.scene.getObjectByName('Road fire'))
  for(let m=0;m<10000;m+=5){
    const p=caldera.circuitPoint(m)
    const yaw=Math.atan2(p.tangentX,p.tangentZ)
    lap.progress=m
    lap.height=elevation(m)
    rig.position.set(p.x,lap.height+.01,p.z)
    rig.rotation.y=yaw
    for(const view of ['Chase','High','Low Chase','Offset','Roof','Bumper','Hood','Fender','Drone','Rear']){
      placeDrivingCamera(eye,view,rig,yaw,0,.9,1.3,0,lap)
      assert.ok(eye.position.y>lap.height+.3)
      if(m>=gate && m<exit)assert.ok(eye.position.y<8)
    }
  }
})
