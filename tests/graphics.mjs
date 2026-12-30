import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {presets,conditions,readGraphics,resolution,configureGraphics} from '../src/graphics.ts'
import {names} from '../src/tracks.ts'
import {atmosphere} from '../src/atmosphere.ts'
import {weatherEffects} from '../src/weather-effects.ts'

test('graphics preferences validate stored values and respect reduced motion',()=>{
  const previous={getItem:key=>key==='velocity-x.graphics.v1'?'{"quality":"ultra"}':null}
  assert.equal(readGraphics(previous).quality,'ultra')
  assert.deepEqual(readGraphics({getItem:()=>'{broken'},true),{quality:'high',lighting:'cycle',weather:'dynamic',motion:false})
  assert.equal(readGraphics({getItem:()=>{throw Error()}}).quality,'high')
  assert.deepEqual(readGraphics({getItem:()=>'{"quality":"__proto__","weather":"storm","lighting":"night","motion":5}'}),
    {quality:'high',lighting:'night',weather:'storm',motion:true})
})

test('pause controls persist choices, with blur disabled on Low and restored above it',()=>{
  const nodes={motionBlur:{},quality:{},lighting:{},weather:{}}
  let raw,resize=0
  globalThis.window={matchMedia:()=>({matches:false}),localStorage:{getItem:()=>raw,setItem:(k,v)=>{
    assert.equal(k,'zero-gravity.graphics.v1')
    raw=v
  }}}
  globalThis.document={getElementById:id=>nodes[id]}
  const cfg=configureGraphics(()=>resize++)
  function set(key,value){
    nodes[key].value=value
    nodes[key].onchange()
  }
  set('quality','low')
  assert.ok(nodes.motionBlur.disabled && !nodes.motionBlur.checked)
  set('quality','ultra')
  assert.ok(!nodes.motionBlur.disabled && nodes.motionBlur.checked)
  set('lighting','night')
  set('weather','storm')
  assert.equal(resize,2)
  assert.deepEqual(cfg,readGraphics(window.localStorage))
  delete globalThis.document
  delete globalThis.window
})

test('pixel budgets remain bounded on 4K displays and driver closeups',()=>{
  let prev=0
  for(const [key,preset] of Object.entries(presets)){
    const ratio=resolution(3840,2160,key,false)
    assert.ok(ratio>prev && ratio*ratio*3840*2160<=preset.pixels+1)
    assert.ok(resolution(3840,2160,key,true)**2*3840*2160<=1280001)
    prev=ratio
  }
})

test('all maps cycle smoothly and shelter suppresses outdoor storms',()=>{
  for(const map of Object.keys(names)){
    const settings=readGraphics()
    const samples=Array.from({length:146},(_,t)=>conditions(map,settings,t,0))
    assert.ok(samples.some(v=>v.night===1) && samples.some(v=>v.night===0))
    for(let i=1;i<samples.length;i++)assert.ok(Math.abs(samples[i].night-samples[i-1].night)<.1)
    settings.weather='storm'
    settings.lighting='night'
    const air=conditions(map,settings,25,0)
    assert.equal(air.wet,['harbor','new-york','japan'].includes(map)?1:0)
    assert.equal(air.storm,1)
    assert.equal(conditions(map,settings,25,1).storm,0)
    settings.weather='clear'
    assert.equal(conditions(map,settings,25,0).storm,0)
  }
})

test('tyre spray is pooled, pauses, stays off midair and clears on retry',()=>{
  const scene=new T.Scene(),rig=new T.Group(),fx=weatherEffects(scene,'harbor')
  const rain=conditions('harbor',{weather:'storm',lighting:'day'},2,0)
  const spray=scene.getObjectByName('Tyre spray')
  const step=(dt,air=false)=>fx.draw(rain,'high',[rig],45,air,dt,3)
  step(.1,true)
  assert.ok(!spray.visible)
  step(.05)
  assert.ok(spray.visible)
  const before=[...spray.geometry.attributes.life.array]
  step(0)
  assert.deepEqual([...spray.geometry.attributes.life.array],before)
  fx.reset()
  assert.ok(!spray.visible)
  assert.ok(spray.geometry.attributes.life.array.every(n=>n===0))
})

test('render passes restore lighting, fog and targets even if a frame fails',()=>{
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffeecc,3),sky=new T.HemisphereLight(0xffffff,0x443322,1)
  scene.add(sun,sky)
  scene.fog=new T.FogExp2(0x222266,.005)
  const effects=atmosphere(scene,sun,'alpine')
  const cfg=readGraphics()
  cfg.lighting='night'
  const env=effects.update(cfg,1,0)
  const original=[sun.color.clone(),sky.color.clone(),scene.fog.color.clone(),scene.environmentIntensity]
  let current=null,passes=0
  const renderer={
    extensions:{has:()=>true},toneMappingExposure:1,
    getRenderTarget:()=>current,setRenderTarget:rt=>{current=rt},
    getDrawingBufferSize:v=>v.set(800,450),
    render:()=>{passes++}
  }
  const camera=new T.PerspectiveCamera()
  const draw=()=>effects.draw(renderer,camera,[new T.Group()],cfg,env,64,false,1/60)
  draw()
  assert.equal(passes,4)
  cfg.quality='low'
  draw()
  assert.equal(passes,6)
  renderer.render=()=>{throw Error('frame failed')}
  assert.throws(draw,/frame failed/)
  assert.equal(current,null)
  assert.deepEqual([sun.color,sky.color,scene.fog.color,scene.environmentIntensity],original)
  assert.equal(scene.fog.density,.005)
  assert.equal(sun.intensity,3)
  effects.dispose()
  assert.equal(effects.clock,0)
})
