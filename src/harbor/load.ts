import * as T from 'three'
import asphalt from '../trial-assets/Textures/tarmac.jpg?url&inline'
import firs from '../trial-assets/Textures/spruce.png?url&inline'
import beach from '../desert/sand.jpg?url&inline'
import palm from '../desert/palm.png?url&inline'
import { buildHarbor } from './scene.ts'

export async function loadHarbor(renderer:T.WebGLRenderer){
  const loader=new T.TextureLoader()
  const [road,sand,tree,spruce]=await Promise.all([asphalt,beach,palm,firs].map(url=>loader.loadAsync(url)))
  for(const texture of [road,sand,tree,spruce]){
    texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  }
  road.wrapS=road.wrapT=T.RepeatWrapping
  sand.wrapS=sand.wrapT=T.MirroredRepeatWrapping
  const course=buildHarbor(road,sand,tree,spruce)
  const probe=new T.PMREMGenerator(renderer)
  try{
    course.scene.environment=probe.fromScene(course.scene,.013,.2,1000,{position:new T.Vector3(0,3,65),size:128}).texture
  }finally{probe.dispose()}
  return course
}
