import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {crossings,crossingAt,forkPoint,forkYaw,heightAt,japan,pitchAt,separation} from '../src/japan/route.ts'
import {buildJapan} from '../src/japan/scene.ts'
import {actionLayout} from '../src/actions.ts'
import {circuitOutline} from '../src/minimap.ts'
import {constrainToTrack,newTrialRun} from '../src/trial-route.ts'
import {newRun,STEP} from '../src/driving.ts'
import {advanceRace,newRace} from '../src/race.ts'
import {japanPickups,collectNitro} from '../src/pickups.ts'
import {createProgress} from '../src/progress.ts'

test('Japan circuit closes at 12 km and the road edges project onto all 16 bends',()=>{
  assert.equal(japan.length,12000)
  assert.equal(japan.bends.length,16)
  assert.deepEqual(japan.circuitPoint(12000),japan.circuitPoint(0))
  assert.equal(heightAt(-16),0)
  assert.equal(heightAt(5500),110)
  for(let m=0;m<12000;m+=2){
    assert.ok(Math.abs(pitchAt(m))<.21)
    for(const x of [-11.55,11.55]){
      const p=japan.circuitPoint(m,x)
      const line=japan.projectOntoTrial(p.x,p.z)
      assert.ok(Math.abs(line.meters-m)<1e-6)
      assert.ok(Math.abs(line.distanceSquared-x*x)<1e-6)
    }
  }
})

test('all six crossings keep drivers on their chosen deck until the merge',()=>{
  assert.equal(crossings.length,6)
  assert.equal(circuitOutline('japan').road.split('M').length-1,7)
  const {pads,props}=actionLayout(japan)
  assert.equal(pads.length,14)
  assert.ok(![...pads,...props].some(p=>crossingAt(p.m)))
  for(const f of crossings){
    const mid=(f.start+f.end)/2
    assert.equal(separation(mid),f.spread)
    assert.equal(separation(f.start),0)
    assert.equal(separation(f.end),0)
    for(const side of [-1,1]){
      const lap=newTrialRun(f.start,japan),run=newRun('bmw-m3')
      const place=(m,x)=>{
        const p=japan.circuitPoint(m,x)
        run.x=p.x
        run.distance=p.z
        lap.progress=m
        constrainToTrack(run,false,lap)
      }
      place(f.start,side*5.8)
      assert.equal(lap.deck,side)
      place(mid,-side*4)
      assert.equal(lap.deck,side)
      assert.ok(lap.barrier)
      const edge=japan.circuitPoint(mid,side*2.25)
      assert.ok(Math.hypot(run.x-edge.x,run.distance-edge.z)<1e-6)
      for(let m=f.start;m<f.end;m+=4){
        const p=forkPoint(m,side*5.8,side)
        assert.ok(Math.abs(japan.projectOntoTrial(p.x,p.z).meters-m)<1e-6)
        assert.ok(Math.abs(forkYaw(m,side))<.25)
      }
      assert.ok(japanPickups.some(p=>p.metres>=f.start && p.metres<f.end && side*p.lane>2.25))
      place(f.end,0)
      assert.equal(lap.deck,0)
    }
  }
})

test('Japan nitro pickups cover the full lap and Drift Rush records persist separately',()=>{
  assert.equal(japanPickups.length,158)
  assert.equal(new Set(japanPickups.map(p=>p.metres)).size,60)
  const taken=new Set()
  for(const [i,p] of japanPickups.entries()){
    const run=newRun('bmw-m3')
    Object.assign(run,{x:p.x,distance:p.z,started:true,nitroTicks:0})
    assert.equal(collectNitro(run,p.metres,taken,japanPickups).index,i)
  }
  const storage={getItem(){return this.save},setItem(_,s){this.save=s}}
  createProgress(storage).record('bmw-m3','japan',40000)
  assert.equal(createProgress(storage).best('bmw-m3','japan'),40000)
  assert.ok(!createProgress(storage).best('bmw-m3','alpine'))
})

test('Japan Quick Play carries all six drivers over the ridge and across the finish',()=>{
  const player=newRun('bmw-m3'),lap=newTrialRun(-4,japan)
  const race=newRace(player,lap,'bmw-m3')
  assert.equal(race.bottles,japanPickups)
  let peak=0
  for(let i=0;i<320/STEP && !race.field.every(e=>e.run.result);i++){
    const p=japan.circuitPoint(lap.progress+Math.max(4.2,player.speed*.28))
    const turn=Math.atan2(p.x-player.x,p.z-player.distance)-player.heading
    const steer=Math.max(-1,Math.min(1,Math.atan2(Math.sin(turn),Math.cos(turn))*3.3))
    advanceRace(race,{throttle:true,brake:false,handbrake:false,steer})
    peak=Math.max(peak,lap.height)
    assert.equal(lap.height,heightAt(lap.progress))
    assert.equal(lap.pitch,pitchAt(lap.progress))
  }
  assert.equal(peak,185)
  assert.equal(race.field.length,6)
  assert.ok(race.field.every(e=>e.run.result && e.lap.progress>=12000))
})

test('the rendered road follows the grade and scenery loads from the offline build',()=>{
  const html=readFileSync('Zero Gravity.html','utf8')
  for(const name of ['fuji','cedar','hills','sakura','shops'])
    assert.ok(html.includes(readFileSync('src/japan/'+name+'.webp','base64')),name)
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){},strokeRect(){}})})}
  const track=buildJapan(...Array.from({length:7},()=>new T.Texture()))
  const {scene}=track
  for(const name of ['Mount Fuji','Lake Kawaguchi','Japan · Cherry blossoms','Japan · Timber shops','Japan · Kawara roofs'])
    assert.ok(scene.getObjectByName(name),name)
  const roads=scene.children.filter(o=>o.name==='Japan asphalt')
  assert.equal(roads.length,60)
  const camera=new T.PerspectiveCamera()
  for(const mesh of roads){
    const {uv,position}=mesh.geometry.attributes
    for(let i=0;i<uv.count;i++){
      const m=uv.getY(i),side=i%4<2?-1:1
      const p=forkPoint(m,uv.getX(i),side)
      assert.ok(Math.abs(position.getY(i)-heightAt(m))<.00001)
      assert.ok(Math.hypot(position.getX(i)-p.x,position.getZ(i)-p.z)<.0002)
    }
    camera.position.fromBufferAttribute(position,100)
    track.prepare({},camera,[])
    assert.ok(mesh.visible)
    assert.ok(roads.filter(o=>o.visible).length<24)
    track.weather(.1)
  }
})
