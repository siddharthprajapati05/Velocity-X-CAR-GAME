import { outlets } from '../src/exhaust-flames.ts'
import { createPainter, savePaint, savedPaint } from '../src/paint.ts'
import { fitCar } from '../src/car-fit.ts'
import { poseWheels } from '../src/wheels.ts'
import assert from 'node:assert/strict'
import {test,after} from 'node:test'
import { readFile } from 'node:fs/promises'
import { Box3, Raycaster, Vector3 } from 'three'
import {loader,draco} from './load.mjs'
import cars from '../src/cars.json' with {type:'json'}

after(()=>draco.dispose())
const html = await readFile('Velocity X Garage.html','utf8')
const start = html.indexOf('window.models=')+'window.models='.length
const embedded = JSON.parse(html.slice(start,html.indexOf(';\n',start)))
assert.equal(Object.keys(embedded).length,12)
assert.equal(new Set(cars.map(car=>car.id)).size,12)
assert.ok(html.includes('data:image/jpeg;base64,'))
assert.ok(!html.includes('src="./assets/'))
for (const {id,source,yaw} of cars) {
  test(id,async()=>{
    const bytes = await readFile('public/models/cars/'+id+'.glb')
    assert.ok('data:model/gltf-binary;base64,' + bytes.toString('base64') === embedded[id])
    assert.equal(bytes.readUInt32LE(8),bytes.length)
    const json = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)))
    assert.ok(JSON.stringify(json.asset).includes(source))
    for(const resource of [...json.buffers,...(json.images??[])]) assert.ok(!resource.uri)
    const {scene} = await loader.loadAsync(embedded[id])
    scene.rotation.y = yaw*Math.PI/180
    const size = new Box3().setFromObject(scene,true).getSize(new Vector3())
    assert.ok(size.z>size.x && size.x>size.y && size.y>0)
    const {height,wheels}=fitCar(scene,yaw,id)
    const bounds=new Box3().setFromObject(scene,true)
    const fitted=bounds.getSize(new Vector3())
    const expected=size.y*4.4/size.z*1.15
    assert.ok(Math.abs(fitted.y-expected)<0.001 && Math.abs(height-expected)<0.001)
    assert.ok(Math.abs(bounds.min.y)<0.001 && Math.abs(fitted.z-4.4)<0.001)
    assert.ok(Math.abs(fitted.x-size.x*4.4/size.z)<0.001)
    // A flame should start at a recessed opening, close to its surrounding lip.
    const ray=new Raycaster(new Vector3(),new Vector3(0,0,1))
    for(const [x,y,z,rx,ry] of outlets[id]){
      function depth(px,py){
        ray.ray.origin.set(px,py,-2.5)
        return ray.intersectObject(scene)[0]?.point.z??Infinity
      }
      assert.ok(depth(x,y)>z+0.01,id+' flame should clear the pipe interior')
      const rim=[depth(x+rx*1.2,y),depth(x-rx*1.2,y),depth(x,y+ry*1.2),depth(x,y-ry*1.2)]
      assert.ok(rim.some(d=>Math.abs(d-z)<0.04),id+' tailpipe depth '+rim)
    }
    let triangles = 0
    scene.traverse(node=>{
      if(node.isMesh) triangles += (node.geometry.index??node.geometry.attributes.position).count/3
    })
    assert.ok(triangles>10000)
    const original=new Map()
    scene.traverse(m=>{if(m.isMesh)original.set(m,m.material)})
    const painter=createPainter(scene,id)
    assert.ok(painter)
    painter.apply({color:'#02fc7a',finish:'gloss'})
    const custom=[...original.keys()].filter(m=>m.material!==original.get(m))
    assert.ok(custom.length>0 && custom.length<original.size)
    const paintedBounds=new Box3()
    for(const panel of custom) {
      assert.equal(panel.material.color.getHexString(),'02fc7a')
      assert.doesNotMatch(original.get(panel).name,/glass|tire|tyre|window|rim|light/i)
      paintedBounds.expandByObject(panel,true)
    }
    // A body paint selection should cover most of the exterior footprint.
    assert.ok(paintedBounds.getSize(new Vector3()).z>3.6)
    for(const wheel of wheels)wheel.pivot.traverse(m=>{
      if(m.isMesh)assert.equal(m.material,original.get(m))
    })
    const material=custom[0].material
    const gloss=material.roughness
    painter.apply({color:'#ab021c',finish:'satin'})
    const satin=material.roughness
    painter.apply({color:'#ab021c',finish:'matte'})
    assert.ok(gloss<satin && satin<material.roughness)
    assert.equal(material.color.getHexString(),'ab021c')
    painter.apply(null)
    for (const [mesh,mat] of original)assert.equal(mesh.material,mat)
    painter.dispose()
    assert.equal(wheels.length,4)
    assert.equal(wheels.filter(wheel=>wheel.front).length,2)
    assert.ok(wheels.every(wheel=>wheel.axle.children.length>=2))
    poseWheels(wheels,0.3,0)
    assert.ok(wheels.filter(wheel=>wheel.front).every(wheel=>wheel.pivot.rotation.y>0))
    assert.ok(wheels.filter(wheel=>!wheel.front).every(wheel=>wheel.pivot.rotation.y===0))
    assert.ok(wheels.every(wheel=>wheel.axle.rotation.x===0))
    poseWheels(wheels,-0.3,0.35)
    assert.ok(wheels.every(wheel=>wheel.axle.rotation.x>0))
    poseWheels(wheels,0,-0.35)
    assert.ok(wheels.every(wheel=>wheel.axle.rotation.x<0))
  })
}

test('paint persists per vehicle and resets independently',async()=>{
  const storage=new Map()
  globalThis.localStorage={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)??null}
  const first=cars[0].id, second=cars[1].id
  const custom={color:'#158fa9',finish:'satin'}
  try {
    savePaint(first,custom)
    savePaint(second,{color:'#1a437a',finish:'matte'})
    const reloaded=await import('../src/paint.ts?reloaded')
    assert.deepEqual(reloaded.savedPaint(first),custom)
    assert.equal(reloaded.savedPaint(second).finish,'matte')
    savePaint(first,null)
    assert.equal(reloaded.savedPaint(first),null)
    assert.equal(savedPaint(second).finish,'matte')
  } finally {delete globalThis.localStorage}
  savePaint(first,custom)
  assert.deepEqual(savedPaint(first),custom)
})

test('showroom is embedded in the standalone game',async()=>{
  const background=await readFile('src/showroom.jpg','base64')
  assert.ok(html.includes(background))
  assert.ok(html.includes('id="custom"'))
  assert.ok(html.includes('id="restore"'))
})
