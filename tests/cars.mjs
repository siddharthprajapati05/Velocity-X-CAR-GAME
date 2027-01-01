import { outlets } from '../src/exhaust-flames.ts'
import { createPainter, damagePaint, paintShades, palette, savePaint, savedPaint } from '../src/paint.ts'
import { footprint, frameCar, previewPitch, previewYaw, showCabin } from '../src/showroom.ts'
import { fitCar } from '../src/car-fit.ts'
import { poseWheels, wheelParts } from '../src/wheels.ts'
import assert from 'node:assert/strict'
import {test,after} from 'node:test'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { Box3, Group, PerspectiveCamera, Raycaster, ShaderLib, Vector3 } from 'three'
import {loader,draco} from './load.mjs'
import cars from '../src/cars.json' with {type:'json'}

after(()=>draco.dispose())
const html = await readFile('Zero Gravity.html','utf8')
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
    if (id==='bmw-m3') {
      // The original Blender export lacks Sketchfab metadata. Pin the downloaded
      // file and verify its credit in the offline notices instead.
      assert.equal(createHash('sha256').update(bytes).digest('hex'),
        'cf5ae7a4ae772df0108bd19ac58d54aa341d903c4ed1a2052f4701b072e2ccf1')
      assert.ok(html.slice(html.lastIndexOf('<template id=notices>')).includes('[twr422]('+source+')'))
    } else assert.ok(JSON.stringify(json.asset).includes(source))
    for(const resource of [...json.buffers,...(json.images??[])]) assert.ok(!resource.uri)
    const {scene} = await loader.loadAsync(embedded[id])
    scene.rotation.y = yaw*Math.PI/180
    const size = new Box3().setFromObject(scene,true).getSize(new Vector3())
    assert.ok(size.z>size.x && size.x>size.y && size.y>0)
    const materials=[]
    scene.traverse(node=>{if(node.isMesh)materials.push(node.material)})
    const {height,wheels}=fitCar(scene,yaw,id)
    for(const index of wheelParts(id).tyres){
      assert.equal(materials[index].metalness,0,id+' tyre rubber')
      assert.ok(materials[index].roughness>=.6)
    }
    const bounds=new Box3().setFromObject(scene,true)
    const fitted=bounds.getSize(new Vector3())
    const length={
      'porsche-911-gt3-rs':5.28,'audi-r8':5.06,'bmw-m3':5.082,
      'ford-mustang':4.62,'nissan-gt-r-r35':4.62,'bugatti-chiron':4.532
    }[id]??4.4
    assert.ok(Math.abs(bounds.min.y)<0.001 && Math.abs(fitted.z-length)<0.001)
    const expected=size.multiplyScalar(length/size.z)
    assert.ok(fitted.distanceTo(expected)<.001,id+' should retain source proportions')
    assert.ok(Math.abs(height-expected.y)<.001)
    // Check both portrait and desktop framing throughout a full drag.
    const outline=footprint(scene)
    for(const aspect of [1.25,1.8]){
      const camera=new PerspectiveCamera(23.5,aspect,.1,80)
      const point=new Vector3()
      for(let step=0;step<24;step++){
        const pitch=step%2 ? .38 : .06
        frameCar(camera,outline,height,step*Math.PI/12,pitch)
        camera.updateMatrixWorld()
        for(const v of outline){
          point.set(v.x,height/2,v.y).project(camera)
          assert.ok(Math.abs(point.x)<.96 && Math.abs(point.y)<.95,id+' must fit at angle '+step)
          point.set(v.x,0,v.y).project(camera)
          assert.ok(point.y>-.83,id+' must leave room below the tyres')
        }
      }
    }
    // A flame should start at a recessed opening, close to its surrounding lip.
    const ray=new Raycaster(new Vector3(),new Vector3(0,0,1))
    for(const [x,y,z,rx,ry] of outlets[id]){
      function depth(px,py){
        ray.ray.origin.set(px,py,bounds.min.z-.3)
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
    checkCabin(scene,height,id,original)
    const painter=createPainter(scene,id,height)
    assert.ok(painter)
    painter.apply({color:'#02fc7a',finish:'gloss'})
    const custom=[...original.keys()].filter(m=>m.material!==original.get(m))
    assert.ok(custom.length>0 && custom.length<original.size)
    const paintedBounds=new Box3()
    for(const panel of custom) {
      const {position,paintHeight}=panel.geometry.attributes
      assert.equal(paintHeight.count,position.count)
      for(const i of [0,Math.floor(position.count/2),position.count-1]){
        const y=new Vector3().fromBufferAttribute(position,i).applyMatrix4(panel.matrixWorld).y
        assert.ok(Math.abs(paintHeight.getX(i)*height-y)<.0001)
      }
      assert.ok(original.get(panel).isMeshPhysicalMaterial)
      assert.equal(original.get(panel).clearcoat,1)
      assert.equal(panel.material.color.getHexString(),'02fc7a')
      assert.doesNotMatch(original.get(panel).name,/glass|tire|tyre|window|rim|light/i)
      paintedBounds.expandByObject(panel,true)
    }
    // A body paint selection should cover most of the exterior footprint.
    assert.ok(paintedBounds.getSize(new Vector3()).z>3.6)
    assert.equal(!!painter.accent,id!=='toyota-supra')
    if(painter.accent){
      painter.accent.apply({color:'#ff3399',finish:'matte',shade:-2})
      const trim=[...original.keys()].filter(m=>m.material!==original.get(m) && !custom.includes(m))
      assert.ok(trim.length>0)
      for(const mesh of trim){
        assert.equal(mesh.material.color.getHexString(),'ff3399')
        assert.equal(mesh.material.shade.value,-.24)
        assert.doesNotMatch(mesh.name+' '+original.get(mesh).name,/glass|lights?|tyres?|tires?|window/i)
      }
      if(id==='bugatti-chiron')assert.ok(trim.some(m=>original.get(m).name==='CSR2_CarPaint'))
      if(id==='lamborghini-aventador')assert.ok(trim.some(m=>m.name==='hood__Trunk'))
      painter.apply(null)
      for(const mesh of custom)assert.equal(mesh.material,original.get(mesh))
      for(const mesh of trim)assert.equal(mesh.material.color.getHexString(),'ff3399')
      painter.apply({color:'#02fc7a',finish:'gloss'})
      painter.accent.apply(null)
      for(const mesh of trim)assert.equal(mesh.material,original.get(mesh))
      for(const mesh of custom)assert.equal(mesh.material.color.getHexString(),'02fc7a')
    }
    for(const wheel of wheels)wheel.pivot.traverse(m=>{
      if(m.isMesh)assert.equal(m.material,original.get(m))
    })
    const material=custom[0].material
    const originalCompile=material.onBeforeCompile
    const rig=new Group()
    rig.add(scene)
    const body=damagePaint(rig,scene,id)
    const damageShader={...ShaderLib.physical,uniforms:{}}
    material.onBeforeCompile(damageShader)
    assert.match(damageShader.vertexShader,/bend\*crush/)
    assert.match(damageShader.vertexShader,/vPaintHeight=paintHeight/)
    assert.match(damageShader.fragmentShader,/scar\*cut/)
    body.update({impact:{side:0,end:1,strength:.8},crash:{},halfLength:length/2})
    const dent=damageShader.uniforms.carDent.value
    assert.ok(dent.z>.8 && dent.y===length/2)
    body.update({})
    assert.equal(dent.w,0)
    body.dispose()
    assert.equal(material.onBeforeCompile,originalCompile)
    rig.remove(scene)
    const gloss=material.roughness
    painter.apply({color:'#ab021c',finish:'satin',shade:-3})
    const satin=material.roughness
    const clone=material.clone()
    const shader={...ShaderLib.physical,uniforms:{}}
    clone.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/vPaintHeight=paintHeight/)
    assert.match(shader.fragmentShader,/tone \+ paintShade/)
    assert.ok(shader.uniforms.paintShade.value<0)
    assert.deepEqual([shader.uniforms.paintDeep,shader.uniforms.paintHighlight].map(u=>'#'+u.value.getHexString()),paintShades('#ab021c'))
    clone.dispose()
    painter.apply({color:'#ab021c',finish:'matte'})
    assert.equal(material.shade.value,0)
    assert.ok(gloss<satin && satin<material.roughness)
    assert.equal(material.color.getHexString(),'ab021c')
    painter.apply(null)
    for (const [mesh,mat] of original)assert.equal(mesh.material,mat)
    painter.dispose()
    assert.equal(wheels.length,4)
    // Front and rear axle positions and tyre radii in metres.
    const axles={
      'audi-r8':[1.384,-1.586,.312,.312],
      'bugatti-chiron':[1.358,-1.216,.313,.328],
      'nissan-gt-r-r35':[1.366,-1.363,.347,.347],
      'ford-mustang':[1.400,-1.225,.319,.319],
      'bmw-m3':[1.633,-1.397,.312,.315]
    }[id]
    if(axles) for(const {pivot,front,radius} of wheels){
      assert.ok(Math.abs(pivot.position.z-axles[front?0:1])<.002)
      assert.ok(Math.abs(radius-axles[front?2:3]*length/4.4)<.002)
    }
    if(id==='bmw-m3' || id==='porsche-911-gt3-rs') for(const {pivot,front,axle} of wheels){
      if(id==='porsche-911-gt3-rs')assert.ok(Math.abs(pivot.position.z-(front?1.434:-1.402))<.002)
      const tyre=axle.children.find(m=>m.material.name===(id==='bmw-m3'?'wheel_tire_opaque':'Scene_-_Root.002'))
      const diameter=new Box3().setFromObject(tyre,true).getSize(new Vector3())
      assert.ok(Math.abs(diameter.y-diameter.z)<.002)
    }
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

test('Supra keeps its continuous skin below the lock and transparent side glass after repainting',async()=>{
  const id='toyota-supra'
  const {scene:car}=await loader.loadAsync(embedded[id])
  const {height}=fitCar(car,0,id)
  const painter=createPainter(car,id,height)
  car.updateMatrixWorld(true)
  const ray=new Raycaster(new Vector3(),new Vector3(-1,0,0))
  function side(y,z){
    ray.ray.origin.set(3,y,z)
    return ray.intersectObject(car)
  }
  const shell=side(.55,0)[0].object
  const normals=shell.geometry.getAttribute('normal')
  let lit=0
  const normal=new Vector3()
  for(let i=0;i<normals.count;i++){
    if(normal.fromBufferAttribute(normals,i).lengthSq()>.99)lit++
  }
  assert.ok(lit>normals.count*.99,'Supra paint needs unit normals for reflections')
  const rear=side(.6,-.79)[0].point
  const quarter=side(.93,-.74)[0].point
  for(const finish of [null,{color:'#155bf0',finish:'gloss'}]){
    painter.apply(finish)
    assert.ok(side(.6,-.79)[0].point.distanceTo(rear)<1e-5)
    assert.ok(side(.93,-.74)[0].point.distanceTo(quarter)<1e-5)
    const paint=side(.55,0)[0],glass=side(.96,0)[0]
    assert.equal(paint.object,shell)
    assert.ok(shell.geometry.hasAttribute('paintHeight'))
    assert.equal(glass.object.material.transparent,true)
    assert.ok(paint.point.x>.8 && paint.point.x<.87 && glass.point.x>.64 && glass.point.x<.72)
    assert.equal(side(.59,-.63).filter(h=>h.point.x>.8).length,1,'no overlapping faces below the latch')
  }
  painter.dispose()
})

test('Audi R8 keeps solid body panels and transparent windows after repainting',async()=>{
  const id='audi-r8'
  const {scene:car}=await loader.loadAsync(embedded[id])
  const {height,longitudinal}=fitCar(car,0,id)
  const painter=createPainter(car,id,height)
  car.updateMatrixWorld(true)
  const ray=new Raycaster(new Vector3(),new Vector3(-1,0,0))
  function side(y,z){
    ray.ray.origin.set(3,y,z)
    return ray.intersectObject(car)[0]
  }
  const shell=side(.55,.3).object
  const blade=side(.38,-.41).object
  for(const paint of [null,{color:'#155bf0',finish:'gloss'}]){
    painter.apply(paint)
    for(const {material} of [shell,blade]){
      assert.equal(material.transparent,false)
      assert.equal(material.opacity,1)
      assert.equal(material.depthWrite,true)
    }
    const panel=side(.55,.3),glass=side(1.09,0)
    assert.equal(panel.object,shell)
    assert.ok(shell.geometry.hasAttribute('paintHeight'))
    assert.equal(glass.object.material.transparent,true)
    assert.equal(side(.38,-.41).object,blade)
    assert.ok(panel.point.x<longitudinal && glass.point.x<longitudinal)
  }
  painter.dispose()
})

test('preset and custom paints have ordered shades, including neutral colors',()=>{
  const brightness=hex=>{
    const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16))
    return .2126*r+.7152*g+.0722*b
  }
  for(const color of [...palette.map(p=>p[1]),'#309a71','#808080','#000000','#ffffff']){
    const [dark,light]=paintShades(color).map(brightness)
    assert.ok(dark<light && dark<=brightness(color) && brightness(color)<=light,color)
  }
})

test('paint persists per vehicle and resets independently',async()=>{
  const storage=new Map()
  globalThis.localStorage={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)??null}
  const first=cars[0].id, second=cars[1].id
  const custom={color:'#158fa9',finish:'satin'}
  try {
    storage.set('vx.paint.bmw-m4',JSON.stringify(custom))
    storage.set('vx.paint.'+first,JSON.stringify(custom))
    assert.deepEqual(savedPaint(first),custom)
    assert.deepEqual(savedPaint('bmw-m3'),custom)
    savePaint('bmw-m3',null)
    assert.equal(storage.get('zero-gravity.paint.bmw-m3'),'null')
    savePaint(first,custom)
    savePaint(second,{color:'#1a437a',finish:'matte',shade:3})
    assert.equal(savedPaint(first,'accent'),null)
    savePaint(second,custom,'accent')
    const reloaded=await import('../src/paint.ts?reloaded')
    assert.equal(reloaded.savedPaint('bmw-m3'),null)
    assert.deepEqual(reloaded.savedPaint(first),custom)
    assert.equal(reloaded.savedPaint(second).finish,'matte')
    assert.equal(reloaded.savedPaint(second).shade,3)
    savePaint(first,null)
    assert.equal(reloaded.savedPaint(first),null)
    assert.deepEqual(reloaded.savedPaint(second,'accent'),custom)
    savePaint(second,null,'accent')
    assert.equal(reloaded.savedPaint(second,'accent'),null)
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

test('archived driver portraits stay out of the offline game',async()=>{
  for(const name of ['driver-face','driver-profile']){
    assert.ok(!html.includes(await readFile('src/'+name+'.jpg','base64')),name)
  }
})

function checkCabin(scene,height,id,original){
  const restore=showCabin(scene,id)
  scene.updateMatrixWorld(true)
  for(const x of [-.34,.34]){
    // Find the upper seat back from inside, then look at it from both
    // preview distances. A pillar or mirror must not block the view.
    const inside=new Vector3(x,height*.74,0)
    const seat=new Raycaster(inside,new Vector3(0,0,-1)).intersectObject(scene)[0]
    assert.ok(seat && seat.point.z>-.55,id+' missing seat at '+x)
    for(const radius of [8,10]){
      const eye=new Vector3().setFromSphericalCoords(radius,Math.PI/2-previewPitch,previewYaw(id))
      eye.y+=height/2
      const hits=new Raycaster(eye,seat.point.clone().sub(eye).normalize()).intersectObject(scene)
      const layers=hits.findIndex(({object})=>!original.has(object) || object.material===original.get(object))
      assert.ok(layers>0 && hits[layers].point.distanceTo(seat.point)<.06,id+' obstructed seat at '+x)
      let transmission=1
      for(const {object:{material}} of hits.slice(0,layers)){
        assert.ok(material.transparent && !material.depthWrite)
        transmission*=1-material.opacity
      }
      assert.ok(transmission>.75,id+' window too dark')
    }
  }
  restore()
  scene.traverse(m=>{if(m.isMesh)assert.equal(m.material,original.get(m))})
}
