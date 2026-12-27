import { readFile } from 'node:fs/promises'
import { Worker } from 'node:worker_threads'
import { resolveObjectURL } from 'node:buffer'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { LoadingManager } from 'three'

// Adapt Three's local Draco web worker to a Node thread for geometry tests.
globalThis.self = globalThis
globalThis.ProgressEvent ??= class extends Event {}
globalThis.Worker = class {
  constructor(url) {
    this.worker = resolveObjectURL(url).text().then(source=>{
      const worker = new Worker(`
        const {parentPort} = require('node:worker_threads')
        globalThis.self = globalThis
        globalThis.postMessage = (data,transfer)=>parentPort.postMessage(data,transfer)
        parentPort.on('message',data=>self.onmessage({data}))
        ${source}
      `, {eval:true})
      worker.on('message',data=>this.onmessage({data}))
      return worker
    })
  }
  postMessage(data,transfer){this.worker.then(w=>w.postMessage(data,transfer))}
  terminate(){this.worker.then(w=>w.terminate())}
}
// The GPU and browser image decoders are outside this geometry test.
globalThis.createImageBitmap = async blob => {
  const bytes = Buffer.from(await blob.arrayBuffer())
  if (!['89504e47','52494646','ffd8ffe0','ffd8ffe1','ffd8ffdb'].includes(bytes.subarray(0,4).toString('hex'))) {
    throw Error('Unexpected image header')
  }
  return {width:1,height:1}
}
const files = {}
for (const name of ['draco_wasm_wrapper.js','draco_decoder.wasm']) {
  const bytes = await readFile('node_modules/three/examples/jsm/libs/draco/gltf/'+name)
  files[name] = 'data:application/octet-stream;base64,'+bytes.toString('base64')
}
const manager = new LoadingManager().setURLModifier(name=>files[name]??name)
export const draco = new DRACOLoader(manager).setWorkerLimit(2)
export const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
