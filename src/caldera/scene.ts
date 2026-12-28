import * as T from 'three'
import {lightCourse} from '../course.ts'
import type {Lap} from '../trial-route.ts'
import {cover} from './route.ts'
import {glassGate} from './glass.ts'
import {eruption} from './eruption.ts'
import {highway} from './road.ts'
import {reflectionLayer} from '../winter-pavement.ts'
import {solid} from '../nyc/kit.ts'

export function buildCaldera(tar:T.Texture,stone:T.Texture,magma:T.Texture,horizon:T.Texture){
  const scene=new T.Scene()
  const sunset=new T.Color(0x994535),interior=new T.Color(0x111627)
  const fog=scene.fog=new T.Fog(sunset,120,790)
  scene.background=sunset
  const {sun,sky}=lightCourse(scene)
  sun.color.setHex(0xffc39b)
  sky.color.setHex(0xbbd5ff)
  sky.groundColor.setHex(0xff6026)
  const rock=eruption(scene,stone,magma,horizon)
  const road=highway(scene,tar,stone,magma,rock.time)
  rock.flames(road.flames)
  const gate=glassGate(scene)
  // The road skin and supporting slabs stay out of the mirrored camera.
  for(const obj of scene.children){
    if(obj instanceof T.Mesh && obj.material!==solid && obj.name!=='Caldera asphalt' && obj.name!=='Molten lake'){
      obj.layers.enable(reflectionLayer)
    }
  }
  const glow=[new T.PointLight(0xff5018,0,25),new T.PointLight(0xff5018,0,25)]
  scene.add(...glow)
  const cool=new T.Color(0x8cdafa),warm=new T.Color(0xff5018)
  function prepare(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[],lap:Lap){
    road.show(camera.position)
    rock.sky.position.copy(camera.position)
    gate(lap.glass!)
    const night=cover(lap.progress)
    const flicker=.5+.5*Math.sin(rock.time.value*8)+.16*Math.sin(rock.time.value*27)
    fog.color.copy(sunset).lerp(interior,night)
    fog.far=790-night*570
    sun.intensity=2.1*(1-night)
    sky.intensity=1.39-.56*night
    scene.environmentIntensity=.77-.53*night
    road.light(glow,cars[0].position)
    glow.forEach((light,i)=>{
      const phase=lap.progress*Math.PI/6
      light.color.copy(warm).lerp(cool,night)
      light.intensity=T.MathUtils.lerp(light.intensity*(.89+.2*flicker),102+49*Math.cos(phase),night)
      if(night>0){
        const p=light.position
        p.x=T.MathUtils.lerp(p.x,i?7:-7,night)
        p.y=T.MathUtils.lerp(p.y,6.8,night)
        p.z=T.MathUtils.lerp(p.z,cars[0].position.z+3,night)
      }
    })
    road.prepare(renderer,scene,camera,cars,lap.progress)
  }
  return {caldera:true,scene,sun,weather:(dt:number)=>{rock.time.value+=dt},prepare}
}
