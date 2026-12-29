import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import profiles from './lamp-paths.json' with {type:'json'}
import { reflectionLayer } from './winter-pavement.ts'
import { HALF_CAR, lengthScale } from './driving.ts'

// Each path traces one lens on the positive-X half of the fitted GLB.
// XYZ triples are in car-local metres. Mirror them for the other side.
const paths:Record<string,{head:number[][],tail:number[][]}>=profiles
const lensGlow=(()=>{
  const data=new Uint8Array(64*64*4)
  for(let i=0;i<4096;i++){
    const r=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32
    data.set([255,255,255,255*Math.max(0,1-r)**3],4*i)
  }
  const map=new T.DataTexture(data,64,64)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
})()

export function vehicleLights(parent:T.Object3D,id:string,beams=false){
  const group=new T.Group()
  const longitudinal=lengthScale(id)
  group.name='Vehicle lights'
  parent.add(group)
  const spots:T.SpotLight[]=[]
  function lenses(front:boolean){
    const segments=front?paths[id].head:paths[id].tail
    const tubes:T.TubeGeometry[]=[]
    const glow=new T.SpriteMaterial({
      map:lensGlow,color:front?0xd1ecff:0xff1521,blending:T.AdditiveBlending,depthWrite:false
    })
    const lamps=new T.Group()
    lamps.name=front?'Headlights':'Brake lights'
    group.add(lamps)
    for(const side of [-1,1]){
      for(const coords of segments){
        const points:T.Vector3[]=[]
        for(let i=0;i<coords.length;i+=3)points.push(new T.Vector3(side*coords[i],coords[i+1],coords[i+2]*longitudinal))
        const curve=new T.CatmullRomCurve3(points)
        tubes.push(new T.TubeGeometry(curve,points.length*3,front?0.012:0.011,6,false))
        const halo=new T.Sprite(glow)
        halo.position.copy(curve.getPointAt(front?0.48:0.62))
        halo.position.z+=front?0.025:-0.025
        halo.scale.set(front?0.62:0.58,front?0.38:0.32,1)
        lamps.add(halo)
      }
      if(front && beams){
        const source=lamps.children.at(-1)!.position
        const spot=new T.SpotLight(0xe2f1ff,0,58,0.28,0.74,1.2)
        spot.position.set(source.x,source.y,HALF_CAR*longitudinal+.03)
        spot.target.position.set(side*1.85,-0.65,31)
        group.add(spot,spot.target)
        spots.push(spot)
      }
    }
    const material=new T.MeshBasicMaterial({color:front?0xf1faff:0xa00a12})
    const mesh=new T.Mesh(mergeGeometries(tubes),material)
    lamps.add(mesh)
    return {lamps,material,glow,geometry:mesh.geometry}
  }
  const head=lenses(true),tail=lenses(false)
  group.traverse(part=>part.layers.enable(reflectionLayer))
  function update(enabled:boolean,braking:boolean,cover=0){
    parent.userData.headlights=enabled
    parent.userData.braking=braking
    head.lamps.visible=enabled
    head.glow.opacity=0.58+0.38*cover
    tail.material.color.setHex(braking?0xff3435:enabled?0xbc0714:0x63050d)
    tail.glow.opacity=braking?1:enabled?0.2:0
    for(const spot of spots)spot.intensity=enabled?14+36*cover:0
  }
  function dispose(){
    group.removeFromParent()
    for(const {material,glow,geometry} of [head,tail]){
      material.dispose()
      glow.dispose()
      geometry.dispose()
    }
    for(const spot of spots)spot.dispose()
  }
  update(true,false)
  return {update,dispose}
}
