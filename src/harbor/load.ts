import * as T from 'three'
import asphalt from '../trial-assets/Textures/tarmac.jpg?url&inline'
import { buildHarbor } from './scene.ts'

export async function loadHarbor(renderer:T.WebGLRenderer){
  const road=await new T.TextureLoader().loadAsync(asphalt)
  road.colorSpace=T.SRGBColorSpace
  road.wrapS=road.wrapT=T.RepeatWrapping
  road.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  const course=buildHarbor(road)
  const probe=new T.PMREMGenerator(renderer)
  try{
    course.scene.environment=probe.fromScene(course.scene,.013,.2,1000,{position:new T.Vector3(0,3,65),size:128}).texture
  }finally{probe.dispose()}
  return course
}
