import { outlets } from '../src/exhaust-flames.ts'
import { createPainter, damagePaint, paintShades, palette, savePaint, savedPaint } from '../src/paint.ts'
import { fitCar } from '../src/car-fit.ts'
import { poseWheels } from '../src/wheels.ts'
import assert from 'node:assert/strict'
import {test,after} from 'node:test'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { Box3, Group, Raycaster, ShaderLib, Texture, Vector3 } from 'three'
import { entryDoor } from '../src/entry-door.ts'
import { entryDriver } from '../src/entry-driver.ts'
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
    const {height,wheels}=fitCar(scene,yaw,id)
    const bounds=new Box3().setFromObject(scene,true)
    const fitted=bounds.getSize(new Vector3())
    const expected=size.y*4.4/size.z*(id==='toyota-supra'?1:1.15)
    assert.ok(Math.abs(fitted.y-expected)<0.001 && Math.abs(height-expected)<0.001)
    const length={
      'porsche-911-gt3-rs':5.28,'audi-r8':5.06,'bmw-m3':5.082,
      'ford-mustang':4.62,'nissan-gt-r-r35':4.62,'bugatti-chiron':4.532
    }[id]??4.4
    assert.ok(Math.abs(bounds.min.y)<0.001 && Math.abs(fitted.z-length)<0.001)
    assert.ok(Math.abs(fitted.x-size.x*4.4/size.z)<0.001)
    checkDriver(scene,height,id)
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
      assert.ok(Math.abs(radius-axles[front?2:3])<.002)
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

test('Supra has one continuous skin below the lock and opens at the original curved seam',async()=>{
  const id='toyota-supra'
  const {scene:car}=await loader.loadAsync(embedded[id])
  const {height}=fitCar(car,0,id)
  const painter=createPainter(car,id,height)
  const rig=new Group()
  rig.add(car)
  const ray=new Raycaster(new Vector3(),new Vector3(-1,0,0))
  function side(y,z){
    ray.ray.origin.set(3,y,z)
    return ray.intersectObject(rig)
  }
  const shell=side(.55,0)[0].object
  const original=shell.geometry
  const rear=side(.6,-.79)[0].point
  const quarter=side(.93,-.74)[0].point
  for(const finish of [null,{color:'#155bf0',finish:'gloss'}]){
    painter.apply(finish)
    const door=entryDoor(rig,car,id)
    for(const amount of [0,.5,1,0]){
      door.move(amount)
      rig.updateMatrixWorld(true)
      assert.ok(side(.6,-.79)[0].point.distanceTo(rear)<1e-5)
      assert.ok(side(.93,-.74)[0].point.distanceTo(quarter)<1e-5)
      const paint=side(.55,0)[0],glass=side(.96,0)[0]
      assert.equal(paint.object.material,shell.material)
      assert.equal(paint.object.geometry.attributes.paintHeight,original.attributes.paintHeight)
      assert.equal(glass.object.material.transparent,true)
      assert.ok(paint.point.x>.8+amount*.65 && glass.point.x>.64+amount*.58)
      if(!amount){
        assert.equal(side(.59,-.63).filter(h=>h.point.x>.8).length,1,'no overlapping faces below the latch')
        assert.ok(paint.point.x<.87 && glass.point.x<.72)
      }else if(amount===1){
        assert.ok(side(.46,-.15)[0].point.x<.61,'clear opening into the seat')
        assert.ok(side(.55,0).some(h=>h.object.name==='Supra door trim' && h.point.x>1.3))
      }
    }
    door.dispose()
    assert.equal(shell.geometry,original)
    assert.equal(rig.children.length,1)
    assert.equal(side(.59,-.63).filter(h=>h.point.x>.8).length,1)
  }
  painter.dispose()
})

test('Audi R8 keeps solid panels and opens only the driver door',async()=>{
  const id='audi-r8'
  const {scene:car}=await loader.loadAsync(embedded[id])
  const {height}=fitCar(car,0,id)
  const painter=createPainter(car,id,height)
  const rig=new Group()
  rig.add(car)
  const ray=new Raycaster(new Vector3(),new Vector3(-1,0,0))
  function side(y,z){
    ray.ray.origin.set(3,y,z)
    return ray.intersectObject(rig)[0]
  }
  for(const paint of [null,{color:'#155bf0',finish:'gloss'}]){
    painter.apply(paint)
    const shell=side(.55,.3).object
    const original=shell.geometry
    const blade=side(.38,-.41).object
    for(const {material} of [shell,blade]){
      assert.equal(material.transparent,false)
      assert.equal(material.opacity,1)
      assert.equal(material.depthWrite,true)
    }
    const door=entryDoor(rig,car,id)
    for(const amount of [0,1,0]){
      door.move(amount)
      rig.updateMatrixWorld(true)
      const panel=side(.55,.3),glass=side(1.09,0)
      assert.equal(panel.object.material,shell.material)
      assert.equal(panel.object.geometry.attributes.paintHeight,original.attributes.paintHeight)
      assert.equal(glass.object.material.transparent,true)
      assert.equal(side(.38,-.41).object,blade,'rear side blade stays on the car')
      for(const hit of [panel,glass])assert.ok(amount?hit.point.x>1.5:hit.point.x<1)
    }
    door.dispose()
    assert.equal(shell.geometry,original)
    assert.equal(side(.55,.3).object,shell)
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
    const reloaded=await import('../src/paint.ts?reloaded')
    assert.equal(reloaded.savedPaint('bmw-m3'),null)
    assert.deepEqual(reloaded.savedPaint(first),custom)
    assert.equal(reloaded.savedPaint(second).finish,'matte')
    assert.equal(reloaded.savedPaint(second).shade,3)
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

test('intro face uses the embedded front and profile portraits on a continuous mesh',async()=>{
  for(const name of ['driver-face','driver-profile']){
    assert.ok(html.includes(await readFile('src/'+name+'.jpg','base64')),name)
  }
  const actor=new Group(),front=new Texture(),profile=new Texture()
  const driver=entryDriver(actor,front,profile)
  const face=actor.getObjectByName('Driver face')
  const hair=actor.getObjectByName('Swept hair')
  assert.ok(!face.receiveShadow)
  assert.equal(face.geometry.drawRange.count,hair.geometry.drawRange.start)
  const {position,normal,uv,sidePortrait}=face.geometry.attributes
  assert.equal(normal,hair.geometry.attributes.normal)
  assert.equal(position,hair.geometry.attributes.position)
  for(const attr of [uv,sidePortrait]){
    assert.equal(attr.count,position.count)
    assert.ok(attr.array.every(x=>x>=0 && x<=1))
  }
  let cheekBlend=false
  for(let i=0;i<position.count;i++){
    const weight=sidePortrait.getZ(i)
    if(Math.abs(position.getY(i))>.04)continue
    if(position.getZ(i)>.093)assert.equal(weight,0)
    if(position.getZ(i)<0)assert.equal(weight,1)
    if(weight>.2 && weight<.8)cheekBlend=true
  }
  assert.ok(cheekBlend)
  for(const mesh of [face,hair]){
    const shader={...ShaderLib.standard,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    assert.equal(mesh.material.map,front)
    assert.equal(shader.uniforms.profileMap.value,profile)
    assert.match(shader.vertexShader,/vSidePortrait=sidePortrait/)
    assert.match(shader.fragmentShader,/mix\(faceColor,sideColor,vSidePortrait.z\)/)
  }
  driver.dispose()
})

function checkDriver(car,height,id){
  const rig=new Group(),actor=new Group(),portrait=new Texture()
  rig.add(car,actor)
  const entry=entryDriver(actor,portrait)
  const door=entryDoor(rig,car,id)
  function triangles(group){
    let count=0
    group.traverseVisible(mesh=>{
      if(!mesh.isMesh)return
      const g=mesh.geometry
      count+=Math.min((g.index??g.attributes.position).count,g.drawRange.count)/3
    })
    return count
  }
  assert.ok(triangles(actor)<40000,'driver triangle budget')
  assert.ok(triangles(door.hinge)<triangles(car)*.2,id+' moving panel excludes unrelated bodywork')
  const panels=door.hinge.children[0].children.filter(m=>m.isMesh)
  assert.ok(panels.length>0,id+' has visible exterior door geometry')
  const head=actor.getObjectByName('Driver head')
  assert.equal(head.getObjectByName('Driver face').material.map,portrait)
  assert.ok(head.getObjectByName('Swept hair'))
  assert.equal(actor.getObjectByName('Helmet'),undefined)
  assert.equal(actor.getObjectByName('Smoked visor'),undefined)
  const gloves=['Right glove','Left glove'].map(name=>actor.getObjectByName(name))
  const boots=['Right boot','Left boot'].map(name=>actor.getObjectByName(name))
  const fingers=gloves.map(g=>g.children.find(mesh=>mesh.isSkinnedMesh).skeleton.bones)
  assert.ok(fingers.every(bones=>bones.length===15))
  const resting=fingers[0][1].rotation.z
  const palm=new Vector3()
  for(let tick=0;tick<=126;tick++){
    const t=tick/30
    entry.pose(t,door,height)
    if(t<2.44)assert.ok(Math.abs(Math.min(...boots.map(b=>b.position.y))-.09)<.001,id+' support foot')
    // The glove's palm is 86 mm from its wrist pivot along its local -Y.
    for(const hand of [0,1]){
      if(hand===0 ? t<.72 || t>1.15 : t<3.13 || t>3.62)continue
      const glove=gloves[hand]
      palm.set(0,-.086,0).applyQuaternion(glove.quaternion).add(glove.position)
      assert.ok(palm.distanceTo(door.grip(hand===1))<.008,id+' grip at '+t)
      assert.ok(Math.abs(fingers[hand][1].rotation.z-resting)>.35)
    }
  }
  const top=new Box3().setFromObject(head,true).max.y
  assert.ok(top<height,id+' seated head clears roof height')
  entry.dispose()
  door.dispose()
  const retry=entryDoor(rig,car,id)
  panels.forEach((panel,i)=>assert.equal(retry.hinge.children[0].children[i].geometry,panel.geometry))
  retry.dispose()
  rig.remove(car)
}
