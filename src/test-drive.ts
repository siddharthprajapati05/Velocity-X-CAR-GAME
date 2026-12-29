import { driverEntry, entryDuration } from './driver-entry.ts'
import { japan, heightAt } from './japan/route.ts'
import { caldera,cover as calderaCover,groundAt,gate,launches,elevation,forks as calderaForks,forkYaw,separation } from './caldera/route.ts'
import { harbor } from './harbor/route.ts'
import { desert, roadPoint, frame as desertFrame, profile as terrain, sideOf, groundStation, shade, splits, ramps, split } from './desert/route.ts'
import { names } from './tracks.ts'
import { linkTime, newRush } from './rush.ts'
import { showResult } from './results.ts'
import { progress as profile, numberText, places, objective, stages, type Challenge } from './progress.ts'
import { vehicleLights } from './vehicle-lights.ts'
import { tunnelCover } from './alpine-tunnel.ts'
import { nitroEffects } from './nitro.ts'
import { createMinimap } from './minimap.ts'
import { reflectVehicle } from './winter-pavement.ts'
import { sunshine } from './course.ts'
import { engineSound } from './engine.ts'
import * as T from 'three'
import { driftEffects } from './drift-effects.ts'
import { activateNitro, driftIntensity, frontWheelAngle, HALF_CAR, newRun, STEP } from './driving.ts'
import { advanceRace, newRace, type Race } from './race.ts'
import { cover, deckYaw, forks, span, ground, laneCenter, manhattan } from './nyc/route.ts'
import { alpine, type Lap, advanceTrial, newTrialRun, roadHeight, TRIAL_START_Z } from './trial-route.ts'
import { poseWheels, type Wheel } from './wheels.ts'
import cars from './cars.json' with { type: 'json' }

const el = (id:string)=>document.getElementById(id)!
const views = ['Chase','Offset','High','Hood','Bumper','Low Chase','Roof','Fender','Drone'] as const
type View = typeof views[number] | 'Rear'
const followViews={
  Chase:{back:6.85,above:1.94,bodyScale:.56,offset:0,aim:undefined,fov:53,widen:14},
  Offset:{back:5.6,above:.65,bodyScale:1,offset:2.45,aim:undefined,fov:53,widen:14},
  High:{back:10,above:4.55,bodyScale:0,offset:0,aim:undefined,fov:53,widen:14},
  'Low Chase':{back:5.1,above:.16,bodyScale:1,offset:0,aim:1.2,fov:62,widen:12},
  // A steep, wide lens keeps the drone below tunnel lights and overhead signs.
  Drone:{back:2.7,above:5.05,bodyScale:0,offset:0,aim:1.65,fov:86,widen:6}
}
type FollowView = keyof typeof followViews
function followsCar(view:View):view is FollowView{return Object.hasOwn(followViews,view)}
const viewKeys = views.map((_,i)=>'Digit'+(i+1))
const driveKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyH','KeyN','KeyM','Escape','KeyC','KeyB','KeyV',...viewKeys])
type Model={car:T.Group,height:number,wheels?:readonly Wheel[]}
type Assets={loadCar:(index:number)=>Promise<Model>,release:(car:T.Group)=>void}
type Opponent={car:T.Group,rig:T.Group,lamps:ReturnType<typeof vehicleLights>,wheels?:readonly Wheel[]}
export type ReturnPage='home'|'garage'|'career'|'drift'|'elimination'


export function createTestDrive(garage:T.Scene, leave:(enabled:boolean,back?:ReturnPage)=>void, circuit:{japan?:boolean,caldera?:boolean,harbor?:boolean,city?:boolean,desert?:boolean,sunOffset?:T.Vector3,scene:T.Scene,sun:T.DirectionalLight,weather?:(dt:number)=>void,prepare?:(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[],lap:Lap)=>void},driverFace?:{front:T.Texture,profile:T.Texture}) {
  const {scene,sun,city}=circuit
  const dunes=circuit.desert
  const port=circuit.harbor
  const volcanic=circuit.caldera
  const fuji=circuit.japan
  const map=fuji?'japan':volcanic?'caldera':port?'harbor':dunes?'desert':city?'new-york':'alpine'
  const path=fuji?japan:volcanic?caldera:port?harbor:dunes?desert:city?manhattan:alpine
  const name=names[map]
  const shelter=(car:typeof run,lap:Lap)=>volcanic?calderaCover(lap.progress):port||fuji?0:dunes?shade(lap.progress):city?cover(lap.progress,lap.deck):tunnelCover(car.x,car.distance)
  const camera=new T.PerspectiveCamera(55,1,0.1,1200)
  const rig=new T.Group()
  scene.add(rig)
  const pressed=new Set<string>()
  const sound=engineSound()
  const surface=(x:number,z:number)=>terrain(groundStation(x,z,trialRun.deck).m,trialRun.deck).height
  const effects=driftEffects(scene,fuji?(x,z)=>heightAt(japan.projectOntoTrial(x,z).meters):volcanic?groundAt:port?()=>0:dunes?surface:city?(x,z)=>ground(path.projectOntoTrial(x,z).meters,trialRun.deck):roadHeight)
  const nitro=nitroEffects(scene,map)
  const drift=el('drift'), points=el('driftPoints')
  const speed=el('speed'), distance=el('distance'), clock=el('clock'), progress=el('progress')
  const message=el('message'), prompt=el('prompt'), score=el('score')
  const position=el('position')
  const cameraName=el('cameraName')
  let minimap:ReturnType<typeof createMinimap>
  let viewIndex=0
  let overview=true
  const bestTimes = new Map<string,number>()
  let run=newRun(cars[0].id)
  let current=cars[0]
  let race:Race | undefined
  let trialRun=newTrialRun(TRIAL_START_Z,path)
  let assets:Assets | undefined
  const opponents:Opponent[]=[]
  let lamps:ReturnType<typeof vehicleLights>
  let headlights=true
  let loading=false
  let loadFailed=false
  let paused=false
  let remainder=0
  let height=1.2
  let playerWheels:readonly Wheel[] | undefined
  let cameraYaw=0
  let cameraRoll=0
  let tap=0
  let tapSteps=0
  let challenge:Challenge|undefined
  let finishTime=0
  let entry:ReturnType<typeof driverEntry> | undefined
  let entryTime=0
  let entryStarted=false
  let shadowsReady=false
  const skipEntry=el('skipEntry')
  function endEntry(){
    entry?.dispose()
    entry=undefined
    camera.userData.driverIntro=false
    skipEntry.hidden=true
  }
  const finish=el('finish')
  const pauseMenu=el('pauseMenu') as HTMLDialogElement
  const restartButton=el('restartDrive') as HTMLButtonElement
  const backPage=()=>challenge?.interval?'elimination':challenge?.stage!==undefined?'career':'drift'

  function cycleView(step=1){
    viewIndex=(viewIndex+step+views.length)%views.length
  }
  function toggleMap(){
    overview=!overview
    updateHUD()
  }

  function showBest(){
    if(challenge?.interval){
      el('bestLabel').textContent='Interval'
      el('best').textContent=challenge.interval+' s'
      return
    }
    const target=challenge?.target
    el('bestLabel').textContent=target?'Best score':'Session best'
    const best=target?profile.best(current.id,map):bestTimes.get(bestKey())
    el('best').textContent=best?(target?numberText(best)+' pts':best.toFixed(3)+' s'):'—'
  }

  function bestKey() {return current.id+(race?'-race':'-trial')}

  function updateHUD() {
    if(!finish.hidden)return
    const timer=race?.elimination
    if(timer && race){
      const last=race.place===race.field.length && run.started
      el('knockout').className=last?'last':''
      el('danger').textContent=last?'LAST PLACE':race.field.length===2?'FINAL DUEL':'NEXT OUT'
      el('remaining').textContent=(Math.ceil(timer.remaining*STEP*10)/10).toFixed(1)+' s'
      el('intervalBar').style.transform='scaleX('+timer.remaining/timer.ticks+')'
      const notice=timer.lastOut && (timer.ticks-timer.remaining)*STEP<2.5?timer.lastOut+' out':''
      if(el('knockoutNotice').textContent!==notice)el('knockoutNotice').textContent=notice
    }
    const navigation={looping:!!timer,progress:trialRun.progress,yaw:cameraYaw,overview,taken:nitro.taken}
    if(dunes || volcanic)minimap(worldRun(run,trialRun),race?.rivals.map(r=>({run:worldRun(r.run,r.lap)})),navigation)
    else minimap(run,race?.rivals,navigation)
    nitro.hud(run)
    const courseLength=Math.round(path.length)
    const meters=T.MathUtils.clamp(run.result?courseLength:trialRun.progress,0,courseLength)
    distance.textContent=String(Math.floor(meters))
    progress.style.transform='scaleX('+meters/courseLength+')'
    if(volcanic){
      const hint=el('nyFork')
      const jump=launches.find(m=>m>=meters && m-meters<195)
      const glass=trialRun.glass!
      const approach=glass.age<0 && meters>gate-170 && meters<gate
      const impact=glass.age>=0 && glass.age<.85 && meters>gate-170
      const fork=calderaForks.find(f=>meters>=f.start-190 && meters<f.end)
      const message=impact?'Glass shattered':approach?'Glass gate   ·   '+Math.ceil(gate-meters)+' m':
        trialRun.airborne?'Airborne   ·   '+Math.max(0,trialRun.height-elevation(meters)).toFixed(1)+' m':
        jump!==undefined?'Jump ramp   ·   '+Math.ceil(jump-meters)+' m':
        !fork?'':meters<fork.start?'←   Choose a side   ·   '+Math.ceil(fork.start-meters)+' m   →':
        (trialRun.deck===1?'Left':'Right')+'   ·   Merge in '+Math.ceil(fork.end-meters)+' m'
      hint.hidden=paused || !run.started || !!run.result || !!timer || !message
      if(!hint.hidden)hint.textContent=message
    }else if(dunes){
      const hint=el('nyFork')
      const fork=splits.find(a=>meters>=a-210 && meters<a+1000)
      const ramp=ramps.find(a=>meters>=a-200 && meters<a)
      hint.hidden=paused || !run.started || !!run.result || (fork===undefined && !ramp)
      if(fork!==undefined){
        const [high,low]=fork===splits[0]?['Canyon Bridge','Gorge']:['Ridge','Oasis Village']
        hint.textContent=meters<fork?'← '+high+'   ·   '+Math.ceil(fork-meters)+' m   ·   '+low+' →':
          (trialRun.deck===1?high:low)+'   ·   Merge in '+Math.ceil(fork+1000-meters)+' m'
      }else if(ramp)hint.textContent='Jump ramp   ·   '+Math.ceil(ramp-meters)+' m'
    }else if(city){
      const hint=el('nyFork')
      const next=forks.find(a=>meters>=a-190 && meters<a+span)
      hint.hidden=next===undefined || paused || !run.started
      if(next!==undefined){
        const d=meters-next
        hint.textContent=d<0?'← Skyway     ·     '+Math.ceil(-d)+' m     ·     Lower Rd →'
          :d>span-85?'Merge in '+Math.ceil(span-d)+' m'
          :trialRun.deck===1?'Skyway   /   '+(d<298?'Ramp in '+Math.ceil(298-d)+' m':'Bridge'):'Lower Rd   /   Shortcut'
      }
    }
    clock.textContent=run.elapsed.toFixed(3)
    speed.textContent=String(Math.round(Math.abs(run.speed)*3.6))
    const sliding=driftIntensity(run)>0
    const rush=trialRun.rush
    drift.hidden=!rush && !sliding && run.driftScore<1
    if(rush && challenge?.target){
      el('combo').textContent='×'+rush.multiplier
      el('callout').textContent=rush.noticeTime>0?rush.notice:run.driftScore>=challenge.target?'Target reached':'Drift Rush'
      el('linkFill').style.transform='scaleX('+rush.remaining/linkTime+')'
    }
    drift.className=sliding?'active':''
    points.textContent=rush?numberText(run.driftScore):String(Math.floor(run.driftScore))
    el('audioLabel').textContent=sound.label
    el('lampLabel').textContent=headlights?'Lights on':'Lights off'
    position.hidden=!race
    if (race) position.textContent=places[race.place-1]+' / '+race.field.length
    const launch=race && !race.waiting && !race.countdown && run.elapsed<0.75
    message.hidden=paused || (run.started && !run.result && !launch)
    el('pauseKeys').hidden=!paused
    if(paused){
      restartButton.disabled=loading || loadFailed
      return
    }
    if (loadFailed) {
      prompt.textContent='Could not load the grid'
      score.textContent='Esc, then G to return to the garage'
    } else if (loading && race) {
      prompt.textContent='Loading grid'
      score.textContent=opponents.length+' / '+race.rivals.length+' opponents'
    } else if (run.result) {
      prompt.textContent=(race?places[race.place-1]+' place  ·  ':'')+run.result.time.toFixed(3)+' s'
      score.textContent='Finish speed '+run.result.kmh.toFixed(1)+' km/h   ·   Esc, then R to retry'
    } else if (race && !race.waiting && (race.countdown || launch)) {
      prompt.textContent=race.countdown ? String(Math.ceil(race.countdown*STEP)) : 'GO!'
      score.textContent=race.countdown?'Hold W or ↑ for launch':name
    } else if (!run.started) {
      prompt.textContent=challenge?.target?'Drift Rush':race?name:'Time trial'
      score.textContent=race?'Hold W or ↑ to start the countdown':'Hold W or ↑ to launch'
    }
  }

  function restart() {
    endEntry()
    const car=rig.children[0] as T.Group
    if(car.children.length){
      entry=driverEntry(rig,car,current.id,height,driverFace?.front,driverFace?.profile)
      entryTime=0
      entryStarted=shadowsReady=false
      camera.userData.driverIntro=true
      skipEntry.hidden=loading
    }
    if(paused)closePause()
    finish.hidden=true
    finishTime=0
    pressed.clear()
    tapSteps=0
    remainder=0
    cameraYaw=cameraRoll=0
    run=newRun(current.id)
    effects.reset(playerWheels)
    trialRun=newTrialRun(TRIAL_START_Z,path)
    run.distance=TRIAL_START_Z
    race=assets?newRace(run,trialRun,current.id,challenge?.interval):undefined
    el('knockout').hidden=!race?.elimination
    el('lapDistance').hidden=!!race?.elimination
    nitro.reset(current.id,race?.taken,race?.rivals.map(r=>cars[r.index].id))
    const target=challenge?.target
    if(target)trialRun.rush=newRush()
    el('rushStatus').hidden=el('linkRail').hidden=!target
    el('driftLabel').textContent=target?'':'Drift'
    el('driftGoal').textContent=target?' / '+numberText(target):''
    el('eventLabel').textContent=challenge?.stage!==undefined?
      'CAREER '+(challenge.stage+1)+'/'+stages.length+'  ·  '+objective(challenge.stage):target?'DRIFT RUSH':challenge?.interval?'ELIMINATION':'VELOCITY X'
    showBest()
    updateHUD()
  }

  // Decode sequentially to bound peak memory. Returning to the garage cancels
  // the remaining queue, including an in-flight model from a previous race.
  async function loadGrid(grid:Race,models:Assets) {
    try {
      for (const rival of grid.rivals) {
        const {car,wheels}=await models.loadCar(rival.index)
        if (grid!==race) {
          models.release(car)
          return
        }
        const group=new T.Group()
        const groupCar=cars[rival.index]
        group.name=groupCar.name
        car.traverse(part=>{part.castShadow=false})
        group.add(car)
        reflectVehicle(car)
        scene.add(group)
        opponents.push({car,rig:group,wheels,lamps:vehicleLights(group,groupCar.id)})
        if(entry)updateHUD()
      }
    } catch(error) {
      if(grid===race) {
        console.error(error)
        loadFailed=true
        pressed.clear()
      }
    } finally {
      if(grid===race) {
        loading=false
        if(entry && !loadFailed)skipEntry.hidden=false
        updateHUD()
      }
    }
  }

  function start(index:number,model:Model,raceAssets?:Assets,lightsOn=true,event?:Challenge) {
    challenge=event
    skipEntry.onclick=endEntry
    el('openPause').onclick=pause
    el('resumeDrive').onclick=resume
    restartButton.onclick=restart
    el('returnHome').onclick=()=>stop('home')
    el('returnGarage').onclick=()=>stop()
    el('pauseTrack').textContent=name
    el('pauseEvent').hidden=!event
    el('pauseEventLabel').textContent='Return to '+({career:'Career',drift:'Drift Rush',elimination:'Elimination'})[backPage()]
    el('pauseEvent').onclick=()=>stop(backPage())
    pauseMenu.oncancel=event=>{event.preventDefault();resume()}
    el('continueEvent').onclick=()=>stop(backPage())
    el('exitEvent').onclick=()=>stop()
    el('retryEvent').onclick=restart
    minimap=createMinimap(map,nitro.markers)
    el('changeCamera').onclick=()=>cycleView()
    el('changeMap').onclick=toggleMap
    overview=true
    headlights=lightsOn
    viewIndex=0
    current=cars[index]
    assets=raceAssets
    loading=!!assets
    loadFailed=false
    sound.start(current.id)
    height=model.height
    playerWheels=model.wheels
    el('carName').textContent=current.name
    el('trackLength').textContent=String(Math.round(path.length))
    reflectVehicle(model.car)
    rig.add(model.car)
    lamps=vehicleLights(rig,current.id,true)
    restart()
    if (race && assets) return loadGrid(race,assets)
  }

  function stop(back:ReturnPage='garage') {
    endEntry()
    if(paused)closePause()
    finish.hidden=true
    if(city || dunes || volcanic)el('nyFork').hidden=true
    sound.stop()
    minimap(run)
    pressed.clear()
    race=undefined
    for (const opponent of opponents) {
      opponent.lamps.dispose()
      scene.remove(opponent.rig)
      assets?.release(opponent.car)
    }
    opponents.length=0
    assets=undefined
    poseWheels(playerWheels,0,0)
    playerWheels=undefined
    lamps.dispose()
    garage.add(rig.children[0])
    leave(headlights,back)
  }
  function pause() {
    if(paused || !finish.hidden)return
    sound.pause()
    paused=true
    pressed.clear()
    tapSteps=0
    remainder=0
    updateHUD()
    pauseMenu.showModal()
    if(!challenge)el('resumeDrive').focus()
  }
  function closePause(){
    paused=false
    pauseMenu.close()
    el('pauseKeys').hidden=true
  }
  function resume(){
    if(!paused)return
    closePause()
    sound.resume()
    updateHUD()
  }
  function key(event:KeyboardEvent) {
    const code=event.code
    if(paused && event.type==='keydown' && !event.metaKey && !event.ctrlKey && !event.altKey){
      if(code==='Space' && event.target instanceof HTMLButtonElement)return
      if(code==='KeyR' || code==='KeyG' || code==='Home'){
        event.preventDefault()
        if(event.repeat)return
        if(code==='KeyR'){
          if(!restartButton.disabled)restart()
        }else stop(code==='Home'?'home':'garage')
        return
      }
      if(code==='ArrowUp' || code==='ArrowDown'){
        event.preventDefault()
        const actions=Array.from(pauseMenu.querySelectorAll<HTMLButtonElement>('button:not([hidden]):enabled'))
        const index=actions.indexOf(document.activeElement as HTMLButtonElement)
        const next=code==='ArrowDown'?index+1:(index<0?actions.length:index)-1
        actions[(next+actions.length)%actions.length].focus()
        return
      }
    }
    if(code==='Enter' && event.type==='keydown' && !event.metaKey && !event.ctrlKey && !event.altKey && challenge && (paused || !finish.hidden)){
      if(event.target instanceof HTMLButtonElement)return
      event.preventDefault()
      if(!event.repeat)stop(backPage())
      return
    }
    if(entry && !paused && code==='Enter' && event.type==='keydown'){
      event.preventDefault()
      if(!event.repeat)endEntry()
      return
    }
    if (!finish.hidden || !driveKeys.has(code)) return
    if(event.type==='keyup') {
      pressed.delete(code)
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    if (event.repeat) return
    if (code==='KeyC') {
      cycleView(event.shiftKey?-1:1)
    } else if(code==='KeyV'){
      toggleMap()
    } else if (viewKeys.includes(code)) {
      viewIndex=viewKeys.indexOf(code)
    } else if (code==='KeyH') {
      headlights=!headlights
      updateHUD()
    } else if (code==='KeyN') {
      if(!entry && !paused && !loading && !loadFailed) activateNitro(run)
    } else if (code==='KeyM') {
      sound.toggle()
      updateHUD()
    } else if (code==='Escape') {
      if(paused)resume()
      else pause()
    } else if (!paused) {
      pressed.add(code)
      // Count the minimum tap in physics ticks, independent of frame rate.
      const left=code==='KeyA'||code==='ArrowLeft'
      const right=code==='KeyD'||code==='ArrowRight'
      if (left||right) {
        tap=left?1:-1
        tapSteps=5
      }
    }
  }

  function worldRun(car:typeof run,lap:Lap){
    const m=lap.progress
    if(volcanic){
      if(!lap.deck)return car
      const p=caldera.circuitPoint(m)
      const shift=lap.deck*separation(m)
      return {...car,x:car.x+p.tangentZ*shift,distance:car.distance-p.tangentX*shift,yaw:car.yaw+forkYaw(m,lap.deck)}
    }
    const p=roadPoint(m,sideOf(car.x,car.distance,m),lap.deck)
    return {...car,x:p.x,distance:p.z,yaw:car.yaw+desertFrame(m,lap.deck).yaw}
  }
  function positionCar(body:T.Group, car:typeof run,lap:Lap) {
    if(dunes || (volcanic && lap.deck)){
      const world=worldRun(car,lap)
      body.position.set(world.x,lap.height+.014,world.distance)
      body.rotation.set(lap.pitch,world.yaw,car.roll,'YXZ')
      return
    }
    const z=car.distance
    const y=path!==alpine?lap.height:roadHeight(car.x,z)
    const dx=Math.sin(car.yaw)
    const dz=Math.cos(car.yaw)
    const pitch=path!==alpine?lap.pitch:-Math.atan2(roadHeight(car.x+dx,z+dz)-roadHeight(car.x-dx,z-dz),2)
    body.position.set(car.x,y+0.007,z)
    body.rotation.set(pitch-T.MathUtils.clamp(car.acceleration*0.0013,-0.018,0.016),car.yaw+deckYaw(lap),car.roll,'YXZ')
  }

  function renderGrid() {
    if (!race) return
    for (const [i,opponent] of opponents.entries()) {
      const rival=race.rivals.find(r=>r.slot===i)
      opponent.rig.visible=!!rival
      if(!rival){
        nitro.hideRival(i)
        continue
      }
      const other=rival.run
      positionCar(opponent.rig,other,rival.lap)
      nitro.drawRival(i,other,opponent.rig)
      opponent.lamps.update(true,other.brakingNow,shelter(other,rival.lap))
      poseWheels(opponent.wheels,frontWheelAngle(other),other.wheelTravel)
    }
  }

  function frame(renderer:T.WebGLRenderer,dt:number,aspect:number) {
    const left=pressed.has('KeyA')||pressed.has('ArrowLeft')
    const right=pressed.has('KeyD')||pressed.has('ArrowRight')
    const input={
      throttle:pressed.has('KeyW')||pressed.has('ArrowUp'),
      brake:pressed.has('KeyS')||pressed.has('ArrowDown'),
      handbrake:pressed.has('Space'),
      steer:0
    }
    if (!paused) {
      if(entry){
        // Decoding the other five GLBs can block the main thread. Start the
        // clock on the first ready frame and exclude the loading interval.
        if(!loading){
          if(entryStarted)entryTime+=dt
          entryStarted=true
        }
        if(entryTime>=entryDuration || loadFailed)endEntry()
      }else if (!loading && !loadFailed && !(race?.elimination && run.result)) remainder+=dt
      const finished=!!run.result
      while(remainder>=STEP) {
        input.steer=left||right ? Number(left)-Number(right) : tapSteps>0 ? tap : 0
        if (tapSteps>0) tapSteps--
        if (race) nitro.step(run,advanceRace(race,input))
        else {
          advanceTrial(run,trialRun,input)
          nitro.soloStep(run,trialRun.progress)
        }
        if(trialRun.glass?.age===0){
          const volume=1-Math.min(1,Math.abs(gate-trialRun.progress)/170)
          if(volume>0)sound.shatter(trialRun.glass.breaker===run?1:volume)
        }
        effects.step(dunes || volcanic?worldRun(run,trialRun):run,trialRun.airborne)
        // Track the path rather than swinging with every change of wheel angle.
        const turn=volcanic?forkYaw(trialRun.progress,trialRun.deck):dunes?desertFrame(trialRun.progress,trialRun.deck).yaw:deckYaw(trialRun)
        cameraYaw+=(run.heading+turn-cameraYaw)*(1-Math.exp(-8*STEP))
        cameraRoll+=(run.roll*0.28-cameraRoll)*(1-Math.exp(-7*STEP))
        remainder-=STEP
      }
      if (!finished && run.result) {
        if(!challenge?.target && !challenge?.interval)bestTimes.set(bestKey(),Math.min(bestTimes.get(bestKey())??Infinity,run.result.time))
        if(challenge)showResult(challenge,current.id,map,run.result.time,Math.floor(run.driftScore),trialRun.rush?.peak??1,race?.place??0)
        showBest()
      }
      if(race?.elimination && run.result){
        if(!finished)sound.pause()
      }else if(!entry)el('gear').textContent=sound.update(run.speed,input,!!run.result,driftIntensity(run),run.boosting,{
        brakingNow:run.brakingNow,airborne:trialRun.airborne
      })
      if(!entry)updateHUD()
    }
    renderGrid()
    positionCar(rig,run,trialRun)
    lamps.update(headlights,run.brakingNow,shelter(run,trialRun))
    poseWheels(playerWheels,frontWheelAngle(run),run.wheelTravel)
    sun.target.position.copy(rig.position)
    sun.position.copy(sun.target.position).add(circuit.sunOffset??sunshine)
    const ratio=Math.min(1,Math.abs(run.speed)/65)
    camera.aspect=aspect
    const view=!finish.hidden?'Chase':pressed.has('KeyB')?'Rear':views[viewIndex]
    if (cameraName.textContent!==view) {
      cameraName.textContent=view
      el('cameraIndex').textContent=view==='Rear'?'B':String(viewIndex+1)
    }
    const extraFov=nitro.draw(run,rig,view==='Rear')
    placeDrivingCamera(camera,view,rig,cameraYaw,cameraRoll,ratio,height,extraFov,trialRun,run.halfLength)
    const age=trialRun.glass?.breaker===run?trialRun.glass.age:-1
    if(age>=0 && age<.4){
      const kick=Math.exp(-11*age)
      camera.translateZ(.18*kick)
      camera.rotateX(.038*kick*Math.cos(66*age))
      camera.rotateZ(.022*kick*Math.sin(91*age))
    }
    if(!finish.hidden){
      // Ease into a low rear three-quarter shot while the car rolls to a stop.
      finishTime+=dt
      const angle=(1-Math.exp(-finishTime*.9))*.62
      placeChaseCamera(camera,rig.position.x,rig.position.z,cameraYaw+angle,0,height,'Chase',trialRun)
      camera.setViewOffset(aspect,1,-aspect*T.MathUtils.clamp((aspect-1)*.26,0,.19),0,aspect,1)
    }else if(camera.view?.enabled)camera.clearViewOffset()
    if (!paused) circuit.weather?.(dt)
    const clipping=renderer.localClippingEnabled
    const shadowUpdates=sun.shadow.autoUpdate
    if(entry){
      entry.frame(entryTime,camera,loading)
      renderer.localClippingEnabled=true
      // Cars and sun stay fixed on the grid. The driver uses contact
      // shadows at his feet, so the world shadow map only needs one pass.
      if(shadowsReady)sun.shadow.autoUpdate=false
    }
    try {
      circuit.prepare?.(renderer,camera,[rig,...opponents.filter(o=>o.rig.visible).map(o=>o.rig)],trialRun)
      renderer.render(scene,camera)
      if(entry)shadowsReady=true
    } finally {
      sun.shadow.autoUpdate=shadowUpdates
      renderer.localClippingEnabled=clipping
    }
  }

  return {start,key,pause,frame,get inIntro(){return !!entry}}
}

export function placeDrivingCamera(camera:T.PerspectiveCamera,view:View,rig:T.Group,yaw:number,roll:number,ratio:number,height:number,extraFov=0,lap?:Lap,halfLength=HALF_CAR) {
  const {x,z}=rig.position
  const mounted=!followsCar(view)
  const {fov,widen}=mounted?{fov:65,widen:12}:followViews[view]
  camera.fov=fov+ratio*widen+extraFov
  camera.updateProjectionMatrix()
  if (mounted) {
    // Stay aligned with the body through slides, pitch changes and banked turns.
    if (view==='Hood') camera.position.set(0,height*0.87+0.035,0.84*halfLength/HALF_CAR)
    else if (view==='Bumper') camera.position.set(0,0.56,halfLength)
    else if (view==='Roof') camera.position.set(0,height+.34,-.48)
    else if (view==='Fender') camera.position.set(1.17,.68,.18)
    else camera.position.set(0,height*0.9,-halfLength)
    camera.position.applyQuaternion(rig.quaternion).add(rig.position)
    camera.quaternion.copy(rig.quaternion)
    if (view!=='Rear') camera.rotateY(Math.PI)
    if(view==='Fender')camera.rotateY(-.09)
    camera.rotateX(view==='Roof'?-.23:view==='Bumper'||view==='Fender'?-.035:-.105)
    return
  }
  placeChaseCamera(camera,x,z,yaw,ratio,height,view,lap)
  camera.rotateZ(roll)
}

// Keep the same centered framing on level roads. On the downhill side the
// camera is still over the crest while the car is already on the ramp.
export function placeChaseCamera(camera:T.PerspectiveCamera,x:number,z:number,yaw:number,ratio:number,height:number,view:FollowView='Chase',lap?:Lap) {
  const settings=followViews[view]
  const {offset,aim}=settings
  const setback=settings.back+ratio*.75+(lap?.path===japan && view==='Chase'?.45:0)
  const above=settings.above+height*settings.bodyScale
  const forwardX=Math.sin(yaw),forwardZ=Math.cos(yaw)
  let eyeX=x-forwardX*setback+forwardZ*offset,eyeZ=z-forwardZ*setback-forwardX*offset
  // Keep the camera inside the tunnel walls even during a sideways slide.
  if(lap?.path===desert){
    const {m,side}=groundStation(eyeX,eyeZ,lap.deck)
    const deck=split(m)===undefined?0:lap.deck
    const {height,shift}=terrain(m,deck)
    const edge=deck?5:10.8
    const local=T.MathUtils.clamp(side-shift-5.8*deck,-edge,edge)
    const p=roadPoint(m,local+5.8*deck,deck)
    camera.position.set(p.x,Math.max(height,lap.height+setback*Math.sin(lap.pitch))+above,p.z)
    const ahead=aim??3
    camera.lookAt(x+forwardX*ahead,lap.height+.48-Math.sin(lap.pitch)*ahead,z+forwardZ*ahead)
    return
  }
  if(lap?.path===manhattan){
    const m=manhattan.projectOntoTrial(eyeX,eyeZ).meters
    const center=laneCenter(m,lap.deck)
    const p=manhattan.circuitPoint(m,center)
    const side=(eyeX-p.x)*p.tangentZ-(eyeZ-p.z)*p.tangentX
    const width=lap.deck?5.1:10.7
    const shift=T.MathUtils.clamp(side,-width,width)-side
    const y=lap.height
    camera.position.set(eyeX+shift*p.tangentZ,Math.max(y,ground(m,lap.deck))+above,eyeZ-shift*p.tangentX)
    const ahead=aim??(view==='Chase'?2.4:5)
    camera.lookAt(x+forwardX*ahead,y+0.35-Math.sin(lap.pitch)*ahead,z+forwardZ*ahead)
    return
  }
  const line=(lap?.path??alpine).projectOntoTrial(eyeX,eyeZ)
  if(lap?.path===caldera && lap.deck){
    const p=caldera.circuitPoint(line.meters,lap.deck*(5.8+separation(line.meters)))
    const side=(eyeX-p.x)*p.tangentZ-(eyeZ-p.z)*p.tangentX
    const shift=T.MathUtils.clamp(side,-5,5)-side
    eyeX+=shift*p.tangentZ
    eyeZ-=shift*p.tangentX
  }else if (line.distanceSquared>100) {
    const scale=10/Math.sqrt(line.distanceSquared)
    eyeX=line.x+(eyeX-line.x)*scale
    eyeZ=line.z+(eyeZ-line.z)*scale
  }
  if(lap?.path===japan){
    const ahead=aim??(view==='Chase'?4:5)
    camera.position.set(eyeX,heightAt(line.meters)+above,eyeZ)
    // Keep the summit below the lap counter, including for taller cars.
    const target=view==='Chase'?above-1.48:.55
    camera.lookAt(x+forwardX*ahead,lap.height+target-Math.sin(lap.pitch)*ahead,z+forwardZ*ahead)
    return
  }
  if(lap?.path===caldera){
    const y=lap.height
    camera.position.set(eyeX,Math.max(elevation(line.meters),y+setback*Math.sin(lap.pitch))+above,eyeZ)
    const ahead=aim??(view==='Chase'?2.4:5)
    camera.lookAt(x+forwardX*ahead,y+.35-Math.sin(lap.pitch)*ahead,z+forwardZ*ahead)
    return
  }
  const y=lap?.path===harbor?0:roadHeight(x,z)
  const lift=lap?.path===harbor?0:Math.max(0,roadHeight(eyeX,eyeZ)-y)
  camera.position.set(eyeX,y+above+lift,eyeZ)
  const lookAhead=aim??(view==='Chase'?1.6:4)
  camera.lookAt(x+forwardX*lookAhead,y+0.25,z+forwardZ*lookAhead)
}
