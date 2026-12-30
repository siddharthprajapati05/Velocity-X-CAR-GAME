import type { Input } from './driving.ts'

export const cylinders:Record<string,number>={
  'lamborghini-aventador':12, 'bugatti-chiron':16, 'mclaren-p1':8,
  'ferrari-laferrari':12, 'porsche-911-gt3-rs':6, 'nissan-gt-r-r35':6,
  'bmw-m3':6, 'koenigsegg-jesko':8, 'toyota-supra':6, 'ford-mustang':8,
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

// Intake pulses repeat at the firing frequency. Unequal cylinder loads and
// small timing variations give the open throttle a rougher edge.
function intake(samples:Float32Array,id:string){
  const count=cylinders[id]??8
  for(let i=0;i<samples.length;i++){
    const t=2*Math.PI*i/samples.length
    const crank=t*BASE_RPM/60+.035*Math.sin(7*t)+.012*Math.sin(19*t)
    const firing=crank*count/2
    const pressure=.72+.18*Math.sin(crank)+.1*Math.sin(crank*1.5)
    const pulse=Math.sin(firing)+.46*Math.sin(2*firing+.4)+.24*Math.sin(3*firing)
    samples[i]=.62*pressure*Math.tanh(1.6*pulse)+.28*Math.sin(2*crank+.6)
  }
}

const shiftAt=[67,107,149,190,230,265,330]
export const forwardGears=shiftAt.length
export function transmission(speed:number,prev:number,throttle:boolean) {
  const kmh=Math.abs(speed)*3.6
  let gear=Math.max(1,prev)
  while(gear<shiftAt.length && kmh>shiftAt[gear-1]) gear++
  while(gear>1 && kmh<shiftAt[gear-2]-9) gear--
  const rolling=7400*kmh/shiftAt[gear-1]
  // Let the engine rev ahead of the wheels as the clutch engages.
  const launch=throttle?1750*Math.max(0,1-kmh/28):0
  const rpm=Math.max(960,rolling+launch)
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
  function noise(data:Float32Array){
    for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1
  }
  const wind=loop('bandpass',noise)
  const tyres=loop('bandpass',noise)
  tyres.filter.Q.value=7
  const induction=loop('lowpass',data=>intake(data,id))
  const brakes=loop('bandpass',noise)
  brakes.filter.Q.value=1.2
  const loops=[engine,wind,tyres,induction,brakes]
  // Cache one bank of detuned sheet-metal resonances and a falling
  // chassis thump. Playback pitch and level vary with each impulse.
  let collision:AudioBuffer|undefined
  const impacts=new Set<AudioBufferSourceNode>()
  function strike(strength:number){
    if(!collision){
      collision=ctx.createBuffer(1,Math.floor(ctx.sampleRate*1.35),ctx.sampleRate)
      const data=collision.getChannelData(0)
      for(let i=0;i<data.length;i++){
        const t=i/ctx.sampleRate
        const noise=Math.random()*2-1
        const thump=Math.sin(2*Math.PI*(49*t+2.15*(1-Math.exp(-44*t))))
        const buckle=Math.sin(2371*t)+Math.sin(4067*t)+.7*Math.sin(7670*t+noise)
        const rattle=Math.max(0,Math.sin(93*t)*Math.cos(32*t))
        data[i]=Math.tanh(1.6*thump*Math.exp(-14*t)+.35*buckle*Math.exp(-6*t)
          +noise*(1.6*Math.exp(-34*t)+.65*rattle*Math.exp(-3.4*t)))
      }
    }
    const source=ctx.createBufferSource(),level=ctx.createGain()
    source.buffer=collision
    source.playbackRate.value=1.22-.51*strength+.07*Math.random()
    level.gain.value=strength
    source.connect(level).connect(master)
    impacts.add(source)
    source.onended=()=>impacts.delete(source)
    source.start()
  }
  // A low pressure transient under a rising, filtered rush of air.
  let waveBuffer:AudioBuffer|undefined
  function shockwave(){
    if(!waveBuffer){
      waveBuffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
      const data=waveBuffer.getChannelData(0)
      let air=0
      for(let i=0;i<data.length;i++){
        const t=i/ctx.sampleRate
        air+=(Math.random()*2-1-air)*(.07+.7*t)
        const pressure=Math.sin(2*Math.PI*(44*t+2.2*(1-Math.exp(-38*t))))
        data[i]=.84*pressure*Math.exp(-7*t)+1.55*air*Math.sin(Math.PI*Math.sqrt(t))*(1-t)
      }
    }
    const source=ctx.createBufferSource()
    source.buffer=waveBuffer
    source.connect(master)
    impacts.add(source)
    source.onended=()=>impacts.delete(source)
    source.start()
  }
  function stopImpacts(){
    for(const source of impacts)source.stop()
    impacts.clear()
  }
  let upshift=0,downshift=0
  let lastGear=0
  return {
    strike,stopImpacts,shockwave,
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
      stopImpacts()
      master.gain.setTargetAtTime(0,ctx.currentTime,0.009)
      for(const layer of loops)layer.source.stop(ctx.currentTime+0.06)
    },
    drive(speed:number,gear:number,rpm:number,gas:boolean,drift:number,boost:boolean,braking:number) {
      const now=ctx.currentTime
      if(gear!==lastGear){
        upshift=lastGear>0 && gear>lastGear?now+.115:0
        downshift=gear>0 && gear<lastGear?now+.19:0
      }
      lastGear=gear
      const blip=Math.max(0,(downshift-now)/.19)
      const cut=Math.max(0,(upshift-now)/.115)
      const load=gas?1:.68*blip
      const v=Math.min(1,Math.abs(speed)/80)
      const revs=Math.min(8500,rpm+640*blip)
      const rate=revs/BASE_RPM
      const response=cut || blip ? .032 : gas ? .055 : .085
      engine.source.playbackRate.setTargetAtTime(rate,now,response)
      induction.source.playbackRate.setTargetAtTime(rate,now,response)
      engine.filter.frequency.setTargetAtTime(800+revs*(.23+.46*load),now,.045)
      engine.level.gain.setTargetAtTime((.29+.24*load+.06*braking)*(1-.78*cut),now,.018)
      induction.filter.frequency.setTargetAtTime(380+revs*(.12+.29*load),now,.04)
      induction.level.gain.setTargetAtTime((.045+.21*load+.04*Number(boost))*(1-cut),now,.025)
      wind.level.gain.setTargetAtTime(v*v*.17+(boost ? .2 : 0),now,.07)
      wind.filter.frequency.setTargetAtTime(325+620*v+(boost?1350:0),now,0.07)
      // Broad brake friction underneath a narrower tyre squeal. Both
      // taper out at walking speed, before the brake pedal selects reverse.
      const scrub=braking*Math.min(1,Math.abs(speed)/8)
      brakes.level.gain.setTargetAtTime(scrub*(.22+.25*v),now,.026)
      brakes.filter.frequency.setTargetAtTime(440+1250*v,now,.035)
      const slip=Math.max(drift,scrub*(.28+.4*v))
      tyres.level.gain.setTargetAtTime(.72*slip,now,.035)
      tyres.filter.frequency.setTargetAtTime(730+480*slip+425*v+38*Math.sin(31*now),now,.03)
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
    shockwave(){if(!muted)motor?.shockwave()},
    strike(strength:number){if(!muted)motor?.strike(strength)},
    stopImpacts(){motor?.stopImpacts()},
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
    update(speed:number,input:Input,finished:boolean,drift=0,boost=false,motion?:{brakingNow:boolean,airborne:boolean}) {
      const pedal=speed>0?input.brake:speed<0 && input.throttle
      const handbrake=input.handbrake && !input.throttle
      const assisted=motion?.brakingNow && !input.handbrake
      const braking=finished || motion?.airborne ? 0 : pedal || handbrake ? 1 : assisted ? .4 : 0
      const reverse=speed<0 && input.brake && !input.throttle && !input.handbrake
      const forward=speed>=0 && (input.throttle||boost) && !input.brake && !(input.handbrake && speed===0)
      const gas=!finished && !braking && (forward||reverse)
      const next=transmission(speed,gear,gas)
      gear=next.gear
      const slide=motion?.airborne || finished?0:drift
      if (!muted) motor?.drive(speed,gear,next.rpm+slide*800,gas,slide,boost,braking)
      return gear===0?'N':gear<0?'R':String(gear)
    }
  }
}
