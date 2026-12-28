import * as T from 'three'
import { lightCourse } from '../course.ts'
import type { Lap } from '../trial-route.ts'
import { shade } from './route.ts'
import { batches,signs,pi } from './kit.ts'
import { highway } from './highway.ts'
import { tunnel } from './tunnel.ts'
import { landscape } from './land.ts'
import { towns } from './towns.ts'
import { desertLife } from './life.ts'
import { atmosphere,sunOffset } from './sky.ts'

export function buildDesert(textures:T.Texture[]){
  const [sand,rock,horizon,palm,souk,asphalt]=textures
  const scene=new T.Scene()
  scene.background=new T.Color(0xf1bc8c)
  const fog=scene.fog=new T.FogExp2(0xf1bc8c,.0029)
  const daylight=fog.color.clone(),dark=new T.Color(0x142130)
  const {sky,sun}=lightCourse(scene)
  sky.color.setHex(0xffefdb)
  sky.groundColor.setHex(0xcf9472)
  sun.position.copy(sunOffset)
  sun.color.setHex(0xffcb8d)
  sun.shadow.camera.far=153
  sun.shadow.camera.updateProjectionMatrix()
  const clock={value:0}
  const b=batches(scene),sign=signs()
  const floor=landscape(scene,b,sand,rock,clock)
  const surface=highway(scene,b,sign,asphalt,sand,rock)
  const fans=tunnel(scene,b,sign,rock)
  towns(b,sign,floor,souk,palm)
  const air=atmosphere(scene,horizon,clock,floor)
  const animate=desertLife(scene,floor)
  const visible=b.finish()
  const ambient=new T.Color(0xffefdb),neon=new T.Color(0x82c8ff)
  visible(new T.Vector3())
  function prepare(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,cars:T.Group[],lap:Lap){
    const p=cars[0].position
    const cover=shade(lap.progress)
    renderer.toneMappingExposure=.96+.31*cover
    visible(p)
    fog.color.copy(daylight).lerp(dark,cover)
    fog.density=.0029+.002*cover
    sun.intensity=3.65*(1-.97*cover)
    sky.intensity=1.39+cover*(.17+.31*Math.cos(lap.progress*pi/4))
    sky.color.copy(ambient).lerp(neon,cover)
    scene.environmentIntensity=.83-.56*cover
    animate(clock.value,p)
    air(p,cover)
    fans(clock.value)
    surface(renderer,scene,camera,cars,lap.progress)
  }
  return {desert:true,scene,sun,sunOffset,weather:(dt:number)=>{clock.value+=dt},prepare}
}
