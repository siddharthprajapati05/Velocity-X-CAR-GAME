import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {desert,profile,roadPoint,groundStation,split,splits,ramps,shade,tunnelStart,tunnelEnd} from '../src/desert/route.ts'
import {buildDesert} from '../src/desert/scene.ts'
import {desertPickups,collectNitro} from '../src/pickups.ts'
import {newTrialRun,advanceTrial} from '../src/trial-route.ts'
import {newRun,STEP,activateNitro} from '../src/driving.ts'
import {newRace,advanceRace} from '../src/race.ts'
import {createTestDrive} from '../src/test-drive.ts'
import {createProgress} from '../src/progress.ts'

const id='bmw-m3'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)
test('Desert Mirage closes at 8 km with two equal-length choices and one kilometre of tunnel',()=>{
  assert.equal(desert.length,8000)
  assert.equal(splits.length,2)
  assert.equal(tunnelEnd-tunnelStart,1000)
  assert.ok(distance(roadPoint(0),roadPoint(8000))<1e-7)
  for(const [first,second] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
    let length=0,bore=0
    let last=roadPoint(0)
    for(let i=1;i<=80000;i++){
      const m=i/10
      const a=split(m)
      const deck=a===undefined?0:a===splits[0]?first:second
      const p=roadPoint(m,0,deck)
      const d=distance(p,last)
      assert.ok(Math.abs(d-.1)<1e-6)
      length+=d
      if(m>tunnelStart && m<=tunnelEnd)bore+=d
      last=p
      if(i%100===0)assert.ok(Math.abs(groundStation(p.x,p.z,deck).m-m)<.001 || i===80000)
    }
    assert.ok(Math.abs(length-8000)<.001)
    assert.ok(Math.abs(bore-1000)<.001)
  }
  for(const start of splits)for(const m of [start,start+1000])
    assert.ok(distance(roadPoint(m,0,1),roadPoint(m,0,-1))<1e-6)
  const upper=profile(750,1),lower=profile(750,-1)
  assert.ok(upper.shift+5.8<lower.shift-5.8 && upper.height-lower.height>45)
  assert.equal(shade(2000),1)
  assert.equal(shade(2750),0)
})

test('all route pairs are drivable, including ramp flight, landings and a six-car grid',()=>{
  for(const [first,second] of [[-1,-1],[-1,1],[1,-1],[1,1]]){
    const run=newRun(id),lap=newTrialRun(-4,desert)
    run.distance=-4
    const race=first===1 && second===1?newRace(run,lap,id):undefined
    const branches=new Set()
    let jumps=0
    for(let i=0;i<230/STEP;i++){
      const m=lap.progress
      const lane=m>60 && m<1250?first*5.8:m>3260 && m<4550?second*5.8:0
      const p=desert.circuitPoint(m+Math.max(4.2,run.speed*.28),lane)
      const a=Math.atan2(p.x-run.x,p.z-run.distance)-run.heading
      const steer=Math.max(-1,Math.min(1,Math.atan2(Math.sin(a),Math.cos(a))*3.3))
      const input={throttle:true,brake:false,handbrake:false,steer}
      const previous=lap.height,air=lap.airborne
      if(race){
        if(Math.abs(steer)<.23 && desert.assistedSpeed(m,run)>62)activateNitro(run)
        advanceRace(race,input)
      }else advanceTrial(run,lap,input)
      if(lap.deck)branches.add(split(lap.progress)+':'+lap.deck)
      if(!air && lap.airborne)jumps++
      assert.ok(Math.abs(lap.height-previous)<.22)
      if(race?race.field.every(r=>r.run.result):run.result)break
    }
    assert.ok(run.result && !lap.airborne)
    assert.equal(jumps,ramps.length)
    assert.deepEqual([...branches],['250:'+first,'3550:'+second])
    if(race){
      assert.ok(race.rivals.every(r=>r.run.result))
      assert.ok(race.taken.size>10)
    }
  }
})

test('all 44 canisters work, with five in the tunnel and four on each branch',()=>{
  assert.equal(desertPickups.length,44)
  assert.equal(desertPickups.filter(p=>p.metres>tunnelStart && p.metres<tunnelEnd).length,5)
  const taken=new Set()
  for(const [i,p] of desertPickups.entries()){
    const run=newRun(id)
    Object.assign(run,{started:true,x:p.x,distance:p.z,yaw:Math.atan2(p.tangentX,p.tangentZ)})
    assert.equal(collectNitro(run,p.metres,taken,desertPickups).index,i)
    assert.ok(run.nitroTicks>0)
  }
  for(const a of splits)for(const sign of [1,-1])
    assert.equal(desertPickups.filter(p=>split(p.metres)===a && Math.sign(p.lane)===sign).length,4)
  const store=new Map()
  const db={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)}
  createProgress(db).record(id,'desert',45000)
  const save=createProgress(db)
  assert.equal(save.best(id,'desert'),45000)
  assert.equal(save.best(id,'alpine'),0)
  assert.equal(save.best(id,'new-york'),0)
})

test('desert scene clears the asphalt, animates, reflects inside the tunnel and supports driving controls',()=>{
  const nodes=new Map()
  const node=()=>({style:{},showModal(){},close(){},focus(){},setAttribute(){},appendChild(){},replaceChildren(){}})
  const getElementById=id=>{
    if(!nodes.has(id))nodes.set(id,node())
    return nodes.get(id)
  }
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})}),getElementById,createElementNS:node}
  const track=buildDesert(Array.from({length:6},()=>new T.Texture()))
  const rig=new T.Group(),camera=new T.PerspectiveCamera()
  const scene=track.scene
  const tiles=scene.children.filter(o=>o.name==='Aeolian dune field')
  const ceiling=scene.children.filter(o=>['Tunnel lining','Sandstone massif','Vault lights'].includes(o.name))
  const clearance=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0),0,5.5)
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,60)
  for(let m=0;m<8000;m+=2){
    for(const deck of split(m)?[-1,1]:[0]){
      for(const side of deck?[-3.7,0,3.7]:[-9,0,9]){
        const p=roadPoint(m,side+deck*5.8,deck)
        ray.ray.origin.set(p.x,p.y+60,p.z)
        assert.equal(ray.intersectObjects(tiles,false).length,0,'sand intersects road at '+m)
        if(m>=tunnelStart && m<=tunnelEnd){
          clearance.ray.origin.set(p.x,p.y,p.z)
          assert.equal(clearance.intersectObjects(ceiling,false).length,0,'low tunnel roof at '+m)
        }
      }
    }
  }
  let target=null,mirrors=0
  const renderer={shadowMap:{autoUpdate:true},getRenderTarget:()=>target,setRenderTarget(t){target=t},render(s,c){
    if(target)mirrors++
    assert.ok(c.position.toArray().every(Number.isFinite))
  }}
  const seen=scene.children.filter(o=>o.name==='Mirage · animated residents')
  let animatedParts=0
  for(let m=0;m<8000;m+=50){
    const deck=split(m)?-1:0,point=roadPoint(m,deck*5.8,deck)
    rig.position.set(point.x,point.y,point.z)
    track.weather(.3)
    track.prepare(renderer,camera,[rig],{progress:m,deck})
    for(const o of seen){
      assert.ok(o.count<=o.instanceMatrix.count)
      assert.ok(o.instanceMatrix.array.subarray(0,o.count*16).every(Number.isFinite))
      animatedParts+=o.count
      for(let i=0;i<o.count;i++){
        const a=o.instanceMatrix.array
        const {m:at,side}=groundStation(a[i*16+12],a[i*16+14],-1)
        const lane=split(at)===undefined?0:-1
        const offset=side-profile(at,lane).shift-lane*5.8
        assert.ok(Math.abs(offset)>(lane?5.85:11.65)+1,'actor in roadway at '+at)
      }
    }
    assert.equal(target,null)
    assert.equal(renderer.shadowMap.autoUpdate,true)
  }
  assert.ok(mirrors>=19)
  assert.ok(animatedParts>0)
  const drive=createTestDrive(new T.Scene(),()=>{},track)
  drive.start(6,{car:new T.Group(),height:1.3})
  const press=code=>drive.key({type:'keydown',code,preventDefault(){}})
  assert.equal(getElementById('trackLength').textContent,'8000')
  press('KeyW')
  for(let i=0;i<360;i++){
    drive.frame(renderer,1/30,16/9)
    if(i===135)press('KeyN')
    if(i%40===0)press('KeyC')
  }
  assert.ok(+getElementById('distance').textContent>250)
  assert.match(getElementById('nyFork').textContent,/Gorge|Canyon/)
  press('Escape')
  press('KeyR')
  assert.equal(getElementById('distance').textContent,'0')
  press('Escape')
  press('KeyG')
  assert.equal(getElementById('nyFork').hidden,true)
})

test('standalone game embeds the desert materials and map artwork',()=>{
  const html=readFileSync('Velocity X Garage.html','utf8')
  for(const file of ['sand.jpg','stone.jpg','market.jpg','horizon.jpg','palm.png','../map-previews/desert.jpg']){
    assert.ok(html.includes(readFileSync('src/desert/'+file,'base64')),file)
  }
})
