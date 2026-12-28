import * as T from 'three'
import {buildCaldera} from './scene.ts'
import asphalt from '../trial-assets/Textures/tarmac.jpg?url&inline'
import stone from '../desert/stone.jpg?url&inline'

export async function loadCaldera(renderer:T.WebGLRenderer){
  const loader=new T.TextureLoader()
  const [tar,rock]=await Promise.all([asphalt,stone].map(url=>loader.loadAsync(url)))
  for(const t of [tar,rock]){
    t.colorSpace=T.SRGBColorSpace
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy())
  }
  const course=buildCaldera(tar,rock)
  const probe=new T.PMREMGenerator(renderer)
  try{
    course.scene.environment=probe.fromScene(course.scene,.014,.2,1150,{position:new T.Vector3(0,3,50),size:128}).texture
  }finally{probe.dispose()}
  return course
}
