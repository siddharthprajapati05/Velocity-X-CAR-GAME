import * as T from 'three'
import {lightCourse} from '../course.ts'
import type {Lap} from '../trial-route.ts'
import {cover} from './route.ts'
import {glassGate} from './glass.ts'
import {eruption} from './eruption.ts'
import {highway} from './road.ts'

export function buildCaldera(tar:T.Texture,stone:T.Texture){
  const scene=new T.Scene()
  const sunset=new T.Color(0x913d37),interior=new T.Color(0x111627)
  const fog=scene.fog=new T.Fog(sunset,120,790)
  scene.background=sunset
  const {sun,sky}=lightCourse(scene)
  sun.color.setHex(0xffbb91)
  sky.color.setHex(0xc5caff)
  sky.groundColor.setHex(0xff6d32)
  const rock=eruption(scene,stone)
  const road=highway(scene,tar,stone,rock.time)
  rock.flames(road.flames)
  const gate=glassGate(scene)
  const glow=new T.PointLight(0xff410c,140,30)
  scene.add(glow)
  function prepare(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[],lap:Lap){
    road.show(camera.position)
    road.shadows(cars)
    rock.sky.position.copy(camera.position)
    gate(lap.glass!)
    const night=cover(lap.progress)
    const flicker=.5+.5*Math.sin(rock.time.value*8)+.16*Math.sin(rock.time.value*27)
    fog.color.copy(sunset).lerp(interior,night)
    fog.far=790-night*570
    sun.intensity=2.35*(1-night)
    sky.intensity=1.54-.38*night
    scene.environmentIntensity=.73-.43*night
    glow.position.copy(cars[0].position)
    glow.position.y+=3.7
    glow.color.setHex(night>.5?0x6cd6ff:0xff5b25)
    glow.intensity=night>.5?38+16*Math.cos(lap.progress*Math.PI/6):19+8*flicker
  }
  return {caldera:true,scene,sun,weather:(dt:number)=>{rock.time.value+=dt},prepare}
}
