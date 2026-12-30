import { fitCar } from './car-fit.ts'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import wrapper from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url'
import wasm from 'three/addons/libs/draco/gltf/draco_decoder.wasm?url'
import cars from './catalog.ts'

const manager = new T.LoadingManager()
manager.setURLModifier(url => url.endsWith('.wasm') ? wasm : wrapper)
const decoder = new DRACOLoader(manager).setWorkerLimit(2)
const loader = new GLTFLoader().setDRACOLoader(decoder).setMeshoptDecoder(MeshoptDecoder)
const embedded = (window as Window & { models?: Record<string,string> }).models

declare const __CAR_FILES__:Record<string,string>

async function unpack(response:Response) {
  if(!response.ok)throw new Error('Car download failed: '+response.status)
  if(response.body && typeof DecompressionStream==='function'){
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).arrayBuffer()
  }
  const {gunzipSync}=await import('fflate')
  return gunzipSync(new Uint8Array(await response.arrayBuffer())).buffer as ArrayBuffer
}

async function decodeCar(index:number,download?:Promise<Response>) {
  const {id,yaw}=cars[index]
  const {scene:car}=download
    ?await loader.parseAsync(await unpack(await download),'')
    :await loader.loadAsync(embedded?.[id]??`./models/cars/${id}.glb`)
  return fitCar(car,yaw,id)
}

function request(index:number,signal:AbortSignal){
  const file=__CAR_FILES__[cars[index].id]
  return file?fetch(file,{signal}):undefined
}

export function loadCar(index:number,signal:AbortSignal){
  return decodeCar(index,request(index,signal))
}

// Keep just one rival download ahead of the decoder. Each race owns its
// queue, so leaving a loading screen cannot cancel a subsequent race.
export function gridAssets(){
  const controller=new AbortController()
  let pending:Promise<Response>|undefined
  return {
    loadCar(index:number,next?:number){
      const download=pending??request(index,controller.signal)
      pending=next===undefined?undefined:request(next,controller.signal)
      // A speculative request can fail before the next iteration awaits it.
      pending?.catch(()=>{})
      return decodeCar(index,download)
    },
    cancel(){controller.abort();pending=undefined},
    release
  }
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
