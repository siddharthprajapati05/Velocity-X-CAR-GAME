import * as T from 'three'
import { buildCity } from './city.ts'
import facades from './facades.jpg?url&inline'
import shops from './shops.jpg?url&inline'
import ads from './ads.jpg?url&inline'
import retail from './retail.jpg?url&inline'
import tree from './tree.png?url&inline'
import asphalt from '../trial-assets/Textures/tarmac.jpg?url&inline'

export async function loadNewYork(renderer:T.WebGLRenderer){
  const loader=new T.TextureLoader()
  const textures=await Promise.all([facades,shops,ads,tree,asphalt,retail].map(url=>loader.loadAsync(url)))
  for(const texture of textures){
    texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
  }
  textures[4].wrapS=textures[4].wrapT=T.RepeatWrapping
  const city=buildCity(textures)
  const probe=new T.PMREMGenerator(renderer)
  try{
    city.scene.environment=probe.fromScene(city.scene,.018,.25,460,{position:new T.Vector3(0,4,68),size:128}).texture
  } finally {probe.dispose()}
  return city
}
