import * as T from 'three'
import asphalt from '../trial-assets/Textures/tarmac.jpg?url'
import stone from '../caldera/basalt.jpg?url'
import cedars from './cedar.webp?url'
import hills from './hills.webp?url'
import horizon from './fuji.webp?url'
import blossom from './sakura.webp?url'
import shops from './shops.webp?url'
import { buildJapan } from './scene.ts'

export async function loadJapan(renderer:T.WebGLRenderer){
  const loader=new T.TextureLoader()
  const [tar,fuji,sakura,cedar,facades,ridges,basalt]=await Promise.all(
    [asphalt,horizon,blossom,cedars,shops,hills,stone].map(url=>loader.loadAsync(url)))
  for(const texture of [tar,fuji,sakura,cedar,facades,ridges,basalt]){
    texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  }
  ridges.wrapS=T.MirroredRepeatWrapping
  basalt.wrapS=basalt.wrapT=T.MirroredRepeatWrapping
  basalt.repeat.set(4,2)
  tar.wrapS=tar.wrapT=T.RepeatWrapping
  const course=buildJapan(tar,fuji,sakura,cedar,facades,ridges,basalt)
  const probe=new T.PMREMGenerator(renderer)
  try{
    const p=new T.Vector3(0,3,65)
    const camera=new T.PerspectiveCamera()
    camera.position.copy(p)
    course.prepare(renderer,camera,[])
    course.scene.environment=probe.fromScene(course.scene,.014,.2,1100,{position:p,size:128}).texture
  }finally{probe.dispose()}
  return course
}
