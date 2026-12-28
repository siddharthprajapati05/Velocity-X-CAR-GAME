import * as T from 'three'
import {buildCaldera} from './scene.ts'
import asphalt from '../trial-assets/Textures/tarmac.jpg?url&inline'
import stone from './basalt.jpg?url&inline'
import lava from './magma.jpg?url&inline'
import sky from './sky.jpg?url&inline'

export async function loadCaldera(renderer:T.WebGLRenderer){
  const loader=new T.TextureLoader()
  const [tar,rock,magma,horizon]=await Promise.all([asphalt,stone,lava,sky].map(url=>loader.loadAsync(url)))
  for(const t of [tar,rock,magma,horizon]){
    t.colorSpace=T.SRGBColorSpace
    t.wrapS=t.wrapT=t===tar?T.RepeatWrapping:T.MirroredRepeatWrapping
    t.anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy())
  }
  horizon.wrapT=T.ClampToEdgeWrapping
  const course=buildCaldera(tar,rock,magma,horizon)
  const probe=new T.PMREMGenerator(renderer)
  try{
    course.scene.environment=probe.fromScene(course.scene,.014,.2,1150,{position:new T.Vector3(0,3,50),size:128}).texture
  }finally{probe.dispose()}
  return course
}
