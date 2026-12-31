import * as T from 'three'

// The R8 export uses texture brightness as alpha even on solid surfaces.
// Only the windows, lamp lenses and decal overlays need blending.
const blended = new Set([
  'Meshpart8Mtl', 'Meshpart20Mtl', 'Meshpart16Mtl',
  'Meshpart1Mtl', 'Meshpart6Mtl', 'Meshpart49Mtl', 'Meshpart60Mtl', 'Meshpart65Mtl', 'Meshpart66Mtl'
])

// Half-open triangle ranges in the bundled GLB. Its door has real seams
// and a lining, but each piece shares a mesh with other parts of the car.
const doorFaces:Record<string,[number,number][]> = {
  Meshpart2Mtl: [[1172,1970]], // mirror housing, stalk and painted shell
  Meshpart64Mtl: [[42,57],[1581,1583],[1765,1777]], // mirror details
  Meshpart3Mtl: [[10,20]],
  Meshpart5Mtl: [[20,40]],
  Meshpart6Mtl: [[0,14]], // handle
  Meshpart7Mtl: [[324,384]], // lining and pull
  Meshpart8Mtl: [[438,461]] // side window
}

const parts = new WeakMap<T.Mesh,{body:T.BufferGeometry,door:T.BufferGeometry}>()

export function prepareAudi(mesh:T.Mesh) {
  const material=mesh.material
  if(Array.isArray(material))return
  if(!blended.has(material.name)){
    material.transparent=false
    material.opacity=1
    material.depthWrite=true
  }
  const ranges=doorFaces[material.name]
  if(!ranges)return
  const source=mesh.geometry
  const index=source.index!.array
  const body=new T.BufferGeometry(),door=new T.BufferGeometry()
  const fixed:number[]=[],moving:number[]=[]
  for(let i=0;i<index.length;i+=3){
    const target=ranges.some(([start,end])=>i>=3*start && i<3*end)?moving:fixed
    target.push(index[i],index[i+1],index[i+2])
  }
  body.setIndex(fixed)
  door.setIndex(moving)
  parts.set(mesh,{body,door})
  source.addEventListener('dispose',()=>{
    parts.delete(mesh)
    body.dispose()
    door.dispose()
  })
}

// Swap indices only during entry. Both halves use the current finish and
// its vertex attributes, which the garage adds after the car is fitted.
export function mountAudiDoor(car:T.Group,panel:T.Group,inverse:T.Matrix4,scale:number){
  const originals=new Map<T.Mesh,T.BufferGeometry>()
  car.traverseVisible(mesh=>{
    if(!(mesh instanceof T.Mesh))return
    const pair=parts.get(mesh)
    if(!pair)return
    const {body,door}=pair
    originals.set(mesh,mesh.geometry)
    body.attributes=door.attributes=mesh.geometry.attributes
    mesh.geometry=body
    const part=new T.Mesh(door,mesh.material)
    part.matrixAutoUpdate=false
    part.matrix.multiplyMatrices(inverse,mesh.matrixWorld)
    panel.add(part)
  })
  return {
    innerGrip:new T.Vector3(.68,.61,.43*scale),
    clip:undefined,
    dispose(){
      for(const [mesh,source] of originals)mesh.geometry=source
    }
  }
}
