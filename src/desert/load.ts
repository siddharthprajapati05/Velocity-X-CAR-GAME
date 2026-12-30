import * as T from 'three'
import { buildDesert } from './scene.ts'
import sand from './sand.jpg?url'
import stone from './stone.jpg?url'
import horizon from './horizon.jpg?url'
import palm from './palm.png?url'
import market from './market.jpg?url'
import asphalt from '../trial-assets/Textures/tarmac.jpg?url'

export async function loadDesert(renderer:T.WebGLRenderer){
  const loader=new T.TextureLoader()
  const textures=await Promise.all([sand,stone,horizon,palm,market,asphalt].map(url=>loader.loadAsync(url)))
  for(const t of textures){
    t.colorSpace=T.SRGBColorSpace
    t.anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy())
  }
  for(const i of [0,1,5])textures[i].wrapS=textures[i].wrapT=T.MirroredRepeatWrapping
  textures[2].wrapS=T.MirroredRepeatWrapping
  const track=buildDesert(textures)
  const probe=new T.PMREMGenerator(renderer)
  try{
    track.scene.environment=probe.fromScene(track.scene,.018,.2,550,{position:new T.Vector3(0,3,40),size:128}).texture
  }finally{probe.dispose()}
  return track
}
