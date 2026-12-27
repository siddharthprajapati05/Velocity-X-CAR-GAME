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
  const before=transmission(66/3.6,1,true)
  const after=transmission(68/3.6,1,true)
  assert.equal(after.gear,2)
  assert.ok(after.rpm<before.rpm)
  assert.equal(transmission(64/3.6,2,true).gear,2)
  assert.equal(transmission(50/3.6,2,false).gear,1)
  assert.equal(transmission(75,1,true).gear,7)
  assert.equal(transmission(-4,1,true).gear,-1)
})

test('sound follows driving, mute, pause, and garage exit',()=>{
  const sources=[],gains=[]
  const param=()=>({value:0,setTargetAtTime(v){this.value=v}})
  const node=()=>({connect(next){return next}})
  globalThis.AudioContext=class {
    currentTime=0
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
  assert.equal(sources.length,3)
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
