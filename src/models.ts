import { fitCar } from './car-fit.ts'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import wrapper from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url&inline'
import wasm from 'three/addons/libs/draco/gltf/draco_decoder.wasm?url&inline'
import cars from './cars.json' with { type: 'json' }

const manager = new T.LoadingManager()
manager.setURLModifier(url => url.endsWith('.wasm') ? wasm : wrapper)
const decoder = new DRACOLoader(manager).setWorkerLimit(2)
const loader = new GLTFLoader().setDRACOLoader(decoder).setMeshoptDecoder(MeshoptDecoder)
const embedded = (window as Window & { models?: Record<string,string> }).models

export function source(id:string) {
  return embedded?.[id] ?? `./models/cars/${id}.glb`
}

export async function loadCar(index: number) {
  const {id,yaw} = cars[index]
  const {scene:car} = await loader.loadAsync(source(id))
  return fitCar(car,yaw,id)
}

export function release(car:T.Group) {
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  car.removeFromParent()
  car.traverse(mesh=>{
    if (!(mesh instanceof T.Mesh)) return
    mesh.geometry.dispose()
    for(const mat of [mesh.material].flat()) materials.add(mat)
  })
  for(const mat of materials) {
    for(const value of Object.values(mat)) if(value instanceof T.Texture) textures.add(value)
    mat.dispose()
  }
  for(const texture of textures) {
    texture.dispose()
    if (texture.image instanceof ImageBitmap) texture.image.close()
  }
}
