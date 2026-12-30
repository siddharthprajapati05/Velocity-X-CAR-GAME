import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createTestDrive, placeChaseCamera } from '../src/test-drive.ts'
import { advanceTrial, assistedSpeed, FIRST_BEND, projectOntoTrial, circuitPoint, TRIAL_LENGTH, BRIDGE_CENTER_X, BRIDGE_HALF_LENGTH, BRIDGE_HEIGHT, BRIDGE_Z, newTrialRun, roadHeight, TRIAL_START_Z } from '../src/trial-route.ts'
import { TUNNEL_START, TUNNEL_LENGTH, TUNNEL_X, TUNNEL_ENTRY_Z, TUNNEL_EXIT_Z } from '../src/trial-route.ts'
import { alpineTunnel, tunnelCover } from '../src/alpine-tunnel.ts'
import { mirrorView, reflectVehicle, winterPavement } from '../src/winter-pavement.ts'
import { buildCircuitScenery } from '../src/circuit-scenery.ts'
import { createMinimap, mapPoint } from '../src/minimap.ts'
import { activateNitro, newRun, NITRO_TICKS, STEP, updateSpeed } from '../src/driving.ts'
import { exhaustFlames, outlets } from '../src/exhaust-flames.ts'
import { reflectionLayer } from '../src/winter-pavement.ts'
import { collectNitro, pickups } from '../src/nitro.ts'
import cars from '../src/cars.json' with {type:'json'}

// Exercise the actual course, camera and input handlers without a GPU.
const fields = new Map()
function hudNode(){
  return {
    style:{},children:[],attributes:{},
    showModal(){assert.ok(!this.open);this.open=true},
    close(){this.open=false},
    focus(){document.activeElement=this},
    setAttribute(key,value){this.attributes[key]=value},
    replaceChildren(){this.children=[]},
    appendChild(child){
      this.children.push(child)
      child.remove=()=>this.children.splice(this.children.indexOf(child),1)
    }
  }
}
function markerPosition(node) {
  const coords=node.attributes.transform.match(/^translate\((.+) (.+)\)$/)
  return {x:Number(coords[1]),y:Number(coords[2])}
}
globalThis.document = {
  createElementNS:hudNode,
  getElementById(id) {
    if(!fields.has(id)) fields.set(id,hudNode())
    return fields.get(id)
  }
}
const label = id => fields.get(id).textContent
const garage = new T.Scene()
let left = false
const circuit = {scene:new T.Scene(),sun:new T.DirectionalLight()}
const drive = createTestDrive(garage,()=>{left=true},circuit)
function key(code,type='keydown') {
  drive.key({code,type,preventDefault(){}})
}
function pauseAndPress(code) {
  key('Escape')
  assert.equal(fields.get('pauseMenu').open,true)
  key(code)
  assert.equal(fields.get('pauseMenu').open,false)
}
let scene, camera
const renderer = {
  render(s,c) {
    scene = s
    camera = c
    c.updateMatrixWorld()
  }
}
const frame = (seconds=1/60) => {
  for(let i=0;i<Math.round(seconds*60);i++)drive.frame(renderer,1/60,16/9)
}

test('drive, pause, reset and return to garage for all 12 selections',()=>{
  for (const [i,model] of cars.entries()) {
    const car = new T.Group()
    garage.add(car)
    left=false
    drive.start(i,{car,height:1.25})
    frame()
    assert.equal(label('carName'),model.name)
    assert.equal(label('distance'),'0')
    assert.equal(label('prompt'),'Time trial')
    assert.ok(scene.getObjectById(car.id))
    const nose=car.localToWorld(new T.Vector3(0,0,2.2))
    assert.ok(Math.abs(nose.z-(TRIAL_START_Z+2.2))<1e-6)
    assert.equal(scene,circuit.scene)
    assert.equal(label('trackLength'),'6000')
    for(const corner of [[1,0,-2.2],[-1,1.25,2.2]]) {
      const p=car.localToWorld(new T.Vector3(...corner)).project(camera)
      assert.ok(Math.abs(p.x)<0.9 && Math.abs(p.y)<0.8)
    }
    key('ArrowUp')
    key('ArrowLeft')
    frame(1)
    assert.ok(+label('speed')>0)
    assert.ok(car.parent.position.x>0)
    key('Escape')
    const elapsed=label('clock')
    frame(1)
    assert.equal(label('clock'),elapsed)
    assert.equal(fields.get('pauseMenu').open,true)
    assert.equal(fields.get('pauseKeys').hidden,false)
    key('Escape')
    assert.equal(fields.get('pauseKeys').hidden,true)
    assert.equal(fields.get('pauseMenu').open,false)
    pauseAndPress('KeyR')
    frame()
    assert.equal(label('clock'),'0.000')
    pauseAndPress('KeyG')
    assert.ok(left)
    assert.equal(car.parent,garage)
    garage.remove(car)
  }
})

test('restart, garage and home shortcuts cannot interrupt a countdown or active race',async()=>{
  const model={car:new T.Group(),height:1.25}
  const grid={loadCar:async()=>({car:new T.Group(),height:1.25}),release(){}}
  left=false
  await drive.start(0,model,grid)
  key('KeyW')
  frame(.5)
  for(const code of ['KeyR','KeyG','Home'])key(code)
  frame(1)
  assert.equal(label('prompt'),'2')
  assert.equal(left,false)
  frame(3)
  const before=+label('clock')
  assert.ok(before>0)
  for(const code of ['KeyR','KeyG','Home'])key(code)
  frame(.25)
  assert.ok(+label('clock')>before)
  assert.equal(left,false)
  key('Escape')
  for(const code of ['KeyR','KeyG','Home']){
    drive.key({code,type:'keydown',repeat:true,preventDefault(){}})
    assert.equal(fields.get('pauseMenu').open,true)
  }
  key('KeyR')
  assert.equal(label('clock'),'0.000')
  assert.equal(left,false)
  pauseAndPress('KeyG')
  assert.equal(left,true)
  garage.remove(model.car)
})

test('pause actions resume, restart and return to the selected menu without leaving a dialog open',()=>{
  const pages=[]
  const session=createTestDrive(garage,(_,page)=>pages.push(page),{scene:new T.Scene(),sun:new T.DirectionalLight()})
  const model={car:new T.Group(),height:1.25}
  const press=code=>session.key({code,type:'keydown',preventDefault(){}})
  const click=id=>fields.get(id).onclick()
  const tick=()=>session.frame(renderer,.05,16/9)
  session.start(0,model)
  press('KeyW')
  tick()
  const before=label('clock')
  click('openPause')
  session.pause()
  assert.equal(fields.get('pauseEvent').hidden,true)
  assert.equal(document.activeElement,fields.get('resumeDrive'))
  tick()
  assert.equal(label('clock'),before)
  click('resumeDrive')
  tick()
  assert.ok(+label('clock')>+before)
  press('Escape')
  click('restartDrive')
  assert.equal(fields.get('pauseMenu').open,false)
  assert.equal(label('clock'),'0.000')
  for(const action of ['returnHome','returnGarage','Home','KeyG','pauseEvent']){
    if(action!=='returnHome')session.start(0,model,undefined,true,{target:30000})
    press('Escape')
    if(action==='pauseEvent'){
      assert.equal(fields.get('pauseEvent').hidden,false)
      assert.equal(label('pauseEventLabel'),'Return to Drift Rush')
    }
    if(action==='KeyG' || action==='Home')press(action)
    else click(action)
    assert.equal(fields.get('pauseMenu').open,false)
    assert.equal(model.car.parent,garage)
  }
  assert.deepEqual(pages,['home','garage','home','garage','drift'])
  garage.remove(model.car)
})

test('nine distinct camera positions can be selected mid-drive and rear view is temporary',()=>{
  const car=new T.Group()
  drive.start(0,{car,height:1.25})
  key('KeyW')
  frame(1)
  const speed=+label('speed')
  const views=['Chase','Offset','High','Hood','Bumper','Low Chase','Roof','Fender','Drone']
  const poses=new Set()
  for(const [i,view] of views.entries()){
    key('Digit'+(i+1))
    frame()
    assert.equal(label('cameraName'),view)
    const local=car.parent.worldToLocal(camera.position.clone())
    poses.add(local.toArray().map(n=>n.toFixed(2)).join(','))
    assert.ok(local.y>.4 && local.y<5.5)
    assert.ok(camera.getWorldDirection(new T.Vector3()).z>0)
  }
  assert.equal(poses.size,views.length)
  key('KeyB')
  frame()
  assert.equal(label('cameraName'),'Rear')
  assert.ok(camera.getWorldDirection(new T.Vector3()).z<0)
  key('KeyB','keyup')
  frame()
  assert.equal(label('cameraName'),'Drone')
  key('KeyC')
  frame()
  assert.equal(label('cameraName'),'Chase')
  drive.key({code:'KeyC',type:'keydown',shiftKey:true,preventDefault(){}})
  frame()
  assert.equal(label('cameraName'),'Drone')
  fields.get('changeCamera').onclick()
  frame()
  assert.equal(label('cameraName'),'Chase')
  assert.ok(+label('speed')>speed)
  pauseAndPress('KeyG')
  garage.remove(car)
})

test('the full circuit opens first and GPS follows turns and resets nitro on retry',()=>{
  const car=new T.Group()
  drive.start(0,{car,height:1.25})
  assert.equal(label('mapModeLabel'),'Circuit')
  key('KeyV')
  assert.equal(label('mapModeLabel'),'GPS')
  const bolt=fields.get('gpsNitro').children[0]
  assert.equal(bolt.style.display,'')
  assert.equal(label('turnLabel'),'Right')
  assert.equal(label('turnDistance'),(FIRST_BEND.start-TRIAL_START_Z)+' m')
  key('KeyW')
  frame(3.5)
  assert.ok(+label('distance')>50)
  assert.equal(label('nitroPercent'),'30%')
  assert.equal(bolt.style.display,'none')
  key('KeyV')
  assert.equal(label('mapModeLabel'),'Circuit')
  pauseAndPress('KeyR')
  assert.equal(label('mapPercent'),'0%')
  fields.get('changeMap').onclick()
  assert.equal(label('mapModeLabel'),'GPS')
  assert.equal(bolt.style.display,'')
  pauseAndPress('KeyG')
  garage.remove(car)

  const update=createMinimap(),run=newRun(cars[0].id)
  const nav={progress:FIRST_BEND.start+20,yaw:-.5,taken:new Set(),overview:false}
  const p=circuitPoint(nav.progress)
  run.x=p.x
  run.distance=p.z
  run.yaw=nav.yaw
  const rival={run:{x:p.x+50*Math.sin(nav.yaw),distance:p.z+50*Math.cos(nav.yaw)}}
  update(run,[rival],nav)
  assert.equal(label('turnDistance'),'Now')
  const marker=markerPosition(fields.get('gpsRivals').children[0])
  assert.ok(Math.abs(marker.x-84)<1e-6 && Math.abs(marker.y-90)<1e-6)
  update(run,[],{...nav,progress:TRIAL_LENGTH-65})
  assert.equal(label('turnLabel'),'Finish')
  assert.equal(label('turnDistance'),'65 m')
})

test('short taps and chase camera stay consistent at 30, 60 and 120 fps',()=>{
  const car=new T.Group()
  drive.start(0,{car,height:1.25})
  function sample(fps) {
    const tick=seconds=>{
      for(let i=0;i<Math.round(seconds*fps);i++)drive.frame(renderer,1/fps,16/9)
    }
    const pose=()=>[car.parent.position.x,car.parent.rotation.y,car.parent.rotation.z,
      camera.position.x,...camera.quaternion.toArray()]
    pauseAndPress('KeyR')
    key('KeyW')
    tick(3)
    key('ArrowRight')
    key('ArrowRight','keyup')
    tick(0.1)
    const tap=pose()
    assert.ok(tap[0]<0 && tap[1]<0)
    key('KeyA')
    tick(0.3)
    const turn=pose()
    assert.ok(turn[0]>turn[3] && turn[1]>0)
    key('Escape')
    tick(0.3)
    assert.deepEqual(pose(),turn)
    key('Escape')
    tick(1)
    assert.ok(Math.abs(camera.position.x-(car.parent.position.x-Math.sin(car.parent.rotation.y)*7.1))<0.08)
    return [tap,turn,pose()]
  }
  const reference=sample(60)
  assert.deepEqual(sample(30),reference)
  assert.deepEqual(sample(120),reference)
  pauseAndPress('KeyG')
  garage.remove(car)
})

test('the raised bridge deck agrees with the height used for cars',()=>{
  const scene=new T.Scene()
  buildCircuitScenery(scene)
  scene.updateMatrixWorld(true)
  assert.ok(scene.getObjectByName('Reservoir'))
  assert.ok(scene.children.some(object=>object.isInstancedMesh && object.count>200))
  const ray=new T.Raycaster()
  const down=new T.Vector3(0,-1,0)
  for (const offset of [-BRIDGE_HALF_LENGTH+1,-20,-11,0,11,20,BRIDGE_HALF_LENGTH-1]) {
    const x=BRIDGE_CENTER_X+offset
    ray.set(new T.Vector3(x,8,BRIDGE_Z+4),down)
    const deck=ray.intersectObjects(scene.children).find(hit=>hit.object.receiveShadow)
    assert.ok(deck)
    assert.ok(Math.abs(deck.point.y-roadHeight(x,BRIDGE_Z+4))<0.015)
  }
  assert.equal(roadHeight(BRIDGE_CENTER_X,BRIDGE_Z),BRIDGE_HEIGHT)
  assert.equal(roadHeight(BRIDGE_CENTER_X+BRIDGE_HALF_LENGTH,BRIDGE_Z),0)
})

test('winter asphalt and centered chase view clear the entire driving line',()=>{
  const scene=new T.Scene()
  buildCircuitScenery(scene)
  scene.updateMatrixWorld(true)
  const road=scene.getObjectByName('Circuit asphalt')
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  const view=new T.PerspectiveCamera(53,16/9,0.1,1200)
  const sight=new T.Vector3(),target=new T.Vector3()
  for(let m=0;m<TRIAL_LENGTH;m+=0.5) for(const offset of [-9.3,0,9.3]) {
    const {x,z,tangentX,tangentZ}=circuitPoint(m,offset)
    const y=roadHeight(x,z)
    ray.ray.origin.set(x,10,z)
    const hit=ray.intersectObject(road)[0]
    assert.ok(hit && Math.abs(hit.point.y-y)<0.01,'road at '+m+' m')
    placeChaseCamera(view,x,z,Math.atan2(tangentX,tangentZ),0.45,1.25)
    target.set(x,y+0.72,z)
    for(let i=0;i<=20;i++){
      sight.copy(view.position).lerp(target,i/20)
      assert.ok(sight.y>roadHeight(sight.x,sight.z)+0.5,'view at '+m+' m')
    }
  }
})

test('winter textures are included in the offline game',async()=>{
  const {readFile}=await import('node:fs/promises')
  const html=await readFile('Velocity X Garage.html','utf8')
  for(const file of ['alps.jpg','spruce.png','tarmac.jpg']) {
    const data=await readFile('src/trial-assets/Textures/'+file,'base64')
    assert.ok(html.includes(data),file)
  }
})

test('the physical centreline closes at 6 km and agrees with the lap timer',()=>{
  assert.equal(TRIAL_LENGTH,6000)
  let distance=0
  for(let m=0;m<TRIAL_LENGTH;m+=0.5) {
    const a=circuitPoint(m),b=circuitPoint(m+0.5)
    distance+=Math.hypot(b.x-a.x,b.z-a.z)
    const sample=circuitPoint(m,8)
    const projection=projectOntoTrial(sample.x,sample.z)
    assert.ok(Math.abs(projection.meters-m)<1e-6)
    assert.ok(Math.abs(projection.distanceSquared-64)<1e-6)
  }
  assert.ok(Math.abs(distance-TRIAL_LENGTH)<0.01)
})

test('corner assist uses radius, grip and available braking distance',()=>{
  const car=newRun('bmw-m3')
  const apex=FIRST_BEND.start+FIRST_BEND.size/2
  const speed=assistedSpeed(apex,car)
  assert.ok(Math.abs(speed**2/FIRST_BEND.radius-15.6*car.handling)<1e-6)
  assert.ok(assistedSpeed(apex,newRun('porsche-911-gt3-rs'))>speed)
  const before=assistedSpeed(FIRST_BEND.start-40,car)
  assert.ok(Math.abs(before**2-speed**2-2*car.braking*0.72*40)<1e-6)
  const speeds=new Set()
  for(let m=0;m<TRIAL_LENGTH;m++) {
    const a=circuitPoint(m),b=circuitPoint(m+1)
    if(Math.abs(a.tangentX-b.tangentX)+Math.abs(a.tangentZ-b.tangentZ)>0.006)
      speeds.add(Math.round(assistedSpeed(m,car)*3.6))
  }
  assert.ok(speeds.size>=6 && Math.min(...speeds)>110)
})

test('holding a turn key through the opening bend maintains racing speed',()=>{
  const run=newRun('bugatti-chiron')
  const trial=newTrialRun()
  run.distance=TRIAL_START_Z
  let peak=0,minimum=Infinity
  for(let i=0;i<1800 && trial.progress<FIRST_BEND.start+FIRST_BEND.size;i++){
    const turning=trial.progress>=FIRST_BEND.start
    advanceTrial(run,trial,{throttle:true,brake:false,steer:turning?-1:0,handbrake:false})
    peak=Math.max(peak,run.speed)
    if (turning) minimum=Math.min(minimum,run.speed)
    assert.ok(projectOntoTrial(run.x,run.distance).distanceSquared<4)
  }
  assert.ok(trial.progress>=FIRST_BEND.start+FIRST_BEND.size)
  assert.ok(peak>minimum+1 && minimum*3.6>145)
})

test('circuit steering builds into a tight turn and settles smoothly on release',()=>{
  const inputs={throttle:false,brake:false,steer:0,handbrake:false}
  for(const direction of [-1,1]){
    const run=newRun('bmw-m3')
    const trial=newTrialRun()
    run.distance=TRIAL_START_Z
    run.speed=50/3.6
    for(let i=0;i<30;i++){
      const yaw=run.yaw
      advanceTrial(run,trial,{...inputs,steer:direction})
      const turn=direction*(run.yaw-yaw)
      assert.ok(turn>0 && turn<0.016)
    }
    assert.ok(direction*run.yaw>0.26 && direction*run.yaw<0.30)
    const turnRate=direction*run.yawRate
    advanceTrial(run,trial,inputs)
    assert.ok(direction*run.yawRate<turnRate && direction*run.yawRate>turnRate*0.85)
    for(let i=0;i<59;i++)advanceTrial(run,trial,inputs)
    assert.ok(Math.abs(run.yawRate)<0.001)
    assert.ok(Math.abs(run.yaw-run.heading)<0.001)
  }
})

test('real car grid, countdown, wheel animation, restart and cleanup', async()=>{
  const {loader,draco}=await import('./load.mjs')
  const {fitCar}=await import('../src/car-fit.ts')
  const {readFile}=await import('node:fs/promises')
  const loaded=[],released=[]
  async function loadCar(index) {
    const {id,yaw}=cars[index]
    const bytes=await readFile('public/models/cars/'+id+'.glb')
    const {scene:root}=await loader.parseAsync(new Uint8Array(bytes).buffer,'')
    const model=fitCar(root,yaw,id)
    loaded.push(model.car)
    return model
  }
  try {
    const model=await loadCar(0)
    garage.add(model.car)
    await drive.start(0,model,{loadCar,release:car=>released.push(car)})
    frame()
    assert.equal(loaded.length,6)
    assert.ok(loaded.every(car=>scene.getObjectById(car.id) && car.parent.visible))
    assert.equal(label('position'),'6th / 6')
    const dots=fields.get('mapRivals').children
    const close=fields.get('nearRivals').children
    const player=fields.get('mapPlayer')
    assert.equal(dots.length,5)
    assert.equal(close.length,5)
    assert.equal(fields.get('nearby').hidden,false)
    assert.equal(new Set(close.map(node=>node.attributes.transform)).size,5)
    const start=markerPosition(player)
    assert.deepEqual(start,mapPoint(0,-16))
    const checkGrid=()=>{
      for(const [i,car] of loaded.entries()){
        const {x,z}=car.parent.position
        assert.deepEqual(markerPosition(i?dots[i-1]:player),mapPoint(x,z))
      }
    }
    checkGrid()
    key('KeyW')
    frame(1.8)
    const door=model.car.parent.getObjectByName('Driver door')
    assert.ok(door.rotation.x>1)
    assert.ok(door.children[0].children.length>1)
    assert.equal(label('prompt'),'Alpine Circuit')
    checkGrid()
    key('Enter')
    frame(.5)
    assert.equal(label('prompt'),'3')
    key('Escape')
    frame(4)
    assert.equal(fields.get('pauseMenu').open,true)
    key('Escape')
    key('KeyW')
    frame(1)
    assert.equal(label('prompt'),'2')
    assert.equal(label('distance'),'0')
    frame(2)
    assert.equal(label('prompt'),'GO!')
    frame(2)
    checkGrid()
    assert.notDeepEqual(markerPosition(player),start)
    const moving=dots.map(markerPosition)
    key('Escape')
    frame(.5)
    assert.deepEqual(dots.map(markerPosition),moving)
    key('Escape')
    assert.ok(model.wheels.every(wheel=>Math.abs(wheel.axle.rotation.x)>0))
    const x=model.car.parent.position.x
    key('KeyA')
    key('KeyA','keyup')
    frame(.1)
    assert.ok(model.car.parent.position.x>x)
    assert.ok(model.wheels.filter(wheel=>wheel.front).every(wheel=>wheel.pivot.rotation.y>0))
    pauseAndPress('KeyR')
    frame()
    assert.equal(label('position'),'6th / 6')
    assert.equal(label('prompt'),'Alpine Circuit')
    assert.deepEqual(markerPosition(player),start)
    checkGrid()
    pauseAndPress('KeyG')
    assert.equal(released.length,5)
    assert.ok(released.every(car=>!scene.getObjectById(car.id)))
    assert.equal(model.car.parent,garage)
    drive.start(0,model)
    frame()
    assert.equal(dots.length,0)
    assert.equal(close.length,0)
    assert.ok(fields.get('nearby').hidden)
    pauseAndPress('KeyG')
    garage.remove(model.car)
  } finally {draco.dispose()}
})

test('switching back during loading releases late models and keeps solo usable',async()=>{
  const car=new T.Group(),model={car,height:1.25}
  const released=[]
  const pending=drive.start(1,model,{
    loadCar:async()=>({car:new T.Group(),height:1.25}),
    release:c=>released.push(c)
  })
  pauseAndPress('KeyG')
  drive.start(1,model)
  await pending
  frame()
  assert.equal(released.length,1)
  assert.ok(fields.get('position').hidden)
  assert.equal(label('prompt'),'Time trial')
  pauseAndPress('KeyG')
})

test('Space activates tyre marks, smoke and points, with pause and restart',()=>{
  const car=new T.Group()
  drive.start(0,{car,height:1.25})
  key('KeyW')
  frame(1.5)
  key('Space')
  key('KeyD')
  frame(0.45)
  const marks=scene.getObjectByName('Rear tyre marks')
  const smoke=scene.getObjectByName('Tyre smoke')
  const points=+label('driftPoints')
  assert.ok(points>0 && !fields.get('drift').hidden)
  assert.ok(marks.visible && marks.geometry.drawRange.count>12)
  assert.ok(smoke.visible && smoke.geometry.drawRange.count>2)
  const time=smoke.material.uniforms.clock.value
  key('Escape')
  frame(1)
  assert.equal(smoke.material.uniforms.clock.value,time)
  assert.equal(+label('driftPoints'),points)
  key('Escape')
  frame(1.1)
  assert.ok(!smoke.visible && marks.visible)
  assert.ok(+label('driftPoints')>=points)
  pauseAndPress('KeyR')
  frame()
  assert.ok(!marks.visible && !smoke.visible)
  assert.equal(+label('driftPoints'),0)
  assert.ok(fields.get('drift').hidden)
  pauseAndPress('KeyG')
  garage.remove(car)
})

test('the 1 km tunnel covers the full straight between portals and clears every lane',()=>{
  const scene=new T.Scene()
  alpineTunnel(scene)
  scene.updateMatrixWorld(true)
  const lining=scene.getObjectByName('Tunnel lining')
  const bounds=new T.Box3().setFromObject(lining)
  assert.equal(TUNNEL_LENGTH,1000)
  assert.ok(Math.abs(bounds.max.z-TUNNEL_ENTRY_Z)<1e-6)
  assert.ok(Math.abs(bounds.min.z-TUNNEL_EXIT_Z)<1e-6)
  assert.equal(tunnelCover(TUNNEL_X,TUNNEL_ENTRY_Z+10),0)
  assert.equal(tunnelCover(TUNNEL_X,TUNNEL_EXIT_Z-10),0)
  assert.equal(tunnelCover(0,0),0)
  const up=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0))
  for(let m=0;m<=TUNNEL_LENGTH;m+=5){
    const {x,z}=circuitPoint(TUNNEL_START+m)
    assert.equal(x,TUNNEL_X)
    assert.ok(Math.abs(z-(TUNNEL_ENTRY_Z-m))<1e-6)
    if(m>25 && m<975)assert.equal(tunnelCover(x,z),1)
    if(m===0 || m===1000)continue
    for(const offset of [-10,0,10]){
      up.ray.origin.set(x+offset,0,z)
      const roof=up.intersectObject(lining)[0]
      assert.ok(roof && roof.distance>6)
    }
  }
  for(const offset of [-10.5,0,10.5]){
    const through=new T.Raycaster(new T.Vector3(TUNNEL_X+offset,4.9,TUNNEL_ENTRY_Z+1),new T.Vector3(0,0,-1))
    assert.equal(through.intersectObjects(scene.children).length,0)
  }
})

test('mirror camera aligns the car with the road through turns and camera roll',()=>{
  const eye=new T.PerspectiveCamera(59,1.7,0.1,1200)
  const mirror=new T.PerspectiveCamera()
  for(const m of [-4,275,2240,5100]){
    const {x,z,tangentX,tangentZ}=circuitPoint(m)
    placeChaseCamera(eye,x,z,Math.atan2(tangentX,tangentZ),0.35,1.25)
    eye.rotateZ(0.08)
    mirrorView(eye,mirror)
    eye.updateMatrixWorld()
    mirror.updateMatrixWorld()
    const bumper=new T.Vector3(x-2*tangentX,0.71,z-2*tangentZ)
    const reflected=bumper.clone().project(mirror)
    const image=bumper.clone()
    image.y*=-1
    image.project(eye)
    assert.ok(Math.abs(image.x-reflected.x)<1e-6)
    assert.ok(Math.abs(image.y+reflected.y)<1e-6)
    assert.ok(Math.abs(image.y)<1)
  }
})

test('wet pass isolates cars, restores renderer state and keeps contact shadows inside',()=>{
  const {material,update}=winterPavement(new T.Texture())
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  material.onBeforeCompile(shader)
  const scene=new T.Scene(), camera=new T.PerspectiveCamera()
  const car=new T.Group(), wheel=new T.Mesh()
  car.add(wheel)
  reflectVehicle(car)
  car.position.set(1,0,-4)
  car.rotation.y=Math.PI/2
  const road=new T.Mesh(new T.PlaneGeometry(),material)
  scene.add(car,road)
  let target=null,passes=0,alpha=0.4
  const renderer={
    shadowMap:{autoUpdate:true},
    getClearColor:c=>c.set(0x123456),getClearAlpha:()=>alpha,
    setClearColor:(_,a)=>{alpha=a},
    getRenderTarget:()=>target,setRenderTarget:t=>{target=t},
    render(s,c){
      passes++
      assert.ok(target.isWebGLRenderTarget)
      assert.equal(s,scene)
      assert.equal(c.layers.test(road.layers),false)
      assert.equal(c.layers.test(wheel.layers),true)
    }
  }
  update(renderer,scene,camera,[car])
  assert.equal(target,null)
  assert.equal(alpha,0.4)
  assert.ok(renderer.shadowMap.autoUpdate)
  assert.equal(shader.uniforms.hasImage.value,1)
  assert.deepEqual(shader.uniforms.vehiclePose.value[0].toArray().slice(0,3),[1,-4,1])
  camera.userData.driverIntro=true
  update(renderer,scene,camera,[car])
  assert.equal(passes,1)
  assert.equal(shader.uniforms.hasImage.value,0)
  camera.userData.driverIntro=false
  camera.position.set(TUNNEL_X,2,TUNNEL_ENTRY_Z-60)
  car.position.copy(camera.position)
  update(renderer,scene,camera,[car])
  assert.equal(passes,1)
  assert.equal(shader.uniforms.hasImage.value,0)
  assert.equal(shader.uniforms.vehiclePose.value[0].x,TUNNEL_X)
  material.dispose()
})

test('minimap matches world positions along the circuit, through the tunnel and across the finish',()=>{
  const update=createMinimap()
  const player=newRun(cars[0].id)
  const other=newRun(cars[1].id)
  const rivals=[{run:other}]
  const line=markerPosition(fields.get('mapLine'))
  assert.deepEqual(line,mapPoint(0,0))
  const route=fields.get('mapRoute').attributes.d
  const tunnel=fields.get('mapTunnel').attributes.d
  const entry=mapPoint(TUNNEL_X,TUNNEL_ENTRY_Z)
  const exit=mapPoint(TUNNEL_X,TUNNEL_EXIT_Z)
  assert.equal(tunnel,'M'+entry.x+','+entry.y+'L'+exit.x+','+exit.y)
  assert.ok(exit.y>entry.y)
  const pixelsPerMetre=(exit.y-entry.y)/TUNNEL_LENGTH
  for(let s=-4;s<=TRIAL_LENGTH+4;s+=4){
    const a=circuitPoint(s),b=circuitPoint(s+5,4.4)
    player.x=a.x
    player.distance=a.z
    player.yaw=Math.atan2(a.tangentX,a.tangentZ)
    other.x=b.x
    other.distance=b.z
    update(player,rivals)
    const p=markerPosition(fields.get('mapPlayer'))
    const r=markerPosition(fields.get('mapRivals').children[0])
    assert.ok(route.includes(p.x+','+p.y))
    assert.ok(p.x>=14 && p.x<=118 && p.y>=14 && p.y<=200)
    assert.ok(Math.abs((line.x-r.x)/pixelsPerMetre-b.x)<1e-8)
    assert.ok(Math.abs((line.y-r.y)/pixelsPerMetre-b.z)<1e-8)
    const close=markerPosition(fields.get('nearRivals').children[0])
    assert.ok(close.x<0 && close.y<0)
    assert.ok(Math.abs(Math.hypot(close.x,close.y)/2.5-Math.hypot(b.x-a.x,b.z-a.z))<1e-8)
  }
  other.distance=player.distance+100
  update(player,rivals)
  assert.ok(fields.get('nearby').hidden)
  assert.equal(fields.get('mapRivals').children.length,1)
  update(player)
  assert.equal(fields.get('mapRivals').children.length,0)
})

test('every canister matches its road position, colour, charge and boost duration',()=>{
  const rates={yellow:[30,1.8],blue:[50,3],red:[75,4.5]}
  const gas={throttle:true,brake:false,steer:0,handbrake:false}
  assert.equal(NITRO_TICKS*STEP,6)
  assert.deepEqual(new Set(pickups.map(p=>p.kind)),new Set(Object.keys(rates)))
  for(const p of pickups){
    const run=newRun(cars[0].id)
    const taken=new Set()
    const [percent,seconds]=rates[p.kind]
    run.started=true
    run.yaw=Math.atan2(p.tangentX,p.tangentZ)
    // Halfway between adjacent lanes misses both canisters.
    run.x=p.x+2.2*p.tangentZ
    run.distance=p.z-2.2*p.tangentX
    assert.equal(collectNitro(run,p.metres,taken),undefined)
    run.x=p.x
    run.distance=p.z
    assert.ok(Math.abs(projectOntoTrial(p.x,p.z).meters-p.metres)<1e-6)
    assert.equal(collectNitro(run,p.metres,taken).percent,percent)
    assert.equal(collectNitro(run,p.metres,taken),undefined)
    assert.equal(100*run.nitroTicks/NITRO_TICKS,percent)
    const plain={...run}
    activateNitro(run)
    for(let i=0;i<Math.round(seconds/STEP);i++){
      assert.ok(run.boosting)
      updateSpeed(run,gas,false)
      updateSpeed(plain,gas,false)
    }
    assert.ok(run.speed>plain.speed+10)
    assert.equal(run.nitroTicks,0)
    assert.equal(run.boosting,false)
    activateNitro(run)
    assert.equal(run.boosting,false)
  }
})

test('nitro stacks up to 100%, refills during boost and stops on braking or finish',()=>{
  const run=newRun(cars[0].id),taken=new Set()
  const coast={throttle:false,brake:false,steer:0,handbrake:false}
  run.started=true
  function collect(i){
    const p=pickups[i]
    run.x=p.x
    run.distance=p.z
    return collectNitro(run,p.metres,taken)
  }
  collect(0)
  collect(1)
  assert.equal(run.nitroTicks,NITRO_TICKS*0.8)
  activateNitro(run)
  updateSpeed(run,coast,false)
  assert.ok(run.speed>0)
  collect(2)
  assert.equal(run.nitroTicks,NITRO_TICKS)
  assert.ok(run.boosting)
  for(const stop of ['brake','handbrake']){
    activateNitro(run)
    updateSpeed(run,{...coast,[stop]:true},false)
    assert.equal(run.boosting,false)
    assert.equal(run.nitroTicks,NITRO_TICKS)
  }
  run.speed=-1
  activateNitro(run)
  assert.equal(run.boosting,false)
  run.x=0
  run.distance=-0.01
  run.speed=40
  activateNitro(run)
  advanceTrial(run,newTrialRun(TRIAL_LENGTH-0.01),coast)
  assert.ok(run.result && !run.boosting)
  activateNitro(run)
  assert.equal(run.boosting,false)
})

test('one N tap drains charge in real time, with pause, jets and restart in both modes',async()=>{
  for(const race of [false,true]){
    const model={car:new T.Group(),height:1.25}
    const grid={loadCar:async()=>({car:new T.Group(),height:1.3}),release(){}}
    await drive.start(0,model,race?grid:undefined)
    key('KeyN')
    key('KeyN','keyup')
    key('KeyW')
    if(race){
      frame(2)
      assert.equal(label('nitroPercent'),'0%')
      frame(1)
    }
    frame(race?3.75:3.5)
    const jets=scene.getObjectByName('Nitro jets')
    const yellow=scene.getObjectByName('Nitro yellow 50m')
    assert.ok(!jets.visible && !yellow.visible)
    assert.equal(label('nitroPercent'),'30%')
    assert.equal(label('nitroGain'),'+30%')
    assert.equal(fields.get('nitroFill').style.transform,'scaleX(0.3)')
    key('KeyN')
    key('KeyN','keyup')
    frame(0.6)
    assert.ok(jets.visible)
    const uniforms=jets.children[0].material.uniforms
    const animationTime=uniforms.time.value
    assert.ok(uniforms.power.value>0.95)
    assert.equal(label('nitroStatus'),'BOOST')
    assert.equal(label('nitroPercent'),'20%')
    key('Escape')
    frame(1)
    assert.equal(uniforms.time.value,animationTime)
    assert.equal(label('nitroPercent'),'20%')
    key('Escape')
    frame(1.15)
    assert.ok(uniforms.power.value>0 && uniforms.power.value<0.5)
    frame(0.05)
    assert.equal(label('nitroPercent'),'0%')
    assert.ok(!jets.visible)
    key('KeyW')
    frame(0.4)
    assert.equal(label('nitroPercent'),'50%')
    pauseAndPress('KeyR')
    frame()
    assert.ok(yellow.visible && !jets.visible)
    assert.equal(label('nitroPercent'),'0%')
    pauseAndPress('KeyG')
    garage.remove(model.car)
  }
})

test('nitro input, movement and remaining charge agree at 30, 60 and 120 fps',()=>{
  const model={car:new T.Group(),height:1.25}
  drive.start(0,model)
  function sample(fps){
    const tick=seconds=>{
      for(let i=0;i<fps*seconds;i++) drive.frame(renderer,1/fps,16/9)
    }
    pauseAndPress('KeyR')
    key('KeyW')
    tick(3.5)
    key('KeyN')
    key('KeyN','keyup')
    tick(1)
    assert.equal(label('nitroStatus'),'BOOST')
    const sample=[model.car.parent.position.z,label('speed'),label('nitroPercent'),camera.fov]
    key('KeyS')
    tick(.2)
    assert.equal(label('nitroStatus'),'NITRO')
    assert.equal(label('nitroPercent'),sample[2])
    return sample
  }
  const reference=sample(60)
  assert.deepEqual(sample(30),reference)
  assert.deepEqual(sample(120),reference)
  pauseAndPress('KeyG')
  garage.remove(model.car)
})

test('exhaust follows each fitted car through turns, pitch, roll, camera changes and reset',()=>{
  const scene=new T.Scene(),rig=new T.Group()
  const fire=exhaustFlames(scene,new T.Texture())
  const jets=scene.getObjectByName('Nitro jets')
  const lights=scene.children.filter(part=>part.isPointLight)
  const counts=[2,4,1,4,2,4,4,1,1,2,2,4]
  rig.position.set(-440,4.8,-240)
  rig.rotation.set(-0.13,2.72,0.025,'YXZ')
  for(const [i,{id}] of cars.entries()){
    fire.reset(id)
    assert.ok(!jets.visible && lights.every(light=>light.intensity===0))
    fire.draw(rig,1.6,50,1,false)
    scene.updateMatrixWorld(true)
    const flames=jets.children.filter(mesh=>mesh.visible)
    assert.equal(flames.length,counts[i],id)
    assert.equal(new Set(flames.map(f=>f.material.uniforms.phase.value)).size,flames.length)
    assert.equal(lights.filter(light=>light.intensity>0).length,Math.min(2,flames.length))
    for(const [j,flame] of flames.entries()){
      const [x,y,z]=outlets[id][j]
      const at=rig.localToWorld(new T.Vector3(x,y,z))
      assert.ok(flame.getWorldPosition(new T.Vector3()).distanceTo(at)<1e-6,id)
      assert.ok(flame.material.isShaderMaterial && flame.material.uniforms.noiseField.value.isData3DTexture)
      assert.ok(flame.layers.isEnabled(reflectionLayer))
    }
    fire.draw(rig,1.7,55,1,true)
    assert.equal(jets.visible,false)
    fire.draw(rig,1.8,60,1,false)
    assert.equal(jets.visible,true)
    fire.draw(rig,1.9,62,0,false)
    assert.ok(!jets.visible && lights.every(light=>light.intensity===0))
  }
})

test('headlights toggle independently of brake lights, including after switching cars',()=>{
  for(const [index] of cars.entries()){
    const model={car:new T.Group(),height:1.25}
    drive.start(index,model)
    frame()
    const rig=model.car.parent
    const front=rig.getObjectByName('Headlights')
    const rear=rig.getObjectByName('Brake lights')
    const glow=rear.children.find(part=>part.isSprite).material
    const spots=rig.getObjectsByProperty('isSpotLight',true)
    assert.equal(spots.length,2)
    assert.ok(front.visible && spots.every(light=>light.intensity>0))
    assert.ok(rear.layers.isEnabled(reflectionLayer))
    key('KeyH')
    frame()
    assert.equal(label('lampLabel'),'Lights off')
    assert.ok(!front.visible && spots.every(light=>light.intensity===0))
    key('KeyW')
    frame(1)
    key('KeyW','keyup')
    key('KeyS')
    frame(.1)
    assert.ok(rig.userData.braking && glow.opacity===1 && !front.visible)
    key('KeyS','keyup')
    frame()
    assert.ok(!rig.userData.braking && glow.opacity===0)
    pauseAndPress('KeyG')
    assert.equal(rig.getObjectByName('Vehicle lights'),undefined)
    garage.remove(model.car)
  }
})

test('career and drift finish screens settle once, retain personal bests and reset on retry',async()=>{
  const {alpine}=await import('../src/trial-route.ts')
  const {progress}=await import('../src/progress.ts')
  const car=new T.Group()
  const model={car,height:1.25}
  const grid={loadCar:async()=>({car:new T.Group(),height:1.25}),release(){}}
  const index=cars.findIndex(c=>c.id==='bmw-m3')
  const finish=fields.get('finish')
  function lap(drift,racing=false){
    key('KeyW')
    let previous=0
    let rivalBoost=false
    for(let i=0;i<210*60 && finish.hidden;i++){
      const m=+label('distance')
      const turn=alpine.bends.find(b=>m>=b.start && m<b.start+b.size)?.turn??0
      if(racing && !turn && label('nitroStatus')!=='BOOST' && label('nitroPercent')!=='0%'){
        key('KeyN')
        key('KeyN','keyup')
      }
      if(previous!==turn){
        if(previous)key(previous>0?'KeyA':'KeyD','keyup')
        if(turn)key(turn>0?'KeyA':'KeyD')
        if(drift)key('Space',turn?'keydown':'keyup')
        previous=turn
      }
      frame()
      if(racing && !rivalBoost)rivalBoost=scene.children.some(o=>o.name==='Rival nitro jets' && o.visible)
    }
    if(racing)assert.ok(rivalBoost)
    else assert.ok(!scene.children.some(o=>o.name==='Rival nitro jets' && o.visible))
    assert.equal(finish.hidden,false)
    frame(1)
    assert.equal(camera.aspect,16/9)
  }
  await drive.start(index,model,grid,true,{stage:0})
  lap(false,true)
  assert.equal(label('resultTitle'),'Event cleared')
  assert.equal(progress.credits,2000)
  fields.get('continueEvent').onclick()
  drive.start(index,model,undefined,true,{stage:1,target:2500})
  assert.equal(label('prompt'),'Drift Rush')
  lap(true)
  assert.equal(label('resultTitle'),'Gold medal')
  assert.match(label('resultReward'),/New personal best/)
  assert.equal(progress.credits,5000)
  assert.equal(progress.cleared,2)
  const best=label('best')
  key('KeyR')
  key('KeyG')
  assert.equal(finish.hidden,false)
  fields.get('retryEvent').onclick()
  frame()
  assert.equal(label('combo'),'×1')
  assert.equal(label('driftPoints'),'0')
  assert.equal(label('best'),best)
  assert.equal(finish.hidden,true)
  pauseAndPress('KeyG')
  drive.start(index,model,undefined,true,{target:5000})
  lap(false)
  assert.equal(label('resultTitle'),'Target missed')
  assert.equal(label('best'),best)
  assert.equal(label('continueLabel'),'Drift Rush')
  assert.equal(progress.credits,5000)
  fields.get('exitEvent').onclick()
  garage.remove(car)
})

test('Elimination keeps the HUD and opponent models in sync through pause, cuts, retry and exit',async()=>{
  const {harbor}=await import('../src/harbor/route.ts')
  const model={car:new T.Group(),height:1.25}
  const grid={loadCar:async()=>({car:new T.Group(),height:1.25}),release(){}}
  let back,active
  const port=createTestDrive(garage,(_,page)=>{back=page},{
    harbor:true,scene:new T.Scene(),sun:new T.DirectionalLight(),
    prepare(renderer,camera,rigs){active=rigs.length}
  })
  const press=(code,type='keydown')=>port.key({code,type,preventDefault(){}})
  const tick=()=>port.frame(renderer,1/60,16/9)
  await port.start(6,model,grid,true,{interval:15})
  assert.equal(label('prompt'),'Neon Harbor')
  assert.equal(label('remaining'),'15.0 s')
  assert.equal(fields.get('mapTunnel').attributes.d,'')
  press('KeyW')
  for(let i=0;i<240;i++)tick()
  press('Escape')
  for(let i=0;i<120;i++)tick()
  assert.equal(label('remaining'),'14.0 s')
  press('Escape')
  press('KeyW')
  let previous=0
  function followRoad(){
    const m=+label('distance')
    const turn=harbor.bends.find(b=>m>=b.start && m<b.start+b.size)?.turn??0
    if(previous!==turn){
      if(previous)press(previous>0?'KeyA':'KeyD','keyup')
      if(turn)press(turn>0?'KeyA':'KeyD')
      previous=turn
    }
    if(!turn && label('nitroStatus')!=='BOOST')press('KeyN')
    tick()
  }
  for(let i=0;i<850;i++)followRoad()
  assert.equal(active,5)
  assert.equal(fields.get('mapRivals').children.length,4)
  assert.match(label('knockoutNotice'),/ out$/)
  for(let i=0;i<61*60 && fields.get('finish').hidden;i++)followRoad()
  assert.equal(label('resultTitle'),'Victory')
  assert.equal(label('resultValue'),'1st place')
  assert.equal(active,1)
  fields.get('retryEvent').onclick()
  tick()
  assert.equal(active,6)
  assert.equal(fields.get('mapRivals').children.length,5)
  assert.equal(label('knockoutNotice'),'')
  press('KeyW')
  tick()
  press('KeyW','keyup')
  for(let i=0;i<1090;i++)tick()
  assert.equal(label('resultTitle'),'Eliminated')
  assert.equal(label('resultValue'),'6th place')
  assert.equal(label('continueLabel'),'Elimination')
  fields.get('continueEvent').onclick()
  assert.equal(back,'elimination')
  garage.remove(model.car)
})

test('Neon Harbor keeps beach visitors and trees off the course and ships afloat',async()=>{
  const {coast}=await import('../src/harbor/coast.ts')
  const {harbor}=await import('../src/harbor/route.ts')
  const scene=new T.Scene()
  const step=coast(scene,new T.Texture(),new T.Texture(),new T.Texture())
  const matrix=new T.Matrix4(),point=new T.Vector3()
  for(const name of ['Beach families','Striped parasols','Beach palms','Coastal spruce']){
    const batches=scene.children.filter(child=>child.name==='Harbor · '+name)
    assert.ok(batches.length>0,name)
    for(const mesh of batches)for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      point.setFromMatrixPosition(matrix)
      assert.ok(harbor.projectOntoTrial(point.x,point.z).distanceSquared>20**2,name)
    }
  }
  const ocean=scene.getObjectByName('Open ocean')
  const kinds=['Sailboat','Ocean liner','Cruise ship','Motor yacht','Speedboat','Container ship']
  const fleet=scene.children.filter(child=>kinds.includes(child.name))
  for(const kind of kinds)assert.ok(fleet.filter(ship=>ship.name===kind).length>=2,kind)
  assert.ok(fleet.some(ship=>ship.name==='Cruise ship' && new T.Box3().setFromObject(ship).getSize(point).length()>250))
  assert.equal(fleet.length,scene.getObjectByName('Hull shadows').count)
  for(const dt of [.25,1,3]){
    step(dt)
    const occupied=[]
    for(const ship of fleet){
      const bounds=new T.Box3().setFromObject(ship)
      assert.ok(occupied.every(box=>!box.intersectsBox(bounds)),ship.name+' needs a clear berth')
      occupied.push(bounds)
      assert.ok(bounds.min.y<ocean.position.y && bounds.max.y>ocean.position.y)
      for(let m=0;m<harbor.length;m+=4){
        const {x,z}=harbor.circuitPoint(m)
        assert.ok(bounds.distanceToPoint(point.set(x,0,z))>12,ship.name)
      }
    }
  }
  assert.notEqual(fleet[0].position.y,ocean.position.y)
  const poses=fleet.map(ship=>ship.matrixWorld.clone())
  step(0)
  scene.updateMatrixWorld()
  assert.deepEqual(fleet.map(ship=>ship.matrixWorld),poses)
})

test('Neon Harbor dock stacks keep their positions when switching to distant geometry',async()=>{
  const {containerYard}=await import('../src/harbor/containers.ts')
  const {harbor}=await import('../src/harbor/route.ts')
  const matrix=new T.Matrix4(),point=new T.Vector3()
  for(const m of [475,571,1320,1420,1520]){
    const yard=containerYard(m,m<700?-1:1)
    yard.updateMatrixWorld()
    const [near,far]=yard.levels.map(level=>level.object)
    assert.ok(near.count>30)
    assert.equal(far.count,near.count)
    assert.ok(far.geometry.index.count<near.geometry.index.count)
    assert.deepEqual(far.instanceMatrix.array,near.instanceMatrix.array)
    assert.deepEqual(far.instanceColor.array,near.instanceColor.array)
    for(let i=0;i<near.count;i++){
      near.getMatrixAt(i,matrix)
      point.setFromMatrixPosition(matrix).applyMatrix4(yard.matrixWorld)
      assert.ok(harbor.projectOntoTrial(point.x,point.z).distanceSquared>15**2)
    }
  }
})

test('slow grid loading does not advance the intro and the static shadow lasts only through entry',async()=>{
  const car=new T.Group()
  car.add(new T.Mesh(new T.BoxGeometry(1.68,1,3),new T.MeshStandardMaterial()))
  let ready
  const loading=new Promise(resolve=>{ready=resolve})
  const pending=drive.start(6,{car,height:1.5},{
    async loadCar(){await loading;return {car:new T.Group(),height:1.25}},
    release(){}
  })
  const sun=circuit.sun
  let updates=0
  const probe={render(s,c){
    if(sun.shadow.autoUpdate)updates++
    assert.equal(c.userData.driverIntro,drive.inIntro)
  }}
  for(let i=0;i<110;i++)drive.frame(probe,.05,16/9)
  assert.equal(updates,1)
  assert.equal(label('prompt'),'Loading grid')
  assert.ok(drive.inIntro)
  assert.equal(Math.abs(car.parent.getObjectByName('Driver door').rotation.y),0)
  ready()
  await pending
  drive.frame(probe,.05,16/9)
  assert.equal(updates,1)
  assert.equal(sun.shadow.autoUpdate,true)
  assert.equal(fields.get('skipEntry').hidden,false)
  frame(1.7)
  assert.ok(Math.abs(car.parent.getObjectByName('Driver door').rotation.y)>.9)
  key('Enter')
  drive.frame(probe,.05,16/9)
  assert.equal(updates,2)
  assert.equal(drive.inIntro,false)
  pauseAndPress('KeyG')
  garage.remove(car)
})

test('driver entry holds the grid, supports pause and restores the car on launch, skip or exit',async()=>{
  const grid={loadCar:async()=>({car:new T.Group(),height:1.25}),release(){}}
  const skip=fields.get('skipEntry')
  for(const [race,event] of [[false],[true],[true,{stage:0}],[false,{target:30000}],[true,{interval:15}]]){
    const car=new T.Group()
    const paint=new T.MeshStandardMaterial({color:0x8655bb})
    const shell=new T.Mesh(new T.BoxGeometry(1.68,1,3),paint)
    car.add(shell)
    await drive.start(6,{car,height:1.5},race?grid:undefined,true,event)
    const rig=car.parent
    const door=rig.getObjectByName('Driver door')
    assert.equal(skip.hidden,false)
    key('KeyW')
    frame(1.7)
    assert.ok(Math.abs(door.rotation.y)>.9)
    assert.ok(rig.getObjectByName('Starting driver'))
    assert.equal(shell.material.clipIntersection,true)
    assert.equal(shell.material.color.getHex(),paint.color.getHex())
    assert.equal(label('clock'),'0.000')
    assert.equal(label('speed'),'0')
    if(event?.interval)assert.equal(label('remaining'),'15.0 s')
    key('Escape')
    const eye=camera.position.clone()
    frame(2)
    assert.ok(camera.position.equals(eye))
    key('Escape')
    key('KeyW')
    frame(2.4)
    assert.ok(Math.abs(door.rotation.y)<1e-6)
    frame(1)
    assert.equal(skip.hidden,true)
    assert.equal(rig.getObjectByName('Starting driver'),undefined)
    assert.equal(rig.getObjectByName('Driver door'),undefined)
    assert.equal(shell.material,paint)
    if(race)assert.equal(label('prompt'),'3')
    else assert.ok(+label('speed')>0)
    pauseAndPress('KeyR')
    frame(1)
    if(race)key('Enter')
    else skip.onclick()
    assert.equal(skip.hidden,true)
    assert.equal(shell.material,paint)
    pauseAndPress('KeyR')
    frame(1)
    pauseAndPress('KeyG')
    assert.equal(car.parent,garage)
    assert.equal(shell.material,paint)
    assert.equal(skip.hidden,true)
    garage.remove(car)
  }
})

test('wreck timing, pause, recovery and restart follow the display clock at 30, 60 and 120 Hz',()=>{
  for(const fps of [30,60,120]){
    const car=new T.Group()
    drive.start(0,{car,height:1.25})
    const tick=()=>drive.frame(renderer,1/fps,16/9)
    const notice=fields.get('crashNotice')
    key('KeyW')
    for(let i=0;i<fps*4;i++)tick()
    key('KeyA')
    for(let i=0;i<fps*2 && notice.hidden;i++)tick()
    assert.ok(!notice.hidden && notice.textContent==='WRECKED')
    const start=Number(label('clock'))
    key('KeyA','keyup')
    for(let i=0;i<fps;i++)tick()
    assert.ok(Math.abs(Number(label('clock'))-start-.3)<.011)
    assert.ok(car.parent.position.y>.4)
    for(const name of ['Hot metal','Window fragments','Torn panels','Impact skids','Crash smoke']){
      assert.ok(scene.getObjectByName(name).visible,name)
    }
    const elapsed=label('clock')
    key('Escape')
    for(let i=0;i<fps;i++)tick()
    assert.equal(label('clock'),elapsed)
    key('Escape')
    for(let i=0;i<fps-2;i++)tick()
    assert.ok(!notice.hidden)
    for(let i=0;i<5;i++)tick()
    assert.ok(notice.hidden)
    assert.equal(label('speed'),'0')
    assert.ok(Math.abs(car.parent.rotation.y)<.01)
    key('KeyW')
    for(let i=0;i<fps;i++)tick()
    assert.ok(+label('speed')>20)
    pauseAndPress('KeyR')
    tick()
    assert.ok(notice.hidden && !scene.getObjectByName('Impact skids').visible)
    pauseAndPress('KeyG')
    garage.remove(car)
  }
})

test('a live side knockdown slows the whole grid for 1.2 seconds and returns to the selected view',async()=>{
  const car=new T.Group()
  const grid={loadCar:async()=>({car:new T.Group(),height:1.25}),release(){}}
  await drive.start(0,{car,height:1.25},grid)
  const tick=()=>drive.frame(renderer,STEP,16/9)
  key('Digit3')
  key('KeyW')
  for(let i=0;i<360+250;i++)tick()
  key('KeyD')
  for(let i=0;i<50;i++)tick()
  key('KeyD','keyup')
  for(let i=0;i<5;i++)tick()
  const notice=fields.get('crashNotice')
  assert.ok(!notice.hidden && notice.textContent==='KNOCKDOWN')
  const clock=+label('clock')
  for(let i=0;i<70;i++)tick()
  assert.ok(camera.position.y<2)
  assert.ok(Math.abs(+label('clock')-clock-.175)<.011)
  for(let i=0;i<65;i++)tick()
  assert.ok(!notice.hidden)
  for(let i=0;i<12;i++)tick()
  assert.ok(notice.hidden && camera.position.y>4 && label('cameraName')==='High')
  pauseAndPress('KeyG')
  garage.remove(car)
})

test('timed N input lights the Shockwave HUD, exhaust and speed streaks until restart',()=>{
  drive.start(0,{car:new T.Group(),height:1.25})
  key('KeyW')
  frame(3.5)
  key('KeyN')
  key('KeyN','keyup')
  frame(.4)
  assert.equal(label('boostPrompt'),'TAP N NOW')
  key('KeyN')
  key('KeyN','keyup')
  frame(.14)
  assert.equal(label('nitroStatus'),'SHOCKWAVE')
  const streaks=scene.getObjectByName('Shockwave lens streaks')
  assert.ok(streaks.visible)
  assert.equal(scene.getObjectByName('Nitro jets').children[0].material.uniforms.wave.value,1)
  pauseAndPress('KeyR')
  frame()
  assert.equal(label('nitroStatus'),'NITRO')
  assert.equal(streaks.visible,false)
  pauseAndPress('KeyG')
})

test('Q and E on the first Alpine ramp rotate the body, pause midair and credit the landing',()=>{
  const ticks=n=>{for(let i=0;i<n;i++)drive.frame(renderer,STEP,16/9)}
  for(const [code,trick,reward] of [['KeyQ','Barrel roll','+30%'],['KeyE','Flat 360','+25%']]){
    const car=new T.Group()
    drive.start(0,{car,height:1.25})
    key('KeyW')
    ticks(180)
    key('KeyA')
    ticks(30)
    key('KeyA','keyup')
    ticks(92)
    key('KeyD')
    ticks(38)
    key('KeyD','keyup')
    key(code)
    ticks(340)
    assert.equal(label('actionTitle'),trick)
    assert.ok(scene.getObjectByName('Stunt light ribbons').visible)
    const rotation=car.getWorldQuaternion(new T.Quaternion())
    assert.ok(Math.abs(code==='KeyQ'?rotation.z:rotation.y)>.3)
    key('Escape')
    frame(.5)
    assert.ok(rotation.angleTo(car.getWorldQuaternion(new T.Quaternion()))<1e-6)
    key('Escape')
    key('KeyW')
    ticks(150)
    assert.equal(label('actionTitle'),trick+' + perfect landing')
    assert.equal(label('actionValue'),reward)
    pauseAndPress('KeyG')
  }
})

test('perfect start meter, flame burst and retry follow the countdown at 30, 60 and 120 Hz',async()=>{
  const grid={loadCar:async()=>({car:new T.Group(),height:1.25}),release(){}}
  for(const rate of [30,60,120]){
    const play=seconds=>{for(let i=0;i<Math.round(seconds*rate);i++)drive.frame(renderer,1/rate,16/9)}
    await drive.start(0,{car:new T.Group(),height:1.25},grid)
    key('KeyW')
    play(2.7)
    assert.equal(label('score'),'TAP N NOW')
    key('KeyN')
    play(.5)
    assert.equal(label('towTitle'),'Perfect start')
    assert.ok(scene.getObjectByName('Nitro jets').visible)
    assert.equal(label('nitroPercent'),'0%')
    pauseAndPress('KeyR')
    play(.1)
    assert.ok(fields.get('towMeter').hidden && fields.get('launchRail').hidden)
    assert.equal(scene.getObjectByName('Nitro jets').visible,false)
    pauseAndPress('KeyG')
  }
})
