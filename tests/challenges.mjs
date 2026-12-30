import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newRush, scoreRush, medal } from '../src/rush.ts'
import { createProgress, stages, starter, prize, prices } from '../src/progress.ts'
import { activateNitro, newRun, STEP } from '../src/driving.ts'
import { newRace, advanceRace } from '../src/race.ts'
import { advanceTrial, alpine, newTrialRun } from '../src/trial-route.ts'
import { manhattan, laneCenter } from '../src/nyc/route.ts'

test('links boost clean points up to ×5, expire after three seconds, and preserve banked score',()=>{
  const rush=newRush()
  const earn=()=>{for(let i=0;i<140;i++)scoreRush(rush,5,false)}
  earn()
  assert.equal(rush.multiplier,2)
  for(let i=0;i<240;i++)scoreRush(rush,0,false)
  earn()
  assert.equal(rush.score,2100)
  assert.equal(rush.notice,'Perfect Drift')
  earn()
  earn()
  assert.equal(rush.notice,'Insane Drift')
  earn()
  assert.equal(rush.multiplier,5)
  const points=rush.score
  for(let i=0;i<361;i++)scoreRush(rush,0,false)
  assert.equal(rush.multiplier,1)
  assert.equal(rush.peak,5)
  assert.equal(rush.score,points)
  assert.deepEqual([2499,2500,3125,3750].map(n=>medal(n,2500)),['','Bronze','Silver','Gold'])
})

test('contact breaks a chain on Alpine, in city lanes and on both split roads',()=>{
  for(const [path,progress,side] of [[alpine,150,9.4],[manhattan,150,-8],[manhattan,380,10],[manhattan,380,-8]]){
    const lap=newTrialRun(progress,path)
    const run=newRun(starter)
    run.x=side
    run.distance=progress
    run.speed=30
    run.driftAngle=.4
    lap.rush=newRush()
    scoreRush(lap.rush,750,false)
    advanceTrial(run,lap,{throttle:true,steer:1,brake:false,handbrake:true})
    assert.ok(lap.barrier)
    assert.equal(lap.rush.notice,'Combo lost')
    assert.equal(lap.rush.multiplier,1)
    assert.equal(run.driftScore,750)
  }
})

test('the M3 inherits the previous starter and its best scores on upgrade',()=>{
  const raw=JSON.stringify({owned:['bmw-m4','audi-r8'],selected:'bmw-m4',credits:900,cleared:1,
    bests:{'bmw-m4-alps':3100,'bmw-m4-ny':5500}})
  const store=new Map([['velocity-x.progress.v1',raw]])
  const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
  const p=createProgress(storage)
  assert.equal(p.selected,'bmw-m3')
  assert.ok(p.owns('audi-r8') && p.owns('bmw-m3') && !p.owns('bmw-m4'))
  assert.equal(p.credits,900)
  assert.equal(p.cleared,1)
  assert.equal(p.best(starter,'alpine'),3100)
  assert.ok(p.record(starter,'alpine',3200))
  assert.ok(store.has('zero-gravity.progress.v1'))
  assert.equal(store.get('velocity-x.progress.v1'),raw)
  const upgraded=createProgress(storage)
  assert.equal(upgraded.best(starter,'alpine'),3200)
  assert.equal(upgraded.best(starter,'new-york'),5500)
})

test('progress, rewards, drift records, purchases and championship survive reload',()=>{
  const store=new Map()
  const storage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)}
  const p=createProgress(storage)
  assert.equal(p.select(prize),false)
  assert.equal(p.select('audi-r8'),false)
  assert.equal(p.finish(1,starter,0,99999),undefined)
  assert.equal(p.finish(0,'audi-r8',1,0),undefined)
  assert.equal(p.finish(0,starter,5,0).earned,0)
  assert.equal(p.finish(0,starter,4,0).earned,2000)
  assert.equal(p.finish(0,starter,1,0).earned,500)
  assert.equal(p.cleared,1)
  assert.equal(p.finish(1,starter,0,2499).passed,false)
  assert.equal(p.select('audi-r8'),true)
  assert.equal(p.select('audi-r8'),true)
  assert.equal(p.credits,900)
  assert.ok(p.record(starter,'new-york',100))
  assert.ok(!p.record(starter,'new-york',90))
  const saved=createProgress(storage)
  assert.equal(saved.selected,'audi-r8')
  assert.equal(saved.credits,900)
  assert.equal(saved.cleared,1)
  assert.equal(saved.best(starter,'new-york'),100)
  assert.equal(saved.best(starter,'alpine'),0)
  assert.equal(saved.best('audi-r8','new-york'),0)
  for(let i=1;i<stages.length;i++){
    assert.ok(!saved.owns(prize))
    assert.ok(saved.finish(i,saved.selected,1,stages[i].target??0).unlocked)
  }
  const champion=createProgress(storage)
  assert.ok(champion.select(prize))
  for(const id of Object.keys(prices))assert.ok(champion.select(id))
  assert.equal(champion.count,12)
  assert.equal(createProgress(storage).count,12)
  storage.setItem=()=>{throw Error('storage unavailable')}
  assert.ok(champion.record(starter,'new-york',1234))
  assert.equal(champion.saved,false)
  assert.equal(champion.best(starter,'new-york'),1234)
})

test('the starter can clear all six stages with unmodified car physics',()=>{
  const season=createProgress()
  for(const [index,stage] of stages.entries()){
    const path=stage.city?manhattan:alpine
    const run=newRun(starter)
    const lap=newTrialRun(-4,path)
    run.distance=-4
    const race=stage.target?undefined:newRace(run,lap,starter)
    if(!race)lap.rush=newRush()
    for(let i=0;i<240/STEP && !run.result;i++){
      const offset=lap.deck?laneCenter(lap.progress,lap.deck):0
      const target=path.circuitPoint(lap.progress+Math.max(4.2,run.speed*.28),offset)
      const angle=Math.atan2(target.x-run.x,target.z-run.distance)-run.heading
      const bend=!race && path.bends.find(b=>lap.progress>=b.start && lap.progress<b.start+b.size-3)
      const steer=bend?bend.turn:Math.max(-1,Math.min(1,Math.atan2(Math.sin(angle),Math.cos(angle))*3.3))
      const input={throttle:true,handbrake:!!bend,brake:false,steer}
      if(race){
        if(Math.abs(steer)<.23 && path.assistedSpeed(lap.progress,run)>62)activateNitro(run)
        advanceRace(race,input)
      }
      else advanceTrial(run,lap,input)
    }
    assert.ok(run.result,stage.name)
    assert.ok(season.finish(index,starter,race?.place??0,run.driftScore).unlocked,stage.name)
  }
  assert.equal(season.credits,28000)
  assert.ok(season.owns(prize))
})
