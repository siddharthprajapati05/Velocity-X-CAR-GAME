import * as T from 'three'
import { HALF_CAR, lengthScale } from './driving.ts'
import { rigWheels, wheelParts } from './wheels.ts'
import { prepareSupra } from './supra.ts'
import { prepareAudi } from './audi-r8.ts'

// The source GLBs use different units, pivots and local axes. Work in metres
// after orienting each car, keeping the lower body and tyre contact unchanged.
export function fitCar(car:T.Group, yaw:number, id?:string) {
  car.rotation.y = T.MathUtils.degToRad(yaw)
  const bounds = new T.Box3().setFromObject(car,true)
  const size = bounds.getSize(new T.Vector3())
  const center = bounds.getCenter(new T.Vector3())
  const scale = 2*HALF_CAR / size.z
  const longitudinal = lengthScale(id)
  car.scale.setScalar(scale)
  car.position.set(-center.x, -bounds.min.y, -center.z).multiplyScalar(scale)
  car.updateMatrixWorld(true)

  const originalHeight = size.y*scale
  // Preserve the Mk4 roofline and side glass at their original aspect ratio.
  const extra = id==='toyota-supra' ? 0 : originalHeight*0.15
  const sill = Math.min(0.70,originalHeight*0.68)
  const stretch = 1 + extra/(originalHeight-sill)
  const world = new T.Vector3()
  const n = new T.Vector3()
  const parts = id ? wheelParts(id) : undefined
  const wheelMeshes = new Set(parts ? [...parts.tyres,...parts.rolling,...(parts.brakes ?? [])] : [])
  const meshes:T.Mesh[] = []
  car.traverse(mesh=>{
    // The imported body has fixed local transforms. Keep world matrices
    // following the moving rig. Wheels and door pivots are added later.
    if(mesh!==car)mesh.matrixAutoUpdate=false
    if (!(mesh instanceof T.Mesh)) return
    mesh.castShadow = true
    const index = meshes.push(mesh) - 1
    if (wheelMeshes.has(index)) return
    if (longitudinal===1 && new T.Box3().setFromObject(mesh,true).max.y <= sill) return
    // Geometry can be shared between different nodes. Make private float
    // attributes so even quantized GLBs can exceed their old coordinate range.
    const source = mesh.geometry as T.BufferGeometry
    const geometry = new T.BufferGeometry()
    geometry.setIndex(source.index)
    for (const [key,attr] of Object.entries(source.attributes)) geometry.setAttribute(key,attr)
    for (const group of source.groups) geometry.addGroup(group.start,group.count,group.materialIndex)
    const position = source.getAttribute('position')
    const normal = source.getAttribute('normal')
    const points = new T.BufferAttribute(new Float32Array(position.count*3),3)
    const normals = normal && new T.BufferAttribute(new Float32Array(normal.count*3),3)
    const inverse = mesh.matrixWorld.clone().invert()
    const toWorldNormal = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
    const toLocalNormal = new T.Matrix3().setFromMatrix4(mesh.matrixWorld).transpose()
    for (let i=0;i<position.count;i++) {
      world.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
      const raised = world.y>sill
      if (raised) world.y=sill+(world.y-sill)*stretch
      world.z*=longitudinal
      world.applyMatrix4(inverse)
      points.setXYZ(i,world.x,world.y,world.z)
      if (normals) {
        n.fromBufferAttribute(normal,i)
        if (raised || longitudinal!==1) {
          n.applyMatrix3(toWorldNormal)
          if (raised) n.y/=stretch
          n.z/=longitudinal
          n.applyMatrix3(toLocalNormal).normalize()
        }
        normals.setXYZ(i,n.x,n.y,n.z)
      }
    }
    geometry.setAttribute('position',points)
    if (normals) geometry.setAttribute('normal',normals)
    mesh.geometry = geometry
  })
  if (id==='audi-r8') meshes.forEach(prepareAudi)
  if (id==='toyota-supra') prepareSupra(car,meshes)
  const wheels = parts ? rigWheels(car,meshes,parts) : []
  // Move whole axles with the arches so rims and tyres remain circular.
  if (longitudinal!==1) {
    for (const {pivot} of wheels) pivot.position.z*=longitudinal
    car.updateMatrixWorld(true)
  }
  return {car,height:originalHeight+extra,wheels,longitudinal}
}
