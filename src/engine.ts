import type { Input } from './driving.ts'

const cylinders:Record<string,number>={
  'lamborghini-aventador':12, 'bugatti-chiron':16, 'mclaren-p1':8,
  'ferrari-laferrari':12, 'porsche-911-gt3-rs':6, 'nissan-gt-r-r35':6,
  'bmw-m4':6, 'koenigsegg-jesko':8, 'toyota-supra':6, 'ford-mustang':8,
  'audi-r8':10, 'pagani-huayra':12
}

// One complete four-stroke cycle per 120/RPM seconds. Generate a bank of
// combustion pulses in the browser and let Web Audio resample with the revs.
const BASE_RPM=3600
export function exhaust(samples:Float32Array, id:string) {
  const count=cylinders[id]??8
  const cycles=BASE_RPM/120
  let seed=452
  const noise=()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/2147483648-1
  }
  for(let event=0;event<cycles*count;event++){
    const phase=2*Math.PI*(event%count)/count
    const strength=(0.72+0.19*Math.sin(phase*2)+0.1*noise())*(event%2?0.68:1)
    const start=Math.round((event+0.042*noise())*samples.length/(cycles*count))
    for(let j=0;j<samples.length*0.014;j++){
      const t=j/samples.length
      const body=Math.sin(2*Math.PI*(116*t+0.45*(1-Math.exp(-600*t))))
      const crackle=0.36*Math.sin(2*Math.PI*680*t)+0.24*noise()
      const pulse=body*Math.exp(-325*t)+crackle*Math.exp(-650*t)
      samples[(start+j+samples.length)%samples.length]+=strength*pulse
    }
  }
  // Unequal firing banks reinforce the lower crankshaft harmonics.
  for (let i=0;i<samples.length;i++) {
    const crank=4*Math.PI*cycles*i/samples.length
    samples[i]+=0.14*Math.sin(crank+0.15*Math.sin(crank/10))+0.10*Math.sin(2*crank)
  }
  let peak=0,mean=0
  for (const s of samples) mean+=s/samples.length
  for (const s of samples) peak=Math.max(peak,Math.abs(s-mean))
  for (let i=0;i<samples.length;i++) samples[i]=(samples[i]-mean)/peak
}

const shiftAt=[67,107,149,190,230,265,330]
export function transmission(speed:number,prev:number,throttle:boolean) {
  const kmh=Math.abs(speed)*3.6
  let gear=Math.max(1,prev)
  while(gear<shiftAt.length && kmh>shiftAt[gear-1]) gear++
  while(gear>1 && kmh<shiftAt[gear-2]-9) gear--
  const rpm=Math.max(throttle?1750:960,7400*kmh/shiftAt[gear-1])
  return {gear:speed<0?-1:speed===0?0:gear,rpm}
}

function createMotor(ctx:AudioContext,id:string) {
  const master=ctx.createGain()
  master.gain.value=0
  master.connect(ctx.destination)
  function loop(kind:BiquadFilterType,fill:(data:Float32Array)=>void) {
    const source=ctx.createBufferSource()
    const buffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
    fill(buffer.getChannelData(0))
    source.buffer=buffer
    source.loop=true
    const filter=ctx.createBiquadFilter()
    filter.type=kind
    filter.Q.value=0.55
    const level=ctx.createGain()
    level.gain.value=0
    source.connect(filter).connect(level).connect(master)
    source.start()
    return {source,filter,level}
  }
  const engine=loop('lowpass',data=>exhaust(data,id))
  const wind=loop('bandpass',data=>{
    for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1
  })
  const tyres=loop('bandpass',data=>{
    for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1
  })
  tyres.filter.Q.value=7
  let shiftEnd=0
  let lastGear=0
  return {
    shatter(volume:number){
      // A short impact followed by many independently decaying glass chips.
      const buffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
      const samples=buffer.getChannelData(0)
      for(let i=0;i<samples.length;i++){
        const t=i/ctx.sampleRate
        samples[i]=.65*Math.sin(2*Math.PI*(125*t-110*t*t))*Math.exp(-30*t)
          +(Math.random()*2-1)*.75*Math.exp(-17*t)
      }
      for(let n=0;n<95;n++){
        const start=Math.floor(ctx.sampleRate*.67*Math.random()**3)
        const hz=1600+Math.random()*7500
        for(let i=start;i<Math.min(samples.length,start+ctx.sampleRate*.19);i++){
          const t=(i-start)/ctx.sampleRate
          samples[i]+=.12*Math.exp(-34*t)*Math.sin(2*Math.PI*hz*t)
        }
      }
      const source=ctx.createBufferSource()
      source.buffer=buffer
      const level=ctx.createGain()
      level.gain.value=volume
      source.connect(level).connect(master)
      source.start()
    },
    silence() { master.gain.setTargetAtTime(0,ctx.currentTime,0.012) },
    dispose() {
      master.gain.setTargetAtTime(0,ctx.currentTime,0.009)
      engine.source.stop(ctx.currentTime+0.06)
      wind.source.stop(ctx.currentTime+0.06)
      tyres.source.stop(ctx.currentTime+0.06)
    },
    drive(speed:number,gear:number,rpm:number,gas:boolean,drift:number,boost:boolean) {
      const now=ctx.currentTime
      if (lastGear>0 && gear>lastGear) shiftEnd=now+0.115
      lastGear=gear
      const load=gas?1:0.25
      const v=Math.min(1,Math.abs(speed)/80)
      const shifting=now<shiftEnd
      engine.source.playbackRate.setTargetAtTime(rpm/BASE_RPM,now,shifting?0.04:0.08)
      engine.filter.frequency.setTargetAtTime(650+rpm*(0.15+0.46*load),now,0.06)
      engine.level.gain.setTargetAtTime((0.23+0.35*load)*(shifting?0.28:1),now,0.026)
      wind.level.gain.setTargetAtTime(v*v*0.23+(boost?0.23:0),now,0.07)
      wind.filter.frequency.setTargetAtTime(325+620*v+(boost?1350:0),now,0.07)
      tyres.level.gain.setTargetAtTime(0.8*drift,now,0.045)
      tyres.filter.frequency.setTargetAtTime(880+440*drift+320*v+55*Math.sin(31*now),now,0.03)
      master.gain.setTargetAtTime(0.72,now,0.025)
    }
  }
}

// Open the context only on a keyboard or button gesture. The physics and
// gear display still run when the browser has no available audio device.
export function engineSound() {
  let ctx:AudioContext | undefined
  let motor:ReturnType<typeof createMotor> | undefined
  let muted=false
  let gear=0
  function resume() {
    if(ctx && ctx.state!=='running') void ctx.resume().catch(()=>{})
  }
  return {
    get label(){return !motor?'Sound off':muted?'Unmute':'Mute'},
    shatter(volume=1){if(!muted)motor?.shatter(volume)},
    start(id:string) {
      gear=0
      if (typeof AudioContext==='undefined') return
      try {
        ctx ??= new AudioContext()
        resume()
        motor=createMotor(ctx,id)
      } catch (error) {
        console.warn('Engine audio unavailable',error)
      }
    },
    toggle() {
      muted=!muted
      if(muted) motor?.silence()
      else resume()
    },
    resume,
    pause() {motor?.silence()},
    stop() {motor?.dispose();motor=undefined},
    update(speed:number,input:Input,finished:boolean,drift=0,boost=false) {
      const gas=!finished && !(input.handbrake && speed<=0) && (speed<0?input.brake&&!input.handbrake:(input.throttle||boost)&&!input.brake)
      const next=transmission(speed,gear,gas)
      gear=next.gear
      if (!muted) motor?.drive(speed,gear,next.rpm+drift*800,gas,drift,boost)
      return gear===0?'N':gear<0?'R':String(gear)
    }
  }
}
