import { test } from 'node:test'
import assert from 'node:assert/strict'
import { engineSound, exhaust, transmission } from '../src/engine.ts'
import cars from '../src/cars.json' with {type:'json'}

test('each model has a non-silent combustion cycle with headroom after mixing',()=>{
  for (const car of cars) {
    const wave=new Float32Array(44100)
    exhaust(wave,car.id)
    const rms=Math.sqrt(wave.reduce((sum,x)=>sum+x*x,0)/wave.length)
    assert.ok(rms>0.05 && rms<0.6, car.id)
    assert.ok(wave.every(x=>Math.abs(x)<=1))
  }
})

test('upshift lowers RPM and gear stays stable around the threshold',()=>{
  const launch=transmission(0,0,true)
  assert.ok(transmission(2,1,true).rpm>launch.rpm)
  assert.ok(launch.rpm>transmission(0,0,false).rpm)
  const before=transmission(66/3.6,1,true)
  const after=transmission(68/3.6,1,true)
  assert.equal(after.gear,2)
  assert.ok(after.rpm<before.rpm)
  assert.equal(transmission(64/3.6,2,true).gear,2)
  assert.equal(transmission(50/3.6,2,false).gear,1)
  assert.equal(transmission(75,1,true).gear,7)
  assert.equal(transmission(-4,1,true).gear,-1)
})

function mockAudio(t){
  const sources=[],gains=[]
  const param=()=>({value:0,setTargetAtTime(v){this.value=v}})
  const node=()=>({connect(next){return next}})
  const original=globalThis.AudioContext
  t.after(()=>{globalThis.AudioContext=original})
  let time=0
  globalThis.AudioContext=class {
    get currentTime(){return time}
    sampleRate=48000
    state='running'
    createGain(){
      const gain=param()
      gains.push(gain)
      return {...node(),gain}
    }
    createBuffer(channels,length){return {getChannelData:()=>new Float32Array(length)}}
    createBufferSource(){
      const source={...node(),playbackRate:param(),start(){this.active=true},stop(){this.active=false}}
      sources.push(source)
      return source
    }
    createBiquadFilter(){return {...node(),frequency:param(),Q:param()}}
  }
  const sound=engineSound()
  sound.start(cars[0].id)
  return {sound,sources,gains,advance(seconds){time+=seconds}}
}

test('sound follows driving, mute, pause, and garage exit',t=>{
  const {sound,sources,gains}=mockAudio(t)
  assert.equal(sources.length,5)
  const input={throttle:true,brake:false,handbrake:false,steer:0}
  const [master,,wind,tyres]=gains
  assert.equal(sound.update(0,input,false),'N')
  const idle=sources[0].playbackRate.value
  assert.equal(wind.value,0)
  assert.equal(sound.update(40,input,false),'3')
  assert.ok(sources[0].playbackRate.value>idle && wind.value>0)
  assert.ok(master.value>0)
  const cruising=wind.value
  sound.update(40,input,false,0,true)
  assert.ok(wind.value>cruising)
  sound.update(40,input,false)
  assert.equal(wind.value,cruising)
  assert.equal(tyres.value,0)
  sound.update(18,{...input,steer:1,handbrake:true},false,0.8)
  assert.ok(tyres.value>0)
  sound.update(18,input,false)
  assert.equal(tyres.value,0)
  sound.toggle()
  sound.update(41,input,false)
  assert.equal(master.value,0)
  sound.toggle()
  sound.update(42,input,false)
  assert.ok(master.value>0)
  sound.pause()
  assert.equal(master.value,0)
  sound.stop()
  assert.ok(sources.every(s=>!s.active))
})

test('throttle opens the intake, upshifts cut power and downshifts briefly raise revs',t=>{
  const {sound,sources,gains,advance}=mockAudio(t)
  const coast={throttle:false,brake:false,handbrake:false,steer:0}
  const gas={...coast,throttle:true}
  const [,engine,,,intake]=gains
  sound.update(14,coast,false)
  const quiet=intake.value
  sound.update(14,gas,false)
  const loaded=engine.value
  assert.ok(intake.value>quiet)
  assert.equal(sources[0].playbackRate.value,sources[3].playbackRate.value)
  assert.equal(sound.update(20,gas,false),'2')
  assert.ok(engine.value<loaded)
  advance(.2)
  sound.update(20,gas,false)
  assert.equal(engine.value,loaded)
  const brake={...coast,brake:true}
  assert.equal(sound.update(15,brake,false),'1')
  const blip=sources[0].playbackRate.value
  advance(.25)
  sound.update(15,brake,false)
  assert.ok(sources[0].playbackRate.value<blip)
  assert.equal(intake.value,quiet)
})

test('brake noise follows speed and contact, and holding reverse drives the motor',t=>{
  const {sound,gains}=mockAudio(t)
  const brake={throttle:false,brake:true,handbrake:false,steer:0}
  const gas={...brake,throttle:true,brake:false}
  const [,,,tyres,intake,friction]=gains
  sound.update(45,brake,false)
  const hard=friction.value
  assert.ok(hard>0 && tyres.value>0)
  sound.update(45,gas,false,0,false,{brakingNow:true,airborne:false})
  assert.ok(friction.value>0 && friction.value<hard)
  sound.update(45,brake,false,0,false,{brakingNow:true,airborne:true})
  assert.equal(friction.value,0)
  assert.equal(tyres.value,0)
  sound.update(45,brake,true)
  assert.equal(friction.value,0)
  sound.update(2,brake,false)
  assert.ok(friction.value>0 && friction.value<hard)
  sound.update(0,brake,false)
  const idle=intake.value
  assert.equal(friction.value,0)
  assert.equal(sound.update(-6,brake,false),'R')
  assert.equal(friction.value,0)
  assert.ok(intake.value>idle)
  sound.update(-6,gas,false)
  assert.ok(friction.value>0)
})

test('metal strikes share the audio mute switch and stop on a reset',t=>{
  const {sound,sources,gains}=mockAudio(t)
  sound.strike(.85)
  assert.ok(sources.at(-1).active)
  assert.equal(gains.at(-1).value,.85)
  const n=sources.length
  sound.toggle()
  sound.strike(1)
  assert.equal(sources.length,n)
  sound.stopImpacts()
  assert.equal(sources.at(-1).active,false)
  sound.stop()
})

test('Shockwave audio honours mute and stops on restart',t=>{
  const {sound,sources}=mockAudio(t)
  sound.shockwave()
  assert.ok(sources.at(-1).active)
  const n=sources.length
  sound.toggle()
  sound.shockwave()
  assert.equal(sources.length,n)
  sound.stopImpacts()
  assert.equal(sources.at(-1).active,false)
  sound.stop()
})
