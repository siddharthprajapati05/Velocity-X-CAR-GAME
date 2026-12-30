import * as T from 'three'
import { manhattan } from './route.ts'

export const pi=Math.PI
export const box=new T.BoxGeometry()
export const plane=new T.PlaneGeometry()
export const drum=new T.CylinderGeometry(0.5,0.5,1,10)
export const cone=new T.CylinderGeometry(0.07,0.5,1,10)
export const ball=new T.SphereGeometry(0.5,10,7)
export const solid=new T.MeshStandardMaterial({roughness:0.73})
export const lit=new T.MeshBasicMaterial()
export const metal=new T.MeshStandardMaterial({metalness:0.58,roughness:0.28})
export function random(seed:number) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
export function pos(m:number,x:number,y:number) {
  const p=manhattan.circuitPoint(m,x)
  return new T.Vector3(p.x,y,p.z)
}
export function bearing(m:number){
  const p=manhattan.circuitPoint(m)
  return Math.atan2(p.tangentX,p.tangentZ)
}
type Batch={geo:T.BufferGeometry,mat:T.Material,range:number,poses:T.Matrix4[],colors:number[]}
const up=new T.Vector3(0,1,0)
export function district(scene:T.Scene,path=manhattan,name=path===manhattan?'NYC':'Harbor') {
  const batches=new Map<string,Batch>()
  const levels:{mesh:T.Mesh,range:number}[]=[]
  let range=310
  function add(geo:T.BufferGeometry,mat:T.Material,matrix:T.Matrix4,color:number) {
    const key=geo.id+'-'+mat.uuid+'-'+range
    let batch=batches.get(key)
    if(!batch){
      batch={geo,mat,range,poses:[],colors:[]}
      batches.set(key,batch)
    }
    batch.poses.push(matrix)
    batch.colors.push(color)
  }
  // Local X is driver left, local Z is along the street. Y is the centre.
  function put(m:number,x:number,y:number,w:number,h:number,d:number,color:number,mat:T.Material=solid,geo:T.BufferGeometry=box,yaw=0,pitch=0,roll=0) {
    const point=path.circuitPoint(m,x)
    const heading=Math.atan2(point.tangentX,point.tangentZ)
    const q=new T.Quaternion().setFromEuler(new T.Euler(pitch,heading+yaw,roll,'YXZ'))
    add(geo,mat,new T.Matrix4().compose(new T.Vector3(point.x,y,point.z),q,new T.Vector3(w,h,d)),color)
  }
  function beam(a:T.Vector3,b:T.Vector3,width:number,depth:number,color:number,mat:T.Material=solid,geo:T.BufferGeometry=box) {
    const direction=b.clone().sub(a)
    const size=new T.Vector3(width,direction.length(),depth)
    const q=new T.Quaternion().setFromUnitVectors(up,direction.normalize())
    add(geo,mat,new T.Matrix4().compose(a.clone().lerp(b,0.5),q,size),color)
  }
  function register(mesh:T.Mesh,radius:number,mirror=true) {
    mesh.matrixAutoUpdate=false
    mesh.updateMatrix()
    if(mirror)mesh.layers.enable(2)
    scene.add(mesh)
    levels.push({mesh,range:radius})
  }
  function finish(){
    for(const {geo,mat,poses,colors,range} of batches.values()){
      const mesh=new T.InstancedMesh(geo,mat,poses.length)
      for(let i=0;i<poses.length;i++){
        mesh.setMatrixAt(i,poses[i])
        mesh.setColorAt(i,new T.Color(colors[i]))
      }
      mesh.receiveShadow=mat instanceof T.MeshStandardMaterial
      mesh.computeBoundingSphere()
      mesh.name=name+' · '+(mat.name||geo.type)
      register(mesh,range,range>=175)
    }
    batches.clear()
    return (distance:number)=>{
      for(const {mesh,range} of levels){
        mesh.visible=distance<range
        mesh.castShadow=distance<100 && range>=140 && !(mesh.material instanceof T.MeshBasicMaterial)
      }
    }
  }
  return {put,beam,register,add,lod:(r:number)=>{range=r<=165?160:r<=280?245:r<=490?455:730},finish}
}
export type District=ReturnType<typeof district>

// Labels share one texture and one draw per street sector.
export function labels(){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=2048
  const ctx=canvas.getContext('2d')!
  const signs=['↑  SKYWAY','↑  LOWER RD','TIMES  SQUARE','HUDSON  RIVER','EAST  RIVER','Subway   ●  ●  ●','W  42  ST','BROADWAY','ZERO GRAVITY     /     NYC','←','→','NYC   TAXI','MIDTOWN TUNNEL','BATTERY TUNNEL','RAMP   ↑','MERGE']
  signs.forEach((label,i)=>{
    ctx.fillStyle=i===5||i===8?'#10141b':i===9||i===10||i===14||i===11?'#ffba17':'#00644d'
    ctx.fillRect(0,i*128,1024,128)
    ctx.strokeStyle='#fff'
    ctx.lineWidth=4
    ctx.strokeRect(7,i*128+6,1010,116)
    ctx.font='bold 90px Arial'
    ctx.textBaseline='middle'
    ctx.textAlign='center'
    ctx.fillStyle=[9,10,11,14].includes(i)?'#151923':'#ffffff'
    ctx.fillText(label,512,i*128+68,955)
  })
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshBasicMaterial({map})
  const panels=signs.map((_,i)=>{
    const geo=plane.clone(),uv=geo.getAttribute('uv')
    for(let j=0;j<4;j++)uv.setY(j,(15-i+0.04+uv.getY(j)*0.92)/16)
    return geo
  })
  return (b:District,id:number,m:number,x:number,y:number,w:number,h:number,yaw=pi)=>{
    b.put(m,x,y,w,h,1,0xffffff,mat,panels[id],yaw)
  }
}
export type Sign=ReturnType<typeof labels>
