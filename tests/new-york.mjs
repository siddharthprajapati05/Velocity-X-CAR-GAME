import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildCity } from '../src/nyc/city.ts'
import { advanceTrial, newTrialRun } from '../src/trial-route.ts'
import { manhattan, forks, span, bridge, laneCenter, cover, tunnels } from '../src/nyc/route.ts'
import { activateNitro, newRun, NITRO_TICKS, STEP } from '../src/driving.ts'
import { newRace, advanceRace } from '../src/race.ts'
import { cityPickups } from '../src/nitro.ts'

const input={throttle:true,brake:false,steer:0,handbrake:false}
const id='lamborghini-aventador'
function setup(m,offset=0){
  const run=newRun(id)
  const point=manhattan.circuitPoint(m,offset)
  run.x=point.x
  run.distance=point.z
  run.heading=run.yaw=Math.atan2(point.tangentX,point.tangentZ)
  return {run,lap:newTrialRun(m,manhattan)}
}
test('New York closes at eight kilometres with tangent bends, clear portals and two pickup lines per split',()=>{
  assert.equal(manhattan.length,8000)
  assert.equal(forks.length,3)
  for(let i=0;i<8000;i+=.5){
    const p=manhattan.circuitPoint(i,7)
    const q=manhattan.projectOntoTrial(p.x,p.z)
    assert.ok(Math.abs(q.meters-i)<1e-6 || Math.abs(q.meters-i-8000)<1e-6)
    assert.ok(Math.abs(q.distanceSquared-49)<1e-6)
  }
  for(const [a,b] of tunnels)assert.equal(cover((a+b)/2,0),1)
  for(const a of forks){
    assert.equal(bridge(0).y,0)
    assert.equal(bridge(span).y,0)
    assert.equal(laneCenter(a+span/2,1),laneCenter(a+span/2,-1))
    assert.ok(bridge(span/2).base>10)
    for(const d of [110,490]){
      const row=cityPickups.filter(p=>p.metres===a+d)
      assert.deepEqual(row.map(p=>p.lane),[-5.8,5.8])
      assert.deepEqual(row.map(p=>p.y),[0,bridge(d).y])
    }
  }
})

test('both lines drive through each split without teleporting, including launch, flight and landing',()=>{
  for(const a of forks)for(const side of [-1,1]){
    const {run,lap}=setup(a-25,5.8*side)
    let air=0,high=0
    run.speed=63
    for(let i=0;i<18/STEP && lap.progress<a+span+5;i++){
      const {x,distance}=run,y=lap.height
      advanceTrial(run,lap,input)
      if(lap.progress>a && lap.progress<a+span)assert.equal(lap.deck,side)
      assert.ok(Math.hypot(x-run.x,distance-run.distance,lap.height-y)<.91)
      if(lap.airborne)air++
      high=Math.max(high,lap.height)
    }
    assert.equal(lap.deck,0)
    assert.equal(lap.height,0)
    assert.ok(lap.progress>a+span)
    if(side>0)assert.ok(air>40 && high>13.35)
    else assert.equal(high,0)
  }
})

test('a six-car New York race can finish with rivals using both decks',()=>{
  const {run,lap}=setup(-4)
  const race=newRace(run,lap,id)
  const decks=new Set()
  for(let i=0;i<260/STEP;i++){
    const offset=lap.deck?laneCenter(lap.progress,lap.deck):0
    const target=manhattan.circuitPoint(lap.progress+Math.max(4.2,run.speed*.28),offset)
    const a=Math.atan2(target.x-run.x,target.z-run.distance)-run.heading
    advanceRace(race,{...input,steer:Math.max(-1,Math.min(1,Math.atan2(Math.sin(a),Math.cos(a))*3.3))})
    for(const rival of race.rivals) decks.add(rival.lap.deck)
    if(race.field.every(p=>p.run.result))break
  }
  assert.deepEqual(decks,new Set([0,1,-1]))
  for(const p of race.field)assert.ok(p.run.result,'stalled at '+p.lap.progress)
})

test('city sectors render finite transforms and limit the active set around the lap',()=>{
  const ctx={fillRect(){},strokeRect(){},fillText(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const city=buildCity(Array.from({length:6},()=>new T.Texture()))
  const meshes=city.scene.children.filter(o=>o.isMesh)
  const roads=meshes.filter(m=>m.name==='Six-lane asphalt')
  assert.equal(roads.length,40)
  for(const mesh of meshes){
    if(mesh.isInstancedMesh)assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    if(roads.includes(mesh))assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite))
  }
  const car=new T.Group()
  for(let m=0;m<8000;m+=50){
    const p=manhattan.circuitPoint(m)
    car.position.set(p.x,0,p.z)
    city.weather(.05)
    city.prepare({shadowMap:{},getRenderTarget(){},setRenderTarget(){},render(){}},new T.PerspectiveCamera(),[car],newTrialRun(m,manhattan))
    assert.ok(roads[Math.floor(m/200)].visible)
    assert.ok(meshes.filter(m=>m.visible).length<meshes.length*.3)
    for(const mesh of meshes)if(mesh.isInstancedMesh && !mesh.frustumCulled){
      assert.ok(mesh.count<=mesh.instanceMatrix.count)
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    }
  }
})

test('offline game contains all five New York textures',async()=>{
  const {readFileSync}=await import('node:fs')
  const html=readFileSync('Velocity X Garage.html','utf8')
  for(const name of ['facades.jpg','shops.jpg','retail.jpg','ads.jpg','tree.png']){
    assert.ok(html.includes(readFileSync('src/nyc/'+name,'base64')),name)
  }
})

test('upper and lower cars can occupy the same plan position without exchanging momentum',()=>{
  const m=forks[0]+270
  const {run,lap}=setup(m,-5.8)
  const race=newRace(run,lap,id)
  race.waiting=false
  race.countdown=0
  for(const [i,entry] of race.field.slice(0,2).entries()){
    entry.run.x=-5.8
    entry.run.distance=entry.lap.progress=m
    entry.lap.deck=i===0?1:-1
    entry.lap.height=i===0?12:0
    entry.run.speed=i===0?50:30
  }
  advanceRace(race,input)
  assert.ok(race.player.speed>49)
  assert.ok(race.rivals[0].run.speed<31)
  assert.ok(Math.abs(race.player.x-race.rivals[0].run.x)<.05)
})

test('city time trial updates the split HUD and cameras, retries and restores the garage',async()=>{
  const {createTestDrive}=await import('../src/test-drive.ts')
  const elements=new Map()
  const element=()=>({style:{},showModal(){},close(){},focus(){},setAttribute(){},replaceChildren(){},appendChild(){}})
  const getElementById=id=>{
    if(!elements.has(id))elements.set(id,element())
    return elements.get(id)
  }
  const ctx={fillRect(){},strokeRect(){},fillText(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx}),getElementById,createElementNS:element}
  const city=buildCity(Array.from({length:6},()=>new T.Texture()))
  const garage=new T.Scene(),car=new T.Group()
  const drive=createTestDrive(garage,()=>{},city)
  const renderer={shadowMap:{autoUpdate:true},getRenderTarget(){},setRenderTarget(){},render(scene,camera){
    assert.ok(camera.position.toArray().every(Number.isFinite))
  }}
  const press=code=>drive.key({code,type:'keydown',preventDefault(){}})
  drive.start(0,{car,height:1.2})
  assert.equal(getElementById('trackLength').textContent,'8000')
  press('KeyW')
  let lower=false
  for(let tick=0;tick<500;tick++){
    if(tick%60===0)press('KeyC')
    drive.frame(renderer,1/30,16/9)
    if(getElementById('nyFork').textContent?.includes('Shortcut'))lower=true
  }
  assert.ok(lower)
  assert.equal(renderer.shadowMap.autoUpdate,true)
  press('Escape')
  press('KeyR')
  assert.equal(getElementById('distance').textContent,'0')
  press('Escape')
  press('KeyG')
  assert.equal(car.parent,garage)
  assert.equal(getElementById('nyFork').hidden,true)
})

test('wet pavement is limited to sixteen 100 m stretches on open streets',async()=>{
  const {wetDistance,pavement}=await import('../src/nyc/pavement.ts')
  const lengths=[]
  let wet=0
  for(let m=.5;m<manhattan.length;m++){
    if(wetDistance(m)<0){
      assert.ok(forks.every(a=>m<a || m>a+span))
      assert.ok(tunnels.every(([a,b])=>m<a || m>b))
      wet++
    }else if(wet){
      lengths.push(wet)
      wet=0
    }
  }
  assert.deepEqual(lengths,Array(16).fill(100))
  const surface=pavement(new T.Texture())
  let mirrors=0
  const renderer={shadowMap:{autoUpdate:true},getRenderTarget(){},setRenderTarget(){},render(){mirrors++}}
  for(const m of [0,200,1600,8000]){
    surface.prepare(renderer,new T.Scene(),new T.PerspectiveCamera(),[new T.Group()],m)
  }
  assert.equal(mirrors,1)
})

test('moving curb traffic stays spaced through turns, forks and the lap seam',async()=>{
  const {life}=await import('../src/nyc/life.ts')
  const scene=new T.Scene()
  const animate=life(scene)
  const cabins=scene.getObjectByName('NYC · Traffic cabins')
  const matrix=new T.Matrix4()
  const position=new T.Vector3()
  for(let m=0;m<8000;m+=100){
    animate(m,m/45)
    assert.ok(cabins.count>=14 && cabins.count<=17)
    const locations=[]
    for(let i=0;i<cabins.count;i++){
      cabins.getMatrixAt(i,matrix)
      position.setFromMatrixPosition(matrix)
      const near=manhattan.projectOntoTrial(position.x,position.z)
      assert.ok(Math.abs(Math.sqrt(near.distanceSquared)-10)<.01)
      for(const p of locations)assert.ok(position.distanceTo(p)>8)
      locations.push(position.clone())
    }
  }
  animate(0,0)
  cabins.getMatrixAt(0,matrix)
  position.setFromMatrixPosition(matrix)
  animate(0,1)
  cabins.getMatrixAt(0,matrix)
  assert.ok(new T.Vector3().setFromMatrixPosition(matrix).distanceTo(position)>10)
})

test('the first taxi changes lanes and rebounds when hit, leaving room to pass',()=>{
  const straight=setup(-4),pass=setup(-4,5.55)
  const taxi=straight.lap.traffic.cars[0]
  assert.ok(taxi.offset<0)
  for(let i=0;i<7/STEP;i++){
    advanceTrial(straight.run,straight.lap,input)
    advanceTrial(pass.run,pass.lap,input)
  }
  assert.ok(taxi.offset>0)
  const untouched=pass.lap.traffic.cars[0]
  assert.ok(straight.run.speed>pass.run.speed*0.9 && taxi.m-straight.lap.progress>4.4)
  assert.ok(taxi.m>untouched.m && taxi.offset-straight.run.x>2)
  assert.ok(pass.run.speed>40 && pass.lap.progress>untouched.m+4)
  assert.equal(setup(-4).lap.traffic.cars[0].m,55)
})

test('a boosted bumper hit separates both cars without cutting nitro or trapping the racer',()=>{
  for(const raceMode of [false,true]){
    const {run,lap}=setup(-4)
    const race=raceMode?newRace(run,lap,id):null
    if(race)race.countdown=0
    const car=lap.traffic.cars[1]
    run.x=car.x
    lap.progress=run.distance=car.m-4.5
    run.speed=70
    run.started=true
    run.nitroTicks=NITRO_TICKS
    activateNitro(run)
    const step=()=>race?advanceRace(race,input):advanceTrial(run,lap,input)
    step()
    assert.ok(car.speed>run.speed && run.speed>63)
    assert.ok(car.slide<0 && run.slide>0)
    assert.ok(!run.brakingNow && run.boosting)
    for(let i=1;i<2/STEP;i++){
      step()
      assert.ok(run.speed>63)
    }
    assert.ok(lap.progress>car.m+4.4)
    assert.equal(run.nitroTicks,NITRO_TICKS-2/STEP)
  }
})

test('a traffic sideswipe rebounds sideways and preserves forward speed',()=>{
  const {run,lap}=setup(55,0.07)
  const taxi=lap.traffic.cars[0]
  run.speed=taxi.speed
  run.heading=run.yaw=-0.1
  advanceTrial(run,lap,input)
  assert.ok(run.slide>0 && taxi.slide<0)
  assert.ok(run.speed>16.8 && !run.brakingNow)
  const gap=run.x-taxi.x
  for(let i=0;i<10;i++)advanceTrial(run,lap,input)
  assert.ok(run.x-taxi.x>gap+0.04)
})

test('traffic is shared across the grid and moves once per physics step after GO',()=>{
  const {run,lap}=setup(-4)
  const race=newRace(run,lap,id)
  for(const entry of race.field)assert.equal(entry.lap.traffic,lap.traffic)
  for(let i=0;i<3/STEP;i++)advanceRace(race,input)
  assert.equal(lap.traffic.time,0)
  advanceRace(race,input)
  assert.equal(lap.traffic.time,STEP)
})

test('moving traffic uses the rendered deck heights and leaves the other road clear',async()=>{
  const {trafficContact}=await import('../src/nyc/traffic.ts')
  const {life}=await import('../src/nyc/life.ts')
  const {run,lap}=setup(600)
  const scene=new T.Scene(),draw=life(scene)
  const upper=lap.traffic.cars.find(car=>car.m>550 && car.m<760 && car.deck===1)
  assert.ok(upper.y>=12)
  draw(upper.m,0,[],lap.traffic)
  const cabins=scene.getObjectByName('NYC · Traffic cabins')
  const mat=new T.Matrix4(),p=new T.Vector3()
  let visible=false
  for(let i=0;i<cabins.count;i++){
    cabins.getMatrixAt(i,mat)
    p.setFromMatrixPosition(mat)
    if(Math.hypot(p.x-upper.x,p.z-upper.distance)<.3 && p.y>upper.y+1)visible=true
  }
  assert.ok(visible)
  lap.progress=upper.m-4
  lap.deck=-1
  run.x=upper.x
  run.distance=upper.distance-4
  run.speed=50
  assert.equal(trafficContact(run,lap),false)
  lap.deck=1
  lap.height=upper.y
  assert.equal(trafficContact(run,lap),true)
  assert.ok(run.speed>45 && run.speed<50 && upper.speed>run.speed)
})
