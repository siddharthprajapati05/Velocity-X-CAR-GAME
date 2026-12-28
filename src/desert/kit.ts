import * as T from 'three'
import type { Deck } from '../nyc/route.ts'
import { roadPoint } from './route.ts'
export {random} from '../nyc/kit.ts'

export const pi=Math.PI
export const box=new T.BoxGeometry()
export const drum=new T.CylinderGeometry(.5,.5,1,12)
export const tip=new T.CylinderGeometry(.07,.5,1,9)
export const ball=new T.SphereGeometry(.5,12,9)
export const slab=new T.MeshStandardMaterial({roughness:.8})
export const steel=new T.MeshStandardMaterial({metalness:.52,roughness:.39})
export const glow=new T.MeshBasicMaterial()
export function pos(m:number,x:number,y=0,deck:Deck=0){
  const p=roadPoint(m,x,deck)
  return new T.Vector3(p.x,p.y+y,p.z)
}
export function bearing(m:number,deck:Deck=0){
  const p=pos(m+.1,0,0,deck).sub(pos(m-.1,0,0,deck))
  return Math.atan2(p.x,p.z)
}
export function batches(scene:T.Scene){
  const groups=new Map<string,{geo:T.BufferGeometry,mat:T.Material,colors:number[],poses:T.Matrix4[]}>()
  const visible:{mesh:T.Mesh,center:T.Vector3,range:number}[]=[]
  const axis=new T.Vector3(0,1,0)
  function add(p:T.Vector3,q:T.Quaternion,s:T.Vector3,color:number,mat:T.Material,geo:T.BufferGeometry){
    const key=[geo.id,mat.uuid,Math.floor(p.x/300),Math.floor(p.z/300)].join('/')
    let b=groups.get(key)
    if(!b)groups.set(key,b={geo,mat,colors:[],poses:[]})
    b.poses.push(new T.Matrix4().compose(p,q,s))
    b.colors.push(color)
  }
  function put(p:T.Vector3,w:number,h:number,d:number,color:number,mat:T.Material=slab,geo:T.BufferGeometry=box,yaw=0,pitch=0,roll=0){
    add(p,new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ')),new T.Vector3(w,h,d),color,mat,geo)
  }
  function beam(a:T.Vector3,b:T.Vector3,w:number,d:number,color:number,mat:T.Material=slab,geo:T.BufferGeometry=box){
    const dir=b.clone().sub(a)
    const size=new T.Vector3(w,dir.length()+.025,d)
    add(a.clone().lerp(b,.5),new T.Quaternion().setFromUnitVectors(axis,dir.normalize()),size,color,mat,geo)
  }
  function finish(){
    for(const {geo,mat,poses,colors} of groups.values()){
      const mesh=new T.InstancedMesh(geo,mat,poses.length)
      poses.forEach((matrix,i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,new T.Color(colors[i]))
      })
      mesh.computeBoundingSphere()
      mesh.name='Mirage · '+(mat.name || geo.type)
      mesh.receiveShadow=mat!==glow
      mesh.layers.enable(1)
      mesh.matrixAutoUpdate=false
      scene.add(mesh)
      const {center,radius}=mesh.boundingSphere!
      visible.push({mesh,center,range:radius})
    }
    groups.clear()
    return (p:T.Vector3)=>{
      for(const {mesh,center,range} of visible){
        const dist=center.distanceTo(p)-range
        mesh.visible=dist<560
        mesh.castShadow=dist<90 && !(mesh.material instanceof T.MeshBasicMaterial)
      }
    }
  }
  return {put,beam,finish}
}
export type Batch=ReturnType<typeof batches>

// Sweep a cross section at metre intervals. UVs stay in road coordinates.
export function sweep(scene:T.Scene,name:string,start:number,end:number,deck:Deck,shape:number[][],mat:T.Material,step=1){
  const vertices:number[]=[],uv:number[]=[],idx:number[]=[]
  const n=shape.length
  for(let m=start;m<=end;m+=step){
    for(let i=0;i<n;i++){
      const [x,y,u]=shape[i]
      const p=pos(m,x,y,deck)
      const k=vertices.length/3
      vertices.push(p.x,p.y,p.z)
      uv.push(u??x,m)
      if(i && m>start)idx.push(k-n-1,k-1,k-n,k-n,k-1,k)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,mat)
  mesh.name=name
  mesh.receiveShadow=true
  scene.add(mesh)
  return mesh
}

export function signs(){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=2048
  const c=canvas.getContext('2d')!
  const text=['DESERT  MIRAGE    /    08','↖   CANYON BRIDGE','GORGE   ↗','↖   RIDGE ROAD','AL AIN   •   OASIS   ↗','MIRAGE   /   1 000 m','↑        ↑        ↑        ↑','EXIT   →','RAMP    ↑','MERGE   /   150 m','DUNE  •  FUEL','SOUK   /   CAFÉ','←    ←    ←','→    →    →','VELOCITY   X','OASIS    /    4 km']
  const panels=text.map((label,i)=>{
    const y=i*128
    const warn=[8,9,12,13].includes(i)
    c.fillStyle=warn?'#ffb323':i===0||i===14?'#171d27':i===10?'#b53216':i===11?'#7f3720':i===6?'#082135':'#00665f'
    c.fillRect(0,y,1024,128)
    c.strokeStyle='#f9efdb'
    c.lineWidth=4
    c.strokeRect(7,y+7,1010,114)
    c.font='bold 92px Arial'
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=warn?'#201915':i===6?'#60ffff':'#ffffff'
    c.fillText(label,512,y+67,954)
    const panel=new T.PlaneGeometry()
    const uv=panel.attributes.uv
    for(let j=0;j<4;j++)uv.setY(j,(15-i+.024+.952*uv.getY(j))/16)
    return panel
  })
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshBasicMaterial({map:tex})
  mat.name='Enamel signs'
  return (b:Batch,id:number,p:T.Vector3,w:number,yaw:number,h=w/8)=>b.put(p,w,h,1,0xffffff,mat,panels[id],yaw)
}
export type Signs=ReturnType<typeof signs>
